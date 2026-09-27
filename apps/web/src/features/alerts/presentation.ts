import type { AlertComparisonOperator, AlertSeverity, AlertStatus } from '@/lib/api/contracts'

export const alertSeverityPresentation: Record<
  AlertSeverity,
  { className: string; label: string }
> = {
  CRITICAL: {
    className: 'border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300',
    label: 'Critical',
  },
  HIGH: {
    className: 'border-red-500/30 bg-red-500/10 text-red-700 dark:text-red-300',
    label: 'High',
  },
  INFO: {
    className: 'border-blue-500/30 bg-blue-500/10 text-blue-700 dark:text-blue-300',
    label: 'Info',
  },
  WARNING: {
    className: 'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300',
    label: 'Warning',
  },
}

export const alertStatusPresentation: Record<AlertStatus, { className: string; label: string }> = {
  ACKNOWLEDGED: {
    className: 'border-blue-500/30 bg-blue-500/10 text-blue-700 dark:text-blue-300',
    label: 'Acknowledged',
  },
  ACTIVE: {
    className: 'border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300',
    label: 'Active',
  },
  RESOLVED: {
    className: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
    label: 'Resolved',
  },
}

export const alertOperatorLabel: Record<AlertComparisonOperator, string> = {
  EQ: '=',
  GT: '>',
  GTE: '>=',
  LT: '<',
  LTE: '<=',
  NEQ: '!=',
}

export function formatAlertDuration(seconds: number): string {
  if (seconds < 60) return `${seconds}s`
  if (seconds < 3_600) return `${Math.round(seconds / 60)}m`
  return `${Math.round(seconds / 3_600)}h`
}

export function formatAcknowledgeDuration(seconds: number | null): string {
  return seconds === null ? 'No data' : formatAlertDuration(seconds)
}
