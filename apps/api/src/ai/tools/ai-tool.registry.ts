import { Inject, Injectable, NotFoundException } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { AlertStatus, AuditOutcome, IncidentStatus, WorkOrderStatus } from '@prisma/client'
import { z } from 'zod'

import { AlertsService } from '../../alerts/application/alerts.service'
import { AssetsService } from '../../assets/application/assets.service'
import { AuditService } from '../../audit/audit.service'
import { Permission, type Permission as PermissionValue } from '../../authorization/permission'
import { EnergyService } from '../../energy/application/energy.service'
import { IncidentsService } from '../../incidents/application/incidents.service'
import { InspectionsService } from '../../inspections/application/inspections.service'
import { MaintenanceService } from '../../maintenance/application/maintenance.service'
import { OrganizationsService } from '../../organizations/application/organizations.service'
import { SitesService } from '../../sites/application/sites.service'
import { TelemetryService } from '../../telemetry/application/telemetry.service'
import { ZonesService } from '../../zones/application/zones.service'
import { AiMetricsService } from '../metrics/ai-metrics.service'
import { aiToolResultSchema, type AiToolResult } from '../schemas/ai-tool-result'

import type { AiSecurityContext } from '../policies/ai-security-context'
import type {
  AiDataStatus,
  AiReference,
  AiToolExecution,
  AiToolExecutionStatus,
} from '@industria/types'
import type { ApiEnvironment } from '@industria/validation'
import type { ToolSet } from 'ai'

const emptyInput = z.object({}).strict()
const assetInput = z.object({ asset: z.string().trim().min(1).max(160) }).strict()
const zoneInput = z.object({ zoneId: z.string().uuid() }).strict()
const boundedSearchInput = z
  .object({
    limit: z.number().int().min(1).max(20).default(10),
    query: z.string().trim().min(1).max(120),
  })
  .strict()
const telemetryTrendInput = z
  .object({
    asset: z.string().trim().min(1).max(160),
    hours: z.number().int().min(1).max(168).default(24),
    measurement: z.string().trim().min(1).max(64),
  })
  .strict()
const alertInput = z.object({ alertId: z.string().uuid() }).strict()
const incidentInput = z.object({ incident: z.string().trim().min(1).max(80) }).strict()
const topEnergyInput = z.object({ limit: z.number().int().min(1).max(20).default(10) }).strict()

interface ToolDefinition<TSchema extends z.ZodType> {
  activity: string
  description: string
  domainService: string
  handler: (input: z.output<TSchema>, context: AiSecurityContext) => Promise<AiToolResult>
  inputSchema: TSchema
  name: string
  permission: PermissionValue
  timeoutMs: number
}

export interface AiToolCatalogEntry {
  description: string
  domainService: string
  name: string
  permission: PermissionValue
  timeoutMs: number
}

export interface AiToolSession {
  executions: AiToolExecution[]
  results: AiToolResult[]
  tools: ToolSet
}

@Injectable()
export class AiToolRegistry {
  private readonly timeoutMs: number

  constructor(
    @Inject(AlertsService) private readonly alerts: AlertsService,
    @Inject(AssetsService) private readonly assets: AssetsService,
    @Inject(AuditService) private readonly audit: AuditService,
    @Inject(ConfigService) config: ConfigService<ApiEnvironment>,
    @Inject(EnergyService) private readonly energy: EnergyService,
    @Inject(IncidentsService) private readonly incidents: IncidentsService,
    @Inject(InspectionsService) private readonly inspections: InspectionsService,
    @Inject(MaintenanceService) private readonly maintenance: MaintenanceService,
    @Inject(AiMetricsService) private readonly metrics: AiMetricsService,
    @Inject(OrganizationsService) private readonly organizations: OrganizationsService,
    @Inject(SitesService) private readonly sites: SitesService,
    @Inject(TelemetryService) private readonly telemetry: TelemetryService,
    @Inject(ZonesService) private readonly zones: ZonesService,
  ) {
    this.timeoutMs = config.getOrThrow('AI_TOOL_TIMEOUT_MS', { infer: true })
  }

  createSession(context: AiSecurityContext): AiToolSession {
    const executions: AiToolExecution[] = []
    const results: AiToolResult[] = []
    const definitions = this.definitions()
    const tools = Object.fromEntries(
      definitions.map((definition) => [
        definition.name,
        {
          description: definition.description,
          execute: async (input: unknown) => {
            const result = await this.execute(definition, input, context, executions)
            results.push(result)
            return result
          },
          inputSchema: definition.inputSchema,
          outputSchema: aiToolResultSchema,
          strict: true,
        },
      ]),
    ) as ToolSet
    return { executions, results, tools }
  }

  catalog(): AiToolCatalogEntry[] {
    return this.definitions().map(
      ({ description, domainService, name, permission, timeoutMs }) => ({
        description,
        domainService,
        name,
        permission,
        timeoutMs,
      }),
    )
  }

