import { Inject, Injectable } from '@nestjs/common'
import { MaintenanceEventType, Prisma, WorkOrderStatus } from '@prisma/client'

import { decodeCursor, toCursorPage } from '../../common/pagination/cursor-pagination'
import { PrismaService } from '../../database/prisma.service'

import type {
  MaintenanceHistoryQuery,
  MaintenancePlanListQuery,
  WorkOrderListQuery,
} from '../dto/maintenance-query'

export interface ChecklistItem {
  completed: boolean
  completedAt: string | null
  id: string
  label: string
  required: boolean
}

export interface CreatePlanRecord {
  assetId: string
  calendarIntervalUnit?: 'DAY' | 'WEEK' | 'MONTH' | 'YEAR'
  calendarIntervalValue?: number
  checklist: readonly ChecklistItem[]
  currentRuntimeHours?: number
  defaultAssigneeMembershipId?: string | null
  defaultPriority: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL'
  description?: string | null
  leadTimeDays: number
  name: string
  nextDueAt?: Date
  nextDueRuntimeHours?: number
  runtimeIntervalHours?: number
  runtimeLeadHours?: number
  scheduleTimezone: string
  scheduleType: 'CALENDAR' | 'RUNTIME' | 'MANUAL'
}

export interface CreateWorkOrderRecord {
  assetId: string
  assignedMembershipId?: string | null
  checklist: readonly ChecklistItem[]
  createdByMembershipId?: string | null
  description?: string | null
  dueAt?: Date | null
  dueRuntimeHours?: number | null
  maintenancePlanId?: string
  planSnapshot?: Prisma.InputJsonValue
  planVersion?: number
  priority: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL'
  scheduledAt?: Date | null
  source: 'PLAN' | 'MANUAL'
  title: string
}

export interface CompletePlanUpdate {
  id: string
  nextDueAt?: Date
  nextDueRuntimeHours?: number
  runtimeAtLastCompletion?: number
}

const planSelect = {
  assetId: true,
  calendarIntervalUnit: true,
  calendarIntervalValue: true,
  checklistTemplate: true,
  createdAt: true,
  currentRuntimeHours: true,
  defaultAssigneeMembershipId: true,
  defaultPriority: true,
  description: true,
  id: true,
  leadTimeDays: true,
  name: true,
  nextDueAt: true,
  nextDueRuntimeHours: true,
  organizationId: true,
  runtimeAtLastCompletion: true,
  runtimeIntervalHours: true,
  runtimeLeadHours: true,
  scheduleTimezone: true,
  scheduleType: true,
  siteId: true,
  status: true,
  updatedAt: true,
  version: true,
} satisfies Prisma.MaintenancePlanSelect

const workOrderSelect = {
  assetId: true,
  assignedMembershipId: true,
  checklist: true,
  completedAt: true,
  completedByMembershipId: true,
  completionSummary: true,
  createdAt: true,
  createdByMembershipId: true,
  description: true,
  dueAt: true,
  dueRuntimeHours: true,
  id: true,
  maintenancePlan: {
    select: {
      currentRuntimeHours: true,
      id: true,
      name: true,
      runtimeLeadHours: true,
      scheduleType: true,
    },
  },
  maintenancePlanId: true,
  number: true,
  organizationId: true,
  planSnapshot: true,
  planVersion: true,
  priority: true,
  scheduledAt: true,
  siteId: true,
  source: true,
  status: true,
  title: true,
  updatedAt: true,
  version: true,
} satisfies Prisma.WorkOrderSelect

const eventSelect = {
  actorMembershipId: true,
  assetId: true,
  fromStatus: true,
  id: true,
  metadata: true,
  note: true,
  occurredAt: true,
  organizationId: true,
  siteId: true,
  toStatus: true,
  type: true,
  workOrder: { select: { number: true, title: true } },
  workOrderId: true,
} satisfies Prisma.MaintenanceEventSelect

type PlanRow = Prisma.MaintenancePlanGetPayload<{ select: typeof planSelect }>
type WorkOrderRow = Prisma.WorkOrderGetPayload<{ select: typeof workOrderSelect }>
type EventRow = Prisma.MaintenanceEventGetPayload<{ select: typeof eventSelect }>

