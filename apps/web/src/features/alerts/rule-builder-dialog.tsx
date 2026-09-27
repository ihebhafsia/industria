'use client'

import { TELEMETRY_MEASUREMENTS } from '@industria/types'
import { Button, Input } from '@industria/ui'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@industria/ui/components/dialog'
import { expectedUnitForMeasurement } from '@industria/validation'
import { Plus, Trash2 } from 'lucide-react'
import { useState, type FormEvent } from 'react'

import type {
  AlertComparisonOperator,
  AlertLogicalOperator,
  AlertRuleSummary,
  AlertScopeType,
  AlertSeverity,
  AssetSummary,
  AssetTypeSummary,
  CreateAlertRuleInput,
  ZoneSummary,
} from '@/lib/api/contracts'
import type { TelemetryMeasurement } from '@industria/types'

interface DraftCondition {
  id: number
  metric: TelemetryMeasurement
  operator: AlertComparisonOperator
  value: number
}

const fieldClassName =
  'h-9 w-full rounded-md border border-input bg-background px-3 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/20'
const labelClassName = 'grid gap-1.5 text-xs font-medium text-foreground'

function initialConditions(rule: AlertRuleSummary | null): DraftCondition[] {
  const fallback: DraftCondition[] = [{ id: 1, metric: 'temperature', operator: 'GT', value: 80 }]
  if (!rule) return fallback
  const simpleConditions = rule.conditions.conditions.flatMap((condition, index) =>
    'metric' in condition
      ? [
          {
            id: index + 1,
            metric: condition.metric,
            operator: condition.operator,
            value: condition.value,
          },
        ]
      : [],
  )
  return simpleConditions.length > 0 ? simpleConditions : fallback
}