  private definitions(): ToolDefinition<z.ZodType>[] {
    const timeoutMs = this.timeoutMs
    const definition = <TSchema extends z.ZodType>(
      value: Omit<ToolDefinition<TSchema>, 'timeoutMs'>,
    ): ToolDefinition<TSchema> => ({ ...value, timeoutMs })

    return [
      definition({
        activity: 'Checking factory overview',
        description:
          'Get the authenticated Organization and active Site overview. Use for broad factory identity and inventory questions.',
        domainService: 'OrganizationsService + SitesService + AssetsService + ZonesService',
        handler: async (_input, context) => this.factoryOverview(context),
        inputSchema: emptyInput,
        name: 'getFactoryOverview',
        permission: Permission.ORGANIZATION_READ,
      }),
      definition({
        activity: 'Checking site overview',
        description: 'Get the active Site, its Zones, and bounded Asset inventory.',
        domainService: 'SitesService + ZonesService + AssetsService',
        handler: async (_input, context) => this.siteOverview(context),
        inputSchema: emptyInput,
        name: 'getSiteOverview',
        permission: Permission.SITE_READ,
      }),
      definition({
        activity: 'Checking zone overview',
        description: 'Get one authorized Zone and the Assets currently assigned to it.',
        domainService: 'ZonesService + AssetsService',
        handler: async (input, context) => this.zoneOverview(input.zoneId, context),
        inputSchema: zoneInput,
        name: 'getZoneOverview',
        permission: Permission.ASSET_READ,
      }),
      definition({
        activity: 'Checking asset record',
        description:
          'Get one authorized Asset by UUID or exact human code such as C01. Never guess an Asset.',
        domainService: 'AssetsService',
        handler: async (input, context) => this.assetRecord(input.asset, context),
        inputSchema: assetInput,
        name: 'getAsset',
        permission: Permission.ASSET_READ,
      }),
      definition({
        activity: 'Searching assets',
        description: 'Search authorized Site Assets by code, name, type, or serial number.',
        domainService: 'AssetsService',
        handler: async (input, context) => this.searchAssets(input.query, input.limit, context),
        inputSchema: boundedSearchInput,
        name: 'searchAssets',
        permission: Permission.ASSET_READ,
      }),
      definition({
        activity: 'Checking asset health evidence',
        description:
          'Get separate operational, telemetry, maintenance, compliance, and Alert evidence for one Asset. This is not a predictive score.',
        domainService:
          'AssetsService + TelemetryService + MaintenanceService + InspectionsService + AlertsService',
        handler: async (input, context) => this.assetHealth(input.asset, context),
        inputSchema: assetInput,
        name: 'getAssetHealth',
        permission: Permission.ASSET_READ,
      }),
      definition({
        activity: 'Checking asset status',
        description:
          'Get registry operational status and the independent current telemetry projection for one Asset.',
        domainService: 'AssetsService + TelemetryService',
        handler: async (input, context) => this.assetStatus(input.asset, context),
        inputSchema: assetInput,
        name: 'getAssetStatus',
        permission: Permission.TELEMETRY_READ,
      }),
      definition({
        activity: 'Checking current telemetry',
        description:
          'Get the latest authorized Sensor values, source times, quality, and freshness for one Asset.',
        domainService: 'TelemetryService',
        handler: async (input, context) => this.currentTelemetry(input.asset, context),
        inputSchema: assetInput,
        name: 'getCurrentTelemetry',
        permission: Permission.TELEMETRY_READ,
      }),
      definition({
        activity: 'Summarizing telemetry',
        description:
          'Summarize current telemetry quality, stale/bad Sensors, and measurement values for one Asset.',
        domainService: 'TelemetryService',
        handler: async (input, context) => this.telemetrySummary(input.asset, context),
        inputSchema: assetInput,
        name: 'getTelemetrySummary',
        permission: Permission.TELEMETRY_READ,
      }),
      definition({
        activity: 'Checking telemetry trend',
        description:
          'Get a bounded historical trend for one Asset measurement over at most seven days.',
        domainService: 'TelemetryService',
        handler: async (input, context) => this.telemetryTrend(input, context),
        inputSchema: telemetryTrendInput,
        name: 'getTelemetryTrend',
        permission: Permission.TELEMETRY_READ,
      }),
      definition({
        activity: 'Checking due maintenance',
        description:
          'Get maintenance work and plans due soon at the active Site, optionally narrowed to an Asset.',
        domainService: 'MaintenanceService',
        handler: async (input, context) => this.dueMaintenance(input.asset, context),
        inputSchema: assetInput.partial(),
        name: 'getDueMaintenance',
        permission: Permission.MAINTENANCE_READ,
      }),
      definition({
        activity: 'Checking overdue maintenance',
        description:
          'Get overdue maintenance work at the active Site, optionally narrowed to an Asset.',
        domainService: 'MaintenanceService',
        handler: async (input, context) => this.overdueMaintenance(input.asset, context),
        inputSchema: assetInput.partial(),
        name: 'getOverdueMaintenance',
        permission: Permission.MAINTENANCE_READ,
      }),
      definition({
        activity: 'Checking open work orders',
        description:
          'Get bounded non-terminal Work Orders at the active Site, optionally narrowed to an Asset.',
        domainService: 'MaintenanceService',
        handler: async (input, context) => this.openWorkOrders(input.asset, context),
        inputSchema: assetInput.partial(),
        name: 'getOpenWorkOrders',
        permission: Permission.MAINTENANCE_READ,
      }),
      definition({
        activity: 'Checking maintenance history',
        description: 'Get bounded maintenance history for one authorized Asset.',
        domainService: 'MaintenanceService',
        handler: async (input, context) => this.assetMaintenanceHistory(input.asset, context),
        inputSchema: assetInput,
        name: 'getAssetMaintenanceHistory',
        permission: Permission.MAINTENANCE_READ,
      }),
      definition({
        activity: 'Checking due inspections',
        description:
          'Get inspections due soon or warning at the active Site, optionally narrowed to an Asset.',
        domainService: 'InspectionsService',
        handler: async (input, context) => this.dueInspections(input.asset, context),
        inputSchema: assetInput.partial(),
        name: 'getDueInspections',
        permission: Permission.INSPECTION_READ,
      }),
      definition({
        activity: 'Checking overdue inspections',
        description: 'Get overdue inspections at the active Site, optionally narrowed to an Asset.',
        domainService: 'InspectionsService',
        handler: async (input, context) => this.overdueInspections(input.asset, context),
        inputSchema: assetInput.partial(),
        name: 'getOverdueInspections',
        permission: Permission.INSPECTION_READ,
      }),
      definition({
        activity: 'Checking compliance risks',
        description:
          'Get Assets with overdue, non-compliant, out-of-service, missing, or warning compliance evidence, optionally narrowed to an Asset.',
        domainService: 'InspectionsService',
        handler: async (input, context) => this.complianceRisks(input.asset, context),
        inputSchema: assetInput.partial(),
        name: 'getComplianceRisks',
        permission: Permission.INSPECTION_READ,
      }),
      definition({
        activity: 'Checking inspection history',
        description: 'Get bounded inspection history for one authorized Asset.',
        domainService: 'InspectionsService',
        handler: async (input, context) => this.assetInspectionHistory(input.asset, context),
        inputSchema: assetInput,
        name: 'getAssetInspectionHistory',
        permission: Permission.INSPECTION_READ,
      }),
      definition({
        activity: 'Checking active alerts',
        description: 'Get active Alerts at the authorized Site.',
        domainService: 'AlertsService',
        handler: async (_input, context) => this.activeAlerts(context),
        inputSchema: emptyInput,
        name: 'getActiveAlerts',
        permission: Permission.ALERT_READ,
      }),
      definition({
        activity: 'Checking alert evidence',
        description:
          'Get one authorized Alert with rule evidence, recent telemetry, and lifecycle timeline.',
        domainService: 'AlertsService',
        handler: async (input, context) => this.alertRecord(input.alertId, context),
        inputSchema: alertInput,
        name: 'getAlert',
        permission: Permission.ALERT_READ,
      }),
      definition({
        activity: 'Checking asset alerts',
        description: 'Get bounded unresolved Alerts for one authorized Asset.',
        domainService: 'AlertsService',
        handler: async (input, context) => this.assetAlerts(input.asset, context),
        inputSchema: assetInput,
        name: 'getAssetAlerts',
        permission: Permission.ALERT_READ,
      }),
      definition({
        activity: 'Checking open incidents',
        description: 'Get open, investigating, and mitigated Incidents at the authorized Site.',
        domainService: 'IncidentsService',
        handler: async (_input, context) => this.openIncidents(context),
        inputSchema: emptyInput,
        name: 'getOpenIncidents',
        permission: Permission.INCIDENT_READ,
      }),
      definition({
        activity: 'Checking incident record',
        description:
          'Get one authorized Incident by UUID or exact reference such as INC-2026-00003.',
        domainService: 'IncidentsService',
        handler: async (input, context) => this.incidentRecord(input.incident, context),
        inputSchema: incidentInput,
        name: 'getIncident',
        permission: Permission.INCIDENT_READ,
      }),
      definition({
        activity: 'Checking incident timeline',
        description:
          'Get the effective-time Incident timeline and linked operational evidence by UUID or exact reference.',
        domainService: 'IncidentsService',
        handler: async (input, context) => this.incidentTimeline(input.incident, context),
        inputSchema: incidentInput,
        name: 'getIncidentTimeline',
        permission: Permission.INCIDENT_READ,
      }),
      definition({
        activity: 'Checking energy summary',
        description:
          'Get current kW demand and Site-local today/month kWh, peak, baseline, and quality.',
        domainService: 'EnergyService',
        handler: async (_input, context) => this.energySummary(context),
        inputSchema: emptyInput,
        name: 'getEnergySummary',
        permission: Permission.ENERGY_READ,
      }),
      definition({
        activity: 'Ranking energy consumers',
        description:
          'Get the top Asset energy consumers over the previous 24 hours with kWh, kW, share, and quality.',
        domainService: 'EnergyService',
        handler: async (input, context) => this.topEnergyConsumers(input.limit, context),
        inputSchema: topEnergyInput,
        name: 'getTopEnergyConsumers',
        permission: Permission.ENERGY_READ,
      }),
      definition({
        activity: 'Checking asset energy',
        description:
          'Get current power, today/month energy, peak, baseline, and quality for one Asset.',
        domainService: 'EnergyService',
        handler: async (input, context) => this.assetEnergy(input.asset, context),
        inputSchema: assetInput,
        name: 'getAssetEnergy',
        permission: Permission.ENERGY_READ,
      }),
      definition({
        activity: 'Checking zone energy',
        description:
          'Get current power, today/month energy, peak, baseline, and quality for one Zone.',
        domainService: 'EnergyService',
        handler: async (input, context) => this.zoneEnergy(input.zoneId, context),
        inputSchema: zoneInput,
        name: 'getZoneEnergy',
        permission: Permission.ENERGY_READ,
      }),
      definition({
        activity: 'Checking energy peaks',
        description: 'Get bounded coincident Site demand peaks over the previous 24 hours.',
        domainService: 'EnergyService',
        handler: async (input, context) => this.energyPeaks(input.limit, context),
        inputSchema: topEnergyInput,
        name: 'getEnergyPeaks',
        permission: Permission.ENERGY_READ,
      }),
    ]
  }

