import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common'
import { IncidentEventType, IncidentSeverity, IncidentStatus, Prisma } from '@prisma/client'

import { AssetsService } from '../../assets/application/assets.service'
import { Permission } from '../../authorization/permission'
import { permissionsForRoles } from '../../authorization/role-permissions'
import { MaintenanceService } from '../../maintenance/application/maintenance.service'
import { AuthorizationService } from '../../organizations/application/authorization.service'
import { SitesService } from '../../sites/application/sites.service'
import { TelemetryService } from '../../telemetry/application/telemetry.service'
import { IncidentsRepository, type IncidentRecord } from '../database/incidents.repository'
import { canTransitionIncident } from '../domain/incident-lifecycle'
import { reconstructReplayState } from '../domain/incident-replay'

import type { AuthPrincipal, RequestMetadata } from '../../auth/auth.types'
import type { TenantContext } from '../../authorization/tenant-context'
import type {
  AcknowledgeIncidentInput,
  AddIncidentNoteInput,
  AssignIncidentInput,
  AttachIncidentAlertInput,
  AttachIncidentAssetInput,
  CreateIncidentInput,
  CreateIncidentWorkOrderInput,
  IdentifyRootCauseInput,
  MitigateIncidentInput,
  ResolveIncidentInput,
  StartMitigationInput,
  TransitionIncidentInput,
} from '../dto/incident-input'
import type {
  IncidentCorrelationQuery,
  IncidentListQuery,
  IncidentReplayQuery,
} from '../dto/incident-query'
import type { IncidentEventMetadata } from '@industria/types'

interface MutationActor {
  metadata: RequestMetadata
  principal: AuthPrincipal
}

const OPEN_STATUSES: readonly IncidentStatus[] = [
  IncidentStatus.OPEN,
  IncidentStatus.INVESTIGATING,
  IncidentStatus.MITIGATED,
]

@Injectable()
export class IncidentsService {
  constructor(
    @Inject(AssetsService) private readonly assets: AssetsService,
    @Inject(AuthorizationService) private readonly authorization: AuthorizationService,
    @Inject(IncidentsRepository) private readonly incidents: IncidentsRepository,
    @Inject(MaintenanceService) private readonly maintenance: MaintenanceService,
    @Inject(SitesService) private readonly sites: SitesService,
    @Inject(TelemetryService) private readonly telemetry: TelemetryService,
  ) {}

  list(organizationId: string, query: IncidentListQuery, context: TenantContext) {
    this.assertOrganization(organizationId, context)
    if (query.siteId) this.assertSite(query.siteId, context)
    return this.incidents.list(organizationId, query, context)
  }

  async get(organizationId: string, incidentId: string, context: TenantContext) {
    return this.getRecord(organizationId, incidentId, context)
  }

  async getByReference(organizationId: string, reference: string, context: TenantContext) {
    this.assertOrganization(organizationId, context)
    const incident = await this.incidents.findByReference(
      organizationId,
      reference,
      context.allSites ? undefined : context.allowedSiteIds,
    )
    if (!incident) this.throwIncidentNotFound()
    return incident
  }

  async create(
    organizationId: string,
    input: CreateIncidentInput,
    context: TenantContext,
    actor: MutationActor,
  ) {
    await this.assertSiteScope(organizationId, input.siteId, context)
    const primaryAsset = await this.assertAsset(
      organizationId,
      input.siteId,
      input.primaryAssetId,
      context,
    )
    if (input.assignedToUserId) {
      await this.assertAssignableUser(organizationId, input.siteId, input.assignedToUserId)
    }
    const alertIds = [...new Set(input.alertIds)]
    const alerts = await Promise.all(
      alertIds.map(async (alertId) => {
        const alert = await this.incidents.findAlert(
          organizationId,
          alertId,
          context.allSites ? undefined : context.allowedSiteIds,
        )
        if (!alert || alert.siteId !== input.siteId) this.throwAlertNotFound()
        return alert
      }),
    )
    const assetIds = [
      ...new Set([primaryAsset.id, ...input.assetIds, ...alerts.map(({ assetId }) => assetId)]),
    ]
    await Promise.all(
      assetIds.map((assetId) => this.assertAsset(organizationId, input.siteId, assetId, context)),
    )
    try {
      return await this.incidents.create(organizationId, input, assetIds, alerts, actor)
    } catch (error: unknown) {
      this.mapWriteError(error)
    }
  }

