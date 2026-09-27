import { randomUUID } from 'node:crypto'

import { Inject, Injectable } from '@nestjs/common'
import {
  AuditOutcome,
  IncidentEventSource,
  IncidentEventType,
  IncidentStatus,
  Prisma,
} from '@prisma/client'

import { AuditService } from '../../audit/audit.service'
import { decodeCursor, toCursorPage } from '../../common/pagination/cursor-pagination'
import { PrismaService } from '../../database/prisma.service'

import type { AuthPrincipal, RequestMetadata } from '../../auth/auth.types'
import type { TenantContext } from '../../authorization/tenant-context'
import type { CreateIncidentInput } from '../dto/incident-input'
import type { IncidentListQuery } from '../dto/incident-query'
import type {
  IncidentEventMetadata,
  IncidentRealtimeEnvelope,
  IncidentRealtimeEventType,
} from '@industria/types'

interface MutationActor {
  metadata: RequestMetadata
  principal: AuthPrincipal
}

export interface IncidentEventDraft {
  effectiveAt: Date
  message: string
  metadata: IncidentEventMetadata
  source?: IncidentEventSource
  type: IncidentEventType
}

const personSelect = { displayName: true, email: true, id: true } as const
const assetSelect = {
  code: true,
  id: true,
  name: true,
  operationalStatus: true,
  twinBinding: true,
  zone: { select: { code: true, id: true, name: true } },
  zoneId: true,
} as const

const incidentSummarySelect = {
  acknowledgedAt: true,
  assignedTo: { select: personSelect },
  assignedToUserId: true,
  createdAt: true,
  createdBy: { select: personSelect },
  createdByUserId: true,
  description: true,
  detectedAt: true,
  id: true,
  mitigatedAt: true,
  mitigationStartedAt: true,
  organizationId: true,
  primaryAsset: { select: assetSelect },
  primaryAssetId: true,
  reference: true,
  resolutionSummary: true,
  resolvedAt: true,
  rootCauseCategory: true,
  rootCauseSummary: true,
  severity: true,
  site: { select: { code: true, id: true, name: true, timezone: true } },
  siteId: true,
  startedAt: true,
  status: true,
  title: true,
  updatedAt: true,
  version: true,
} satisfies Prisma.IncidentSelect

const incidentDetailSelect = {
  ...incidentSummarySelect,
  alerts: {
    orderBy: { attachedAt: 'asc' as const },
    select: {
      alert: {
        select: {
          assetId: true,
          id: true,
          message: true,
          events: {
            orderBy: [{ occurredAt: 'asc' as const }, { id: 'asc' as const }],
            select: { id: true, message: true, occurredAt: true, type: true, value: true },
          },
          resolvedAt: true,
          rule: { select: { id: true, name: true } },
          severity: true,
          status: true,
          title: true,
          triggeredAt: true,
          triggerMetric: true,
          triggerUnit: true,
          triggerValue: true,
        },
      },
      attachedAt: true,
      attachedBy: { select: personSelect },
    },
  },
  assets: {
    orderBy: { attachedAt: 'asc' as const },
    select: {
      asset: { select: assetSelect },
      attachedAt: true,
      attachedBy: { select: personSelect },
    },
  },
  events: {
    orderBy: [
      { effectiveAt: 'asc' as const },
      { recordedAt: 'asc' as const },
      { id: 'asc' as const },
    ],
    select: {
      actor: { select: personSelect },
      actorUserId: true,
      effectiveAt: true,
      id: true,
      message: true,
      metadata: true,
      recordedAt: true,
      source: true,
      type: true,
    },
  },
  workOrders: {
    orderBy: { linkedAt: 'asc' as const },
    select: {
      linkedAt: true,
      linkedBy: { select: personSelect },
      workOrder: {
        select: {
          assetId: true,
          assignedMembershipId: true,
          completedAt: true,
          id: true,
          number: true,
          priority: true,
          status: true,
          title: true,
          updatedAt: true,
          version: true,
        },
      },
    },
  },
} satisfies Prisma.IncidentSelect

