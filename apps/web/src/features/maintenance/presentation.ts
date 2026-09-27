import type {
  MaintenanceCondition,
  MaintenanceTiming,
  WorkOrderPriority,
  WorkOrderStatus,
} from '@/lib/api/contracts'

export const workOrderStatusPresentation: Readonly<
  Record<WorkOrderStatus, { className: string; label: string }>
> = {
  BLOCKED: { className: 'border-amber-300 bg-amber-50 text-amber-800', label: 'Blocked' },
  CANCELLED: { className: 'border-slate-300 bg-slate-100 text-slate-600', label: 'Cancelled' },
  COMPLETED: { className: 'border-emerald-300 bg-emerald-50 text-emerald-800', label: 'Completed' },
  IN_PROGRESS: { className: 'border-blue-300 bg-blue-50 text-blue-800', label: 'In progress' },
  OPEN: { className: 'border-sky-300 bg-sky-50 text-sky-800', label: 'Open' },
  PLANNED: { className: 'border-indigo-300 bg-indigo-50 text-indigo-800', label: 'Planned' },
}

export const maintenanceTimingPresentation: Readonly<
  Record<MaintenanceTiming, { className: string; label: string }>
> = {
  DUE_SOON: { className: 'border-amber-300 bg-amber-50 text-amber-800', label: 'Due soon' },
  MANUAL: { className: 'border-slate-300 bg-slate-50 text-slate-700', label: 'Manual' },
  NOT_DUE: { className: 'border-emerald-300 bg-emerald-50 text-emerald-800', label: 'On plan' },
  OVERDUE: { className: 'border-red-300 bg-red-50 text-red-800', label: 'Overdue' },
}

export const maintenanceConditionPresentation: Readonly<
  Record<MaintenanceCondition, { className: string; label: string }>
> = {
  DUE_SOON: { className: 'border-amber-300 bg-amber-50 text-amber-800', label: 'Due soon' },
  IN_MAINTENANCE: {
    className: 'border-blue-300 bg-blue-50 text-blue-800',
    label: 'In maintenance',
  },
  NOT_PLANNED: { className: 'border-slate-300 bg-slate-50 text-slate-600', label: 'Not planned' },
  OVERDUE: { className: 'border-red-300 bg-red-50 text-red-800', label: 'Overdue' },
  UP_TO_DATE: {
    className: 'border-emerald-300 bg-emerald-50 text-emerald-800',
    label: 'Up to date',
  },
}

export const workOrderPriorityPresentation: Readonly<
  Record<WorkOrderPriority, { className: string; label: string }>
> = {
  CRITICAL: { className: 'border-red-300 bg-red-50 text-red-800', label: 'Critical' },
  HIGH: { className: 'border-orange-300 bg-orange-50 text-orange-800', label: 'High' },
  LOW: { className: 'border-slate-300 bg-slate-50 text-slate-700', label: 'Low' },
  MEDIUM: { className: 'border-blue-300 bg-blue-50 text-blue-800', label: 'Medium' },
}

export function formatMaintenanceDue({
  dueAt,
  dueRuntimeHours,
}: {
  dueAt: string | null
  dueRuntimeHours: number | null
}): string {
  if (dueAt) {
    return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(new Date(dueAt))
  }
  if (dueRuntimeHours !== null) {
    return `${new Intl.NumberFormat().format(dueRuntimeHours)} runtime h`
  }
  return 'Manual trigger'
}
