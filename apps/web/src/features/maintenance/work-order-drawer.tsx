'use client'

import { Badge, Button, Separator } from '@industria/ui'
import { useState } from 'react'

import type { MaintenanceAssignee, WorkOrderStatus, WorkOrderSummary } from '@/lib/api/contracts'

import { DetailDrawer } from '@/components/common/detail-drawer'
import {
  useAddWorkOrderNoteMutation,
  useAssignWorkOrderMutation,
  useTransitionWorkOrderMutation,
  useUpdateChecklistMutation,
} from '@/features/maintenance/mutations'
import {
  formatMaintenanceDue,
  maintenanceTimingPresentation,
  workOrderPriorityPresentation,
  workOrderStatusPresentation,
} from '@/features/maintenance/presentation'

const fieldClassName =
  'h-9 w-full rounded-md border border-input bg-background px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/30'

function transitionsFor(
  status: WorkOrderStatus,
): readonly { label: string; status: WorkOrderStatus }[] {
  switch (status) {
    case 'OPEN':
      return [
        { label: 'Plan', status: 'PLANNED' },
        { label: 'Start work', status: 'IN_PROGRESS' },
        { label: 'Cancel', status: 'CANCELLED' },
      ]
    case 'PLANNED':
      return [
        { label: 'Start work', status: 'IN_PROGRESS' },
        { label: 'Block', status: 'BLOCKED' },
        { label: 'Cancel', status: 'CANCELLED' },
      ]
    case 'IN_PROGRESS':
      return [
        { label: 'Block', status: 'BLOCKED' },
        { label: 'Complete', status: 'COMPLETED' },
        { label: 'Cancel', status: 'CANCELLED' },
      ]
    case 'BLOCKED':
      return [
        { label: 'Resume', status: 'IN_PROGRESS' },
        { label: 'Cancel', status: 'CANCELLED' },
      ]
    case 'CANCELLED':
    case 'COMPLETED':
      return []
  }
}

