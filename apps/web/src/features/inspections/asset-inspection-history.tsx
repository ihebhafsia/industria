'use client'

import { Badge } from '@industria/ui'
import { ClipboardCheck } from 'lucide-react'

import { EmptyState } from '@/components/common/empty-state'
import { ErrorState } from '@/components/common/error-state'
import { TableLoadingState } from '@/components/common/loading-state'
import {
  formatInspectionDate,
  inspectionDeadlinePresentation,
  inspectionResultPresentation,
} from '@/features/inspections/presentation'
import { useAssetInspectionHistoryQuery } from '@/features/inspections/queries'

export function AssetInspectionHistory({
  assetId,
  organizationId,
  siteId,
}: {
  assetId: string
  organizationId: string
  siteId: string
}) {
  const history = useAssetInspectionHistoryQuery(organizationId, siteId, assetId)
  return (
    <section className="bg-card overflow-hidden rounded-lg border">
      <div className="border-b px-5 py-4">
        <h2 className="text-sm font-semibold">Inspection history</h2>
        <p className="text-muted-foreground mt-1 text-xs">
          Regulatory outcomes and upcoming obligations; operational status remains separate.
        </p>
      </div>
      {history.isPending ? <TableLoadingState rows={4} /> : null}
      {history.isError ? (
        <ErrorState onRetry={() => void history.refetch()} title="Inspection history unavailable" />
      ) : null}
      {history.data?.data.length === 0 ? (
        <EmptyState
          description="No inspection requirement has been assigned to this Asset."
          icon={ClipboardCheck}
          title="No inspection history"
        />
      ) : null}
      {history.data?.data.length ? (
        <ul className="divide-y">
          {history.data.data.map((inspection) => {
            const presentation = inspection.deadlineCategory
              ? inspectionDeadlinePresentation[inspection.deadlineCategory]
              : inspection.result
                ? inspectionResultPresentation[inspection.result]
                : null
            return (
              <li
                className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center"
                key={inspection.id}
              >
                <div className="min-w-0 flex-1">
                  <p className="font-mono text-xs font-semibold">
                    {inspection.inspectionType.code}
                  </p>
                  <p className="mt-1 text-sm font-medium">{inspection.inspectionType.name}</p>
                  <p className="text-muted-foreground mt-1 text-xs">
                    Due {formatInspectionDate(inspection.dueAt)} ·{' '}
                    {inspection.complianceDocuments.length} evidence file(s)
                  </p>
                </div>
                {presentation ? (
                  <Badge className={presentation.className} variant="outline">
                    {presentation.label}
                  </Badge>
                ) : null}
              </li>
            )
          })}
        </ul>
      ) : null}
    </section>
  )
}
