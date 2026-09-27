import type {
  ComplianceCondition,
  InspectionDeadlineCategory,
  InspectionResult,
  InspectionTypeCategory,
} from '@/lib/api/contracts'

export const inspectionDeadlinePresentation: Readonly<
  Record<InspectionDeadlineCategory, { className: string; label: string }>
> = {
  DUE_SOON: { className: 'border-amber-300 bg-amber-50 text-amber-800', label: 'Due soon' },
  OVERDUE: { className: 'border-red-300 bg-red-50 text-red-800', label: 'Overdue' },
  SAFE: { className: 'border-emerald-300 bg-emerald-50 text-emerald-800', label: 'Safe' },
  WARNING: { className: 'border-yellow-300 bg-yellow-50 text-yellow-800', label: 'Warning' },
}

export const inspectionResultPresentation: Readonly<
  Record<InspectionResult, { className: string; label: string }>
> = {
  COMPLIANT: { className: 'border-emerald-300 bg-emerald-50 text-emerald-800', label: 'Compliant' },
  COMPLIANT_WITH_OBSERVATION: {
    className: 'border-blue-300 bg-blue-50 text-blue-800',
    label: 'Compliant with observation',
  },
  NON_COMPLIANT: { className: 'border-red-300 bg-red-50 text-red-800', label: 'Non-compliant' },
  OUT_OF_SERVICE: {
    className: 'border-rose-400 bg-rose-50 text-rose-900',
    label: 'Out of service',
  },
  TO_SCHEDULE: {
    className: 'border-violet-300 bg-violet-50 text-violet-800',
    label: 'To schedule',
  },
}

export const complianceConditionPresentation: Readonly<
  Record<ComplianceCondition, { className: string; label: string }>
> = {
  COMPLIANT: { className: 'border-emerald-300 bg-emerald-50 text-emerald-800', label: 'Compliant' },
  COMPLIANT_WITH_OBSERVATION: {
    className: 'border-blue-300 bg-blue-50 text-blue-800',
    label: 'Observation',
  },
  NON_COMPLIANT: { className: 'border-red-300 bg-red-50 text-red-800', label: 'Non-compliant' },
  NOT_APPLICABLE: {
    className: 'border-slate-300 bg-slate-50 text-slate-600',
    label: 'Not applicable',
  },
  OUT_OF_SERVICE: {
    className: 'border-rose-400 bg-rose-50 text-rose-900',
    label: 'Out of service',
  },
  TO_SCHEDULE: {
    className: 'border-violet-300 bg-violet-50 text-violet-800',
    label: 'To schedule',
  },
}

export const inspectionCategoryLabel: Readonly<Record<InspectionTypeCategory, string>> = {
  INTERNAL_INSPECTION: 'Internal inspection',
  PERIODIC_CONTROL: 'Periodic control',
  REQUALIFICATION: 'Requalification',
  VERIFICATION: 'Verification',
}

export function formatInspectionDate(value: string | null): string {
  if (!value) return '—'
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(new Date(value))
}

export function formatFrequency(value: number, unit: 'DAY' | 'MONTH' | 'YEAR'): string {
  const label = unit === 'DAY' ? 'day' : unit === 'MONTH' ? 'month' : 'year'
  return `Every ${value} ${label}${value === 1 ? '' : 's'}`
}
