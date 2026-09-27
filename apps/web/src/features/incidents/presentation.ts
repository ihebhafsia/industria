import type { IncidentSeverity, IncidentStatus } from '@/lib/api/contracts'

export const incidentSeverityPresentation: Record<
  IncidentSeverity,
  { className: string; label: string }
> = {
  CRITICAL: {
    className: 'border-rose-400/45 bg-rose-500/10 text-rose-700 dark:text-rose-300',
    label: 'Critical',
  },
  HIGH: {
    className: 'border-red-400/45 bg-red-500/10 text-red-700 dark:text-red-300',
    label: 'High',
  },
  LOW: {
    className: 'border-blue-400/45 bg-blue-500/10 text-blue-700 dark:text-blue-300',
    label: 'Low',
  },
  MEDIUM: {
    className: 'border-amber-400/45 bg-amber-500/10 text-amber-700 dark:text-amber-300',
    label: 'Medium',
  },
}

export const incidentStatusPresentation: Record<
  IncidentStatus,
  { className: string; label: string }
> = {
  INVESTIGATING: {
    className: 'border-violet-400/45 bg-violet-500/10 text-violet-700 dark:text-violet-300',
    label: 'Investigating',
  },
  MITIGATED: {
    className: 'border-emerald-400/45 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
    label: 'Mitigated',
  },
  OPEN: {
    className: 'border-rose-400/45 bg-rose-500/10 text-rose-700 dark:text-rose-300',
    label: 'Open',
  },
  RESOLVED: {
    className: 'border-slate-400/45 bg-slate-500/10 text-slate-700 dark:text-slate-300',
    label: 'Resolved',
  },
}

export function formatIncidentDuration(seconds: number | null): string {
  if (seconds === null) return 'No sample'
  if (seconds < 60) return `${seconds}s`
  const minutes = Math.round(seconds / 60)
  if (minutes < 60) return `${minutes}m`
  const hours = Math.floor(minutes / 60)
  return `${hours}h ${minutes % 60}m`
}