export type IncidentRecord = Prisma.IncidentGetPayload<{ select: typeof incidentDetailSelect }>

@Injectable()
export class IncidentsRepository {
  constructor(
    @Inject(AuditService) private readonly audit: AuditService,
    @Inject(PrismaService) private readonly prisma: PrismaService,
  ) {}

  async list(organizationId: string, query: IncidentListQuery, context: TenantContext) {
    const scope = [
      `organizations/${organizationId}/incidents`,
      query.siteId ?? 'all-sites',
      query.status ?? 'all-status',
      query.severity ?? 'all-severity',
      query.assetId ?? 'all-assets',
    ].join('/')
    const after = decodeCursor(query.cursor, scope)
    const permittedSites = context.allSites ? undefined : [...context.allowedSiteIds]
    const rows = await this.prisma.incident.findMany({
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      select: incidentSummarySelect,
      take: query.limit + 1,
      where: {
        organizationId,
        ...(query.siteId
          ? { siteId: query.siteId }
          : permittedSites
            ? { siteId: { in: permittedSites } }
            : {}),
        ...(query.status ? { status: query.status } : {}),
        ...(query.severity ? { severity: query.severity } : {}),
        ...(query.assignedToUserId ? { assignedToUserId: query.assignedToUserId } : {}),
        ...(query.rootCauseCategory ? { rootCauseCategory: query.rootCauseCategory } : {}),
        ...(query.assetId
          ? {
              OR: [
                { primaryAssetId: query.assetId },
                { assets: { some: { assetId: query.assetId } } },
              ],
            }
          : {}),
        ...(query.dateFrom || query.dateTo
          ? {
              startedAt: {
                ...(query.dateFrom ? { gte: query.dateFrom } : {}),
                ...(query.dateTo ? { lte: query.dateTo } : {}),
              },
            }
          : {}),
        ...(after
          ? {
              AND: [
                {
                  OR: [
                    { createdAt: { lt: after.createdAt } },
                    { createdAt: after.createdAt, id: { lt: after.id } },
                  ],
                },
              ],
            }
          : {}),
      },
    })
    return toCursorPage(rows, query.limit, scope)
  }

  find(
    organizationId: string,
    incidentId: string,
    allowedSiteIds?: readonly string[],
  ): Promise<IncidentRecord | null> {
    return this.prisma.incident.findFirst({
      select: incidentDetailSelect,
      where: {
        id: incidentId,
        organizationId,
        ...(allowedSiteIds ? { siteId: { in: [...allowedSiteIds] } } : {}),
      },
    })
  }

  findByReference(
    organizationId: string,
    reference: string,
    allowedSiteIds?: readonly string[],
  ): Promise<IncidentRecord | null> {
    return this.prisma.incident.findFirst({
      select: incidentDetailSelect,
      where: {
        organizationId,
        reference,
        ...(allowedSiteIds ? { siteId: { in: [...allowedSiteIds] } } : {}),
      },
    })
  }

  findAlert(organizationId: string, alertId: string, allowedSiteIds?: readonly string[]) {
    return this.prisma.alert.findFirst({
      select: {
        asset: { select: { code: true, id: true, name: true } },
        assetId: true,
        id: true,
        message: true,
        organizationId: true,
        severity: true,
        siteId: true,
        status: true,
        title: true,
        triggeredAt: true,
        triggerMetric: true,
        triggerUnit: true,
        triggerValue: true,
      },
      where: {
        id: alertId,
        organizationId,
        ...(allowedSiteIds ? { siteId: { in: [...allowedSiteIds] } } : {}),
      },
    })
  }

