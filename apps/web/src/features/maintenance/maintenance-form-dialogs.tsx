'use client'

import { Button, Input } from '@industria/ui'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@industria/ui/components/dialog'
import { useState, type FormEvent } from 'react'

import type {
  AssetSummary,
  CreateMaintenancePlanInput,
  CreateManualWorkOrderInput,
  MaintenanceAssignee,
  MaintenanceScheduleType,
} from '@/lib/api/contracts'

const fieldClassName =
  'h-9 w-full rounded-md border border-input bg-background px-3 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/20'
const labelClassName = 'grid gap-1.5 text-xs font-medium text-foreground'

function checklistFrom(value: FormDataEntryValue | null) {
  return String(value ?? '')
    .split('\n')
    .map((label) => label.trim())
    .filter(Boolean)
    .map((label) => ({ label, required: true }))
}

function optionalText(value: FormDataEntryValue | null): string | null {
  const text = String(value ?? '').trim()
  return text.length > 0 ? text : null
}

export function MaintenancePlanDialog({
  assets,
  assignees,
  onOpenChange,
  onSubmit,
  open,
  submitting,
}: {
  assets: readonly AssetSummary[]
  assignees: readonly MaintenanceAssignee[]
  onOpenChange(open: boolean): void
  onSubmit(input: CreateMaintenancePlanInput): Promise<void>
  open: boolean
  submitting: boolean
}) {
  const [scheduleType, setScheduleType] = useState<MaintenanceScheduleType>('CALENDAR')
  const [error, setError] = useState<string | null>(null)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)
    const data = new FormData(event.currentTarget)
    const common = {
      assetId: String(data.get('assetId')),
      checklist: checklistFrom(data.get('checklist')),
      defaultAssigneeMembershipId: optionalText(data.get('assigneeId')),
      defaultPriority: String(
        data.get('priority'),
      ) as CreateMaintenancePlanInput['defaultPriority'],
      description: optionalText(data.get('description')),
      name: String(data.get('name')).trim(),
      scheduleType,
    }
    const input: CreateMaintenancePlanInput =
      scheduleType === 'CALENDAR'
        ? {
            ...common,
            calendarIntervalUnit: String(data.get('calendarIntervalUnit')) as
              'DAY' | 'WEEK' | 'MONTH' | 'YEAR',
            calendarIntervalValue: Number(data.get('calendarIntervalValue')),
            leadTimeDays: Number(data.get('leadTimeDays')),
            ...(optionalText(data.get('startsAt'))
              ? {
                  startsAt: new Date(`${String(data.get('startsAt'))}T00:00:00`).toISOString(),
                }
              : {}),
          }
        : scheduleType === 'RUNTIME'
          ? {
              ...common,
              currentRuntimeHours: Number(data.get('currentRuntimeHours')),
              runtimeIntervalHours: Number(data.get('runtimeIntervalHours')),
              runtimeLeadHours: Number(data.get('runtimeLeadHours')),
            }
          : common

    try {
      await onSubmit(input)
      onOpenChange(false)
    } catch (cause: unknown) {
      setError(cause instanceof Error ? cause.message : 'The maintenance plan could not be saved.')
    }
  }

  return (
    <Dialog onOpenChange={onOpenChange} open={open}>
      <DialogContent className="max-h-[calc(100svh-2rem)] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Create maintenance plan</DialogTitle>
          <DialogDescription>
            Define one calendar, runtime, or manually triggered obligation for an Asset.
          </DialogDescription>
        </DialogHeader>
        <form className="grid gap-5" onSubmit={submit}>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className={labelClassName}>
              Asset
              <select className={fieldClassName} name="assetId" required>
                {assets.map((asset) => (
                  <option key={asset.id} value={asset.id}>
                    {asset.code} — {asset.name}
                  </option>
                ))}
              </select>
            </label>
            <label className={labelClassName}>
              Plan name
              <Input maxLength={160} name="name" required />
            </label>
            <label className={labelClassName}>
              Trigger
              <select
                className={fieldClassName}
                name="scheduleType"
                onChange={(event) => setScheduleType(event.target.value as MaintenanceScheduleType)}
                value={scheduleType}
              >
                <option value="CALENDAR">Calendar based</option>
                <option value="RUNTIME">Runtime based</option>
                <option value="MANUAL">Manual trigger</option>
              </select>
            </label>
            <label className={labelClassName}>
              Default priority
              <select className={fieldClassName} defaultValue="MEDIUM" name="priority">
                {['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'].map((priority) => (
                  <option key={priority}>{priority}</option>
                ))}
              </select>
            </label>
            {scheduleType === 'CALENDAR' ? (
              <>
                <label className={labelClassName}>
                  Interval
                  <Input
                    defaultValue="6"
                    min="1"
                    name="calendarIntervalValue"
                    required
                    type="number"
                  />
                </label>
                <label className={labelClassName}>
                  Interval unit
                  <select
                    className={fieldClassName}
                    defaultValue="MONTH"
                    name="calendarIntervalUnit"
                  >
                    <option value="DAY">Days</option>
                    <option value="WEEK">Weeks</option>
                    <option value="MONTH">Months</option>
                    <option value="YEAR">Years</option>
                  </select>
                </label>
                <label className={labelClassName}>
                  Schedule basis date
                  <Input name="startsAt" type="date" />
                </label>
                <label className={labelClassName}>
                  Due-soon lead (days)
                  <Input defaultValue="14" min="0" name="leadTimeDays" required type="number" />
                </label>
              </>
            ) : null}
            {scheduleType === 'RUNTIME' ? (
              <>
                <label className={labelClassName}>
                  Interval (runtime hours)
                  <Input
                    defaultValue="2000"
                    min="0.01"
                    name="runtimeIntervalHours"
                    required
                    step="0.01"
                    type="number"
                  />
                </label>
                <label className={labelClassName}>
                  Due-soon lead (hours)
                  <Input
                    defaultValue="200"
                    min="0"
                    name="runtimeLeadHours"
                    required
                    step="0.01"
                    type="number"
                  />
                </label>
                <label className={labelClassName}>
                  Current runtime
                  <Input
                    defaultValue="0"
                    min="0"
                    name="currentRuntimeHours"
                    required
                    step="0.01"
                    type="number"
                  />
                </label>
              </>
            ) : null}
            <label className={labelClassName}>
              Default assignee
              <select className={fieldClassName} defaultValue="" name="assigneeId">
                <option value="">Unassigned</option>
                {assignees.map((assignee) => (
                  <option key={assignee.id} value={assignee.id}>
                    {assignee.user.displayName}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <label className={labelClassName}>
            Description
            <textarea
              className={`${fieldClassName} min-h-20 py-2`}
              maxLength={5000}
              name="description"
            />
          </label>
          <label className={labelClassName}>
            Required checklist — one item per line
            <textarea
              className={`${fieldClassName} min-h-24 py-2`}
              defaultValue={'Apply lockout/tagout procedure\nRecord condition after service'}
              name="checklist"
            />
          </label>
          {error ? (
            <p className="text-destructive text-sm" role="alert">
              {error}
            </p>
          ) : null}
          <DialogFooter>
            <Button onClick={() => onOpenChange(false)} type="button" variant="outline">
              Cancel
            </Button>
            <Button disabled={submitting || assets.length === 0} type="submit">
              {submitting ? 'Creating…' : 'Create plan'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

export function WorkOrderCreateDialog({
  assets,
  assignees,
  onOpenChange,
  onSubmit,
  open,
  submitting,
}: {
  assets: readonly AssetSummary[]
  assignees: readonly MaintenanceAssignee[]
  onOpenChange(open: boolean): void
  onSubmit(input: CreateManualWorkOrderInput): Promise<void>
  open: boolean
  submitting: boolean
}) {
  const [error, setError] = useState<string | null>(null)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)
    const data = new FormData(event.currentTarget)
    const dueAt = optionalText(data.get('dueAt'))
    const scheduledAt = optionalText(data.get('scheduledAt'))
    const input: CreateManualWorkOrderInput = {
      assetId: String(data.get('assetId')),
      assignedMembershipId: optionalText(data.get('assigneeId')),
      checklist: checklistFrom(data.get('checklist')),
      description: optionalText(data.get('description')),
      dueAt: dueAt ? new Date(dueAt).toISOString() : null,
      priority: String(data.get('priority')) as CreateManualWorkOrderInput['priority'],
      scheduledAt: scheduledAt ? new Date(scheduledAt).toISOString() : null,
      title: String(data.get('title')).trim(),
    }
    try {
      await onSubmit(input)
      onOpenChange(false)
    } catch (cause: unknown) {
      setError(cause instanceof Error ? cause.message : 'The work order could not be created.')
    }
  }

  return (
    <Dialog onOpenChange={onOpenChange} open={open}>
      <DialogContent className="max-h-[calc(100svh-2rem)] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Create manual work order</DialogTitle>
          <DialogDescription>
            Create auditable corrective or preventive work outside automatic plan generation.
          </DialogDescription>
        </DialogHeader>
        <form className="grid gap-5" onSubmit={submit}>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className={labelClassName}>
              Asset
              <select className={fieldClassName} name="assetId" required>
                {assets.map((asset) => (
                  <option key={asset.id} value={asset.id}>
                    {asset.code} — {asset.name}
                  </option>
                ))}
              </select>
            </label>
            <label className={labelClassName}>
              Title
              <Input maxLength={200} name="title" required />
            </label>
            <label className={labelClassName}>
              Priority
              <select className={fieldClassName} defaultValue="MEDIUM" name="priority">
                {['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'].map((priority) => (
                  <option key={priority}>{priority}</option>
                ))}
              </select>
            </label>
            <label className={labelClassName}>
              Assignee
              <select className={fieldClassName} defaultValue="" name="assigneeId">
                <option value="">Unassigned</option>
                {assignees.map((assignee) => (
                  <option key={assignee.id} value={assignee.id}>
                    {assignee.user.displayName}
                  </option>
                ))}
              </select>
            </label>
            <label className={labelClassName}>
              Scheduled time
              <Input name="scheduledAt" type="datetime-local" />
            </label>
            <label className={labelClassName}>
              Due time
              <Input name="dueAt" type="datetime-local" />
            </label>
          </div>
          <label className={labelClassName}>
            Description
            <textarea
              className={`${fieldClassName} min-h-20 py-2`}
              maxLength={5000}
              name="description"
            />
          </label>
          <label className={labelClassName}>
            Required checklist — one item per line
            <textarea className={`${fieldClassName} min-h-24 py-2`} name="checklist" />
          </label>
          {error ? (
            <p className="text-destructive text-sm" role="alert">
              {error}
            </p>
          ) : null}
          <DialogFooter>
            <Button onClick={() => onOpenChange(false)} type="button" variant="outline">
              Cancel
            </Button>
            <Button disabled={submitting || assets.length === 0} type="submit">
              {submitting ? 'Creating…' : 'Create work order'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