function numberOrNull(value: Prisma.Decimal | null): number | null {
  return value === null ? null : value.toNumber()
}

function parseChecklist(value: Prisma.JsonValue): ChecklistItem[] {
  if (!Array.isArray(value)) return []
  return value.flatMap((candidate) => {
    if (candidate === null || Array.isArray(candidate) || typeof candidate !== 'object') return []
    const item = candidate as Prisma.JsonObject
    if (
      typeof item.id !== 'string' ||
      typeof item.label !== 'string' ||
      typeof item.required !== 'boolean' ||
      typeof item.completed !== 'boolean'
    ) {
      return []
    }
    return [
      {
        completed: item.completed,
        completedAt: typeof item.completedAt === 'string' ? item.completedAt : null,
        id: item.id,
        label: item.label,
        required: item.required,
      },
    ]
  })
}

function toPlan(row: PlanRow) {
  return {
    ...row,
    checklist: parseChecklist(row.checklistTemplate),
    checklistTemplate: undefined,
    currentRuntimeHours: numberOrNull(row.currentRuntimeHours),
    nextDueRuntimeHours: numberOrNull(row.nextDueRuntimeHours),
    runtimeAtLastCompletion: numberOrNull(row.runtimeAtLastCompletion),
    runtimeIntervalHours: numberOrNull(row.runtimeIntervalHours),
    runtimeLeadHours: numberOrNull(row.runtimeLeadHours),
  }
}

function toWorkOrder(row: WorkOrderRow) {
  return {
    ...row,
    checklist: parseChecklist(row.checklist),
    dueRuntimeHours: numberOrNull(row.dueRuntimeHours),
    maintenancePlan:
      row.maintenancePlan === null
        ? null
        : {
            ...row.maintenancePlan,
            currentRuntimeHours: numberOrNull(row.maintenancePlan.currentRuntimeHours),
            runtimeLeadHours: numberOrNull(row.maintenancePlan.runtimeLeadHours),
          },
  }
}

function toEvent(row: EventRow) {
  return row
}

@Injectable()
export class MaintenanceRepository {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async findPlan(organizationId: string, siteId: string, planId: string) {
    const row = await this.prisma.maintenancePlan.findFirst({
      select: planSelect,
      where: { id: planId, organizationId, siteId },
    })
    return row === null ? null : toPlan(row)
  }

  async listPlans(organizationId: string, siteId: string, query: MaintenancePlanListQuery) {
    const scope = [
      `organizations/${organizationId}/sites/${siteId}/maintenance/plans`,
      query.assetId ?? 'all-assets',
      query.scheduleType ?? 'all-schedules',
      query.status ?? 'all-statuses',
      query.timing ?? 'all-timings',
    ].join('/')
    const after = decodeCursor(query.cursor, scope)
    const rows = await this.prisma.maintenancePlan.findMany({
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      select: planSelect,
      take: query.limit + 1,
      where: {
        organizationId,
        siteId,
        ...(query.assetId ? { assetId: query.assetId } : {}),
        ...(query.scheduleType ? { scheduleType: query.scheduleType } : {}),
        ...(query.status ? { status: query.status } : {}),
        ...(after
          ? {
              OR: [
                { createdAt: { gt: after.createdAt } },
                { createdAt: after.createdAt, id: { gt: after.id } },
              ],
            }
          : {}),
      },
    })
    const page = toCursorPage(rows, query.limit, scope)
    return { ...page, data: page.data.map(toPlan) }
  }

  async listAllActivePlans(organizationId: string, siteId: string) {
    const rows = await this.prisma.maintenancePlan.findMany({
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      select: planSelect,
      where: { organizationId, siteId, status: 'ACTIVE' },
    })
    return rows.map(toPlan)
  }

