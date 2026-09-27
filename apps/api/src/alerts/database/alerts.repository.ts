import { randomUUID } from 'node:crypto'

import { Inject, Injectable } from '@nestjs/common'
import {
  AlertEventType,
  AlertResolutionType,
  AlertStatus,
  AuditOutcome,
  Prisma,
} from '@prisma/client'

import { AuditService } from '../../audit/audit.service'
import { decodeCursor, toCursorPage } from '../../common/pagination/cursor-pagination'
import { PrismaService } from '../../database/prisma.service'

import type { AuthPrincipal, RequestMetadata } from '../../auth/auth.types'
import type { TenantContext } from '../../authorization/tenant-context'
import type { CreateAlertRuleInput } from '../dto/alert-input'
import type { AlertListQuery, AlertRuleListQuery } from '../dto/alert-query'
import type { AlertRealtimeEnvelope, AlertRealtimeEventType, AlertSeverity } from '@industria/types'

interface MutationActor {
  metadata: RequestMetadata
  principal: AuthPrincipal
}

const ruleSelect = {
  archivedAt: true,
  asset: { select: { code: true, id: true, name: true } },
  assetId: true,
  assetType: { select: { code: true, id: true, name: true } },
  assetTypeId: true,
  autoResolve: true,
  conditions: true,
  cooldownSeconds: true,
  createdAt: true,
  createdBy: { select: { displayName: true, id: true } },
  createdByUserId: true,
  description: true,
  durationSeconds: true,
  enabled: true,
  id: true,
  metric: true,
  metrics: { orderBy: { metric: 'asc' as const }, select: { metric: true } },
  name: true,
  organizationId: true,
  recoveryDurationSeconds: true,
  scopeType: true,
  severity: true,
  siteId: true,
  updatedAt: true,
  version: true,
  zone: { select: { code: true, id: true, name: true } },
  zoneId: true,
} satisfies Prisma.AlertRuleSelect

const candidateSelect = {
  assetId: true,
  assetTypeId: true,
  autoResolve: true,
  conditions: true,
  cooldownSeconds: true,
  durationSeconds: true,
  id: true,
  metric: true,
  name: true,
  organizationId: true,
  recoveryDurationSeconds: true,
  scopeType: true,
  severity: true,
  siteId: true,
  version: true,
  zoneId: true,
} satisfies Prisma.AlertRuleSelect

const alertSelect = {
  acknowledgedAt: true,
  acknowledgedBy: { select: { displayName: true, id: true } },
  acknowledgedByUserId: true,
  asset: { select: { code: true, id: true, name: true, zoneId: true } },
  assetId: true,
  createdAt: true,
  id: true,
  message: true,
  organizationId: true,
  resolutionNote: true,
  resolutionType: true,
  resolvedAt: true,
  resolvedBy: { select: { displayName: true, id: true } },
  resolvedByUserId: true,
  rule: { select: { conditions: true, durationSeconds: true, id: true, name: true } },
  ruleId: true,
  severity: true,
  siteId: true,
  status: true,
  thresholdSnapshot: true,
  title: true,
  triggerMetric: true,
  triggeredAt: true,
  triggerUnit: true,
  triggerValue: true,
  updatedAt: true,
  version: true,
} satisfies Prisma.AlertSelect

export type AlertRuleCandidate = Prisma.AlertRuleGetPayload<{ select: typeof candidateSelect }>
export type AlertRuleRecord = Prisma.AlertRuleGetPayload<{ select: typeof ruleSelect }>
export type AlertRecord = Prisma.AlertGetPayload<{ select: typeof alertSelect }>

@Injectable()
export class AlertsRepository {
  constructor(
    @Inject(AuditService) private readonly audit: AuditService,
    @Inject(PrismaService) private readonly prisma: PrismaService,
  ) {}

