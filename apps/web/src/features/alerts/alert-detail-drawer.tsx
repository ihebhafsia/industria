'use client'

import { Badge, Button, Separator } from '@industria/ui'
import { ExternalLink, Radio, ShieldCheck, Siren } from 'lucide-react'
import Link from 'next/link'
import { useState } from 'react'

import type { AlertConditionGroup } from '@/lib/api/contracts'

import { DetailDrawer } from '@/components/common/detail-drawer'
import { ErrorState } from '@/components/common/error-state'
import { useAcknowledgeAlertMutation, useResolveAlertMutation } from '@/features/alerts/mutations'
import {
  alertOperatorLabel,
  alertSeverityPresentation,
  alertStatusPresentation,
} from '@/features/alerts/presentation'
import { useAlertQuery } from '@/features/alerts/queries'

function ConditionSummary({ group }: { group: AlertConditionGroup }) {
  return (
    <ul className="space-y-1.5">
      {group.conditions.map((condition, index) => (
        <li className="text-sm" key={index}>
          {index > 0 ? (
            <span className="text-muted-foreground mr-2 font-mono text-xs">{group.logic}</span>
          ) : null}
          {'metric' in condition ? (
            <span>
              <span className="font-mono">{condition.metric}</span>{' '}
              {alertOperatorLabel[condition.operator]} {condition.value} {condition.unit}
            </span>
          ) : (
            <div className="border-l pl-3">
              <ConditionSummary group={condition} />
            </div>
          )}
        </li>
      ))}
    </ul>
  )
}