  async acknowledge(
    organizationId: string,
    incidentId: string,
    input: AcknowledgeIncidentInput,
    context: TenantContext,
    actor: MutationActor,
  ) {
    const incident = await this.getActiveRecord(organizationId, incidentId, context)
    if (incident.acknowledgedAt) {
      throw new ConflictException({
        code: 'INCIDENT_ALREADY_ACKNOWLEDGED',
        message: 'The incident is already acknowledged.',
      })
    }
    return this.requireUpdated(
      await this.incidents.acknowledge(incident, input.expectedVersion, new Date(), actor),
    )
  }

  async assign(
    organizationId: string,
    incidentId: string,
    input: AssignIncidentInput,
    context: TenantContext,
    actor: MutationActor,
  ) {
    const incident = await this.getActiveRecord(organizationId, incidentId, context)
    await this.assertAssignableUser(organizationId, incident.siteId, input.assignedToUserId)
    return this.requireUpdated(
      await this.incidents.assign(
        incident,
        input.expectedVersion,
        input.assignedToUserId,
        new Date(),
        actor,
      ),
    )
  }

  async investigate(
    organizationId: string,
    incidentId: string,
    input: TransitionIncidentInput,
    context: TenantContext,
    actor: MutationActor,
  ) {
    const incident = await this.getActiveRecord(organizationId, incidentId, context)
    this.assertTransition(incident.status, IncidentStatus.INVESTIGATING)
    return this.requireUpdated(
      await this.incidents.transition(
        incident,
        input.expectedVersion,
        IncidentStatus.INVESTIGATING,
        new Date(),
        actor,
        { auditAction: 'incident.investigating' },
      ),
    )
  }

  async attachAsset(
    organizationId: string,
    incidentId: string,
    input: AttachIncidentAssetInput,
    context: TenantContext,
    actor: MutationActor,
  ) {
    const incident = await this.getActiveRecord(organizationId, incidentId, context)
    await this.assertAsset(organizationId, incident.siteId, input.assetId, context)
    if (incident.assets.some(({ asset }) => asset.id === input.assetId)) {
      throw new ConflictException({
        code: 'INCIDENT_ASSET_ALREADY_ATTACHED',
        message: 'The asset is already attached to this incident.',
      })
    }
    try {
      return await this.incidents.attachAsset(
        incident,
        input.assetId,
        input.expectedVersion,
        new Date(),
        actor,
      )
    } catch (error: unknown) {
      this.mapWriteError(error)
    }
  }

  async attachAlert(
    organizationId: string,
    incidentId: string,
    input: AttachIncidentAlertInput,
    context: TenantContext,
    actor: MutationActor,
  ) {
    const incident = await this.getActiveRecord(organizationId, incidentId, context)
    const alert = await this.incidents.findAlert(
      organizationId,
      input.alertId,
      context.allSites ? undefined : context.allowedSiteIds,
    )
    if (!alert || alert.siteId !== incident.siteId) this.throwAlertNotFound()
    if (incident.alerts.some(({ alert: current }) => current.id === alert.id)) {
      throw new ConflictException({
        code: 'INCIDENT_ALERT_ALREADY_ATTACHED',
        message: 'The alert is already attached to this incident.',
      })
    }
    try {
      return await this.incidents.attachAlert(
        incident,
        alert,
        input.expectedVersion,
        new Date(),
        actor,
      )
    } catch (error: unknown) {
      this.mapWriteError(error)
    }
  }

  async addNote(
    organizationId: string,
    incidentId: string,
    input: AddIncidentNoteInput,
    context: TenantContext,
    actor: MutationActor,
  ) {
    const incident = await this.getActiveRecord(organizationId, incidentId, context)
    return this.requireUpdated(
      await this.incidents.update(
        incident,
        input.expectedVersion,
        {},
        [
          {
            effectiveAt: input.effectiveAt ? new Date(input.effectiveAt) : new Date(),
            message: input.note,
            metadata: { kind: 'comment' },
            type: IncidentEventType.COMMENT_ADDED,
          },
        ],
        'incident.note_added',
        actor,
      ),
    )
  }