export function RuleBuilderDialog({
  assets,
  assetTypes,
  onOpenChange,
  onSubmit,
  open,
  rule,
  siteId,
  submitting,
  zones,
}: {
  assets: readonly AssetSummary[]
  assetTypes: readonly AssetTypeSummary[]
  onOpenChange(open: boolean): void
  onSubmit(input: CreateAlertRuleInput): Promise<void>
  open: boolean
  rule: AlertRuleSummary | null
  siteId: string
  submitting: boolean
  zones: readonly ZoneSummary[]
}) {
  const [conditions, setConditions] = useState<DraftCondition[]>(() => initialConditions(rule))
  const [logic, setLogic] = useState<AlertLogicalOperator>(rule?.conditions.logic ?? 'AND')
  const [scopeType, setScopeType] = useState<AlertScopeType>(rule?.scopeType ?? 'ASSET')
  const [error, setError] = useState<string | null>(null)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)
    const data = new FormData(event.currentTarget)
    const targetId = String(data.get('scopeId') ?? '')
    const input: CreateAlertRuleInput = {
      assetId: scopeType === 'ASSET' ? targetId : null,
      assetTypeId: scopeType === 'ASSET_TYPE' ? targetId : null,
      autoResolve: data.get('autoResolve') === 'on',
      conditions: {
        conditions: conditions.map((condition) => ({
          metric: condition.metric,
          operator: condition.operator,
          unit: expectedUnitForMeasurement(condition.metric),
          value: condition.value,
        })),
        logic,
      },
      cooldownSeconds: Number(data.get('cooldownSeconds')),
      description: String(data.get('description') ?? '').trim() || null,
      durationSeconds: Number(data.get('durationSeconds')),
      enabled: data.get('enabled') === 'on',
      name: String(data.get('name') ?? '').trim(),
      recoveryDurationSeconds: Number(data.get('recoveryDurationSeconds')),
      scopeType,
      severity: String(data.get('severity')) as AlertSeverity,
      siteId,
      zoneId: scopeType === 'ZONE' ? targetId : null,
    }
    try {
      await onSubmit(input)
      onOpenChange(false)
    } catch (cause: unknown) {
      setError(cause instanceof Error ? cause.message : 'The alert rule could not be saved.')
    }
  }

  const targets =
    scopeType === 'ASSET'
      ? assets.map((asset) => ({ id: asset.id, label: `${asset.code} — ${asset.name}` }))
      : scopeType === 'ZONE'
        ? zones.map((zone) => ({ id: zone.id, label: `${zone.code} — ${zone.name}` }))
        : scopeType === 'ASSET_TYPE'
          ? assetTypes.map((type) => ({ id: type.id, label: `${type.code} — ${type.name}` }))
          : []

  return (
    <Dialog onOpenChange={onOpenChange} open={open}>
      <DialogContent className="max-h-[calc(100svh-2rem)] max-w-3xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{rule ? 'Edit alert rule' : 'Create alert rule'}</DialogTitle>
          <DialogDescription>
            Evaluate committed, good-quality telemetry using explicit thresholds and persistence.
          </DialogDescription>
        </DialogHeader>
        <form className="grid gap-5" onSubmit={submit}>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className={labelClassName}>
              Rule name
              <Input defaultValue={rule?.name} maxLength={160} name="name" required />
            </label>
            <label className={labelClassName}>
              Severity
              <select
                className={fieldClassName}
                defaultValue={rule?.severity ?? 'WARNING'}
                name="severity"
              >
                {['INFO', 'WARNING', 'HIGH', 'CRITICAL'].map((severity) => (
                  <option key={severity}>{severity}</option>
                ))}
              </select>
            </label>
            <label className={labelClassName}>
              Scope
              <select
                className={fieldClassName}
                onChange={(event) => setScopeType(event.target.value as AlertScopeType)}
                value={scopeType}
              >
                <option value="ASSET">Asset</option>
                <option value="ZONE">Zone</option>
                <option value="ASSET_TYPE">Asset type</option>
                <option value="SITE">Whole site</option>
              </select>
            </label>
            {scopeType !== 'SITE' ? (
              <label className={labelClassName}>
                Scope target
                <select
                  className={fieldClassName}
                  defaultValue={rule?.assetId ?? rule?.zoneId ?? rule?.assetTypeId ?? ''}
                  name="scopeId"
                  required
                >
                  <option disabled value="">
                    Select target
                  </option>
                  {targets.map((target) => (
                    <option key={target.id} value={target.id}>
                      {target.label}
                    </option>
                  ))}
                </select>
              </label>
            ) : null}
          </div>

          <fieldset className="rounded-lg border p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <legend className="text-sm font-semibold">Conditions</legend>
                <p className="text-muted-foreground mt-1 text-xs">
                  All values use the canonical telemetry unit shown.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <select
                  aria-label="Condition logic"
                  className={`${fieldClassName} w-24`}
                  onChange={(event) => setLogic(event.target.value as AlertLogicalOperator)}
                  value={logic}
                >
                  <option value="AND">AND</option>
                  <option value="OR">OR</option>
                </select>
                <Button
                  disabled={conditions.length >= 10}
                  onClick={() =>
                    setConditions((current) => [
                      ...current,
                      {
                        id: Math.max(0, ...current.map((item) => item.id)) + 1,
                        metric: 'temperature',
                        operator: 'GT',
                        value: 80,
                      },
                    ])
                  }
                  size="sm"
                  type="button"
                  variant="outline"
                >
                  <Plus aria-hidden="true" className="size-4" /> Add
                </Button>
              </div>
            </div>
            <div className="mt-4 space-y-3">
              {conditions.map((condition, index) => (
                <div
                  className="grid items-end gap-2 sm:grid-cols-[1fr_6rem_8rem_5rem_2.25rem]"
                  key={condition.id}
                >
                  <label className={labelClassName}>
                    Metric {index + 1}
                    <select
                      className={fieldClassName}
                      onChange={(event) =>
                        setConditions((current) =>
                          current.map((item) =>
                            item.id === condition.id
                              ? { ...item, metric: event.target.value as TelemetryMeasurement }
                              : item,
                          ),
                        )
                      }
                      value={condition.metric}
                    >
                      {TELEMETRY_MEASUREMENTS.filter((metric) => metric !== 'machine_state').map(
                        (metric) => (
                          <option key={metric} value={metric}>
                            {metric.replaceAll('_', ' ')}
                          </option>
                        ),
                      )}
                    </select>
                  </label>
                  <label className={labelClassName}>
                    Operator
                    <select
                      className={fieldClassName}
                      onChange={(event) =>
                        setConditions((current) =>
                          current.map((item) =>
                            item.id === condition.id
                              ? { ...item, operator: event.target.value as AlertComparisonOperator }
                              : item,
                          ),
                        )
                      }
                      value={condition.operator}
                    >
                      {['GT', 'GTE', 'LT', 'LTE', 'EQ', 'NEQ'].map((operator) => (
                        <option key={operator}>{operator}</option>
                      ))}
                    </select>
                  </label>
                  <label className={labelClassName}>
                    Value
                    <Input
                      onChange={(event) =>
                        setConditions((current) =>
                          current.map((item) =>
                            item.id === condition.id
                              ? { ...item, value: Number(event.target.value) }
                              : item,
                          ),
                        )
                      }
                      required
                      step="any"
                      type="number"
                      value={condition.value}
                    />
                  </label>
                  <span className="bg-muted flex h-9 items-center rounded-md border px-2 font-mono text-xs">
                    {expectedUnitForMeasurement(condition.metric)}
                  </span>
                  <Button
                    aria-label={`Remove condition ${index + 1}`}
                    disabled={conditions.length === 1}
                    onClick={() =>
                      setConditions((current) => current.filter((item) => item.id !== condition.id))
                    }
                    size="icon"
                    type="button"
                    variant="ghost"
                  >
                    <Trash2 aria-hidden="true" className="size-4" />
                  </Button>
                </div>
              ))}
            </div>
          </fieldset>

          <div className="grid gap-4 sm:grid-cols-3">
            <label className={labelClassName}>
              Persistence (seconds)
              <Input
                defaultValue={rule?.durationSeconds ?? 0}
                min="0"
                name="durationSeconds"
                required
                type="number"
              />
            </label>
            <label className={labelClassName}>
              Recovery (seconds)
              <Input
                defaultValue={rule?.recoveryDurationSeconds ?? 0}
                min="0"
                name="recoveryDurationSeconds"
                required
                type="number"
              />
            </label>
            <label className={labelClassName}>
              Cooldown (seconds)
              <Input
                defaultValue={rule?.cooldownSeconds ?? 0}
                min="0"
                name="cooldownSeconds"
                required
                type="number"
              />
            </label>
          </div>
          <label className={labelClassName}>
            Description
            <Input defaultValue={rule?.description ?? ''} maxLength={5000} name="description" />
          </label>
          <div className="flex flex-wrap gap-5 text-sm">
            <label className="flex items-center gap-2">
              <input
                defaultChecked={rule?.autoResolve ?? true}
                name="autoResolve"
                type="checkbox"
              />{' '}
              Auto-resolve after recovery
            </label>
            <label className="flex items-center gap-2">
              <input defaultChecked={rule?.enabled ?? true} name="enabled" type="checkbox" />{' '}
              Enabled
            </label>
          </div>
          {error ? (
            <p className="text-destructive text-sm" role="alert">
              {error}
            </p>
          ) : null}
          <DialogFooter>
            <Button onClick={() => onOpenChange(false)} type="button" variant="outline">
              Cancel
            </Button>
            <Button disabled={submitting} type="submit">
              {submitting ? 'Saving…' : rule ? 'Save changes' : 'Create rule'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