  async create(
    organizationId: string,
    input: CreateIncidentInput,
    assetIds: readonly string[],
    alerts: readonly NonNullable<Awaited<ReturnType<IncidentsRepository['findAlert']>>>[],
    actor: MutationActor,
  ): Promise<IncidentRecord> {
    return this.prisma.$transaction(async (database) => {
      const detectedAt = new Date(input.detectedAt)
      const startedAt = input.startedAt ? new Date(input.startedAt) : detectedAt
      const year = detectedAt.getUTCFullYear()
      const counter = await database.incidentCounter.upsert({
        create: { nextNumber: 2, organizationId, year },
        select: { nextNumber: true },
        update: { nextNumber: { increment: 1 } },
        where: { organizationId_year: { organizationId, year } },
      })
      const reference = `INC-${year}-${String(counter.nextNumber - 1).padStart(5, '0')}`
      const incident = await database.incident.create({
        data: {
          assignedToUserId: input.assignedToUserId ?? null,
          createdByUserId: actor.principal.userId,
          description: input.description ?? null,
          detectedAt,
          organizationId,
          primaryAssetId: input.primaryAssetId,
          reference,
          severity: input.severity,
          siteId: input.siteId,
          startedAt,
          title: input.title,
        },
        select: incidentSummarySelect,
      })
      await database.incidentAsset.createMany({
        data: assetIds.map((assetId) => ({
          assetId,
          attachedByUserId: actor.principal.userId,
          incidentId: incident.id,
          organizationId,
          siteId: incident.siteId,
        })),
      })
      if (alerts.length > 0) {
        await database.incidentAlert.createMany({
          data: alerts.map((alert) => ({
            alertId: alert.id,
            assetId: alert.assetId,
            attachedByUserId: actor.principal.userId,
            incidentId: incident.id,
            organizationId,
            siteId: incident.siteId,
          })),
        })
      }

      const events: IncidentEventDraft[] = [
        {
          effectiveAt: incident.createdAt,
          message: `${incident.reference} created for operational investigation.`,
          metadata: { kind: 'creation', ...(alerts[0] ? { sourceAlertId: alerts[0].id } : {}) },
          type: IncidentEventType.INCIDENT_CREATED,
        },
        ...assetIds.map<IncidentEventDraft>((assetId) => ({
          effectiveAt: incident.createdAt,
          message:
            assetId === incident.primaryAssetId
              ? 'Primary asset attached.'
              : 'Affected asset attached.',
          metadata: { assetId, kind: 'asset' },
          type: IncidentEventType.ASSET_ATTACHED,
        })),
        ...alerts.flatMap<IncidentEventDraft>((alert) => [
          {
            effectiveAt: alert.triggeredAt,
            message: `${alert.title}: ${alert.triggerMetric} = ${alert.triggerValue} ${alert.triggerUnit}.`,
            metadata: { alertId: alert.id, kind: 'alert' },
            source: IncidentEventSource.SYSTEM,
            type: IncidentEventType.ALERT_TRIGGERED,
          },
          {
            effectiveAt: incident.createdAt,
            message: `Alert ${alert.title} attached.`,
            metadata: { alertId: alert.id, kind: 'alert' },
            type: IncidentEventType.ALERT_ATTACHED,
          },
          {
            effectiveAt: alert.triggeredAt,
            message: `${alert.asset.code} telemetry anomaly recorded from alert evidence.`,
            metadata: {
              assetId: alert.assetId,
              kind: 'telemetry-anomaly',
              measurement: alert.triggerMetric,
              unit: alert.triggerUnit,
              value: alert.triggerValue,
            },
            source: IncidentEventSource.SYSTEM,
            type: IncidentEventType.TELEMETRY_ANOMALY,
          },
        ]),
      ]
      if (incident.assignedToUserId) {
        events.push({
          effectiveAt: incident.createdAt,
          message: 'Incident responder assigned.',
          metadata: { kind: 'assignment', userId: incident.assignedToUserId },
          type: IncidentEventType.TECHNICIAN_ASSIGNED,
        })
      }
      await this.createEvents(database, incident, events, actor.principal.userId)
      await this.audit.recordInTransaction(database, {
        action: 'incident.created',
        actorUserId: actor.principal.userId,
        authSessionId: actor.principal.sessionId,
        metadata: {
          alertCount: alerts.length,
          assetCount: assetIds.length,
          siteId: incident.siteId,
        },
        organizationId,
        outcome: AuditOutcome.SUCCESS,
        targetId: incident.id,
        targetType: 'Incident',
        ...actor.metadata,
      })
      await this.enqueue(database, incident, 'incident.created', actor.metadata.correlationId)
      return (await database.incident.findUnique({
        select: incidentDetailSelect,
        where: { id: incident.id },
      }))!
    })
  }