  async startMitigation(
    organizationId: string,
    incidentId: string,
    input: StartMitigationInput,
    context: TenantContext,
    actor: MutationActor,
  ) {
    const incident = await this.getActiveRecord(organizationId, incidentId, context)
    if (incident.status !== IncidentStatus.INVESTIGATING || incident.mitigationStartedAt) {
      this.throwTransitionInvalid('Mitigation can start once while the incident is investigating.')
    }
    const now = new Date()
    return this.requireUpdated(
      await this.incidents.update(
        incident,
        input.expectedVersion,
        { mitigationStartedAt: now },
        [
          {
            effectiveAt: now,
            message: input.note,
            metadata: { kind: 'mitigation' },
            type: IncidentEventType.MITIGATION_STARTED,
          },
        ],
        'incident.mitigation_started',
        actor,
      ),
    )
  }

  async mitigate(
    organizationId: string,
    incidentId: string,
    input: MitigateIncidentInput,
    context: TenantContext,
    actor: MutationActor,
  ) {
    const incident = await this.getActiveRecord(organizationId, incidentId, context)
    this.assertTransition(incident.status, IncidentStatus.MITIGATED)
    const now = new Date()
    return this.requireUpdated(
      await this.incidents.transition(
        incident,
        input.expectedVersion,
        IncidentStatus.MITIGATED,
        now,
        actor,
        {
          auditAction: 'incident.mitigated',
          data: {
            mitigatedAt: now,
            ...(incident.mitigationStartedAt ? {} : { mitigationStartedAt: now }),
          },
          events: [
            ...(incident.mitigationStartedAt
              ? []
              : [
                  {
                    effectiveAt: now,
                    message: 'Mitigation started and completed in one recorded response action.',
                    metadata: { kind: 'mitigation' } as IncidentEventMetadata,
                    type: IncidentEventType.MITIGATION_STARTED,
                  },
                ]),
            {
              effectiveAt: now,
              message: input.summary,
              metadata: { kind: 'mitigation' },
              type: IncidentEventType.MITIGATION_COMPLETED,
            },
          ],
          realtimeType: 'incident.mitigated',
        },
      ),
    )
  }

  async identifyRootCause(
    organizationId: string,
    incidentId: string,
    input: IdentifyRootCauseInput,
    context: TenantContext,
    actor: MutationActor,
  ) {
    const incident = await this.getActiveRecord(organizationId, incidentId, context)
    if (incident.status === IncidentStatus.OPEN) {
      this.throwTransitionInvalid('Root cause can be recorded after investigation begins.')
    }
    return this.requireUpdated(
      await this.incidents.update(
        incident,
        input.expectedVersion,
        { rootCauseCategory: input.category, rootCauseSummary: input.summary },
        [
          {
            effectiveAt: new Date(),
            message: input.summary,
            metadata: { category: input.category, kind: 'root-cause' },
            type: IncidentEventType.ROOT_CAUSE_IDENTIFIED,
          },
        ],
        'incident.root_cause_identified',
        actor,
      ),
    )
  }

  async resolve(
    organizationId: string,
    incidentId: string,
    input: ResolveIncidentInput,
    context: TenantContext,
    actor: MutationActor,
  ) {
    const incident = await this.getActiveRecord(organizationId, incidentId, context)
    this.assertTransition(incident.status, IncidentStatus.RESOLVED)
    const now = new Date()
    return this.requireUpdated(
      await this.incidents.transition(
        incident,
        input.expectedVersion,
        IncidentStatus.RESOLVED,
        now,
        actor,
        {
          auditAction: 'incident.resolved',
          data: { resolutionSummary: input.resolutionSummary, resolvedAt: now },
          events: [
            {
              effectiveAt: now,
              message: input.resolutionSummary,
              metadata: { kind: 'resolution' },
              type: IncidentEventType.INCIDENT_RESOLVED,
            },
          ],
          realtimeType: 'incident.resolved',
        },
      ),
    )
  }