  private async execute<TSchema extends z.ZodType>(
    definition: ToolDefinition<TSchema>,
    input: unknown,
    context: AiSecurityContext,
    executions: AiToolExecution[],
  ): Promise<AiToolResult> {
    const startedAt = Date.now()
    let status: AiToolExecutionStatus = 'SUCCESS'
    let result: AiToolResult
    const validatedInput = definition.inputSchema.safeParse(input)
    if (!validatedInput.success) {
      status = 'ERROR'
      result = failure(
        'INVALID_TOOL_INPUT',
        'The requested tool arguments were invalid.',
        'UNAVAILABLE',
      )
    } else if (!context.tenant.permissions.includes(definition.permission)) {
      status = 'DENIED'
      result = failure(
        'PERMISSION_DENIED',
        'This tool is not available for your role.',
        'UNAVAILABLE',
      )
    } else {
      try {
        result = await withTimeout(
          definition.handler(validatedInput.data, context),
          definition.timeoutMs,
          definition.name,
        )
      } catch (error: unknown) {
        if (error instanceof ToolTimeoutError) {
          status = 'TIMEOUT'
          result = failure(
            'TOOL_TIMEOUT',
            'The operational data source did not respond in time.',
            'UNAVAILABLE',
          )
        } else if (error instanceof NotFoundException) {
          status = 'ERROR'
          result = failure(
            'NOT_FOUND',
            'The requested authorized record was not found.',
            'UNAVAILABLE',
          )
        } else {
          status = 'ERROR'
          result = failure(
            'TOOL_UNAVAILABLE',
            'The operational data source is temporarily unavailable.',
            'UNAVAILABLE',
          )
        }
      }
    }
    const durationMs = Date.now() - startedAt
    executions.push({ activity: definition.activity, durationMs, name: definition.name, status })
    this.metrics.recordTool(status !== 'SUCCESS')
    await this.audit.recordSafely({
      action: 'ai.tool.executed',
      actorUserId: context.principal.userId,
      authSessionId: context.principal.sessionId,
      correlationId: context.correlationId,
      metadata: {
        durationMs,
        siteId: context.siteId,
        status,
        toolName: definition.name,
      },
      organizationId: context.organizationId,
      outcome:
        status === 'SUCCESS'
          ? AuditOutcome.SUCCESS
          : status === 'DENIED'
            ? AuditOutcome.DENIED
            : AuditOutcome.FAILURE,
      targetId: definition.name,
      targetType: 'AiTool',
    })
    return aiToolResultSchema.parse(result)
  }

