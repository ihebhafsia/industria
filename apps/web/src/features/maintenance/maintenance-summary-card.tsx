import { Badge } from '@industria/ui'
import { CalendarClock, Siren, Wrench } from 'lucide-react'

import type { MaintenanceTwinAssetSummary } from '@/lib/api/contracts'

import { maintenanceConditionPresentation } from '@/features/maintenance/presentation'

export function MaintenanceSummaryCard({
  summary,
}: {
  summary: MaintenanceTwinAssetSummary | null
}) {
  if (!summary) {
    return (
      <section className="bg-muted/35 rounded-md border p-4">
        <div className="flex items-center gap-2">
          <Wrench aria-hidden="true" className="text-muted-foreground size-4" />
          <h3 className="text-sm font-semibold">Maintenance summary</h3>
        </div>
        <p className="text-muted-foreground mt-2 text-xs leading-5">
          No computed maintenance projection is available for this Asset.
        </p>
      </section>
    )
  }

  const view = maintenanceConditionPresentation[summary.condition]
  return (
    <section
      className="bg-muted/35 rounded-md border p-4"
      aria-labelledby={`maintenance-${summary.assetId}`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2">
          <Wrench aria-hidden="true" className="text-primary size-4" />
          <h3 className="text-sm font-semibold" id={`maintenance-${summary.assetId}`}>
            Maintenance summary
          </h3>
        </div>
        <Badge className={view.className} variant="outline">
          {view.label}
        </Badge>
      </div>
      <p className="text-muted-foreground mt-3 text-xs leading-5">{summary.reason}</p>
      <dl className="mt-3 grid grid-cols-2 gap-3 text-xs">
        <div>
          <dt className="text-muted-foreground">Active work</dt>
          <dd className="mt-1 font-mono text-sm font-semibold">{summary.activeWorkOrderCount}</dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Next basis</dt>
          <dd className="mt-1 font-medium">
            {summary.nextDueAt
              ? new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(
                  new Date(summary.nextDueAt),
                )
              : summary.nextDueRuntimeHours !== null
                ? `${new Intl.NumberFormat().format(summary.nextDueRuntimeHours)} h`
                : 'Manual'}
          </dd>
        </div>
      </dl>
      {summary.hasOpenCriticalWorkOrder ? (
        <p className="mt-3 flex items-center gap-2 text-xs font-semibold text-red-700">
          <Siren aria-hidden="true" className="size-4" />
          Critical work order open
        </p>
      ) : summary.nextDueAt || summary.nextDueRuntimeHours !== null ? (
        <p className="text-muted-foreground mt-3 flex items-center gap-2 text-xs">
          <CalendarClock aria-hidden="true" className="size-4" />
          Due basis is computed by the maintenance service.
        </p>
      ) : null}
    </section>
  )
}