  async createWorkOrder(
    organizationId: string,
    incidentId: string,
    input: CreateIncidentWorkOrderInput,
    context: TenantContext,
    actor: MutationActor,
  ) {
    const incident = await this.getActiveRecord(organizationId, incidentId, context)
    if (incident.version !== input.expectedVersion) this.throwVersionConflict()
    const assetId = input.assetId ?? incident.primaryAssetId
    if (!incident.assets.some(({ asset }) => asset.id === assetId)) {
      throw new BadRequestException({
        code: 'INCIDENT_WORK_ORDER_ASSET_INVALID',
        message: 'A work order can target only an asset attached to the incident.',
      })
    }
    const workOrder = await this.maintenance.createManualWorkOrder(
      organizationId,
      incident.siteId,
      {
        assetId,
        assignedMembershipId: input.assignedMembershipId,
        checklist: input.checklist,
        description: input.description ?? `Corrective work originating from ${incident.reference}.`,
        dueAt: input.dueAt,
        priority: input.priority,
        scheduledAt: input.scheduledAt,
        title: input.title,
      },
      context,
      actor,
    )
    const updated = await this.incidents.linkWorkOrder(incident, workOrder, new Date(), actor)
    if (!updated) this.throwIncidentNotFound()
    return { incident: updated, workOrder }
  }

  async correlation(
    organizationId: string,
    query: IncidentCorrelationQuery,
    context: TenantContext,
  ) {
    this.assertOrganization(organizationId, context)
    const alert = await this.incidents.findAlert(
      organizationId,
      query.alertId,
      context.allSites ? undefined : context.allowedSiteIds,
    )
    if (!alert) this.throwAlertNotFound()
    const candidates = await this.incidents.findCorrelationCandidates(
      organizationId,
      alert.siteId,
      alert.assetId,
      new Date(alert.triggeredAt.getTime() - 4 * 60 * 60 * 1_000),
      new Date(alert.triggeredAt.getTime() + 4 * 60 * 60 * 1_000),
    )
    const severity = alertSeverityToIncident(alert.severity)
    const ranked = candidates
      .map((incident) => ({
        incident,
        reasons: [
          'Same affected asset',
          'Same Site',
          'Within a four-hour correlation window',
          ...(incident.severity === severity ? ['Same suggested severity'] : []),
        ],
        score: 90 + (incident.severity === severity ? 10 : 0),
      }))
      .sort((left, right) => right.score - left.score)
    return {
      alertId: alert.id,
      possibleExistingIncident: ranked[0] ?? null,
      suggestion: {
        description: `${alert.message}\nTrigger: ${alert.triggerMetric} = ${alert.triggerValue} ${alert.triggerUnit}.`,
        detectedAt: alert.triggeredAt.toISOString(),
        primaryAssetId: alert.assetId,
        severity,
        siteId: alert.siteId,
        title: `${alert.asset.code}: ${alert.title}`,
      },
    }
  }

  async health(organizationId: string, siteId: string, context: TenantContext) {
    await this.assertSiteScope(organizationId, siteId, context)
    return this.incidents.health(organizationId, siteId)
  }

  async assignees(organizationId: string, siteId: string, context: TenantContext) {
    await this.assertSiteScope(organizationId, siteId, context)
    const memberships = await this.authorization.listActiveMembershipsForSite(
      organizationId,
      siteId,
    )
    return memberships.filter(({ roles }) => {
      const permissions = permissionsForRoles(roles.map(({ role }) => role))
      return (
        permissions.includes(Permission.INCIDENT_RESPOND) ||
        permissions.includes(Permission.INCIDENT_MANAGE)
      )
    })
  }