export function AlertDetailDrawer({
  alertId,
  canAcknowledge,
  canCreateIncident,
  canResolve,
  onOpenChange,
  open,
  organizationId,
  siteId,
}: {
  alertId: string | null
  canAcknowledge: boolean
  canCreateIncident: boolean
  canResolve: boolean
  onOpenChange(open: boolean): void
  open: boolean
  organizationId: string
  siteId: string
}) {
  const alert = useAlertQuery(organizationId || undefined, alertId)
  const acknowledge = useAcknowledgeAlertMutation(organizationId, siteId)
  const resolve = useResolveAlertMutation(organizationId, siteId)
  const [resolutionNote, setResolutionNote] = useState('')
  const [error, setError] = useState<string | null>(null)

  return (
    <DetailDrawer
      description={
        alert.data ? `${alert.data.asset.code} · ${alert.data.rule.name}` : 'Loading alert evidence'
      }
      onOpenChange={onOpenChange}
      open={open}
      title={alert.data?.title ?? 'Alert detail'}
    >
      {alert.isPending ? (
        <p className="p-6 text-sm" role="status">
          Loading alert timeline…
        </p>
      ) : null}
      {alert.isError ? (
        <ErrorState onRetry={() => void alert.refetch()} title="Alert detail unavailable" />
      ) : null}
      {alert.data ? (
        <div className="space-y-6 p-6">
          <div className="flex flex-wrap gap-2">
            <Badge
              className={alertSeverityPresentation[alert.data.severity].className}
              variant="outline"
            >
              {alertSeverityPresentation[alert.data.severity].label}
            </Badge>
            <Badge
              className={alertStatusPresentation[alert.data.status].className}
              variant="outline"
            >
              {alertStatusPresentation[alert.data.status].label}
            </Badge>
          </div>

          <dl className="divide-y text-sm">
            <div className="grid grid-cols-[7rem_1fr] gap-3 py-2.5">
              <dt className="text-muted-foreground">Asset</dt>
              <dd className="font-medium">
                {alert.data.asset.code} — {alert.data.asset.name}
              </dd>
            </div>
            <div className="grid grid-cols-[7rem_1fr] gap-3 py-2.5">
              <dt className="text-muted-foreground">Triggered</dt>
              <dd>
                {new Intl.DateTimeFormat(undefined, {
                  dateStyle: 'medium',
                  timeStyle: 'medium',
                }).format(new Date(alert.data.triggeredAt))}
              </dd>
            </div>
            <div className="grid grid-cols-[7rem_1fr] gap-3 py-2.5">
              <dt className="text-muted-foreground">Snapshot</dt>
              <dd className="font-mono">
                {alert.data.triggerMetric} = {alert.data.triggerValue} {alert.data.triggerUnit}
              </dd>
            </div>
            <div className="grid grid-cols-[7rem_1fr] gap-3 py-2.5">
              <dt className="text-muted-foreground">Message</dt>
              <dd>{alert.data.message}</dd>
            </div>
          </dl>

          <section aria-labelledby="alert-condition-title">
            <h3 className="text-sm font-semibold" id="alert-condition-title">
              Rule condition snapshot
            </h3>
            <div className="bg-muted/45 mt-3 rounded-md border p-3">
              <ConditionSummary group={alert.data.thresholdSnapshot} />
            </div>
          </section>

          <section aria-labelledby="recent-telemetry-title">
            <h3
              className="flex items-center gap-2 text-sm font-semibold"
              id="recent-telemetry-title"
            >
              <Radio aria-hidden="true" className="size-4" /> Recent telemetry
            </h3>
            {alert.data.recentTelemetry.length > 0 ? (
              <ul className="mt-3 divide-y rounded-md border">
                {alert.data.recentTelemetry.map((reading) => (
                  <li
                    className="flex items-center justify-between gap-3 px-3 py-2 text-xs"
                    key={reading.measurement}
                  >
                    <span className="font-mono">{reading.measurement}</span>
                    <span>
                      {reading.value} {reading.unit} · {reading.quality}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-muted-foreground mt-2 text-sm">
                No current telemetry snapshot is available.
              </p>
            )}
          </section>

          <section aria-labelledby="alert-timeline-title">
            <h3 className="text-sm font-semibold" id="alert-timeline-title">
              Lifecycle timeline
            </h3>
            <ol className="mt-3 space-y-3 border-l pl-4">
              {alert.data.events.map((event) => (
                <li className="relative text-sm" key={event.id}>
                  <span
                    aria-hidden="true"
                    className="bg-primary absolute top-1.5 -left-[1.22rem] size-2 rounded-full"
                  />
                  <p className="font-medium">{event.type.replaceAll('_', ' ')}</p>
                  <p className="text-muted-foreground mt-0.5 text-xs">
                    {event.message} ·{' '}
                    {new Intl.DateTimeFormat(undefined, {
                      dateStyle: 'medium',
                      timeStyle: 'short',
                    }).format(new Date(event.occurredAt))}
                  </p>
                </li>
              ))}
            </ol>
          </section>

          <Separator />
          <Link
            className="text-primary inline-flex items-center gap-2 text-sm font-medium hover:underline"
            href={`/twin?mode=ALERTS&asset=${alert.data.assetId}`}
          >
            Locate in alert twin <ExternalLink aria-hidden="true" className="size-4" />
          </Link>
          {canCreateIncident ? (
            <Link
              className="text-primary inline-flex items-center gap-2 text-sm font-medium hover:underline"
              href={`/incidents?create=true&alert=${alert.data.id}`}
            >
              Create incident from alert <Siren aria-hidden="true" className="size-4" />
            </Link>
          ) : null}

          {alert.data.status !== 'RESOLVED' ? (
            <div className="space-y-3 rounded-lg border p-4">
              <h3 className="flex items-center gap-2 text-sm font-semibold">
                <ShieldCheck aria-hidden="true" className="size-4" /> Operator actions
              </h3>
              {canAcknowledge && alert.data.status === 'ACTIVE' ? (
                <Button
                  disabled={acknowledge.isPending}
                  onClick={() => {
                    setError(null)
                    void acknowledge
                      .mutateAsync({ alertId: alert.data.id, expectedVersion: alert.data.version })
                      .catch((cause: unknown) =>
                        setError(
                          cause instanceof Error ? cause.message : 'Acknowledgement failed.',
                        ),
                      )
                  }}
                  variant="outline"
                >
                  Acknowledge alert
                </Button>
              ) : null}
              {canResolve ? (
                <div className="grid gap-2">
                  <label className="text-xs font-medium" htmlFor="alert-resolution-note">
                    Resolution note
                  </label>
                  <textarea
                    className="focus-visible:ring-ring/30 min-h-20 rounded-md border bg-transparent p-3 text-sm outline-none focus-visible:ring-2"
                    id="alert-resolution-note"
                    maxLength={1000}
                    onChange={(event) => setResolutionNote(event.target.value)}
                    value={resolutionNote}
                  />
                  <Button
                    disabled={resolve.isPending || resolutionNote.trim().length < 3}
                    onClick={() => {
                      setError(null)
                      void resolve
                        .mutateAsync({
                          alertId: alert.data.id,
                          expectedVersion: alert.data.version,
                          resolutionNote: resolutionNote.trim(),
                        })
                        .catch((cause: unknown) =>
                          setError(cause instanceof Error ? cause.message : 'Resolution failed.'),
                        )
                    }}
                  >
                    Resolve manually
                  </Button>
                </div>
              ) : null}
              {error ? (
                <p className="text-destructive text-sm" role="alert">
                  {error}
                </p>
              ) : null}
            </div>
          ) : (
            <div className="bg-muted/45 rounded-md border p-4 text-sm">
              <p className="font-medium">
                Resolved{' '}
                {alert.data.resolvedAt
                  ? new Intl.DateTimeFormat(undefined, {
                      dateStyle: 'medium',
                      timeStyle: 'short',
                    }).format(new Date(alert.data.resolvedAt))
                  : ''}
              </p>
              <p className="text-muted-foreground mt-1">
                {alert.data.resolutionNote ?? 'No resolution note recorded.'} ·{' '}
                {alert.data.resolutionType === 'AUTO_RECOVERY'
                  ? 'Automatic recovery'
                  : 'Manual resolution'}
              </p>
            </div>
          )}
          <p className="text-muted-foreground text-xs">
            Threshold evidence is immutable; later rule edits do not rewrite this timeline.
          </p>
        </div>
      ) : null}
    </DetailDrawer>
  )
}