  private async factoryOverview(context: AiSecurityContext): Promise<AiToolResult> {
    const [organization, site, zones, assets] = await Promise.all([
      this.organizations.getById(context.organizationId, context.tenant),
      this.sites.getById(context.tenant, context.siteId),
      this.zones.list(context.organizationId, context.siteId, { limit: 100 }, context.tenant),
      this.assets.list(
        context.organizationId,
        context.siteId,
        { archived: 'exclude', limit: 200 },
        context.tenant,
      ),
    ])
    return success(
      { assetCount: assets.data.length, organization, site, zoneCount: zones.data.length },
      'RECENT',
      [siteReference(site)],
    )
  }

  private async siteOverview(context: AiSecurityContext): Promise<AiToolResult> {
    const [site, zones, assets] = await Promise.all([
      this.sites.getById(context.tenant, context.siteId),
      this.zones.list(context.organizationId, context.siteId, { limit: 100 }, context.tenant),
      this.assets.list(
        context.organizationId,
        context.siteId,
        { archived: 'exclude', limit: 200 },
        context.tenant,
      ),
    ])
    return success({ assets: assets.data, site, zones: zones.data }, 'RECENT', [
      siteReference(site),
      ...zones.data.map(zoneReference),
      ...assets.data.map(assetReference),
    ])
  }

  private async zoneOverview(zoneId: string, context: AiSecurityContext): Promise<AiToolResult> {
    const [zone, assets] = await Promise.all([
      this.zones.getById(context.tenant, context.siteId, zoneId),
      this.assets.list(
        context.organizationId,
        context.siteId,
        { archived: 'exclude', limit: 200, zoneId },
        context.tenant,
      ),
    ])
    return success({ assets: assets.data, zone }, 'RECENT', [
      zoneReference(zone),
      ...assets.data.map(assetReference),
    ])
  }

  private async assetRecord(
    assetInputValue: string,
    context: AiSecurityContext,
  ): Promise<AiToolResult> {
    const asset = await this.resolveAsset(assetInputValue, context)
    return success(asset, 'RECENT', [assetReference(asset)])
  }

  private async searchAssets(
    query: string,
    limit: number,
    context: AiSecurityContext,
  ): Promise<AiToolResult> {
    const assets = await this.assets.list(
      context.organizationId,
      context.siteId,
      { archived: 'exclude', limit, search: query },
      context.tenant,
    )
    return success(assets, 'RECENT', assets.data.map(assetReference))
  }