  acknowledge(incident: IncidentRecord, expectedVersion: number, now: Date, actor: MutationActor) {
    return this.mutate({
      actor,
      auditAction: 'incident.acknowledged',
      data: { acknowledgedAt: now },
      events: [
        {
          effectiveAt: now,
          message: 'Incident acknowledged by responder.',
          metadata: { kind: 'comment' },
          type: IncidentEventType.INCIDENT_ACKNOWLEDGED,
        },
      ],
      expectedVersion,
      incident,
      realtimeType: 'incident.updated',
    })
  }

  assign(
    incident: IncidentRecord,
    expectedVersion: number,
    userId: string,
    now: Date,
    actor: MutationActor,
  ) {
    return this.mutate({
      actor,
      auditAction: 'incident.assigned',
      data: { assignedToUserId: userId },
      events: [
        {
          effectiveAt: now,
          message: 'Incident responder assigned.',
          metadata: { kind: 'assignment', userId },
          type: IncidentEventType.TECHNICIAN_ASSIGNED,
        },
      ],
      expectedVersion,
      incident,
      realtimeType: 'incident.assigned',
    })
  }

  transition(
    incident: IncidentRecord,
    expectedVersion: number,
    status: IncidentStatus,
    now: Date,
    actor: MutationActor,
    extra: {
      auditAction: string
      data?: Prisma.IncidentUncheckedUpdateManyInput
      events?: readonly IncidentEventDraft[]
      realtimeType?: IncidentRealtimeEventType
    } = { auditAction: 'incident.updated' },
  ) {
    return this.mutate({
      actor,
      auditAction: extra.auditAction,
      data: { ...extra.data, status },
      events: [
        {
          effectiveAt: now,
          message: `Status changed from ${incident.status} to ${status}.`,
          metadata: { fromStatus: incident.status, kind: 'status-change', toStatus: status },
          type: IncidentEventType.STATUS_CHANGED,
        },
        ...(extra.events ?? []),
      ],
      expectedVersion,
      incident,
      realtimeType: extra.realtimeType ?? 'incident.updated',
    })
  }

  update(
    incident: IncidentRecord,
    expectedVersion: number,
    data: Prisma.IncidentUncheckedUpdateManyInput,
    events: readonly IncidentEventDraft[],
    auditAction: string,
    actor: MutationActor,
    realtimeType: IncidentRealtimeEventType = 'incident.event.created',
  ) {
    return this.mutate({
      actor,
      auditAction,
      data,
      events,
      expectedVersion,
      incident,
      realtimeType,
    })
  }

  async attachAsset(
    incident: IncidentRecord,
    assetId: string,
    expectedVersion: number,
    now: Date,
    actor: MutationActor,
  ) {
    return this.prisma.$transaction(async (database) => {
      await database.incidentAsset.create({
        data: {
          assetId,
          attachedByUserId: actor.principal.userId,
          incidentId: incident.id,
          organizationId: incident.organizationId,
          siteId: incident.siteId,
        },
      })
      const updated = await this.mutateInTransaction(database, {
        actor,
        auditAction: 'incident.asset_attached',
        data: {},
        events: [
          {
            effectiveAt: now,
            message: 'Affected asset attached.',
            metadata: { assetId, kind: 'asset' },
            type: IncidentEventType.ASSET_ATTACHED,
          },
        ],
        expectedVersion,
        incident,
        realtimeType: 'incident.event.created',
      })
      if (!updated) throw new Error('INCIDENT_VERSION_CONFLICT')
      return updated
    })
  }