  async replay(
    organizationId: string,
    incidentId: string,
    query: IncidentReplayQuery,
    context: TenantContext,
  ) {
    const incident = await this.getRecord(organizationId, incidentId, context)
    const defaultFrom = new Date(incident.startedAt.getTime() - 15 * 60 * 1_000)
    const defaultTo = new Date(
      (incident.resolvedAt?.getTime() ?? Date.now()) + (incident.resolvedAt ? 5 * 60 * 1_000 : 0),
    )
    const from = query.from ?? defaultFrom
    const to = query.to ?? defaultTo
    if (to <= from || to.getTime() - from.getTime() > 7 * 86_400_000) {
      throw new BadRequestException({
        code: 'INCIDENT_REPLAY_WINDOW_INVALID',
        message: 'Replay requires an ordered window no longer than seven days.',
      })
    }
    const assetIds = incident.assets.map(({ asset }) => asset.id)
    const series = await this.telemetry.getIncidentReplayWindow({
      assetIds,
      from,
      maxPointsPerSeries: query.maxPointsPerSeries,
      organizationId,
      siteId: incident.siteId,
      to,
    })
    const assets = incident.assets.map(({ asset }) => ({
      ...asset,
      operationalStatus: asset.operationalStatus,
    }))
    const alerts = incident.alerts.map(({ alert }) => ({
      assetId: alert.assetId,
      id: alert.id,
      resolvedAt: alert.resolvedAt?.toISOString() ?? null,
      severity: alert.severity,
      status: alert.status,
      title: alert.title,
      triggeredAt: alert.triggeredAt.toISOString(),
    }))
    const events = incident.events.map((event) => ({
      ...event,
      effectiveAt: event.effectiveAt.toISOString(),
      recordedAt: event.recordedAt.toISOString(),
    }))
    const markers = [
      ...events.map((event) => ({
        assetId: markerAssetId(event.metadata) ?? incident.primaryAssetId,
        at: event.effectiveAt,
        id: event.id,
        label: event.message,
        type: markerType(event.type),
      })),
      ...series.flatMap((telemetrySeries) =>
        telemetrySeries.measurement === 'machine_state'
          ? telemetrySeries.points.map((point, index) => ({
              assetId: telemetrySeries.assetId,
              at: point.at,
              id: `state:${telemetrySeries.sensorId}:${index}`,
              label: `Asset state changed to ${String(point.value).toUpperCase()}.`,
              type: 'ASSET_STATUS',
            }))
          : [],
      ),
    ].sort((left, right) => left.at.localeCompare(right.at))
    const source = { alerts, assets, events, series }
    return {
      contractVersion: 1,
      generatedAt: new Date().toISOString(),
      incident: {
        id: incident.id,
        primaryAssetId: incident.primaryAssetId,
        reference: incident.reference,
        resolvedAt: incident.resolvedAt?.toISOString() ?? null,
        severity: incident.severity,
        startedAt: incident.startedAt.toISOString(),
        status: incident.status,
        title: incident.title,
      },
      initialState: reconstructReplayState(source, from.toISOString()),
      markers,
      source,
      window: {
        downsampled: series.some(({ downsampled }) => downsampled),
        from: from.toISOString(),
        maxPointsPerSeries: query.maxPointsPerSeries,
        postIncidentMinutes: 5,
        preIncidentMinutes: 15,
        to: to.toISOString(),
      },
    }
  }

  private async getRecord(
    organizationId: string,
    incidentId: string,
    context: TenantContext,
  ): Promise<IncidentRecord> {
    this.assertOrganization(organizationId, context)
    const incident = await this.incidents.find(
      organizationId,
      incidentId,
      context.allSites ? undefined : context.allowedSiteIds,
    )
    if (!incident) this.throwIncidentNotFound()
    return incident
  }

  private async getActiveRecord(
    organizationId: string,
    incidentId: string,
    context: TenantContext,
  ): Promise<IncidentRecord> {
    const incident = await this.getRecord(organizationId, incidentId, context)
    if (!OPEN_STATUSES.includes(incident.status)) {
      this.throwTransitionInvalid('Resolved incidents are terminal and cannot be reopened.')
    }
    return incident
  }

  private async assertSiteScope(organizationId: string, siteId: string, context: TenantContext) {
    this.assertOrganization(organizationId, context)
    this.assertSite(siteId, context)
    return this.sites.getById(context, siteId)
  }

  private assertOrganization(organizationId: string, context: TenantContext): void {
    if (organizationId !== context.organizationId) {
      throw new NotFoundException({
        code: 'ORGANIZATION_NOT_FOUND',
        message: 'Organization was not found.',
      })
    }
  }

  private assertSite(siteId: string, context: TenantContext): void {
    if (!context.allSites && !context.allowedSiteIds.includes(siteId)) {
      throw new NotFoundException({ code: 'SITE_NOT_FOUND', message: 'Site was not found.' })
    }
  }