  private async assetHealth(
    assetInputValue: string,
    context: AiSecurityContext,
  ): Promise<AiToolResult> {
    const asset = await this.resolveAsset(assetInputValue, context)
    const permissions = context.tenant.permissions
    const checks = await Promise.allSettled([
      permissions.includes(Permission.TELEMETRY_READ)
        ? this.telemetry.getAssetSnapshot(
            context.organizationId,
            context.siteId,
            asset.id,
            context.tenant,
          )
        : Promise.resolve(null),
      permissions.includes(Permission.MAINTENANCE_READ)
        ? this.maintenance.getTwinSummary(context.organizationId, context.siteId, context.tenant)
        : Promise.resolve(null),
      permissions.includes(Permission.INSPECTION_READ)
        ? this.inspections.twinSummary(context.organizationId, context.siteId, context.tenant)
        : Promise.resolve(null),
      permissions.includes(Permission.ALERT_READ)
        ? this.alerts.twinSummary(context.organizationId, context.siteId, context.tenant)
        : Promise.resolve(null),
    ])
    const telemetry = fulfilled(checks[0])
    const maintenance = fulfilled(checks[1])?.data.find((item) => item.assetId === asset.id) ?? null
    const compliance = fulfilled(checks[2])?.data.find((item) => item.assetId === asset.id) ?? null
    const alerts = fulfilled(checks[3])?.data.find((item) => item.assetId === asset.id) ?? null
    const partial =
      checks.some((check) => check.status === 'rejected') ||
      [
        Permission.TELEMETRY_READ,
        Permission.MAINTENANCE_READ,
        Permission.INSPECTION_READ,
        Permission.ALERT_READ,
      ].some((permission) => !permissions.includes(permission))
    return success(
      { alerts, asset, compliance, maintenance, telemetry },
      partial ? 'PARTIAL' : statusForSnapshot(telemetry),
      [assetReference(asset)],
    )
  }

  private async assetStatus(
    assetInputValue: string,
    context: AiSecurityContext,
  ): Promise<AiToolResult> {
    const asset = await this.resolveAsset(assetInputValue, context)
    const snapshot = await this.telemetry.getAssetSnapshot(
      context.organizationId,
      context.siteId,
      asset.id,
      context.tenant,
    )
    return success(
      { registryOperationalStatus: asset.operationalStatus, telemetry: snapshot },
      statusForSnapshot(snapshot),
      [assetReference(asset)],
    )
  }

  private async currentTelemetry(
    assetInputValue: string,
    context: AiSecurityContext,
  ): Promise<AiToolResult> {
    const asset = await this.resolveAsset(assetInputValue, context)
    const snapshot = await this.telemetry.getAssetSnapshot(
      context.organizationId,
      context.siteId,
      asset.id,
      context.tenant,
    )
    return success(snapshot, statusForSnapshot(snapshot), [assetReference(asset)])
  }

  private async telemetrySummary(
    assetInputValue: string,
    context: AiSecurityContext,
  ): Promise<AiToolResult> {
    const asset = await this.resolveAsset(assetInputValue, context)
    const snapshot = await this.telemetry.getAssetSnapshot(
      context.organizationId,
      context.siteId,
      asset.id,
      context.tenant,
    )
    return success(
      {
        assetId: asset.id,
        badOrStaleSensorCount: snapshot.readings.filter((reading) =>
          ['BAD', 'STALE', 'DISCONNECTED'].includes(reading.health),
        ).length,
        calculatedAt: snapshot.calculatedAt,
        derivedOperationalStatus: snapshot.derivedOperationalStatus,
        readings: snapshot.readings,
        reason: snapshot.reason,
        telemetryHealth: snapshot.telemetryHealth,
      },
      statusForSnapshot(snapshot),
      [assetReference(asset)],
    )
  }

  private async telemetryTrend(
    input: z.output<typeof telemetryTrendInput>,
    context: AiSecurityContext,
  ): Promise<AiToolResult> {
    const asset = await this.resolveAsset(input.asset, context)
    const snapshot = await this.telemetry.getAssetSnapshot(
      context.organizationId,
      context.siteId,
      asset.id,
      context.tenant,
    )
    const sensor = snapshot.readings.find(
      (reading) => reading.measurement.toLowerCase() === input.measurement.toLowerCase(),
    )
    if (!sensor) throw new NotFoundException({ code: 'SENSOR_NOT_FOUND' })
    const to = new Date()
    const from = new Date(to.getTime() - input.hours * 3_600_000)
    const history = await this.telemetry.getHistory(
      context.organizationId,
      context.siteId,
      asset.id,
      { from, limit: 240, sensorId: sensor.sensorId, to },
      context.tenant,
    )
    return success(history, 'HISTORICAL', [assetReference(asset), sensorReference(sensor)])
  }

  private async dueMaintenance(
    assetInputValue: string | undefined,
    context: AiSecurityContext,
  ): Promise<AiToolResult> {
    const asset = assetInputValue ? await this.resolveAsset(assetInputValue, context) : null
    const dashboard = await this.maintenance.getDashboard(
      context.organizationId,
      context.siteId,
      context.tenant,
    )
    const items = [...dashboard.upcoming, ...dashboard.plansDueSoon].filter(
      (item) => asset === null || item.assetId === asset.id,
    )
    return success(
      { generatedAt: dashboard.generatedAt, items },
      'RECENT',
      referencesForMaintenance(items, asset),
    )
  }