  async attachAlert(
    incident: IncidentRecord,
    alert: NonNullable<Awaited<ReturnType<IncidentsRepository['findAlert']>>>,
    expectedVersion: number,
    now: Date,
    actor: MutationActor,
  ) {
    return this.prisma.$transaction(async (database) => {
      await database.incidentAlert.create({
        data: {
          alertId: alert.id,
          assetId: alert.assetId,
          attachedByUserId: actor.principal.userId,
          incidentId: incident.id,
          organizationId: incident.organizationId,
          siteId: incident.siteId,
        },
      })
      await database.incidentAsset.createMany({
        data: [
          {
            assetId: alert.assetId,
            attachedByUserId: actor.principal.userId,
            incidentId: incident.id,
            organizationId: incident.organizationId,
            siteId: incident.siteId,
          },
        ],
        skipDuplicates: true,
      })
      const updated = await this.mutateInTransaction(database, {
        actor,
        auditAction: 'incident.alert_attached',
        data: {},
        events: [
          {
            effectiveAt: now,
            message: `Alert ${alert.title} attached.`,
            metadata: { alertId: alert.id, kind: 'alert' },
            type: IncidentEventType.ALERT_ATTACHED,
          },
          {
            effectiveAt: alert.triggeredAt,
            message: `${alert.title}: ${alert.triggerMetric} = ${alert.triggerValue} ${alert.triggerUnit}.`,
            metadata: { alertId: alert.id, kind: 'alert' },
            source: IncidentEventSource.SYSTEM,
            type: IncidentEventType.ALERT_TRIGGERED,
          },
          {
            effectiveAt: alert.triggeredAt,
            message: `${alert.asset.code} telemetry anomaly recorded from alert evidence.`,
            metadata: {
              assetId: alert.assetId,
              kind: 'telemetry-anomaly',
              measurement: alert.triggerMetric,
              unit: alert.triggerUnit,
              value: alert.triggerValue,
            },
            source: IncidentEventSource.SYSTEM,
            type: IncidentEventType.TELEMETRY_ANOMALY,
          },
        ],
        expectedVersion,
        incident,
        realtimeType: 'incident.event.created',
      })
      if (!updated) throw new Error('INCIDENT_VERSION_CONFLICT')
      return updated
    })
  }

  async linkWorkOrder(
    incident: IncidentRecord,
    workOrder: { assetId: string; id: string; number: string },
    now: Date,
    actor: MutationActor,
  ) {
    return this.prisma.$transaction(async (database) => {
      await database.incidentWorkOrder.create({
        data: {
          assetId: workOrder.assetId,
          incidentId: incident.id,
          linkedByUserId: actor.principal.userId,
          organizationId: incident.organizationId,
          siteId: incident.siteId,
          workOrderId: workOrder.id,
        },
      })
      const current = await database.incident.findUnique({
        select: incidentDetailSelect,
        where: { id: incident.id },
      })
      if (!current) return null
      return this.mutateInTransaction(database, {
        actor,
        auditAction: 'incident.work_order_created',
        data: {},
        events: [
          {
            effectiveAt: now,
            message: `${workOrder.number} created from incident.`,
            metadata: { kind: 'work-order', workOrderId: workOrder.id },
            type: IncidentEventType.WORK_ORDER_CREATED,
          },
        ],
        expectedVersion: current.version,
        incident: current,
        realtimeType: 'incident.event.created',
      })
    })
  }

