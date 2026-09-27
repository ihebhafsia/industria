import type { MaintenanceTiming } from './maintenance-schedule'
import type { WorkOrderPriority, WorkOrderStatus } from '@prisma/client'

export type MaintenanceCondition =
  'NOT_PLANNED' | 'UP_TO_DATE' | 'DUE_SOON' | 'OVERDUE' | 'IN_MAINTENANCE'

export interface MaintenanceAssetProjection {
  activeWorkOrderCount: number
  condition: MaintenanceCondition
  hasOpenCriticalWorkOrder: boolean
  nextDueAt: string | null
  nextDueRuntimeHours: number | null
  reason: string
}

export function deriveMaintenanceProjection({
  plans,
  workOrders,
}: {
  plans: readonly {
    nextDueAt: Date | null
    nextDueRuntimeHours: number | null
    timing: MaintenanceTiming
  }[]
  workOrders: readonly {
    priority: WorkOrderPriority
    status: WorkOrderStatus
    timing: MaintenanceTiming
  }[]
}): MaintenanceAssetProjection {
  const active = workOrders.filter(
    ({ status }) =>
      status === 'OPEN' || status === 'PLANNED' || status === 'IN_PROGRESS' || status === 'BLOCKED',
  )
  const hasOpenCriticalWorkOrder = active.some(({ priority }) => priority === 'CRITICAL')
  const hasOverdue =
    plans.some(({ timing }) => timing === 'OVERDUE') ||
    active.some(({ timing }) => timing === 'OVERDUE')
  const hasDueSoon =
    plans.some(({ timing }) => timing === 'DUE_SOON') ||
    active.some(({ timing }) => timing === 'DUE_SOON')
  const inMaintenance = active.some(
    ({ status }) => status === 'IN_PROGRESS' || status === 'BLOCKED',
  )

  const condition: MaintenanceCondition = hasOverdue
    ? 'OVERDUE'
    : hasDueSoon
      ? 'DUE_SOON'
      : inMaintenance
        ? 'IN_MAINTENANCE'
        : plans.length === 0 && active.length === 0
          ? 'NOT_PLANNED'
          : 'UP_TO_DATE'

  const calendarDates = plans
    .map(({ nextDueAt }) => nextDueAt)
    .filter((value): value is Date => value !== null)
    .sort((left, right) => left.getTime() - right.getTime())
  const runtimeValues = plans
    .map(({ nextDueRuntimeHours }) => nextDueRuntimeHours)
    .filter((value): value is number => value !== null)
    .sort((left, right) => left - right)

  return {
    activeWorkOrderCount: active.length,
    condition,
    hasOpenCriticalWorkOrder,
    nextDueAt: calendarDates[0]?.toISOString() ?? null,
    nextDueRuntimeHours: runtimeValues[0] ?? null,
    reason:
      condition === 'OVERDUE'
        ? 'A maintenance plan or active work order is overdue.'
        : condition === 'DUE_SOON'
          ? 'Maintenance enters its configured lead window soon.'
          : condition === 'IN_MAINTENANCE'
            ? 'An assigned work order is in progress or blocked.'
            : condition === 'NOT_PLANNED'
              ? 'No active maintenance plan or work order exists.'
              : 'Active maintenance obligations are currently within plan.',
  }
}