  private async overdueMaintenance(
    assetInputValue: string | undefined,
    context: AiSecurityContext,
  ): Promise<AiToolResult> {
    const asset = assetInputValue ? await this.resolveAsset(assetInputValue, context) : null
    const dashboard = await this.maintenance.getDashboard(
      context.organizationId,
      context.siteId,
      context.tenant,
    )
    const items = dashboard.overdue.filter((item) => asset === null || item.assetId === asset.id)
    return success(
      { generatedAt: dashboard.generatedAt, items },
      'RECENT',
      referencesForMaintenance(items, asset),
    )
  }

  private async openWorkOrders(
    assetInputValue: string | undefined,
    context: AiSecurityContext,
  ): Promise<AiToolResult> {
    const asset = assetInputValue ? await this.resolveAsset(assetInputValue, context) : null
    const page = await this.maintenance.listWorkOrders(
      context.organizationId,
      context.siteId,
      { ...(asset ? { assetId: asset.id } : {}), limit: 100 },
      context.tenant,
    )
    const data = page.data.filter(
      ({ status }) => status !== WorkOrderStatus.COMPLETED && status !== WorkOrderStatus.CANCELLED,
    )
    return success({ data }, 'RECENT', referencesForMaintenance(data, asset))
  }

  private async assetMaintenanceHistory(
    assetInputValue: string,
    context: AiSecurityContext,
  ): Promise<AiToolResult> {
    const asset = await this.resolveAsset(assetInputValue, context)
    const history = await this.maintenance.getAssetHistory(
      context.organizationId,
      context.siteId,
      asset.id,
      { limit: 100 },
      context.tenant,
    )
    return success(history, 'HISTORICAL', [assetReference(asset)])
  }

  private async dueInspections(
    assetInputValue: string | undefined,
    context: AiSecurityContext,
  ): Promise<AiToolResult> {
    const asset = assetInputValue ? await this.resolveAsset(assetInputValue, context) : null
    const dashboard = await this.inspections.dashboard(
      context.organizationId,
      context.siteId,
      context.tenant,
    )
    const items = dashboard.upcoming.filter((item) => asset === null || item.assetId === asset.id)
    return success(
      { generatedAt: dashboard.generatedAt, items },
      'RECENT',
      referencesForInspections(items, asset),
    )
  }

  private async overdueInspections(
    assetInputValue: string | undefined,
    context: AiSecurityContext,
  ): Promise<AiToolResult> {
    const asset = assetInputValue ? await this.resolveAsset(assetInputValue, context) : null
    const dashboard = await this.inspections.dashboard(
      context.organizationId,
      context.siteId,
      context.tenant,
    )
    const items = dashboard.overdue.filter((item) => asset === null || item.assetId === asset.id)
    return success(
      { generatedAt: dashboard.generatedAt, items },
      'RECENT',
      referencesForInspections(items, asset),
    )
  }

  private async complianceRisks(
    assetInputValue: string | undefined,
    context: AiSecurityContext,
  ): Promise<AiToolResult> {
    const requestedAsset = assetInputValue
      ? await this.resolveAsset(assetInputValue, context)
      : null
    const [summary, assets] = await Promise.all([
      this.inspections.twinSummary(context.organizationId, context.siteId, context.tenant),
      this.assets.list(
        context.organizationId,
        context.siteId,
        { archived: 'exclude', limit: 200 },
        context.tenant,
      ),
    ])
    const atRisk = summary.data.filter(
      (item) =>
        (requestedAsset === null || item.assetId === requestedAsset.id) &&
        (item.deadlineCategory === 'WARNING' ||
          item.deadlineCategory === 'DUE_SOON' ||
          item.deadlineCategory === 'OVERDUE' ||
          item.condition === 'NON_COMPLIANT' ||
          item.condition === 'OUT_OF_SERVICE' ||
          item.condition === 'TO_SCHEDULE'),
    )
    const assetById = new Map(assets.data.map((asset) => [asset.id, asset]))
    return success(
      { data: atRisk, generatedAt: summary.generatedAt },
      'RECENT',
      uniqueReferences([
        ...(requestedAsset ? [assetReference(requestedAsset)] : []),
        ...atRisk.flatMap((item) => {
          const asset = assetById.get(item.assetId)
          return asset ? [assetReference(asset)] : []
        }),
      ]),
    )
  }

  private async assetInspectionHistory(
    assetInputValue: string,
    context: AiSecurityContext,
  ): Promise<AiToolResult> {
    const asset = await this.resolveAsset(assetInputValue, context)
    const history = await this.inspections.assetHistory(
      context.organizationId,
      context.siteId,
      asset.id,
      { limit: 100 },
      context.tenant,
    )
    return success(history, 'HISTORICAL', [
      assetReference(asset),
      ...history.data.map(inspectionReference),
    ])
  }

  private async activeAlerts(context: AiSecurityContext): Promise<AiToolResult> {
    const alerts = await this.alerts.listAlerts(
      context.organizationId,
      { limit: 50, siteId: context.siteId, status: AlertStatus.ACTIVE },
      context.tenant,
    )
    return success(
      alerts,
      'LIVE',
      alerts.data.flatMap((alert) => [alertReference(alert), assetReference(alert.asset)]),
    )
  }

