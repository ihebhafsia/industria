'use client'

import { Badge, Button, Input } from '@industria/ui'
import { Play, TimerReset } from 'lucide-react'
import { useState } from 'react'

import type { MaintenancePlanSummary } from '@/lib/api/contracts'

import {
  useTriggerMaintenancePlanMutation,
  useUpdateMaintenanceRuntimeMutation,
} from '@/features/maintenance/mutations'
import {
  formatMaintenanceDue,
  maintenanceTimingPresentation,
} from '@/features/maintenance/presentation'

export function MaintenancePlanCard({
  canManage,
  organizationId,
  plan,
  siteId,
}: {
  canManage: boolean
  organizationId: string
  plan: MaintenancePlanSummary
  siteId: string
}) {
  const trigger = useTriggerMaintenancePlanMutation(organizationId, siteId)
  const updateRuntime = useUpdateMaintenanceRuntimeMutation(organizationId, siteId)
  const [runtime, setRuntime] = useState(String(plan.currentRuntimeHours ?? 0))
  const [message, setMessage] = useState<string | null>(null)
  const view = maintenanceTimingPresentation[plan.timing]
  const triggerable =
    plan.scheduleType === 'MANUAL' || plan.timing === 'DUE_SOON' || plan.timing === 'OVERDUE'

  return (
    <li className="rounded-md border p-3">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-primary font-mono text-[0.6875rem] font-semibold">
            {plan.asset?.code ?? 'ASSET'} · {plan.scheduleType}
          </p>
          <p className="mt-1 text-sm font-medium">{plan.name}</p>
        </div>
        <Badge className={view.className} variant="outline">
          {view.label}
        </Badge>
      </div>
      <p className="text-muted-foreground mt-2 text-xs">
        {formatMaintenanceDue({
          dueAt: plan.nextDueAt,
          dueRuntimeHours: plan.nextDueRuntimeHours,
        })}
      </p>

      {canManage && plan.scheduleType === 'RUNTIME' ? (
        <div className="mt-3 flex items-center gap-2">
          <Input
            aria-label={`Current runtime for ${plan.name}`}
            className="h-8"
            min={plan.currentRuntimeHours ?? 0}
            onChange={(event) => setRuntime(event.target.value)}
            step="0.01"
            type="number"
            value={runtime}
          />
          <Button
            aria-label={`Record runtime for ${plan.name}`}
            disabled={updateRuntime.isPending || Number(runtime) < (plan.currentRuntimeHours ?? 0)}
            onClick={() => {
              setMessage(null)
              void updateRuntime
                .mutateAsync({
                  currentRuntimeHours: Number(runtime),
                  expectedVersion: plan.version,
                  planId: plan.id,
                })
                .then(({ generatedWorkOrder }) =>
                  setMessage(
                    generatedWorkOrder
                      ? `${generatedWorkOrder.number} generated.`
                      : 'Runtime recorded.',
                  ),
                )
                .catch((cause: unknown) =>
                  setMessage(cause instanceof Error ? cause.message : 'Runtime update failed.'),
                )
            }}
            size="sm"
            type="button"
            variant="outline"
          >
            <TimerReset aria-hidden="true" className="size-3.5" />
            Record
          </Button>
        </div>
      ) : null}

      {canManage && triggerable ? (
        <Button
          className="mt-3 w-full"
          disabled={trigger.isPending}
          onClick={() => {
            setMessage(null)
            void trigger
              .mutateAsync(plan.id)
              .then((workOrder) => setMessage(`${workOrder.number} generated.`))
              .catch((cause: unknown) =>
                setMessage(cause instanceof Error ? cause.message : 'Plan trigger failed.'),
              )
          }}
          size="sm"
          type="button"
          variant="outline"
        >
          <Play aria-hidden="true" className="size-3.5" />
          Generate work order
        </Button>
      ) : null}
      {message ? (
        <p className="text-muted-foreground mt-2 text-xs" role="status">
          {message}
        </p>
      ) : null}
    </li>
  )
}