  async listRules(organizationId: string, query: AlertRuleListQuery, context: TenantContext) {
    const permittedSites = context.allSites ? undefined : [...context.allowedSiteIds]
    const scope = [
      `organizations/${organizationId}/alert-rules`,
      query.siteId ?? 'all-sites',
      query.enabled === undefined ? 'all-enabled' : String(query.enabled),
    ].join('/')
    const after = decodeCursor(query.cursor, scope)
    const rows = await this.prisma.alertRule.findMany({
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      select: ruleSelect,
      take: query.limit + 1,
      where: {
        archivedAt: null,
        organizationId,
        ...(query.enabled === undefined ? {} : { enabled: query.enabled }),
        ...(query.siteId
          ? { siteId: query.siteId }
          : permittedSites
            ? { siteId: { in: permittedSites } }
            : {}),
        ...(after
          ? {
              OR: [
                { createdAt: { lt: after.createdAt } },
                { createdAt: after.createdAt, id: { lt: after.id } },
              ],
            }
          : {}),
      },
    })
    return toCursorPage(rows, query.limit, scope)
  }

  findRule(
    organizationId: string,
    ruleId: string,
    allowedSiteIds?: readonly string[],
    includeArchived = false,
  ) {
    return this.prisma.alertRule.findFirst({
      select: ruleSelect,
      where: {
        id: ruleId,
        organizationId,
        ...(includeArchived ? {} : { archivedAt: null }),
        ...(allowedSiteIds ? { siteId: { in: [...allowedSiteIds] } } : {}),
      },
    })
  }

  async createRule(
    organizationId: string,
    input: CreateAlertRuleInput,
    metrics: readonly string[],
    actor: MutationActor,
  ) {
    return this.prisma.$transaction(async (database) => {
      const created = await database.alertRule.create({
        data: {
          assetId: input.assetId ?? null,
          assetTypeId: input.assetTypeId ?? null,
          autoResolve: input.autoResolve,
          conditions: input.conditions as Prisma.InputJsonValue,
          cooldownSeconds: input.cooldownSeconds,
          createdByUserId: actor.principal.userId,
          description: input.description ?? null,
          durationSeconds: input.durationSeconds,
          enabled: input.enabled,
          metric: metrics[0] ?? 'unknown',
          name: input.name,
          organizationId,
          recoveryDurationSeconds: input.recoveryDurationSeconds,
          scopeType: input.scopeType,
          severity: input.severity,
          siteId: input.siteId,
          zoneId: input.zoneId ?? null,
          metrics: {
            create: metrics.map((metric) => ({ metric, organizationId, siteId: input.siteId })),
          },
        },
        select: ruleSelect,
      })
      await this.audit.recordInTransaction(database, {
        action: 'alert_rule.created',
        actorUserId: actor.principal.userId,
        authSessionId: actor.principal.sessionId,
        metadata: { metrics: [...metrics], scopeType: input.scopeType, siteId: input.siteId },
        organizationId,
        outcome: AuditOutcome.SUCCESS,
        targetId: created.id,
        targetType: 'AlertRule',
        ...actor.metadata,
      })
      return created
    })
  }

  async updateRule(
    organizationId: string,
    ruleId: string,
    expectedVersion: number,
    input: CreateAlertRuleInput,
    metrics: readonly string[],
    actor: MutationActor,
  ): Promise<AlertRuleRecord | null> {
    return this.prisma.$transaction(async (database) => {
      const updated = await database.alertRule.updateMany({
        data: {
          assetId: input.assetId ?? null,
          assetTypeId: input.assetTypeId ?? null,
          autoResolve: input.autoResolve,
          conditions: input.conditions as Prisma.InputJsonValue,
          cooldownSeconds: input.cooldownSeconds,
          description: input.description ?? null,
          durationSeconds: input.durationSeconds,
          enabled: input.enabled,
          metric: metrics[0] ?? 'unknown',
          name: input.name,
          recoveryDurationSeconds: input.recoveryDurationSeconds,
          scopeType: input.scopeType,
          severity: input.severity,
          siteId: input.siteId,
          version: { increment: 1 },
          zoneId: input.zoneId ?? null,
        },
        where: { archivedAt: null, id: ruleId, organizationId, version: expectedVersion },
      })
      if (updated.count !== 1) return null
      await database.alertRuleMetric.deleteMany({ where: { organizationId, ruleId } })
      await database.alertRuleMetric.createMany({
        data: metrics.map((metric) => ({ metric, organizationId, ruleId, siteId: input.siteId })),
      })
      await this.audit.recordInTransaction(database, {
        action: 'alert_rule.modified',
        actorUserId: actor.principal.userId,
        authSessionId: actor.principal.sessionId,
        metadata: { metrics: [...metrics], scopeType: input.scopeType, siteId: input.siteId },
        organizationId,
        outcome: AuditOutcome.SUCCESS,
        targetId: ruleId,
        targetType: 'AlertRule',
        ...actor.metadata,
      })
      return database.alertRule.findUnique({ select: ruleSelect, where: { id: ruleId } })
    })
  }