export function WorkOrderDrawer({
  assignees,
  canExecute,
  canManage,
  onOpenChange,
  open,
  organizationId,
  siteId,
  workOrder,
}: {
  assignees: readonly MaintenanceAssignee[]
  canExecute: boolean
  canManage: boolean
  onOpenChange(open: boolean): void
  open: boolean
  organizationId: string
  siteId: string
  workOrder: WorkOrderSummary | null
}) {
  const assign = useAssignWorkOrderMutation(organizationId, siteId)
  const checklist = useUpdateChecklistMutation(organizationId, siteId)
  const transition = useTransitionWorkOrderMutation(organizationId, siteId)
  const addNote = useAddWorkOrderNoteMutation(organizationId, siteId)
  const [completionSummary, setCompletionSummary] = useState('')
  const [note, setNote] = useState('')
  const [error, setError] = useState<string | null>(null)

  if (!workOrder) return null
  const busy = assign.isPending || checklist.isPending || transition.isPending || addNote.isPending

  async function moveTo(status: WorkOrderStatus) {
    if (!workOrder) return
    setError(null)
    try {
      await transition.mutateAsync({
        expectedVersion: workOrder.version,
        status,
        workOrderId: workOrder.id,
        ...(status === 'COMPLETED' ? { completionSummary } : {}),
      })
    } catch (cause: unknown) {
      setError(cause instanceof Error ? cause.message : 'The work-order transition failed.')
    }
  }

  const statusView = workOrderStatusPresentation[workOrder.status]
  const priorityView = workOrderPriorityPresentation[workOrder.priority]
  const timingView = maintenanceTimingPresentation[workOrder.timing]

  return (
    <DetailDrawer
      description={`${workOrder.number} · ${workOrder.asset?.code ?? 'Asset unavailable'}`}
      onOpenChange={onOpenChange}
      open={open}
      title={workOrder.title}
    >
      <div className="space-y-6 p-6">
        <div className="flex flex-wrap gap-2">
          <Badge className={statusView.className} variant="outline">
            {statusView.label}
          </Badge>
          <Badge className={priorityView.className} variant="outline">
            {priorityView.label}
          </Badge>
          <Badge className={timingView.className} variant="outline">
            {timingView.label}
          </Badge>
        </div>
        <dl className="divide-y text-sm">
          <div className="grid grid-cols-[7rem_1fr] gap-3 py-2.5">
            <dt className="text-muted-foreground">Due</dt>
            <dd className="font-medium">
              {formatMaintenanceDue({
                dueAt: workOrder.dueAt,
                dueRuntimeHours: workOrder.dueRuntimeHours,
              })}
            </dd>
          </div>
          <div className="grid grid-cols-[7rem_1fr] gap-3 py-2.5">
            <dt className="text-muted-foreground">Source</dt>
            <dd className="font-medium">
              {workOrder.maintenancePlan?.name ?? 'Manual work order'}
            </dd>
          </div>
          <div className="grid grid-cols-[7rem_1fr] gap-3 py-2.5">
            <dt className="text-muted-foreground">Description</dt>
            <dd>{workOrder.description ?? 'No description recorded.'}</dd>
          </div>
        </dl>

        {canManage && !['COMPLETED', 'CANCELLED'].includes(workOrder.status) ? (
          <label className="grid gap-1.5 text-xs font-medium">
            Assigned technician
            <select
              className={fieldClassName}
              disabled={busy}
              onChange={(event) => {
                setError(null)
                void assign
                  .mutateAsync({
                    assignedMembershipId: event.target.value || null,
                    expectedVersion: workOrder.version,
                    workOrderId: workOrder.id,
                  })
                  .catch((cause: unknown) =>
                    setError(cause instanceof Error ? cause.message : 'Assignment failed.'),
                  )
              }}
              value={workOrder.assignedMembershipId ?? ''}
            >
              <option value="">Unassigned</option>
              {assignees.map((assignee) => (
                <option key={assignee.id} value={assignee.id}>
                  {assignee.user.displayName}
                </option>
              ))}
            </select>
          </label>
        ) : null}

        <Separator />
        <section aria-labelledby={`checklist-${workOrder.id}`}>
          <h3 className="text-sm font-semibold" id={`checklist-${workOrder.id}`}>
            Checklist
          </h3>
          {workOrder.checklist.length === 0 ? (
            <p className="text-muted-foreground mt-2 text-sm">No checklist was defined.</p>
          ) : (
            <ul className="mt-3 space-y-2">
              {workOrder.checklist.map((item) => (
                <li className="rounded-md border p-3" key={item.id}>
                  <label className="flex items-start gap-3 text-sm">
                    <input
                      checked={item.completed}
                      className="mt-0.5 size-4"
                      disabled={
                        !canExecute || busy || ['COMPLETED', 'CANCELLED'].includes(workOrder.status)
                      }
                      onChange={(event) => {
                        setError(null)
                        void checklist
                          .mutateAsync({
                            completed: event.target.checked,
                            expectedVersion: workOrder.version,
                            itemId: item.id,
                            workOrderId: workOrder.id,
                          })
                          .catch((cause: unknown) =>
                            setError(
                              cause instanceof Error ? cause.message : 'Checklist update failed.',
                            ),
                          )
                      }}
                      type="checkbox"
                    />
                    <span className={item.completed ? 'text-muted-foreground line-through' : ''}>
                      {item.label}
                      {item.required ? (
                        <span className="text-destructive ml-1" aria-label="required">
                          *
                        </span>
                      ) : null}
                    </span>
                  </label>
                </li>
              ))}
            </ul>
          )}
        </section>

        {canExecute &&
        transitionsFor(workOrder.status).some(({ status }) => status === 'COMPLETED') ? (
          <label className="grid gap-1.5 text-xs font-medium">
            Completion summary
            <textarea
              className={`${fieldClassName} min-h-20 py-2`}
              maxLength={5000}
              onChange={(event) => setCompletionSummary(event.target.value)}
              placeholder="Work performed, findings, and final condition"
              value={completionSummary}
            />
          </label>
        ) : null}

        {canExecute && transitionsFor(workOrder.status).length > 0 ? (
          <div className="flex flex-wrap gap-2">
            {transitionsFor(workOrder.status).map((action) => {
              const managementOnly =
                action.status === 'CANCELLED' ||
                action.status === 'PLANNED' ||
                action.status === 'OPEN'
              return (
                <Button
                  disabled={
                    busy ||
                    (managementOnly && !canManage) ||
                    (action.status === 'COMPLETED' && completionSummary.trim().length < 3)
                  }
                  key={action.status}
                  onClick={() => void moveTo(action.status)}
                  type="button"
                  variant={action.status === 'CANCELLED' ? 'outline' : 'default'}
                >
                  {action.label}
                </Button>
              )
            })}
          </div>
        ) : null}

        {canExecute ? (
          <section
            className="bg-muted/30 rounded-md border p-4"
            aria-labelledby={`note-${workOrder.id}`}
          >
            <h3 className="text-sm font-semibold" id={`note-${workOrder.id}`}>
              Add maintenance note
            </h3>
            <textarea
              className={`${fieldClassName} bg-background mt-3 min-h-20 py-2`}
              maxLength={5000}
              onChange={(event) => setNote(event.target.value)}
              value={note}
            />
            <Button
              className="mt-3"
              disabled={busy || note.trim().length === 0}
              onClick={() => {
                setError(null)
                void addNote
                  .mutateAsync({ note: note.trim(), workOrderId: workOrder.id })
                  .then(() => setNote(''))
                  .catch((cause: unknown) =>
                    setError(
                      cause instanceof Error ? cause.message : 'The note could not be added.',
                    ),
                  )
              }}
              size="sm"
              type="button"
              variant="outline"
            >
              Add note
            </Button>
          </section>
        ) : null}

        {error ? (
          <p className="text-destructive text-sm" role="alert">
            {error}
          </p>
        ) : null}
      </div>
    </DetailDrawer>
  )
}
