import { Badge } from '@industria/ui'
import { CalendarClock, ClipboardCheck, FileCheck2 } from 'lucide-react'

import type { ComplianceTwinAssetSummary } from '@/lib/api/contracts'

import { complianceConditionPresentation } from '@/features/inspections/presentation'

export function ComplianceSummaryCard({ summary }: { summary: ComplianceTwinAssetSummary | null }) {
  if (!summary) {
    return (
      <section className="bg-muted/35 rounded-md border p-4">
        <div className="flex items-center gap-2">
          <ClipboardCheck aria-hidden="true" className="text-muted-foreground size-4" />
          <h3 className="text-sm font-semibold">Compliance summary</h3>
        </div>
        <p className="text-muted-foreground mt-2 text-xs leading-5">
          No inspection requirement is projected for this Asset.
        </p>
      </section>
    )
  }
  const view = complianceConditionPresentation[summary.condition]
  return (
    <section
      aria-labelledby={`compliance-${summary.assetId}`}
      className="bg-muted/35 rounded-md border p-4"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2">
          <ClipboardCheck aria-hidden="true" className="text-primary size-4" />
          <h3 className="text-sm font-semibold" id={`compliance-${summary.assetId}`}>
            Compliance summary
          </h3>
        </div>
        <Badge className={view.className} variant="outline">
          {view.label}
        </Badge>
      </div>
      <p className="text-muted-foreground mt-3 text-xs leading-5">{summary.reason}</p>
      <dl className="mt-3 grid grid-cols-2 gap-3 text-xs">
        <div>
          <dt className="text-muted-foreground">Next inspection</dt>
          <dd className="mt-1 font-medium">
            {summary.nextInspectionAt
              ? new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(
                  new Date(summary.nextInspectionAt),
                )
              : 'Not scheduled'}
          </dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Evidence</dt>
          <dd className="mt-1 font-mono text-sm font-semibold">{summary.documentCount}</dd>
        </div>
      </dl>
      {summary.expiredDocumentCount > 0 ? (
        <p className="mt-3 flex items-center gap-2 text-xs font-semibold text-red-700">
          <FileCheck2 aria-hidden="true" className="size-4" />
          {summary.expiredDocumentCount} expired document(s)
        </p>
      ) : summary.nextInspectionAt ? (
        <p className="text-muted-foreground mt-3 flex items-center gap-2 text-xs">
          <CalendarClock aria-hidden="true" className="size-4" />
          Deadline uses the Site calendar and configured thresholds.
        </p>
      ) : null}
    </section>
  )
}
