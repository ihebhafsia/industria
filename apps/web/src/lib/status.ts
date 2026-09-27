import type { AssetCriticality, OperationalStatus } from '@/lib/api/contracts'

interface StatusPresentation {
  className: string
  dotClassName: string
  label: string
}

export const operationalStatusPresentation: Readonly<
  Record<OperationalStatus, StatusPresentation>
> = {
  FAULT: {
    className: 'border-status-fault-border bg-status-fault-muted text-status-fault-foreground',
    dotClassName: 'bg-status-fault',
    label: 'Fault',
  },
  MAINTENANCE: {
    className:
      'border-status-maintenance-border bg-status-maintenance-muted text-status-maintenance-foreground',
    dotClassName: 'bg-status-maintenance',
    label: 'Maintenance',
  },
  OFFLINE: {
    className:
      'border-status-offline-border bg-status-offline-muted text-status-offline-foreground',
    dotClassName: 'bg-status-offline',
    label: 'Offline',
  },
  RUNNING: {
    className:
      'border-status-running-border bg-status-running-muted text-status-running-foreground',
    dotClassName: 'bg-status-running',
    label: 'Running',
  },
  STOPPED: {
    className:
      'border-status-stopped-border bg-status-stopped-muted text-status-stopped-foreground',
    dotClassName: 'bg-status-stopped',
    label: 'Stopped',
  },
  WARNING: {
    className:
      'border-status-warning-border bg-status-warning-muted text-status-warning-foreground',
    dotClassName: 'bg-status-warning',
    label: 'Warning',
  },
}

export const criticalityPresentation: Readonly<
  Record<AssetCriticality, Pick<StatusPresentation, 'className' | 'label'>>
> = {
  CRITICAL: {
    className:
      'border-transparent bg-criticality-critical-muted text-criticality-critical-foreground',
    label: 'Critical',
  },
  HIGH: {
    className: 'border-transparent bg-criticality-high-muted text-criticality-high-foreground',
    label: 'High',
  },
  LOW: {
    className: 'border-transparent bg-criticality-low-muted text-criticality-low-foreground',
    label: 'Low',
  },
  MEDIUM: {
    className: 'border-transparent bg-criticality-medium-muted text-criticality-medium-foreground',
    label: 'Medium',
  },
}