  async createPlan(organizationId: string, siteId: string, input: CreatePlanRecord) {
    const row = await this.prisma.maintenancePlan.create({
      data: {
        assetId: input.assetId,
        checklistTemplate: input.checklist as unknown as Prisma.InputJsonValue,
        defaultPriority: input.defaultPriority,
        leadTimeDays: input.leadTimeDays,
        name: input.name,
        organizationId,
        scheduleTimezone: input.scheduleTimezone,
        scheduleType: input.scheduleType,
        siteId,
        ...(input.calendarIntervalUnit ? { calendarIntervalUnit: input.calendarIntervalUnit } : {}),
        ...(input.calendarIntervalValue
          ? { calendarIntervalValue: input.calendarIntervalValue }
          : {}),
        ...(input.currentRuntimeHours !== undefined
          ? { currentRuntimeHours: input.currentRuntimeHours }
          : {}),
        ...(input.defaultAssigneeMembershipId !== undefined
          ? { defaultAssigneeMembershipId: input.defaultAssigneeMembershipId }
          : {}),
        ...(input.description !== undefined ? { description: input.description } : {}),
        ...(input.nextDueAt ? { nextDueAt: input.nextDueAt } : {}),
        ...(input.nextDueRuntimeHours !== undefined
          ? { nextDueRuntimeHours: input.nextDueRuntimeHours }
          : {}),
        ...(input.runtimeIntervalHours !== undefined
          ? { runtimeIntervalHours: input.runtimeIntervalHours }
          : {}),
        ...(input.runtimeLeadHours !== undefined
          ? { runtimeLeadHours: input.runtimeLeadHours }
          : {}),
      },
      select: planSelect,
    })
    return toPlan(row)
  }

  async updateRuntime(
    organizationId: string,
    siteId: string,
    planId: string,
    expectedVersion: number,
    currentRuntimeHours: number,
  ) {
    const result = await this.prisma.maintenancePlan.updateMany({
      data: { currentRuntimeHours, version: { increment: 1 } },
      where: {
        id: planId,
        organizationId,
        scheduleType: 'RUNTIME',
        siteId,
        status: 'ACTIVE',
        version: expectedVersion,
      },
    })
    return result.count === 1
  }

  async findWorkOrder(organizationId: string, siteId: string, workOrderId: string) {
    const row = await this.prisma.workOrder.findFirst({
      select: workOrderSelect,
      where: { id: workOrderId, organizationId, siteId },
    })
    return row === null ? null : toWorkOrder(row)
  }

