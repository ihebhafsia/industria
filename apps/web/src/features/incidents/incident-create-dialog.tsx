'use client'

import { Badge, Button, Input } from '@industria/ui'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@industria/ui/components/dialog'
import { AlertTriangle, Link2 } from 'lucide-react'
import { useMemo, useState, type FormEvent } from 'react'

import type {
  AlertSummary,
  AssetSummary,
  CreateIncidentInput,
  IncidentAssignee,
  IncidentSeverity,
  IncidentSummary,
} from '@/lib/api/contracts'

import { incidentSeverityPresentation } from '@/features/incidents/presentation'
import { useIncidentCorrelationQuery } from '@/features/incidents/queries'

const fieldClassName =
  'h-9 w-full rounded-md border border-input bg-background px-3 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/20'
const labelClassName = 'grid gap-1.5 text-xs font-medium text-foreground'

function datetimeLocal(value: string): string {
  const date = new Date(value)
  const offset = date.getTimezoneOffset() * 60_000
  return new Date(date.getTime() - offset).toISOString().slice(0, 16)
}

function optional(value: FormDataEntryValue | null): string | null {
  const text = String(value ?? '').trim()
  return text.length > 0 ? text : null
}

export function IncidentCreateDialog({
  alerts,
  assets,
  assignees,
  initialAlertId,
  onInspectExisting,
  onOpenChange,
  onSubmit,
  open,
  organizationId,
  siteId,
  submitting,
}: {
  alerts: readonly AlertSummary[]
  assets: readonly AssetSummary[]
  assignees: readonly IncidentAssignee[]
  initialAlertId: string | null
  onInspectExisting(incident: IncidentSummary): void
  onOpenChange(open: boolean): void
  onSubmit(input: CreateIncidentInput): Promise<void>
  open: boolean
  organizationId: string | undefined
  siteId: string
  submitting: boolean
}) {
  const correlation = useIncidentCorrelationQuery(organizationId, open ? initialAlertId : null)
  const sourceAlert = alerts.find((alert) => alert.id === initialAlertId)
  const defaults = correlation.data?.suggestion
  const [error, setError] = useState<string | null>(null)
  const defaultAlertIds = useMemo(() => (initialAlertId ? [initialAlertId] : []), [initialAlertId])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)
    const data = new FormData(event.currentTarget)
    const selectedAlertIds = data.getAll('alertIds').map(String)
    const primaryAssetId = String(data.get('primaryAssetId'))
    const selectedAssetIds = data.getAll('assetIds').map(String)
    const startedAt = optional(data.get('startedAt'))
    try {
      await onSubmit({
        alertIds: selectedAlertIds,
        assetIds: selectedAssetIds.filter((assetId) => assetId !== primaryAssetId),
        assignedToUserId: optional(data.get('assignedToUserId')),
        description: optional(data.get('description')),
        detectedAt: new Date(String(data.get('detectedAt'))).toISOString(),
        primaryAssetId,
        severity: String(data.get('severity')) as IncidentSeverity,
        siteId,
        ...(startedAt ? { startedAt: new Date(startedAt).toISOString() } : {}),
        title: String(data.get('title')).trim(),
      })
      onOpenChange(false)
    } catch (cause: unknown) {
      setError(cause instanceof Error ? cause.message : 'The incident could not be created.')
    }
  }

  const waitingForPrefill = initialAlertId !== null && correlation.isPending

  return (
    <Dialog onOpenChange={onOpenChange} open={open}>
      <DialogContent className="max-h-[calc(100svh-2rem)] max-w-3xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            {initialAlertId ? 'Create incident from alert' : 'Create incident'}
          </DialogTitle>
          <DialogDescription>
            Record operator-owned response context. Suggestions are informational and are never
            merged automatically.
          </DialogDescription>
        </DialogHeader>

        {waitingForPrefill ? (
          <p className="py-10 text-center text-sm" role="status">
            Preparing alert evidence…
          </p>
        ) : null}
        {!waitingForPrefill ? (
          <form className="grid gap-5" key={defaults?.detectedAt ?? 'manual'} onSubmit={submit}>
            {correlation.data?.possibleExistingIncident ? (
              <div className="rounded-lg border border-amber-400/40 bg-amber-500/8 p-4 text-sm">
                <div className="flex items-start gap-3">
                  <AlertTriangle aria-hidden="true" className="mt-0.5 size-4 text-amber-600" />
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold">Possible existing incident</p>
                    <p className="text-muted-foreground mt-1">
                      {correlation.data.possibleExistingIncident.incident.reference} —{' '}
                      {correlation.data.possibleExistingIncident.incident.title}
                    </p>
                    <p className="text-muted-foreground mt-1 text-xs">
                      {correlation.data.possibleExistingIncident.reasons.join(' · ')}. Review it
                      before deciding whether to create a separate incident.
                    </p>
                  </div>
                  <Button
                    onClick={() =>
                      onInspectExisting(correlation.data!.possibleExistingIncident!.incident)
                    }
                    size="sm"
                    variant="outline"
                  >
                    Inspect
                  </Button>
                </div>
              </div>
            ) : null}

            <div className="grid gap-4 sm:grid-cols-2">
              <label className={`${labelClassName} sm:col-span-2`}>
                Incident title
                <Input defaultValue={defaults?.title ?? ''} maxLength={240} name="title" required />
              </label>
              <label className={labelClassName}>
                Primary asset
                <select
                  className={fieldClassName}
                  defaultValue={defaults?.primaryAssetId ?? ''}
                  name="primaryAssetId"
                  required
                >
                  <option disabled value="">
                    Select an asset
                  </option>
                  {assets.map((asset) => (
                    <option key={asset.id} value={asset.id}>
                      {asset.code} — {asset.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className={labelClassName}>
                Severity
                <select
                  className={fieldClassName}
                  defaultValue={defaults?.severity ?? 'MEDIUM'}
                  name="severity"
                >
                  {(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'] as const).map((severity) => (
                    <option key={severity} value={severity}>
                      {incidentSeverityPresentation[severity].label}
                    </option>
                  ))}
                </select>
              </label>
              <label className={labelClassName}>
                Detected at
                <Input
                  defaultValue={datetimeLocal(defaults?.detectedAt ?? new Date().toISOString())}
                  name="detectedAt"
                  required
                  type="datetime-local"
                />
              </label>
              <label className={labelClassName}>
                Started at <span className="text-muted-foreground font-normal">optional</span>
                <Input name="startedAt" type="datetime-local" />
              </label>
              <label className={labelClassName}>
                Assigned responder
                <select className={fieldClassName} defaultValue="" name="assignedToUserId">
                  <option value="">Unassigned</option>
                  {assignees.map((assignee) => (
                    <option key={assignee.id} value={assignee.user.id}>
                      {assignee.user.displayName}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <label className={labelClassName}>
              Description
              <textarea
                className={`${fieldClassName} min-h-24 py-2`}
                defaultValue={defaults?.description ?? ''}
                maxLength={10_000}
                name="description"
              />
            </label>

            <fieldset className="grid gap-2 rounded-lg border p-4">
              <legend className="px-1 text-sm font-semibold">Affected assets</legend>
              <div className="grid max-h-32 gap-2 overflow-y-auto sm:grid-cols-2">
                {assets.map((asset) => (
                  <label className="flex items-center gap-2 text-sm" key={asset.id}>
                    <input name="assetIds" type="checkbox" value={asset.id} />
                    <span>
                      <span className="font-mono text-xs">{asset.code}</span> — {asset.name}
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>

            <fieldset className="grid gap-2 rounded-lg border p-4">
              <legend className="flex items-center gap-2 px-1 text-sm font-semibold">
                <Link2 aria-hidden="true" className="size-4" /> Linked alerts
              </legend>
              {sourceAlert ? (
                <p className="text-muted-foreground text-xs">
                  The source alert is preselected; add other related Site alerts only when the
                  evidence is meaningful.
                </p>
              ) : null}
              <div className="grid max-h-40 gap-2 overflow-y-auto">
                {alerts.length > 0 ? (
                  alerts.map((alert) => (
                    <label className="flex items-start gap-2 text-sm" key={alert.id}>
                      <input
                        defaultChecked={defaultAlertIds.includes(alert.id)}
                        name="alertIds"
                        type="checkbox"
                        value={alert.id}
                      />
                      <span className="min-w-0">
                        <span className="font-medium">{alert.title}</span>{' '}
                        <Badge className="ml-1" variant="outline">
                          {alert.severity}
                        </Badge>
                        <span className="text-muted-foreground mt-0.5 block text-xs">
                          {alert.asset.code} · {new Date(alert.triggeredAt).toLocaleString()}
                        </span>
                      </span>
                    </label>
                  ))
                ) : (
                  <p className="text-muted-foreground text-sm">
                    No alerts are available for this Site.
                  </p>
                )}
              </div>
            </fieldset>

            {error ? (
              <p className="text-destructive text-sm" role="alert">
                {error}
              </p>
            ) : null}
            <DialogFooter>
              <Button disabled={submitting} type="submit">
                {submitting ? 'Creating…' : 'Create incident'}
              </Button>
            </DialogFooter>
          </form>
        ) : null}
      </DialogContent>
    </Dialog>
  )
}