  async setRuleEnabled(
    organizationId: string,
    ruleId: string,
    enabled: boolean,
    actor: MutationActor,
  ): Promise<AlertRuleRecord | null> {
    return this.prisma.$transaction(async (database) => {
      const existing = await database.alertRule.findFirst({
        select: { enabled: true, version: true },
        where: { archivedAt: null, id: ruleId, organizationId },
      })
      if (!existing) return null
      if (existing.enabled !== enabled) {
        await database.alertRule.update({
          data: { enabled, version: { increment: 1 } },
          where: { id: ruleId },
        })
        await this.audit.recordInTransaction(database, {
          action: enabled ? 'alert_rule.enabled' : 'alert_rule.disabled',
          actorUserId: actor.principal.userId,
          authSessionId: actor.principal.sessionId,
          organizationId,
          outcome: AuditOutcome.SUCCESS,
          targetId: ruleId,
          targetType: 'AlertRule',
          ...actor.metadata,
        })
      }
      return database.alertRule.findUnique({ select: ruleSelect, where: { id: ruleId } })
    })
  }

  async archiveRule(
    organizationId: string,
    ruleId: string,
    actor: MutationActor,
  ): Promise<AlertRuleRecord | null> {
    return this.prisma.$transaction(async (database) => {
      const updated = await database.alertRule.updateMany({
        data: { archivedAt: new Date(), enabled: false, version: { increment: 1 } },
        where: { archivedAt: null, id: ruleId, organizationId },
      })
      if (updated.count !== 1) return null
      await this.audit.recordInTransaction(database, {
        action: 'alert_rule.archived',
        actorUserId: actor.principal.userId,
        authSessionId: actor.principal.sessionId,
        organizationId,
        outcome: AuditOutcome.SUCCESS,
        targetId: ruleId,
        targetType: 'AlertRule',
        ...actor.metadata,
      })
      return database.alertRule.findUnique({ select: ruleSelect, where: { id: ruleId } })
    })
  }

  findCandidates(input: {
    assetId: string
    assetTypeId: string
    metric: string
    organizationId: string
    siteId: string
    zoneId: string
  }): Promise<AlertRuleCandidate[]> {
    return this.prisma.alertRule.findMany({
      select: candidateSelect,
      where: {
        archivedAt: null,
        enabled: true,
        metrics: { some: { metric: input.metric } },
        organizationId: input.organizationId,
        OR: [
          { scopeType: 'SITE' },
          { scopeType: 'ZONE', zoneId: input.zoneId },
          { assetTypeId: input.assetTypeId, scopeType: 'ASSET_TYPE' },
          { assetId: input.assetId, scopeType: 'ASSET' },
        ],
        siteId: input.siteId,
      },
    })
  }

  findUnresolved(ruleId: string, assetId: string) {
    return this.prisma.alert.findFirst({
      select: alertSelect,
      where: { assetId, ruleId, status: { in: [AlertStatus.ACTIVE, AlertStatus.ACKNOWLEDGED] } },
    })
  }

