import { alertConditionGroupSchema } from '@industria/validation'
import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common'
import { AlertScopeType, AlertStatus } from '@prisma/client'

import { AssetsService } from '../../assets/application/assets.service'
import { SitesService } from '../../sites/application/sites.service'
import { TelemetryEventBus } from '../../telemetry/application/telemetry-event-bus'
import { TelemetryService } from '../../telemetry/application/telemetry.service'
import { ZonesService } from '../../zones/application/zones.service'
import {
  AlertsRepository,
  type AlertRecord,
  type AlertRuleCandidate,
} from '../database/alerts.repository'
import { collectConditionMetrics, evaluateConditionGroup } from '../domain/rule-condition-evaluator'
import { decideRuleEvaluation } from '../domain/rule-evaluation-state'
import { createAlertRuleSchema } from '../dto/alert-input'

import { RuleStateStore } from './rule-state.store'

import type { AuthPrincipal, RequestMetadata } from '../../auth/auth.types'
import type { TenantContext } from '../../authorization/tenant-context'
import type { CommittedTelemetryEvent } from '../../telemetry/application/telemetry-event-bus'
import type {
  AcknowledgeAlertInput,
  CreateAlertRuleInput,
  ResolveAlertInput,
  UpdateAlertRuleInput,
} from '../dto/alert-input'
import type { AlertListQuery, AlertRuleListQuery } from '../dto/alert-query'
import type { AlertConditionGroup, TelemetryMeasurement } from '@industria/types'

interface MutationActor {
  metadata: RequestMetadata
  principal: AuthPrincipal
}

