'use client'

import { Badge, Button, Input, Separator } from '@industria/ui'
import { ClipboardPlus, ExternalLink, MessageSquareText, Play, ShieldCheck } from 'lucide-react'
import Link from 'next/link'
import { useState, type FormEvent } from 'react'

import type {
  AlertSummary,
  AssetSummary,
  IncidentAssignee,
  IncidentRootCauseCategory,
} from '@/lib/api/contracts'

import { DetailDrawer } from '@/components/common/detail-drawer'
import { ErrorState } from '@/components/common/error-state'
import {
  useAttachIncidentEvidenceMutation,
  useCreateIncidentWorkOrderMutation,
  useIncidentCommandMutation,
} from '@/features/incidents/mutations'
import {
  incidentSeverityPresentation,
  incidentStatusPresentation,
} from '@/features/incidents/presentation'
import { useIncidentQuery } from '@/features/incidents/queries'

const fieldClassName =
  'h-9 w-full rounded-md border border-input bg-background px-3 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/20'

function formatted(value: string | null): string {
  if (!value) return '—'
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(
    new Date(value),
  )
}

export function IncidentDetailDrawer({
  alerts,
  assets,
  assignees,
  canManage,
  canRespond,
  incidentId,
  onOpenChange,
  open,
  organizationId,
}: {
  alerts: readonly AlertSummary[]
  assets: readonly AssetSummary[]
  assignees: readonly IncidentAssignee[]
  canManage: boolean
  canRespond: boolean
  incidentId: string | null
  onOpenChange(open: boolean): void
  open: boolean
  organizationId: string
}) {
  const incident = useIncidentQuery(organizationId || undefined, incidentId)
  const command = useIncidentCommandMutation(organizationId, incidentId ?? '')
  const createWorkOrder = useCreateIncidentWorkOrderMutation(organizationId, incidentId ?? '')
  const attachEvidence = useAttachIncidentEvidenceMutation(organizationId, incidentId ?? '')
  const [error, setError] = useState<string | null>(null)
  const [note, setNote] = useState('')
  const [mitigation, setMitigation] = useState('')
  const [rootCauseSummary, setRootCauseSummary] = useState('')
  const [rootCauseCategory, setRootCauseCategory] = useState<IncidentRootCauseCategory>('UNKNOWN')
  const [resolution, setResolution] = useState('')

  async function run(input: Parameters<typeof command.mutateAsync>[0]) {
    setError(null)
    try {
      await command.mutateAsync(input)
    } catch (cause: unknown) {
      setError(cause instanceof Error ? cause.message : 'Incident action failed.')
    }
  }

  async function submitWorkOrder(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!incident.data) return
    const data = new FormData(event.currentTarget)
    setError(null)
    try {
      await createWorkOrder.mutateAsync({
        assetId: String(data.get('assetId')),
        description: `Corrective work originating from ${incident.data.reference}.`,
        expectedVersion: incident.data.version,
        priority: 'HIGH',
        title: String(data.get('title')).trim(),
      })
      event.currentTarget.reset()
    } catch (cause: unknown) {
      setError(cause instanceof Error ? cause.message : 'Work order creation failed.')
    }
  }

  async function submitEvidence(event: FormEvent<HTMLFormElement>, kind: 'alerts' | 'assets') {
    event.preventDefault()
    if (!incident.data) return
    const data = new FormData(event.currentTarget)
    setError(null)
    try {
      await attachEvidence.mutateAsync({
        expectedVersion: incident.data.version,
        id: String(data.get('id')),
        kind,
      })
      event.currentTarget.reset()
    } catch (cause: unknown) {
      setError(cause instanceof Error ? cause.message : 'Evidence could not be attached.')
    }
  }

  async function submitAssignment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!incident.data) return
    const data = new FormData(event.currentTarget)
    await run({
      assignedToUserId: String(data.get('assignedToUserId')),
      command: 'assign',
      expectedVersion: incident.data.version,
    })
  }

  return (
    <DetailDrawer
      description={
        incident.data
          ? `${incident.data.reference} · ${incident.data.primaryAsset.code}`
          : 'Loading incident record'
      }
      onOpenChange={onOpenChange}
      open={open}
      title={incident.data?.title ?? 'Incident detail'}
    >
      {incident.isPending ? (
        <p className="p-6 text-sm" role="status">
          Loading incident record…
        </p>
      ) : null}
      {incident.isError ? (
        <ErrorState onRetry={() => void incident.refetch()} title="Incident detail unavailable" />
      ) : null}
      {incident.data ? (
        <div className="space-y-7 p-6">
          <div className="flex flex-wrap gap-2">
            <Badge
              className={incidentSeverityPresentation[incident.data.severity].className}
              variant="outline"
            >
              {incidentSeverityPresentation[incident.data.severity].label}
            </Badge>
            <Badge
              className={incidentStatusPresentation[incident.data.status].className}
              variant="outline"
            >
              {incidentStatusPresentation[incident.data.status].label}
            </Badge>
          </div>

          <section aria-labelledby="incident-summary-title">
            <h3 className="text-sm font-semibold" id="incident-summary-title">
              Incident summary
            </h3>
            <dl className="mt-3 divide-y rounded-lg border px-3 text-sm">
              <Row
                label="Primary asset"
                value={`${incident.data.primaryAsset.code} — ${incident.data.primaryAsset.name}`}
              />
              <Row label="Detected" value={formatted(incident.data.detectedAt)} />
              <Row label="Started" value={formatted(incident.data.startedAt)} />
              <Row label="Acknowledged" value={formatted(incident.data.acknowledgedAt)} />
              <Row
                label="Assigned to"
                value={incident.data.assignedTo?.displayName ?? 'Unassigned'}
              />
              <Row
                label="Description"
                value={incident.data.description ?? 'No description recorded.'}
              />
            </dl>
          </section>

          <div className="grid gap-2 sm:grid-cols-2">
            <Button asChild variant="outline">
              <Link
                href={`/twin?mode=INCIDENT&incident=${incident.data.id}&asset=${incident.data.primaryAssetId}`}
              >
                Locate affected assets <ExternalLink aria-hidden="true" className="size-4" />
              </Link>
            </Button>
            <Button asChild>
              <Link
                href={`/twin?mode=REPLAY&incident=${incident.data.id}&asset=${incident.data.primaryAssetId}`}
              >
                Open incident replay <Play aria-hidden="true" className="size-4" />
              </Link>
            </Button>
          </div>

          <section aria-labelledby="incident-assets-title">
            <h3 className="text-sm font-semibold" id="incident-assets-title">
              Affected assets
            </h3>
            <ul className="mt-3 divide-y rounded-lg border">
              {incident.data.assets.map(({ asset }) => (
                <li
                  className="flex items-center justify-between gap-3 px-3 py-2 text-sm"
                  key={asset.id}
                >
                  <span>
                    <span className="font-mono text-xs font-semibold">{asset.code}</span> —{' '}
                    {asset.name}
                  </span>
                  <Badge variant="outline">{asset.operationalStatus}</Badge>
                </li>
              ))}
            </ul>
            {canManage && incident.data.status !== 'RESOLVED' ? (
              <form
                className="mt-3 flex gap-2"
                onSubmit={(event) => void submitEvidence(event, 'assets')}
              >
                <select
                  aria-label="Additional affected asset"
                  className={fieldClassName}
                  name="id"
                  required
                >
                  <option value="">Attach affected assetâ€¦</option>
                  {assets
                    .filter(
                      (candidate) =>
                        !incident.data!.assets.some(({ asset }) => asset.id === candidate.id),
                    )
                    .map((asset) => (
                      <option key={asset.id} value={asset.id}>
                        {asset.code} â€” {asset.name}
                      </option>
                    ))}
                </select>
                <Button
                  disabled={attachEvidence.isPending}
                  size="sm"
                  type="submit"
                  variant="outline"
                >
                  Attach
                </Button>
              </form>
            ) : null}
          </section>

          <section aria-labelledby="incident-alerts-title">
            <h3 className="text-sm font-semibold" id="incident-alerts-title">
              Linked alerts
            </h3>
            {incident.data.alerts.length ? (
              <ul className="mt-3 divide-y rounded-lg border">
                {incident.data.alerts.map(({ alert }) => (
                  <li className="px-3 py-2 text-sm" key={alert.id}>
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium">{alert.title}</span>
                      <Badge variant="outline">{alert.severity}</Badge>
                    </div>
                    <p className="text-muted-foreground mt-1 font-mono text-xs">
                      {alert.triggerMetric} = {alert.triggerValue} {alert.triggerUnit} ·{' '}
                      {formatted(alert.triggeredAt)}
                    </p>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-muted-foreground mt-2 text-sm">No alerts linked.</p>
            )}
            {canManage && incident.data.status !== 'RESOLVED' ? (
              <form
                className="mt-3 flex gap-2"
                onSubmit={(event) => void submitEvidence(event, 'alerts')}
              >
                <select
                  aria-label="Additional linked alert"
                  className={fieldClassName}
                  name="id"
                  required
                >
                  <option value="">Attach alertâ€¦</option>
                  {alerts
                    .filter(
                      (candidate) =>
                        !incident.data!.alerts.some(({ alert }) => alert.id === candidate.id),
                    )
                    .map((alert) => (
                      <option key={alert.id} value={alert.id}>
                        {alert.asset.code} â€” {alert.title}
                      </option>
                    ))}
                </select>
                <Button
                  disabled={attachEvidence.isPending}
                  size="sm"
                  type="submit"
                  variant="outline"
                >
                  Attach
                </Button>
              </form>
            ) : null}
          </section>

          <section aria-labelledby="incident-work-orders-title">
            <h3 className="text-sm font-semibold" id="incident-work-orders-title">
              Linked work orders
            </h3>
            {incident.data.workOrders.length ? (
              <ul className="mt-3 divide-y rounded-lg border">
                {incident.data.workOrders.map(({ workOrder }) => (
                  <li
                    className="flex items-center justify-between gap-3 px-3 py-2 text-sm"
                    key={workOrder.id}
                  >
                    <span>
                      <span className="text-primary font-mono text-xs font-semibold">
                        {workOrder.number}
                      </span>
                      <span className="mt-0.5 block">{workOrder.title}</span>
                    </span>
                    <Badge variant="outline">{workOrder.status}</Badge>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-muted-foreground mt-2 text-sm">No corrective work order linked.</p>
            )}
          </section>

          <section aria-labelledby="incident-analysis-title">
            <h3 className="text-sm font-semibold" id="incident-analysis-title">
              Root cause & resolution
            </h3>
            <div className="bg-muted/35 mt-3 space-y-3 rounded-lg border p-4 text-sm">
              <p>
                <span className="text-muted-foreground">Category:</span>{' '}
                {incident.data.rootCauseCategory?.replaceAll('_', ' ') ?? 'Not identified'}
              </p>
              <p>
                {incident.data.rootCauseSummary ?? 'Root-cause analysis has not been recorded.'}
              </p>
              <Separator />
              <p>
                <span className="text-muted-foreground">Resolution:</span>{' '}
                {incident.data.resolutionSummary ?? 'Incident remains unresolved.'}
              </p>
            </div>
          </section>

          <section aria-labelledby="incident-timeline-title">
            <h3 className="text-sm font-semibold" id="incident-timeline-title">
              Operational timeline
            </h3>
            <ol className="mt-3 space-y-4 border-l pl-5">
              {incident.data.events.map((event) => (
                <li className="relative text-sm" key={event.id}>
                  <span
                    aria-hidden="true"
                    className="bg-primary absolute top-1.5 -left-[1.48rem] size-2 rounded-full"
                  />
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-medium">{event.type.replaceAll('_', ' ')}</p>
                    <Badge variant="outline">{event.source}</Badge>
                  </div>
                  <p className="mt-1">{event.message}</p>
                  <p className="text-muted-foreground mt-1 text-xs">
                    Effective {formatted(event.effectiveAt)} · recorded{' '}
                    {formatted(event.recordedAt)}
                    {event.actor ? ` · ${event.actor.displayName}` : ''}
                  </p>
                </li>
              ))}
            </ol>
          </section>

          {incident.data.status !== 'RESOLVED' && (canRespond || canManage) ? (
            <section
              aria-labelledby="incident-actions-title"
              className="space-y-4 rounded-lg border p-4"
            >
              <h3
                className="flex items-center gap-2 text-sm font-semibold"
                id="incident-actions-title"
              >
                <ShieldCheck aria-hidden="true" className="size-4" /> Response actions
              </h3>
              <div className="flex flex-wrap gap-2">
                {!incident.data.acknowledgedAt && canRespond ? (
                  <Button
                    disabled={command.isPending}
                    onClick={() =>
                      void run({ command: 'acknowledge', expectedVersion: incident.data!.version })
                    }
                    variant="outline"
                  >
                    Acknowledge
                  </Button>
                ) : null}
                {incident.data.status === 'OPEN' && canRespond ? (
                  <Button
                    disabled={command.isPending}
                    onClick={() =>
                      void run({ command: 'investigate', expectedVersion: incident.data!.version })
                    }
                  >
                    Start investigation
                  </Button>
                ) : null}
              </div>
              {canManage ? (
                <form className="flex gap-2" onSubmit={submitAssignment}>
                  <select
                    aria-label="Assign incident responder"
                    className={fieldClassName}
                    defaultValue={incident.data.assignedToUserId ?? ''}
                    name="assignedToUserId"
                    required
                  >
                    <option disabled value="">
                      Assign responderâ€¦
                    </option>
                    {assignees.map((assignee) => (
                      <option key={assignee.id} value={assignee.user.id}>
                        {assignee.user.displayName}
                      </option>
                    ))}
                  </select>
                  <Button disabled={command.isPending} size="sm" type="submit" variant="outline">
                    Assign
                  </Button>
                </form>
              ) : null}
              {canRespond ? (
                <div className="grid gap-2">
                  <label
                    className="flex items-center gap-2 text-xs font-medium"
                    htmlFor="incident-note"
                  >
                    <MessageSquareText aria-hidden="true" className="size-4" /> Add timeline note
                  </label>
                  <textarea
                    className={`${fieldClassName} min-h-20 py-2`}
                    id="incident-note"
                    maxLength={5000}
                    onChange={(event) => setNote(event.target.value)}
                    value={note}
                  />
                  <Button
                    disabled={command.isPending || note.trim().length < 1}
                    onClick={() =>
                      void run({
                        command: 'notes',
                        expectedVersion: incident.data!.version,
                        note: note.trim(),
                      }).then(() => setNote(''))
                    }
                    size="sm"
                    variant="outline"
                  >
                    Add note
                  </Button>
                </div>
              ) : null}
              {incident.data.status === 'INVESTIGATING' && canRespond ? (
                <div className="grid gap-2">
                  <label className="text-xs font-medium" htmlFor="incident-mitigation">
                    Mitigation record
                  </label>
                  <textarea
                    className={`${fieldClassName} min-h-20 py-2`}
                    id="incident-mitigation"
                    maxLength={5000}
                    onChange={(event) => setMitigation(event.target.value)}
                    value={mitigation}
                  />
                  {incident.data.mitigationStartedAt ? (
                    <Button
                      disabled={command.isPending || mitigation.trim().length < 3}
                      onClick={() =>
                        void run({
                          command: 'mitigate',
                          expectedVersion: incident.data!.version,
                          summary: mitigation.trim(),
                        })
                      }
                    >
                      Complete mitigation
                    </Button>
                  ) : (
                    <Button
                      disabled={command.isPending || mitigation.trim().length < 3}
                      onClick={() =>
                        void run({
                          command: 'mitigation/start',
                          expectedVersion: incident.data!.version,
                          note: mitigation.trim(),
                        })
                      }
                    >
                      Start mitigation
                    </Button>
                  )}
                </div>
              ) : null}
              {(incident.data.status === 'INVESTIGATING' || incident.data.status === 'MITIGATED') &&
              canRespond ? (
                <div className="grid gap-2">
                  <label className="text-xs font-medium" htmlFor="incident-root-cause">
                    Root-cause analysis
                  </label>
                  <select
                    className={fieldClassName}
                    onChange={(event) =>
                      setRootCauseCategory(event.target.value as IncidentRootCauseCategory)
                    }
                    value={rootCauseCategory}
                  >
                    {[
                      'MECHANICAL',
                      'ELECTRICAL',
                      'PROCESS',
                      'SOFTWARE_CONTROL',
                      'SENSOR',
                      'ENVIRONMENTAL',
                      'HUMAN',
                      'UNKNOWN',
                      'OTHER',
                    ].map((category) => (
                      <option key={category}>{category}</option>
                    ))}
                  </select>
                  <textarea
                    className={`${fieldClassName} min-h-20 py-2`}
                    id="incident-root-cause"
                    maxLength={10_000}
                    onChange={(event) => setRootCauseSummary(event.target.value)}
                    value={rootCauseSummary}
                  />
                  <Button
                    disabled={command.isPending || rootCauseSummary.trim().length < 3}
                    onClick={() =>
                      void run({
                        category: rootCauseCategory,
                        command: 'root-cause',
                        expectedVersion: incident.data!.version,
                        summary: rootCauseSummary.trim(),
                      })
                    }
                    size="sm"
                    variant="outline"
                  >
                    Record root cause
                  </Button>
                </div>
              ) : null}
              {incident.data.status === 'MITIGATED' && canRespond ? (
                <div className="grid gap-2">
                  <label className="text-xs font-medium" htmlFor="incident-resolution">
                    Resolution summary
                  </label>
                  <textarea
                    className={`${fieldClassName} min-h-20 py-2`}
                    id="incident-resolution"
                    maxLength={10_000}
                    onChange={(event) => setResolution(event.target.value)}
                    value={resolution}
                  />
                  <Button
                    disabled={command.isPending || resolution.trim().length < 3}
                    onClick={() =>
                      void run({
                        command: 'resolve',
                        expectedVersion: incident.data!.version,
                        resolutionSummary: resolution.trim(),
                      })
                    }
                  >
                    Resolve incident
                  </Button>
                </div>
              ) : null}
              {canManage ? (
                <form className="grid gap-2" onSubmit={submitWorkOrder}>
                  <label
                    className="flex items-center gap-2 text-xs font-medium"
                    htmlFor="incident-work-order-title"
                  >
                    <ClipboardPlus aria-hidden="true" className="size-4" /> Create corrective work
                    order
                  </label>
                  <Input
                    id="incident-work-order-title"
                    maxLength={200}
                    name="title"
                    placeholder={`Corrective action for ${incident.data.reference}`}
                    required
                  />
                  <select className={fieldClassName} name="assetId">
                    {incident.data.assets.map(({ asset }) => (
                      <option key={asset.id} value={asset.id}>
                        {asset.code} — {asset.name}
                      </option>
                    ))}
                  </select>
                  <Button
                    disabled={createWorkOrder.isPending}
                    size="sm"
                    type="submit"
                    variant="outline"
                  >
                    Create and link work order
                  </Button>
                </form>
              ) : null}
              {error ? (
                <p className="text-destructive text-sm" role="alert">
                  {error}
                </p>
              ) : null}
            </section>
          ) : null}
        </div>
      ) : null}
    </DetailDrawer>
  )
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="grid grid-cols-[7rem_1fr] gap-3 py-2.5">
      <dt className="text-muted-foreground">{label}</dt>
      <dd>{value}</dd>
    </div>
  )
}
