'use client'

import { Badge } from '@industria/ui'
import { CheckCircle2, History, MessageSquareText, Wrench } from 'lucide-react'

import { EmptyState } from '@/components/common/empty-state'
import { ErrorState } from '@/components/common/error-state'
import { TableLoadingState } from '@/components/common/loading-state'
import { useAssetMaintenanceHistoryQuery } from '@/features/maintenance/queries'

const eventLabels = {
  ASSIGNED: 'Assignment changed',
  CANCELLED: 'Work order cancelled',
  CHECKLIST_UPDATED: 'Checklist updated',
  COMPLETED: 'Maintenance completed',
  CREATED: 'Manual work order created',
  GENERATED: 'Work order generated from plan',
  NOTE_ADDED: 'Maintenance note added',
  STATUS_CHANGED: 'Work-order status changed',
} as const

export function AssetMaintenanceHistory({
  assetId,
  organizationId,
  siteId,
}: {
  assetId: string
  organizationId: string
  siteId: string
}) {
  const history = useAssetMaintenanceHistoryQuery(organizationId, siteId, assetId)

  return (
    <section className="bg-card rounded-lg border" aria-labelledby="maintenance-history-title">
      <div className="border-b p-5 sm:p-6">
        <div className="flex items-center gap-2">
          <History aria-hidden="true" className="text-primary size-4" />
          <h2 className="font-semibold" id="maintenance-history-title">
            Maintenance history
          </h2>
        </div>
        <p className="text-muted-foreground mt-1 text-sm">
          Append-only work execution, checklist, assignment, note, and completion events.
        </p>
      </div>
      {history.isPending ? <TableLoadingState rows={4} /> : null}
      {history.isError ? (
        <ErrorState
          onRetry={() => void history.refetch()}
          title="Maintenance history unavailable"
        />
      ) : null}
      {history.data?.data.length === 0 ? (
        <EmptyState
          description="Maintenance activity for this Asset will appear here as work is created and executed."
          icon={Wrench}
          title="No maintenance history"
        />
      ) : null}
      {history.data && history.data.data.length > 0 ? (
        <ol className="divide-y px-5 sm:px-6">
          {history.data.data.map((event) => (
            <li
              className="grid gap-3 py-4 sm:grid-cols-[2.25rem_minmax(0,1fr)_auto]"
              key={event.id}
            >
              <div className="bg-muted text-muted-foreground grid size-9 place-items-center rounded-full border">
                {event.type === 'COMPLETED' ? (
                  <CheckCircle2 aria-hidden="true" className="size-4 text-emerald-700" />
                ) : event.type === 'NOTE_ADDED' ? (
                  <MessageSquareText aria-hidden="true" className="size-4" />
                ) : (
                  <Wrench aria-hidden="true" className="size-4" />
                )}
              </div>
              <div>
                <p className="text-sm font-medium">{eventLabels[event.type]}</p>
                <p className="text-muted-foreground mt-1 text-xs">
                  <span className="font-mono">{event.workOrder.number}</span> ·{' '}
                  {event.workOrder.title}
                </p>
                {event.note ? <p className="mt-2 text-sm leading-6">{event.note}</p> : null}
                {event.fromStatus && event.toStatus ? (
                  <p className="text-muted-foreground mt-2 text-xs">
                    {event.fromStatus.replace('_', ' ')} → {event.toStatus.replace('_', ' ')}
                  </p>
                ) : null}
              </div>
              <div className="flex items-start gap-2">
                <Badge className="font-mono text-[0.625rem]" variant="outline">
                  {event.type}
                </Badge>
                <time
                  className="text-muted-foreground text-xs whitespace-nowrap"
                  dateTime={event.occurredAt}
                >
                  {new Intl.DateTimeFormat(undefined, {
                    dateStyle: 'medium',
                    timeStyle: 'short',
                  }).format(new Date(event.occurredAt))}
                </time>
              </div>
            </li>
          ))}
        </ol>
      ) : null}
    </section>
  )
}