@Injectable()
export class AlertsService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(AlertsService.name)
  private removeTelemetryListener: (() => void) | undefined

  constructor(
    @Inject(AlertsRepository) private readonly alerts: AlertsRepository,
    @Inject(AssetsService) private readonly assets: AssetsService,
    @Inject(RuleStateStore) private readonly states: RuleStateStore,
    @Inject(SitesService) private readonly sites: SitesService,
    @Inject(TelemetryService) private readonly telemetry: TelemetryService,
    @Inject(TelemetryEventBus) private readonly telemetryEvents: TelemetryEventBus,
    @Inject(ZonesService) private readonly zones: ZonesService,
  ) {}

  onModuleInit(): void {
    this.removeTelemetryListener = this.telemetryEvents.listen((event) => this.evaluate(event))
  }

  onModuleDestroy(): void {
    this.removeTelemetryListener?.()
  }

  listRules(organizationId: string, query: AlertRuleListQuery, context: TenantContext) {
    this.assertOrganization(organizationId, context)
    if (query.siteId) this.assertSite(query.siteId, context)
    return this.alerts.listRules(organizationId, query, context)
  }

  async getRule(organizationId: string, ruleId: string, context: TenantContext) {
    this.assertOrganization(organizationId, context)
    const rule = await this.alerts.findRule(
      organizationId,
      ruleId,
      context.allSites ? undefined : context.allowedSiteIds,
    )
    if (!rule) this.throwRuleNotFound()
    return rule
  }

  async createRule(
    organizationId: string,
    input: CreateAlertRuleInput,
    context: TenantContext,
    actor: MutationActor,
  ) {
    await this.validateScope(organizationId, input, context)
    const metrics = collectConditionMetrics(input.conditions)
    return this.alerts.createRule(organizationId, input, metrics, actor)
  }

  async updateRule(
    organizationId: string,
    ruleId: string,
    input: UpdateAlertRuleInput,
    context: TenantContext,
    actor: MutationActor,
  ) {
    const current = await this.getRule(organizationId, ruleId, context)
    const conditions = input.conditions ?? this.parseConditions(current.conditions)
    const merged = createAlertRuleSchema.parse({
      assetId: input.assetId !== undefined ? input.assetId : current.assetId,
      assetTypeId: input.assetTypeId !== undefined ? input.assetTypeId : current.assetTypeId,
      autoResolve: input.autoResolve ?? current.autoResolve,
      conditions,
      cooldownSeconds: input.cooldownSeconds ?? current.cooldownSeconds,
      description: input.description !== undefined ? input.description : current.description,
      durationSeconds: input.durationSeconds ?? current.durationSeconds,
      enabled: input.enabled ?? current.enabled,
      name: input.name ?? current.name,
      recoveryDurationSeconds: input.recoveryDurationSeconds ?? current.recoveryDurationSeconds,
      scopeType: input.scopeType ?? current.scopeType,
      severity: input.severity ?? current.severity,
      siteId: input.siteId ?? current.siteId,
      zoneId: input.zoneId !== undefined ? input.zoneId : current.zoneId,
    })
    await this.validateScope(organizationId, merged, context)
    const updated = await this.alerts.updateRule(
      organizationId,
      ruleId,
      input.expectedVersion,
      merged,
      collectConditionMetrics(merged.conditions),
      actor,
    )
    if (!updated) this.throwVersionConflict()
    await this.states.clearRule(ruleId)
    return updated
  }

  async setRuleEnabled(
    organizationId: string,
    ruleId: string,
    enabled: boolean,
    context: TenantContext,
    actor: MutationActor,
  ) {
    await this.getRule(organizationId, ruleId, context)
    const updated = await this.alerts.setRuleEnabled(organizationId, ruleId, enabled, actor)
    if (!updated) this.throwRuleNotFound()
    if (!enabled) await this.states.clearRule(ruleId)
    return updated
  }

  async archiveRule(
    organizationId: string,
    ruleId: string,
    context: TenantContext,
    actor: MutationActor,
  ) {
    await this.getRule(organizationId, ruleId, context)
    const archived = await this.alerts.archiveRule(organizationId, ruleId, actor)
    if (!archived) this.throwRuleNotFound()
    await this.states.clearRule(ruleId)
    return archived
  }

  listAlerts(organizationId: string, query: AlertListQuery, context: TenantContext) {
    this.assertOrganization(organizationId, context)
    if (query.siteId) this.assertSite(query.siteId, context)
    return this.alerts.listAlerts(organizationId, query, context)
  }

  async getAlert(organizationId: string, alertId: string, context: TenantContext) {
    this.assertOrganization(organizationId, context)
    const alert = await this.alerts.findAlert(
      organizationId,
      alertId,
      context.allSites ? undefined : context.allowedSiteIds,
    )
    if (!alert) this.throwAlertNotFound()
    const latest = await this.telemetry.getRuleEvaluationSnapshot(
      alert.organizationId,
      alert.siteId,
      alert.assetId,
    )
    return {
      ...alert,
      recentTelemetry: latest.map((reading) => ({
        ...reading,
        sourceTimestamp: reading.sourceTimestamp.toISOString(),
      })),
    }
  }

  async acknowledge(
    organizationId: string,
    alertId: string,
    input: AcknowledgeAlertInput,
    context: TenantContext,
    actor: MutationActor,
  ) {
    const alert = await this.getAlertRecord(organizationId, alertId, context)
    if (alert.status !== AlertStatus.ACTIVE) {
      throw new ConflictException({
        code: 'ALERT_ACKNOWLEDGEMENT_INVALID',
        message: 'Only an active alert can be acknowledged.',
      })
    }
    const acknowledged = await this.alerts.acknowledge(alert, input.expectedVersion, actor)
    if (!acknowledged) this.throwVersionConflict()
    return acknowledged
  }

  async resolve(
    organizationId: string,
    alertId: string,
    input: ResolveAlertInput,
    context: TenantContext,
    actor: MutationActor,
  ) {
    const alert = await this.getAlertRecord(organizationId, alertId, context)
    if (alert.status === AlertStatus.RESOLVED) {
      throw new ConflictException({
        code: 'ALERT_RESOLUTION_INVALID',
        message: 'A resolved alert cannot transition again.',
      })
    }
    const resolved = await this.alerts.manualResolve(
      alert,
      input.expectedVersion,
      input.resolutionNote,
      actor,
    )
    if (!resolved) this.throwVersionConflict()
    await this.states.clear(alert.ruleId, alert.assetId)
    return resolved
  }

  health(organizationId: string, siteId: string, context: TenantContext) {
    this.assertOrganization(organizationId, context)
    this.assertSite(siteId, context)
    return this.alerts.health(organizationId, siteId)
  }

  twinSummary(organizationId: string, siteId: string, context: TenantContext) {
    this.assertOrganization(organizationId, context)
    this.assertSite(siteId, context)
    return this.alerts.twinSummary(organizationId, siteId)
  }

  private async evaluate(event: CommittedTelemetryEvent): Promise<void> {
    try {
      const asset = await this.assets.getEvaluationScope(
        event.organizationId,
        event.siteId,
        event.latest.assetId,
      )
      const rules = await this.alerts.findCandidates({
        assetId: asset.id,
        assetTypeId: asset.assetTypeId,
        metric: event.latest.measurement,
        organizationId: event.organizationId,
        siteId: event.siteId,
        zoneId: asset.zoneId,
      })
      if (rules.length === 0) return
      const snapshot = await this.telemetry.getRuleEvaluationSnapshot(
        event.organizationId,
        event.siteId,
        asset.id,
      )
      const readings = new Map(
        snapshot.map((reading) => [
          reading.measurement as TelemetryMeasurement,
          { quality: reading.quality, unit: reading.unit, value: reading.value },
        ]),
      )
      for (const rule of rules) {
        try {
          await this.evaluateRule(rule, asset, readings, event)
        } catch (error: unknown) {
          this.logger.error(
            `Alert rule ${rule.id} evaluation failed safely: ${error instanceof Error ? error.message : 'unknown error'}`,
          )
        }
      }
    } catch (error: unknown) {
      this.logger.error(
        `Alert candidate lookup failed safely: ${error instanceof Error ? error.message : 'unknown error'}`,
      )
    }
  }

  private async evaluateRule(
    rule: AlertRuleCandidate,
    asset: { id: string; name: string },
    readings: ReadonlyMap<
      TelemetryMeasurement,
      { quality: string; unit: string; value: number | string | null }
    >,
    event: CommittedTelemetryEvent,
  ): Promise<void> {
    const conditions = this.parseConditions(rule.conditions)
    const matches = evaluateConditionGroup(conditions, readings)
    const now = new Date(event.latest.sourceTimestamp)
    const active = await this.alerts.findUnresolved(rule.id, asset.id)
    const state = await this.states.get(rule.id, asset.id)
    const ttl = rule.durationSeconds + rule.recoveryDurationSeconds + rule.cooldownSeconds + 3_600
    const decision = decideRuleEvaluation({
      active: active !== null,
      autoResolve: rule.autoResolve,
      durationSeconds: rule.durationSeconds,
      matches,
      now,
      recoveryDurationSeconds: rule.recoveryDurationSeconds,
      recoveryStartedAt: state?.recoveryStartedAt,
      startedAt: state?.startedAt,
    })

    switch (decision) {
      case 'TRACK_TRIGGER_DURATION': {
        const startedAt = state?.startedAt ?? now.toISOString()
        await this.states.set(
          rule.id,
          asset.id,
          { lastMatchingAt: now.toISOString(), startedAt },
          ttl,
        )
        return
      }
      case 'TRIGGER': {
        const trigger = readings.get(rule.metric as TelemetryMeasurement)
        if (!trigger || typeof trigger.value !== 'number') return
        await this.alerts.trigger({
          asset,
          correlationId: event.correlationId,
          now,
          rule,
          triggerUnit: trigger.unit,
          triggerValue: trigger.value,
        })
        await this.states.clear(rule.id, asset.id)
        return
      }
      case 'CONDITION_REACTIVATED':
        if (active) await this.alerts.recordConditionReactivated(active, event.correlationId)
        await this.states.clear(rule.id, asset.id)
        return
      case 'START_RECOVERY':
        if (!active) return
        await this.alerts.recordRecoveryStarted(active, now, event.correlationId)
        await this.states.set(rule.id, asset.id, { recoveryStartedAt: now.toISOString() }, ttl)
        return
      case 'AUTO_RESOLVE':
        if (active) await this.alerts.autoResolve(active, now, event.correlationId)
        await this.states.clear(rule.id, asset.id)
        return
      case 'CLEAR':
        await this.states.clear(rule.id, asset.id)
        return
      case 'NOOP':
        return
    }
  }

  private async validateScope(
    organizationId: string,
    input: CreateAlertRuleInput,
    context: TenantContext,
  ): Promise<void> {
    this.assertOrganization(organizationId, context)
    this.assertSite(input.siteId, context)
    await this.sites.getById(context, input.siteId)
    if (input.scopeType === AlertScopeType.ASSET && input.assetId) {
      const asset = await this.assets.getById(organizationId, input.assetId, context)
      if (asset.siteId !== input.siteId) this.throwScopeInvalid()
    }
    if (input.scopeType === AlertScopeType.ZONE && input.zoneId) {
      await this.zones.getById(context, input.siteId, input.zoneId)
    }
    if (input.scopeType === AlertScopeType.ASSET_TYPE && input.assetTypeId) {
      await this.assets.getAvailableAssetType(organizationId, input.assetTypeId)
    }
  }

  private parseConditions(value: unknown): AlertConditionGroup {
    const parsed = alertConditionGroupSchema.safeParse(value)
    if (!parsed.success) {
      throw new BadRequestException({
        code: 'ALERT_RULE_MALFORMED',
        message: 'The alert rule condition is malformed and was not evaluated.',
      })
    }
    return parsed.data
  }

  private async getAlertRecord(
    organizationId: string,
    alertId: string,
    context: TenantContext,
  ): Promise<AlertRecord> {
    this.assertOrganization(organizationId, context)
    const alert = await this.alerts.findAlert(
      organizationId,
      alertId,
      context.allSites ? undefined : context.allowedSiteIds,
    )
    if (!alert) this.throwAlertNotFound()
    return alert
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

  private throwAlertNotFound(): never {
    throw new NotFoundException({ code: 'ALERT_NOT_FOUND', message: 'Alert was not found.' })
  }

  private throwRuleNotFound(): never {
    throw new NotFoundException({ code: 'ALERT_RULE_NOT_FOUND', message: 'Rule was not found.' })
  }

  private throwScopeInvalid(): never {
    throw new BadRequestException({
      code: 'ALERT_RULE_SCOPE_INVALID',
      message: 'The rule scope must remain within one Organization and Site.',
    })
  }

  private throwVersionConflict(): never {
    throw new ConflictException({
      code: 'ALERT_VERSION_CONFLICT',
      message: 'The record changed after it was loaded. Reload and retry.',
    })
  }
}