  findCorrelationCandidates(
    organizationId: string,
    siteId: string,
    assetId: string,
    from: Date,
    to: Date,
  ) {
    return this.prisma.incident.findMany({
      orderBy: [{ startedAt: 'desc' }, { id: 'desc' }],
      select: incidentSummarySelect,
      take: 10,
      where: {
        organizationId,
        siteId,
        startedAt: { gte: from, lte: to },
        status: {
          in: [IncidentStatus.OPEN, IncidentStatus.INVESTIGATING, IncidentStatus.MITIGATED],
        },
        OR: [{ primaryAssetId: assetId }, { assets: { some: { assetId } } }],
      },
    })
  }

  async health(organizationId: string, siteId: string) {
    const [openIncidents, criticalIncidents, acknowledged, resolved, byAsset, byRootCause] =
      await Promise.all([
        this.prisma.incident.count({
          where: { organizationId, siteId, status: { not: IncidentStatus.RESOLVED } },
        }),
        this.prisma.incident.count({
          where: {
            organizationId,
            severity: 'CRITICAL',
            siteId,
            status: { not: IncidentStatus.RESOLVED },
          },
        }),
        this.prisma.incident.findMany({
          select: { acknowledgedAt: true, detectedAt: true },
          take: 1_000,
          where: { acknowledgedAt: { not: null }, organizationId, siteId },
        }),
        this.prisma.incident.findMany({
          select: { resolvedAt: true, startedAt: true },
          take: 1_000,
          where: { organizationId, resolvedAt: { not: null }, siteId },
        }),
        this.prisma.incident.groupBy({
          _count: { _all: true },
          by: ['primaryAssetId'],
          orderBy: { _count: { primaryAssetId: 'desc' } },
          take: 5,
          where: { organizationId, siteId },
        }),
        this.prisma.incident.groupBy({
          _count: { _all: true },
          by: ['rootCauseCategory'],
          orderBy: { _count: { rootCauseCategory: 'desc' } },
          take: 9,
          where: { organizationId, rootCauseCategory: { not: null }, siteId },
        }),
      ])
    const assets = await this.prisma.asset.findMany({
      select: { code: true, id: true, name: true },
      where: { id: { in: byAsset.map((item) => item.primaryAssetId) }, organizationId, siteId },
    })
    const acknowledgeDurations = acknowledged.flatMap((item) =>
      item.acknowledgedAt
        ? [(item.acknowledgedAt.getTime() - item.detectedAt.getTime()) / 1_000]
        : [],
    )
    const resolveDurations = resolved.flatMap((item) =>
      item.resolvedAt ? [(item.resolvedAt.getTime() - item.startedAt.getTime()) / 1_000] : [],
    )
    return {
      criticalIncidents,
      incidentsByAsset: byAsset.flatMap((item) => {
        const asset = assets.find((candidate) => candidate.id === item.primaryAssetId)
        return asset ? [{ ...asset, incidentCount: item._count._all }] : []
      }),
      incidentsByRootCause: byRootCause.map((item) => ({
        category: item.rootCauseCategory,
        incidentCount: item._count._all,
      })),
      meanTimeToAcknowledgeSeconds: average(acknowledgeDurations),
      meanTimeToResolveSeconds: average(resolveDurations),
      openIncidents,
      sample: { acknowledged: acknowledgeDurations.length, resolved: resolveDurations.length },
    }
  }