  private async assertAsset(
    organizationId: string,
    siteId: string,
    assetId: string,
    context: TenantContext,
  ) {
    const asset = await this.assets.getById(organizationId, assetId, context)
    if (asset.siteId !== siteId || asset.archivedAt) {
      throw new NotFoundException({ code: 'ASSET_NOT_FOUND', message: 'Asset was not found.' })
    }
    return asset
  }

  private async assertAssignableUser(
    organizationId: string,
    siteId: string,
    userId: string,
  ): Promise<void> {
    const memberships = await this.authorization.listActiveMembershipsForSite(
      organizationId,
      siteId,
    )
    const membership = memberships.find(({ user }) => user.id === userId)
    const permissions = membership
      ? permissionsForRoles(membership.roles.map(({ role }) => role))
      : []
    if (
      !membership ||
      (!permissions.includes(Permission.INCIDENT_RESPOND) &&
        !permissions.includes(Permission.INCIDENT_MANAGE))
    ) {
      throw new BadRequestException({
        code: 'INCIDENT_ASSIGNEE_INVALID',
        message: 'The assignee must be an active Site member permitted to respond to incidents.',
      })
    }
  }

  private assertTransition(from: IncidentStatus, to: IncidentStatus): void {
    if (!canTransitionIncident(from, to)) {
      this.throwTransitionInvalid(`Incident cannot transition from ${from} to ${to}.`)
    }
  }

  private requireUpdated(incident: IncidentRecord | null): IncidentRecord {
    if (!incident) this.throwVersionConflict()
    return incident
  }

  private mapWriteError(error: unknown): never {
    if (
      error instanceof BadRequestException ||
      error instanceof ConflictException ||
      error instanceof ForbiddenException ||
      error instanceof NotFoundException
    ) {
      throw error
    }
    if (error instanceof Error && error.message === 'INCIDENT_VERSION_CONFLICT') {
      this.throwVersionConflict()
    }
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      throw new ConflictException({
        code: 'INCIDENT_LINK_CONFLICT',
        message: 'The selected record is already attached to the incident.',
      })
    }
    throw error
  }

  private throwAlertNotFound(): never {
    throw new NotFoundException({ code: 'ALERT_NOT_FOUND', message: 'Alert was not found.' })
  }

  private throwIncidentNotFound(): never {
    throw new NotFoundException({ code: 'INCIDENT_NOT_FOUND', message: 'Incident was not found.' })
  }

  private throwTransitionInvalid(message: string): never {
    throw new ConflictException({ code: 'INCIDENT_TRANSITION_INVALID', message })
  }

  private throwVersionConflict(): never {
    throw new ConflictException({
      code: 'INCIDENT_VERSION_CONFLICT',
      message: 'The incident changed after it was loaded. Reload and retry.',
    })
  }
}

function alertSeverityToIncident(severity: string): IncidentSeverity {
  if (severity === 'CRITICAL') return IncidentSeverity.CRITICAL
  if (severity === 'HIGH') return IncidentSeverity.HIGH
  if (severity === 'WARNING') return IncidentSeverity.MEDIUM
  return IncidentSeverity.LOW
}

function markerAssetId(metadata: unknown): string | null {
  if (typeof metadata !== 'object' || metadata === null || !('assetId' in metadata)) return null
  return typeof metadata.assetId === 'string' ? metadata.assetId : null
}

function markerType(type: IncidentEventType): string {
  const mapping: Partial<Record<IncidentEventType, string>> = {
    ALERT_TRIGGERED: 'ALERT',
    ASSET_STATUS_CHANGED: 'ASSET_STATUS',
    INCIDENT_ACKNOWLEDGED: 'ACKNOWLEDGEMENT',
    INCIDENT_CREATED: 'INCIDENT',
    INCIDENT_RESOLVED: 'RESOLUTION',
    MITIGATION_COMPLETED: 'MITIGATION',
    MITIGATION_STARTED: 'MITIGATION',
    WORK_ORDER_CREATED: 'WORK_ORDER',
  }
  return mapping[type] ?? 'EVENT'
}