  private async alertRecord(alertId: string, context: AiSecurityContext): Promise<AiToolResult> {
    const alert = await this.alerts.getAlert(context.organizationId, alertId, context.tenant)
    if (alert.siteId !== context.siteId) throw new NotFoundException({ code: 'ALERT_NOT_FOUND' })
    return success(alert, 'RECENT', [alertReference(alert), assetReference(alert.asset)])
  }

  private async assetAlerts(
    assetInputValue: string,
    context: AiSecurityContext,
  ): Promise<AiToolResult> {
    const asset = await this.resolveAsset(assetInputValue, context)
    const [active, acknowledged] = await Promise.all([
      this.alerts.listAlerts(
        context.organizationId,
        { assetId: asset.id, limit: 50, siteId: context.siteId, status: AlertStatus.ACTIVE },
        context.tenant,
      ),
      this.alerts.listAlerts(
        context.organizationId,
        { assetId: asset.id, limit: 50, siteId: context.siteId, status: AlertStatus.ACKNOWLEDGED },
        context.tenant,
      ),
    ])
    const data = [...active.data, ...acknowledged.data]
    return success({ data }, 'LIVE', [assetReference(asset), ...data.map(alertReference)])
  }

  private async openIncidents(context: AiSecurityContext): Promise<AiToolResult> {
    const statuses = [IncidentStatus.OPEN, IncidentStatus.INVESTIGATING, IncidentStatus.MITIGATED]
    const pages = await Promise.all(
      statuses.map((status) =>
        this.incidents.list(
          context.organizationId,
          { limit: 50, siteId: context.siteId, status },
          context.tenant,
        ),
      ),
    )
    const data = pages.flatMap((page) => page.data)
    return success(
      { data },
      'RECENT',
      data.flatMap((incident) => [
        incidentReference(incident),
        assetReference(incident.primaryAsset),
      ]),
    )
  }

  private async incidentRecord(
    incidentInputValue: string,
    context: AiSecurityContext,
  ): Promise<AiToolResult> {
    const incident = await this.resolveIncident(incidentInputValue, context)
    return success(incident, 'HISTORICAL', [
      incidentReference(incident),
      ...incident.assets.map(({ asset }) => assetReference(asset)),
    ])
  }

  private async incidentTimeline(
    incidentInputValue: string,
    context: AiSecurityContext,
  ): Promise<AiToolResult> {
    const incident = await this.resolveIncident(incidentInputValue, context)
    return success(
      {
        alerts: incident.alerts,
        assets: incident.assets,
        events: incident.events,
        incident: {
          id: incident.id,
          reference: incident.reference,
          resolutionSummary: incident.resolutionSummary,
          rootCauseCategory: incident.rootCauseCategory,
          rootCauseSummary: incident.rootCauseSummary,
          severity: incident.severity,
          status: incident.status,
          title: incident.title,
        },
        workOrders: incident.workOrders,
      },
      'HISTORICAL',
      [incidentReference(incident), ...incident.assets.map(({ asset }) => assetReference(asset))],
    )
  }

  private async energySummary(context: AiSecurityContext): Promise<AiToolResult> {
    const summary = await this.energy.summary(
      context.organizationId,
      context.siteId,
      {},
      context.tenant,
    )
    return success(
      summary,
      summary.quality.status === 'GOOD' ? 'RECENT' : 'PARTIAL',
      summary.topConsumerToday ? [assetReference(summary.topConsumerToday)] : [],
    )
  }

  private async topEnergyConsumers(
    limit: number,
    context: AiSecurityContext,
  ): Promise<AiToolResult> {
    const range = previousHours(24)
    const result = await this.energy.topConsumers(
      context.organizationId,
      context.siteId,
      { ...range, interval: 'hour', limit },
      context.tenant,
    )
    return success(result, 'HISTORICAL', result.data.map(assetReference))
  }

  private async assetEnergy(
    assetInputValue: string,
    context: AiSecurityContext,
  ): Promise<AiToolResult> {
    const asset = await this.resolveAsset(assetInputValue, context)
    const summary = await this.energy.summary(
      context.organizationId,
      context.siteId,
      { assetId: asset.id },
      context.tenant,
    )
    return success(summary, summary.quality.status === 'GOOD' ? 'RECENT' : 'PARTIAL', [
      assetReference(asset),
    ])
  }

  private async zoneEnergy(zoneId: string, context: AiSecurityContext): Promise<AiToolResult> {
    const zone = await this.zones.getById(context.tenant, context.siteId, zoneId)
    const summary = await this.energy.summary(
      context.organizationId,
      context.siteId,
      { zoneId },
      context.tenant,
    )
    return success(summary, summary.quality.status === 'GOOD' ? 'RECENT' : 'PARTIAL', [
      zoneReference(zone),
    ])
  }

  private async energyPeaks(limit: number, context: AiSecurityContext): Promise<AiToolResult> {
    const result = await this.energy.peaks(
      context.organizationId,
      context.siteId,
      { ...previousHours(24), interval: 'hour', limit },
      context.tenant,
    )
    return success(result, 'HISTORICAL', [])
  }