  listPendingOutbox(limit = 20) {
    return this.prisma.outboxEvent.findMany({
      orderBy: [{ occurredAt: 'asc' }, { id: 'asc' }],
      take: limit,
      where: {
        availableAt: { lte: new Date() },
        publishedAt: null,
        type: { startsWith: 'incident.' },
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

  private mutate(input: Parameters<IncidentsRepository['mutateInTransaction']>[1]) {
    return this.prisma.$transaction((database) => this.mutateInTransaction(database, input))
  }

  private async mutateInTransaction(
    database: Prisma.TransactionClient,
    input: {
      actor: MutationActor
      auditAction: string
      data: Prisma.IncidentUncheckedUpdateManyInput
      events: readonly IncidentEventDraft[]
      expectedVersion: number
      incident: IncidentRecord
      realtimeType: IncidentRealtimeEventType
    },
  ): Promise<IncidentRecord | null> {
    const updated = await database.incident.updateMany({
      data: { ...input.data, version: { increment: 1 } },
      where: {
        id: input.incident.id,
        organizationId: input.incident.organizationId,
        siteId: input.incident.siteId,
        version: input.expectedVersion,
      },
    })
    if (updated.count !== 1) return null
    const incident = await database.incident.findUnique({
      select: incidentDetailSelect,
      where: { id: input.incident.id },
    })
    if (!incident) return null
    await this.createEvents(database, incident, input.events, input.actor.principal.userId)
    await this.audit.recordInTransaction(database, {
      action: input.auditAction,
      actorUserId: input.actor.principal.userId,
      authSessionId: input.actor.principal.sessionId,
      metadata: { eventTypes: input.events.map((event) => event.type), siteId: incident.siteId },
      organizationId: incident.organizationId,
      outcome: AuditOutcome.SUCCESS,
      targetId: incident.id,
      targetType: 'Incident',
      ...input.actor.metadata,
    })
    await this.enqueue(database, incident, input.realtimeType, input.actor.metadata.correlationId)
    return incident
  }

  private async createEvents(
    database: Prisma.TransactionClient,
    incident: Pick<IncidentRecord, 'id' | 'organizationId' | 'siteId'>,
    events: readonly IncidentEventDraft[],
    actorUserId: string,
  ): Promise<void> {
    if (events.length === 0) return
    await database.incidentEvent.createMany({
      data: events.map((event) => ({
        actorUserId: event.source === IncidentEventSource.SYSTEM ? null : actorUserId,
        effectiveAt: event.effectiveAt,
        incidentId: incident.id,
        message: event.message,
        metadata: event.metadata as unknown as Prisma.InputJsonValue,
        organizationId: incident.organizationId,
        siteId: incident.siteId,
        source: event.source ?? IncidentEventSource.USER,
        type: event.type,
      })),
    })
  }

  private async enqueue(
    database: Prisma.TransactionClient,
    incident: Pick<
      IncidentRecord,
      | 'assignedToUserId'
      | 'id'
      | 'organizationId'
      | 'primaryAssetId'
      | 'reference'
      | 'severity'
      | 'siteId'
      | 'status'
      | 'updatedAt'
      | 'version'
    >,
    type: IncidentRealtimeEventType,
    correlationId?: string,
  ): Promise<void> {
    const envelope: IncidentRealtimeEnvelope = {
      assetId: incident.primaryAssetId,
      correlationId: correlationId ?? randomUUID(),
      eventId: randomUUID(),
      occurredAt: new Date().toISOString(),
      organizationId: incident.organizationId,
      payload: {
        assignedToUserId: incident.assignedToUserId,
        incidentId: incident.id,
        primaryAssetId: incident.primaryAssetId,
        reference: incident.reference,
        severity: incident.severity,
        status: incident.status,
        updatedAt: incident.updatedAt.toISOString(),
        version: incident.version,
      },
      schemaVersion: 1,
      siteId: incident.siteId,
      type,
    }
    await database.outboxEvent.create({
      data: {
        aggregateId: incident.id,
        aggregateType: 'Incident',
        organizationId: incident.organizationId,
        payload: envelope as unknown as Prisma.InputJsonValue,
        siteId: incident.siteId,
        type,
      },
    })
  }
}

function average(values: readonly number[]): number | null {
  return values.length === 0
    ? null
    : Math.round(values.reduce((sum, value) => sum + value, 0) / values.length)
}