  async trigger(input: {
    asset: { code?: string; id: string; name: string }
    correlationId: string
    now: Date
    rule: AlertRuleCandidate
    triggerUnit: string
    triggerValue: number
  }): Promise<AlertRecord | null> {
    return this.prisma.$transaction(async (database) => {
      await database.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`${input.rule.id}:${input.asset.id}`}, 0))`
      const unresolved = await database.alert.findFirst({
        where: {
          assetId: input.asset.id,
          ruleId: input.rule.id,
          status: { in: [AlertStatus.ACTIVE, AlertStatus.ACKNOWLEDGED] },
        },
      })
      if (unresolved) return null
      const latestResolved = await database.alert.findFirst({
        orderBy: { resolvedAt: 'desc' },
        select: { resolvedAt: true },
        where: { assetId: input.asset.id, ruleId: input.rule.id, status: AlertStatus.RESOLVED },
      })
      if (
        latestResolved?.resolvedAt &&
        input.now.getTime() - latestResolved.resolvedAt.getTime() <
          input.rule.cooldownSeconds * 1_000
      ) {
        return null
      }

      const title = `${input.rule.severity}: ${input.rule.name}`
      const message = `${input.asset.name} (${input.asset.code ?? input.asset.id}) matched ${input.rule.name}.`
      const alert = await database.alert.create({
        data: {
          assetId: input.asset.id,
          message,
          organizationId: input.rule.organizationId,
          ruleId: input.rule.id,
          severity: input.rule.severity,
          siteId: input.rule.siteId,
          thresholdSnapshot: input.rule.conditions as Prisma.InputJsonValue,
          title,
          triggeredAt: input.now,
          triggerMetric: input.rule.metric,
          triggerUnit: input.triggerUnit,
          triggerValue: input.triggerValue,
        },
        select: alertSelect,
      })
      await database.alertEvent.create({
        data: {
          alertId: alert.id,
          assetId: alert.assetId,
          message: 'Rule duration satisfied; alert triggered.',
          organizationId: alert.organizationId,
          siteId: alert.siteId,
          type: AlertEventType.TRIGGERED,
          value: alert.triggerValue,
        },
      })
      await this.enqueue(database, alert, 'alert.created', input.correlationId)
      return alert
    })
  }

  async recordRecoveryStarted(alert: AlertRecord, now: Date, correlationId: string): Promise<void> {
    await this.prisma.$transaction(async (database) => {
      await database.alertEvent.createMany({
        data: [
          {
            alertId: alert.id,
            assetId: alert.assetId,
            message: 'Rule condition returned to a healthy value.',
            organizationId: alert.organizationId,
            siteId: alert.siteId,
            type: AlertEventType.RULE_CONDITION_CHANGED,
          },
          {
            alertId: alert.id,
            assetId: alert.assetId,
            message: 'Recovery duration started.',
            organizationId: alert.organizationId,
            siteId: alert.siteId,
            type: AlertEventType.RECOVERY_STARTED,
          },
        ],
      })
      await this.enqueue(database, alert, 'alert.updated', correlationId)
    })
  }

  async recordConditionReactivated(alert: AlertRecord, correlationId: string): Promise<void> {
    await this.prisma.$transaction(async (database) => {
      await database.alertEvent.create({
        data: {
          alertId: alert.id,
          assetId: alert.assetId,
          message: 'Rule condition reappeared before recovery completed.',
          organizationId: alert.organizationId,
          siteId: alert.siteId,
          type: AlertEventType.RULE_CONDITION_CHANGED,
        },
      })
      await this.enqueue(database, alert, 'alert.updated', correlationId)
    })
  }

  async autoResolve(
    alert: AlertRecord,
    now: Date,
    correlationId: string,
  ): Promise<AlertRecord | null> {
    return this.prisma.$transaction(async (database) => {
      const updated = await database.alert.updateMany({
        data: {
          resolutionNote: 'Rule condition recovered automatically.',
          resolutionType: AlertResolutionType.AUTO_RECOVERY,
          resolvedAt: now,
          status: AlertStatus.RESOLVED,
          version: { increment: 1 },
        },
        where: {
          id: alert.id,
          status: { in: [AlertStatus.ACTIVE, AlertStatus.ACKNOWLEDGED] },
          version: alert.version,
        },
      })
      if (updated.count !== 1) return null
      const resolved = await database.alert.findUnique({
        select: alertSelect,
        where: { id: alert.id },
      })
      if (!resolved) return null
      await database.alertEvent.create({
        data: {
          alertId: resolved.id,
          assetId: resolved.assetId,
          message: resolved.resolutionNote,
          organizationId: resolved.organizationId,
          siteId: resolved.siteId,
          type: AlertEventType.RESOLVED,
        },
      })
      await this.enqueue(database, resolved, 'alert.resolved', correlationId)
      return resolved
    })
  }

  async listAlerts(organizationId: string, query: AlertListQuery, context: TenantContext) {
    const permittedSites = context.allSites ? undefined : [...context.allowedSiteIds]
    const scope = [
      `organizations/${organizationId}/alerts`,
      query.siteId ?? 'all-sites',
      query.zoneId ?? 'all-zones',
      query.assetId ?? 'all-assets',
      query.ruleId ?? 'all-rules',
      query.status ?? 'all-statuses',
      query.severity ?? 'all-severities',
      query.dateFrom?.toISOString() ?? 'from-start',
      query.dateTo?.toISOString() ?? 'to-end',
    ].join('/')
    const after = decodeCursor(query.cursor, scope)
    const rows = await this.prisma.alert.findMany({
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      select: alertSelect,
      take: query.limit + 1,
      where: {
        organizationId,
        ...(query.assetId ? { assetId: query.assetId } : {}),
        ...(query.zoneId ? { asset: { zoneId: query.zoneId } } : {}),
        ...(query.ruleId ? { ruleId: query.ruleId } : {}),
        ...(query.severity ? { severity: query.severity } : {}),
        ...(query.siteId
          ? { siteId: query.siteId }
          : permittedSites
            ? { siteId: { in: permittedSites } }
            : {}),
        ...(query.status ? { status: query.status } : {}),
        ...(query.dateFrom || query.dateTo
          ? {
              triggeredAt: {
                ...(query.dateFrom ? { gte: query.dateFrom } : {}),
                ...(query.dateTo ? { lte: query.dateTo } : {}),
              },
            }
          : {}),
        ...(after
          ? {
              OR: [
                { createdAt: { lt: after.createdAt } },
                { createdAt: after.createdAt, id: { lt: after.id } },
              ],
            }
          : {}),
      },
    })
    return toCursorPage(rows, query.limit, scope)
  }

  findAlert(organizationId: string, alertId: string, allowedSiteIds?: readonly string[]) {
    return this.prisma.alert.findFirst({
      select: {
        ...alertSelect,
        events: {
          orderBy: [{ occurredAt: 'asc' as const }, { id: 'asc' as const }],
          select: {
            actor: { select: { displayName: true, id: true } },
            actorUserId: true,
            id: true,
            message: true,
            metadata: true,
            occurredAt: true,
            type: true,
            value: true,
          },
        },
      },
      where: {
        id: alertId,
        organizationId,
        ...(allowedSiteIds ? { siteId: { in: [...allowedSiteIds] } } : {}),
      },
    })
  }

  async acknowledge(
    alert: AlertRecord,
    expectedVersion: number,
    actor: MutationActor,
  ): Promise<AlertRecord | null> {
    const now = new Date()
    return this.prisma.$transaction(async (database) => {
      const updated = await database.alert.updateMany({
        data: {
          acknowledgedAt: now,
          acknowledgedByUserId: actor.principal.userId,
          status: AlertStatus.ACKNOWLEDGED,
          version: { increment: 1 },
        },
        where: { id: alert.id, status: AlertStatus.ACTIVE, version: expectedVersion },
      })
      if (updated.count !== 1) return null
      const acknowledged = await database.alert.findUnique({
        select: alertSelect,
        where: { id: alert.id },
      })
      if (!acknowledged) return null
      await database.alertEvent.create({
        data: {
          actorUserId: actor.principal.userId,
          alertId: alert.id,
          assetId: alert.assetId,
          message: 'Alert acknowledged.',
          organizationId: alert.organizationId,
          siteId: alert.siteId,
          type: AlertEventType.ACKNOWLEDGED,
        },
      })
      await this.audit.recordInTransaction(database, {
        action: 'alert.acknowledged',
        actorUserId: actor.principal.userId,
        authSessionId: actor.principal.sessionId,
        organizationId: alert.organizationId,
        outcome: AuditOutcome.SUCCESS,
        targetId: alert.id,
        targetType: 'Alert',
        ...actor.metadata,
      })
      await this.enqueue(database, acknowledged, 'alert.acknowledged', this.correlation(actor))
      return acknowledged
    })
  }

  async manualResolve(
    alert: AlertRecord,
    expectedVersion: number,
    resolutionNote: string,
    actor: MutationActor,
  ): Promise<AlertRecord | null> {
    const now = new Date()
    return this.prisma.$transaction(async (database) => {
      const updated = await database.alert.updateMany({
        data: {
          resolutionNote,
          resolutionType: AlertResolutionType.MANUAL,
          resolvedAt: now,
          resolvedByUserId: actor.principal.userId,
          status: AlertStatus.RESOLVED,
          version: { increment: 1 },
        },
        where: {
          id: alert.id,
          status: { in: [AlertStatus.ACTIVE, AlertStatus.ACKNOWLEDGED] },
          version: expectedVersion,
        },
      })
      if (updated.count !== 1) return null
      const resolved = await database.alert.findUnique({
        select: alertSelect,
        where: { id: alert.id },
      })
      if (!resolved) return null
      await database.alertEvent.create({
        data: {
          actorUserId: actor.principal.userId,
          alertId: alert.id,
          assetId: alert.assetId,
          message: resolutionNote,
          organizationId: alert.organizationId,
          siteId: alert.siteId,
          type: AlertEventType.RESOLVED,
        },
      })
      await this.audit.recordInTransaction(database, {
        action: 'alert.manually_resolved',
        actorUserId: actor.principal.userId,
        authSessionId: actor.principal.sessionId,
        metadata: { resolutionNote },
        organizationId: alert.organizationId,
        outcome: AuditOutcome.SUCCESS,
        targetId: alert.id,
        targetType: 'Alert',
        ...actor.metadata,
      })
      await this.enqueue(database, resolved, 'alert.resolved', this.correlation(actor))
      return resolved
    })
  }

  async health(organizationId: string, siteId: string) {
    const startOfDay = new Date()
    startOfDay.setUTCHours(0, 0, 0, 0)
    const [activeCritical, activeHigh, unacknowledged, alertsToday, acknowledged, topGroups] =
      await Promise.all([
        this.prisma.alert.count({
          where: {
            organizationId,
            severity: 'CRITICAL',
            siteId,
            status: { in: [AlertStatus.ACTIVE, AlertStatus.ACKNOWLEDGED] },
          },
        }),
        this.prisma.alert.count({
          where: {
            organizationId,
            severity: 'HIGH',
            siteId,
            status: { in: [AlertStatus.ACTIVE, AlertStatus.ACKNOWLEDGED] },
          },
        }),
        this.prisma.alert.count({ where: { organizationId, siteId, status: AlertStatus.ACTIVE } }),
        this.prisma.alert.count({
          where: { organizationId, siteId, triggeredAt: { gte: startOfDay } },
        }),
        this.prisma.alert.findMany({
          orderBy: { acknowledgedAt: 'desc' },
          select: { acknowledgedAt: true, triggeredAt: true },
          take: 1_000,
          where: { acknowledgedAt: { not: null }, organizationId, siteId },
        }),
        this.prisma.alert.groupBy({
          _count: { _all: true },
          by: ['assetId'],
          orderBy: { _count: { assetId: 'desc' } },
          take: 5,
          where: { organizationId, siteId },
        }),
      ])
    const assets = await this.prisma.asset.findMany({
      select: { code: true, id: true, name: true },
      where: { id: { in: topGroups.map((group) => group.assetId) }, organizationId, siteId },
    })
    const assetById = new Map(assets.map((asset) => [asset.id, asset]))
    const acknowledgeTimes = acknowledged.flatMap((alert) =>
      alert.acknowledgedAt
        ? [(alert.acknowledgedAt.getTime() - alert.triggeredAt.getTime()) / 1_000]
        : [],
    )
    return {
      activeCritical,
      activeHigh,
      alertsToday,
      averageAcknowledgeSeconds:
        acknowledgeTimes.length === 0
          ? null
          : Math.round(
              acknowledgeTimes.reduce((sum, value) => sum + value, 0) / acknowledgeTimes.length,
            ),
      topAlertingAssets: topGroups.flatMap((group) => {
        const asset = assetById.get(group.assetId)
        return asset ? [{ ...asset, alertCount: group._count._all }] : []
      }),
      unacknowledged,
    }
  }

  async twinSummary(organizationId: string, siteId: string) {
    const alerts = await this.prisma.alert.findMany({
      select: { assetId: true, severity: true },
      where: {
        organizationId,
        siteId,
        status: { in: [AlertStatus.ACTIVE, AlertStatus.ACKNOWLEDGED] },
      },
    })
    const rank: Record<AlertSeverity, number> = { CRITICAL: 4, HIGH: 3, INFO: 1, WARNING: 2 }
    const byAsset = new Map<string, { count: number; severity: AlertSeverity }>()
    for (const alert of alerts) {
      const current = byAsset.get(alert.assetId)
      const severity = alert.severity as AlertSeverity
      byAsset.set(alert.assetId, {
        count: (current?.count ?? 0) + 1,
        severity: !current || rank[severity] > rank[current.severity] ? severity : current.severity,
      })
    }
    return {
      data: [...byAsset].map(([assetId, value]) => ({ assetId, ...value })),
      generatedAt: new Date().toISOString(),
    }
  }

  listPendingOutbox(limit = 20) {
    return this.prisma.outboxEvent.findMany({
      orderBy: [{ occurredAt: 'asc' }, { id: 'asc' }],
      take: limit,
      where: {
        availableAt: { lte: new Date() },
        publishedAt: null,
        type: { startsWith: 'alert.' },
      },
    })
  }

  markOutboxPublished(id: string) {
    return this.prisma.outboxEvent.updateMany({
      data: { attempts: { increment: 1 }, lastError: null, publishedAt: new Date() },
      where: { id, publishedAt: null },
    })
  }

  markOutboxFailed(id: string, message: string, attempts: number) {
    const delaySeconds = Math.min(2 ** Math.min(attempts, 8), 300)
    return this.prisma.outboxEvent.updateMany({
      data: {
        attempts: { increment: 1 },
        availableAt: new Date(Date.now() + delaySeconds * 1_000),
        lastError: message.slice(0, 500),
      },
      where: { id, publishedAt: null },
    })
  }

  private async enqueue(
    database: Prisma.TransactionClient,
    alert: AlertRecord,
    type: AlertRealtimeEventType,
    correlationId: string,
  ): Promise<void> {
    const envelope: AlertRealtimeEnvelope = {
      assetId: alert.assetId,
      correlationId,
      eventId: randomUUID(),
      occurredAt: new Date().toISOString(),
      organizationId: alert.organizationId,
      payload: {
        alertId: alert.id,
        assetId: alert.assetId,
        ruleId: alert.ruleId,
        severity: alert.severity,
        status: alert.status,
        title: alert.title,
        triggeredAt: alert.triggeredAt.toISOString(),
        updatedAt: alert.updatedAt.toISOString(),
        version: alert.version,
      },
      schemaVersion: 1,
      siteId: alert.siteId,
      type,
    }
    await database.outboxEvent.create({
      data: {
        aggregateId: alert.id,
        aggregateType: 'Alert',
        organizationId: alert.organizationId,
        payload: envelope as unknown as Prisma.InputJsonValue,
        siteId: alert.siteId,
        type,
      },
    })
  }

  private correlation(actor: MutationActor): string {
    return actor.metadata.correlationId ?? randomUUID()
  }
}
