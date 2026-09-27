import type { WorkOrderStatus } from '@prisma/client'

const TRANSITIONS: Readonly<Record<WorkOrderStatus, readonly WorkOrderStatus[]>> = {
  BLOCKED: ['PLANNED', 'IN_PROGRESS', 'CANCELLED'],
  CANCELLED: [],
  COMPLETED: [],
  IN_PROGRESS: ['BLOCKED', 'COMPLETED', 'CANCELLED'],
  OPEN: ['PLANNED', 'IN_PROGRESS', 'CANCELLED'],
  PLANNED: ['OPEN', 'IN_PROGRESS', 'BLOCKED', 'CANCELLED'],
}

export function canTransitionWorkOrder(from: WorkOrderStatus, to: WorkOrderStatus): boolean {
  return TRANSITIONS[from].includes(to)
}

export function incompleteRequiredChecklistItems(
  checklist: readonly { completed: boolean; required: boolean }[],
): number {
  return checklist.filter((item) => item.required && !item.completed).length
}

export function isActiveWorkOrderStatus(status: WorkOrderStatus): boolean {
  return (
    status === 'OPEN' || status === 'PLANNED' || status === 'IN_PROGRESS' || status === 'BLOCKED'
  )
}