  private async resolveAsset(value: string, context: AiSecurityContext) {
    if (z.string().uuid().safeParse(value).success) {
      const asset = await this.assets.getById(context.organizationId, value, context.tenant)
      if (asset.siteId !== context.siteId) throw new NotFoundException({ code: 'ASSET_NOT_FOUND' })
      return asset
    }
    const page = await this.assets.list(
      context.organizationId,
      context.siteId,
      { archived: 'exclude', limit: 20, search: value },
      context.tenant,
    )
    const exact = page.data.find((asset) => asset.code.toLowerCase() === value.toLowerCase())
    if (!exact) throw new NotFoundException({ code: 'ASSET_NOT_FOUND' })
    return exact
  }

  private async resolveIncident(value: string, context: AiSecurityContext) {
    const incident = z.string().uuid().safeParse(value).success
      ? await this.incidents.get(context.organizationId, value, context.tenant)
      : await this.incidents.getByReference(context.organizationId, value, context.tenant)
    if (incident.siteId !== context.siteId)
      throw new NotFoundException({ code: 'INCIDENT_NOT_FOUND' })
    return incident
  }
}

class ToolTimeoutError extends Error {}

async function withTimeout<T>(
  promise: Promise<T>,
  timeoutMs: number,
  toolName: string,
): Promise<T> {
  let timeout: ReturnType<typeof setTimeout> | undefined
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_resolve, reject) => {
        timeout = setTimeout(
          () => reject(new ToolTimeoutError(`${toolName} exceeded ${timeoutMs} ms.`)),
          timeoutMs,
        )
      }),
    ])
  } finally {
    if (timeout) clearTimeout(timeout)
  }
}

function success(data: unknown, dataStatus: AiDataStatus, references: AiReference[]): AiToolResult {
  return { data: safeJson(data), dataStatus, ok: true, references: uniqueReferences(references) }
}

function failure(code: string, message: string, dataStatus: AiDataStatus): AiToolResult {
  return { dataStatus, error: { code, message }, ok: false, references: [] }
}

function safeJson(value: unknown): unknown {
  return JSON.parse(JSON.stringify(value)) as unknown
}

function uniqueReferences(references: AiReference[]): AiReference[] {
  return [
    ...new Map(
      references.map((reference) => [`${reference.type}:${reference.id}`, reference]),
    ).values(),
  ].slice(0, 30)
}

function siteReference(site: { id: string; name: string }): AiReference {
  return { id: site.id, label: site.name, type: 'SITE' }
}

function zoneReference(zone: { id: string; name: string }): AiReference {
  return { id: zone.id, label: zone.name, type: 'ZONE' }
}

function assetReference(asset: {
  assetCode?: string
  assetId?: string
  code?: string
  id?: string
  name?: string
  assetName?: string
}): AiReference {
  const id = asset.id ?? asset.assetId
  if (!id) throw new Error('Asset reference requires an ID.')
  return {
    id,
    label: asset.code ?? asset.assetCode ?? asset.name ?? asset.assetName ?? 'Asset',
    type: 'ASSET',
  }
}

function sensorReference(sensor: { sensorCode: string; sensorId: string }): AiReference {
  return { id: sensor.sensorId, label: sensor.sensorCode, type: 'SENSOR' }
}

function workOrderReference(workOrder: { id: string; number: string }): AiReference {
  return { id: workOrder.id, label: workOrder.number, type: 'WORK_ORDER' }
}

function inspectionReference(inspection: {
  id: string
  inspectionType?: { name?: string } | null
}): AiReference {
  return {
    id: inspection.id,
    label: inspection.inspectionType?.name ?? 'Inspection',
    type: 'INSPECTION',
  }
}

function alertReference(alert: { id: string; title: string }): AiReference {
  return { id: alert.id, label: alert.title, type: 'ALERT' }
}

function incidentReference(incident: { id: string; reference: string }): AiReference {
  return { id: incident.id, label: incident.reference, type: 'INCIDENT' }
}

function referencesForMaintenance(
  items: readonly { asset?: { code: string; id: string } | null; id: string; number?: string }[],
  asset: { code: string; id: string } | null,
): AiReference[] {
  return uniqueReferences([
    ...(asset ? [assetReference(asset)] : []),
    ...items.flatMap((item) => [
      ...(item.number ? [workOrderReference({ id: item.id, number: item.number })] : []),
      ...(item.asset ? [assetReference(item.asset)] : []),
    ]),
  ])
}

function referencesForInspections(
  items: readonly {
    asset?: { code: string; id: string } | null
    id: string
    inspectionType?: { name?: string } | null
  }[],
  asset: { code: string; id: string } | null,
): AiReference[] {
  return uniqueReferences([
    ...(asset ? [assetReference(asset)] : []),
    ...items.flatMap((item) => [
      inspectionReference(item),
      ...(item.asset ? [assetReference(item.asset)] : []),
    ]),
  ])
}

function previousHours(hours: number) {
  const dateTo = new Date()
  return { dateFrom: new Date(dateTo.getTime() - hours * 3_600_000), dateTo }
}

function statusForSnapshot(
  snapshot: {
    readings: readonly { health: string; quality: string; sourceTimestamp: string }[]
  } | null,
): AiDataStatus {
  if (!snapshot || snapshot.readings.length === 0) return 'UNAVAILABLE'
  if (
    snapshot.readings.some((reading) => reading.health !== 'HEALTHY' || reading.quality !== 'GOOD')
  )
    return 'PARTIAL'
  return 'LIVE'
}

function fulfilled<T>(result: PromiseSettledResult<T> | undefined): T | null {
  return result?.status === 'fulfilled' ? result.value : null
}