  async listWorkOrders(organizationId: string, siteId: string, query: WorkOrderListQuery) {
    const scope = [
      `organizations/${organizationId}/sites/${siteId}/maintenance/work-orders`,
      query.assetId ?? 'all-assets',
      query.assignedMembershipId ?? 'all-assignees',
      query.priority ?? 'all-priorities',
      query.search ?? 'no-search',
      query.status ?? 'all-statuses',
      query.timing ?? 'all-timings',
    ].join('/')
    const after = decodeCursor(query.cursor, scope)
    const rows = await this.prisma.workOrder.findMany({
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      select: workOrderSelect,
      take: query.limit + 1,
      where: {
        organizationId,
        siteId,
        ...(query.assetId ? { assetId: query.assetId } : {}),
        ...(query.assignedMembershipId ? { assignedMembershipId: query.assignedMembershipId } : {}),
        ...(query.priority ? { priority: query.priority } : {}),
        ...(query.status ? { status: query.status } : {}),
        ...(query.search
          ? {
              OR: [
                { number: { contains: query.search, mode: 'insensitive' } },
                { title: { contains: query.search, mode: 'insensitive' } },
              ],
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
    const page = toCursorPage(rows, query.limit, scope)
    return { ...page, data: page.data.map(toWorkOrder) }
  }

  async listAllWorkOrders(organizationId: string, siteId: string) {
    const rows = await this.prisma.workOrder.findMany({
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      select: workOrderSelect,
      where: { organizationId, siteId },
    })
    return rows.map(toWorkOrder)
  }

  async createWorkOrder(
    organizationId: string,
    siteId: string,
    year: number,
    input: CreateWorkOrderRecord,
    generated: boolean,
  ) {
    return this.prisma.$transaction(async (database) => {
      const number = await this.allocateNumber(database, organizationId, siteId, year)
      const created = await database.workOrder.create({
        data: {
          assetId: input.assetId,
          checklist: input.checklist as unknown as Prisma.InputJsonValue,
          number,
          organizationId,
          priority: input.priority,
          siteId,
          source: input.source,
          title: input.title,
          ...(input.assignedMembershipId !== undefined
            ? { assignedMembershipId: input.assignedMembershipId }
            : {}),
          ...(input.createdByMembershipId !== undefined
            ? { createdByMembershipId: input.createdByMembershipId }
            : {}),
          ...(input.description !== undefined ? { description: input.description } : {}),
          ...(input.dueAt !== undefined ? { dueAt: input.dueAt } : {}),
          ...(input.dueRuntimeHours !== undefined
            ? { dueRuntimeHours: input.dueRuntimeHours }
            : {}),
          ...(input.maintenancePlanId ? { maintenancePlanId: input.maintenancePlanId } : {}),
          ...(input.planSnapshot ? { planSnapshot: input.planSnapshot } : {}),
          ...(input.planVersion ? { planVersion: input.planVersion } : {}),
          ...(input.scheduledAt !== undefined ? { scheduledAt: input.scheduledAt } : {}),
        },
        select: workOrderSelect,
      })
      await database.maintenanceEvent.create({
        data: {
          assetId: input.assetId,
          organizationId,
          siteId,
          type: generated ? MaintenanceEventType.GENERATED : MaintenanceEventType.CREATED,
          workOrderId: created.id,
          ...(input.createdByMembershipId !== undefined
            ? { actorMembershipId: input.createdByMembershipId }
            : {}),
        },
      })
      return toWorkOrder(created)
    })
  }

  async assignWorkOrder({
    assignedMembershipId,
    actorMembershipId,
    expectedVersion,
    organizationId,
    scheduledAt,
    siteId,
    workOrderId,
  }: {
    actorMembershipId: string
    assignedMembershipId: string | null
    expectedVersion: number
    organizationId: string
    scheduledAt?: Date | null
    siteId: string
    workOrderId: string
  }) {
    return this.prisma.$transaction(async (database) => {
      const current = await database.workOrder.findFirst({
        select: { assetId: true, assignedMembershipId: true },
        where: { id: workOrderId, organizationId, siteId },
      })
      if (current === null) return false
      const result = await database.workOrder.updateMany({
        data: {
          assignedMembershipId,
          version: { increment: 1 },
          ...(scheduledAt !== undefined ? { scheduledAt } : {}),
        },
        where: {
          id: workOrderId,
          organizationId,
          siteId,
          status: { in: ['OPEN', 'PLANNED', 'IN_PROGRESS', 'BLOCKED'] },
          version: expectedVersion,
        },
      })
      if (result.count !== 1) return false
      await database.maintenanceEvent.create({
        data: {
          actorMembershipId,
          assetId: current.assetId,
          metadata: {
            assignedMembershipId,
            previousAssignedMembershipId: current.assignedMembershipId,
          },
          organizationId,
          siteId,
          type: MaintenanceEventType.ASSIGNED,
          workOrderId,
        },
      })
      return true
    })
  }

  async updateChecklist({
    actorMembershipId,
    checklist,
    expectedVersion,
    organizationId,
    siteId,
    workOrderId,
  }: {
    actorMembershipId: string
    checklist: readonly ChecklistItem[]
    expectedVersion: number
    organizationId: string
    siteId: string
    workOrderId: string
  }) {
    return this.prisma.$transaction(async (database) => {
      const current = await database.workOrder.findFirst({
        select: { assetId: true },
        where: { id: workOrderId, organizationId, siteId },
      })
      if (current === null) return false
      const result = await database.workOrder.updateMany({
        data: {
          checklist: checklist as unknown as Prisma.InputJsonValue,
          version: { increment: 1 },
        },
        where: {
          id: workOrderId,
          organizationId,
          siteId,
          status: { in: ['OPEN', 'PLANNED', 'IN_PROGRESS', 'BLOCKED'] },
          version: expectedVersion,
        },
      })
      if (result.count !== 1) return false
      await database.maintenanceEvent.create({
        data: {
          actorMembershipId,
          assetId: current.assetId,
          metadata: { completedItems: checklist.filter(({ completed }) => completed).length },
          organizationId,
          siteId,
          type: MaintenanceEventType.CHECKLIST_UPDATED,
          workOrderId,
        },
      })
      return true
    })
  }

  async transitionWorkOrder({
    actorMembershipId,
    completionSummary,
    expectedVersion,
    fromStatus,
    organizationId,
    planUpdate,
    siteId,
    toStatus,
    workOrderId,
  }: {
    actorMembershipId: string
    completionSummary?: string
    expectedVersion: number
    fromStatus: WorkOrderStatus
    organizationId: string
    planUpdate?: CompletePlanUpdate
    siteId: string
    toStatus: WorkOrderStatus
    workOrderId: string
  }) {
    return this.prisma.$transaction(async (database) => {
      const current = await database.workOrder.findFirst({
        select: { assetId: true },
        where: { id: workOrderId, organizationId, siteId, status: fromStatus },
      })
      if (current === null) return false
      const completed = toStatus === WorkOrderStatus.COMPLETED
      const result = await database.workOrder.updateMany({
        data: {
          completedAt: completed ? new Date() : null,
          completedByMembershipId: completed ? actorMembershipId : null,
          completionSummary: completed ? (completionSummary ?? null) : null,
          status: toStatus,
          version: { increment: 1 },
        },
        where: { id: workOrderId, organizationId, siteId, version: expectedVersion },
      })
      if (result.count !== 1) return false

      if (planUpdate) {
        await database.maintenancePlan.update({
          data: {
            version: { increment: 1 },
            ...(planUpdate.nextDueAt ? { nextDueAt: planUpdate.nextDueAt } : {}),
            ...(planUpdate.nextDueRuntimeHours !== undefined
              ? { nextDueRuntimeHours: planUpdate.nextDueRuntimeHours }
              : {}),
            ...(planUpdate.runtimeAtLastCompletion !== undefined
              ? { runtimeAtLastCompletion: planUpdate.runtimeAtLastCompletion }
              : {}),
          },
          where: { id: planUpdate.id },
        })
      }

      await database.maintenanceEvent.create({
        data: {
          actorMembershipId,
          assetId: current.assetId,
          fromStatus,
          organizationId,
          siteId,
          toStatus,
          type: completed
            ? MaintenanceEventType.COMPLETED
            : toStatus === WorkOrderStatus.CANCELLED
              ? MaintenanceEventType.CANCELLED
              : MaintenanceEventType.STATUS_CHANGED,
          workOrderId,
        },
      })
      return true
    })
  }

  async addNote({
    actorMembershipId,
    assetId,
    note,
    organizationId,
    siteId,
    workOrderId,
  }: {
    actorMembershipId: string
    assetId: string
    note: string
    organizationId: string
    siteId: string
    workOrderId: string
  }) {
    const row = await this.prisma.maintenanceEvent.create({
      data: {
        actorMembershipId,
        assetId,
        note,
        organizationId,
        siteId,
        type: MaintenanceEventType.NOTE_ADDED,
        workOrderId,
      },
      select: eventSelect,
    })
    return toEvent(row)
  }

  async listAssetHistory(
    organizationId: string,
    siteId: string,
    assetId: string,
    query: MaintenanceHistoryQuery,
  ) {
    const scope = `organizations/${organizationId}/sites/${siteId}/assets/${assetId}/maintenance-history`
    const after = decodeCursor(query.cursor, scope)
    const rows = await this.prisma.maintenanceEvent.findMany({
      orderBy: [{ occurredAt: 'desc' }, { id: 'desc' }],
      select: eventSelect,
      take: query.limit + 1,
      where: {
        assetId,
        organizationId,
        siteId,
        ...(after
          ? {
              OR: [
                { occurredAt: { lt: after.createdAt } },
                { occurredAt: after.createdAt, id: { lt: after.id } },
              ],
            }
          : {}),
      },
    })
    const cursorRows = rows.map((row) => ({ ...row, createdAt: row.occurredAt }))
    const page = toCursorPage(cursorRows, query.limit, scope)
    return {
      ...page,
      data: page.data.map(({ createdAt, ...row }) => {
        void createdAt
        return toEvent(row)
      }),
    }
  }

  private async allocateNumber(
    database: Prisma.TransactionClient,
    organizationId: string,
    siteId: string,
    year: number,
  ): Promise<string> {
    const counter = await database.workOrderCounter.upsert({
      create: { nextNumber: 2, organizationId, siteId, year },
      update: { nextNumber: { increment: 1 } },
      where: { organizationId_siteId_year: { organizationId, siteId, year } },
    })
    return `WO-${year}-${String(counter.nextNumber - 1).padStart(4, '0')}`
  }
}
