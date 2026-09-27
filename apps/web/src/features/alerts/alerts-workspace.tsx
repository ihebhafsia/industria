'use client'

import { Badge, Button, cn } from '@industria/ui'
import {
  BellRing,
  Clock3,
  Eye,
  FileWarning,
  Pencil,
  Plus,
  Power,
  Siren,
  Trash2,
} from 'lucide-react'
import { useSearchParams } from 'next/navigation'
import { useMemo, useState } from 'react'

import type { DataTableColumn } from '@/components/common/data-table'
import type {
  AlertRuleSummary,
  AlertSeverity,
  AlertStatus,
  AlertSummary,
} from '@/lib/api/contracts'

import { DataTable } from '@/components/common/data-table'
import { EmptyState } from '@/components/common/empty-state'
import { ErrorState } from '@/components/common/error-state'
import { TableLoadingState } from '@/components/common/loading-state'
import { MetricCard } from '@/components/common/metric-card'
import { PageHeader } from '@/components/common/page-header'
import { AlertDetailDrawer } from '@/features/alerts/alert-detail-drawer'
import {
  useArchiveAlertRuleMutation,
  useCreateAlertRuleMutation,
  useSetAlertRuleEnabledMutation,
  useUpdateAlertRuleMutation,
} from '@/features/alerts/mutations'
import {
  alertOperatorLabel,
  alertSeverityPresentation,
  alertStatusPresentation,
  formatAcknowledgeDuration,
  formatAlertDuration,
} from '@/features/alerts/presentation'
import { useAlertHealthQuery, useAlertRulesQuery, useAlertsQuery } from '@/features/alerts/queries'
import { RuleBuilderDialog } from '@/features/alerts/rule-builder-dialog'
import {
  useAssetsQuery,
  useAssetTypesQuery,
  useFactoryScope,
  useZonesQuery,
} from '@/features/factory/queries'
import { useTelemetryScope } from '@/features/telemetry/telemetry-realtime-provider'

type AlertTab = 'ACTIVE' | 'ACKNOWLEDGED' | 'RESOLVED' | 'RULES'

const fieldClassName =
  'h-9 rounded-md border border-input bg-background px-3 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/20'

function formatDate(value: string): string {
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(
    new Date(value),
  )
}

function ruleConditionSummary(rule: AlertRuleSummary): string {
  return rule.conditions.conditions
    .flatMap((condition) =>
      'metric' in condition
        ? [
            `${condition.metric} ${alertOperatorLabel[condition.operator]} ${condition.value} ${condition.unit}`,
          ]
        : ['Compound group'],
    )
    .join(` ${rule.conditions.logic} `)
}

export function AlertsWorkspace() {
  const searchParameters = useSearchParams()
  const scope = useFactoryScope()
  const organizationId = scope.organization?.id ?? ''
  const siteId = scope.site?.id ?? ''
  const [tab, setTab] = useState<AlertTab>('ACTIVE')
  const [severity, setSeverity] = useState<AlertSeverity | ''>('')
  const [zoneId, setZoneId] = useState('')
  const [assetId, setAssetId] = useState('')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [selectedAlertId, setSelectedAlertId] = useState<string | null>(
    searchParameters.get('alert'),
  )
  const [ruleDialogOpen, setRuleDialogOpen] = useState(false)
  const [editingRule, setEditingRule] = useState<AlertRuleSummary | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const status: AlertStatus = tab === 'RULES' ? 'ACTIVE' : tab
  const filters = useMemo(
    () => ({
      ...(assetId ? { assetId } : {}),
      ...(dateFrom ? { dateFrom: new Date(`${dateFrom}T00:00:00`).toISOString() } : {}),
      ...(dateTo ? { dateTo: new Date(`${dateTo}T23:59:59.999`).toISOString() } : {}),
      ...(severity ? { severity } : {}),
      status,
      ...(zoneId ? { zoneId } : {}),
    }),
    [assetId, dateFrom, dateTo, severity, status, zoneId],
  )
  const alerts = useAlertsQuery(scope.organization?.id, scope.site?.id, filters)
  const health = useAlertHealthQuery(scope.organization?.id, scope.site?.id)
  const rules = useAlertRulesQuery(scope.organization?.id, scope.site?.id)
  const assets = useAssetsQuery(scope.organization?.id, scope.site?.id)
  const zones = useZonesQuery(scope.organization?.id, scope.site?.id)
  const assetTypes = useAssetTypesQuery(scope.organization?.id)
  const createRule = useCreateAlertRuleMutation(organizationId, siteId)
  const updateRule = useUpdateAlertRuleMutation(organizationId, siteId)
  const setEnabled = useSetAlertRuleEnabledMutation(organizationId, siteId)
  const archiveRule = useArchiveAlertRuleMutation(organizationId, siteId)
  const permissions = scope.membership?.permissions ?? []
  const canManageRules = permissions.includes('alert-rule.manage')
  const canAcknowledge = permissions.includes('alert.acknowledge')
  const canResolve = permissions.includes('alert.resolve')
  const canCreateIncident = permissions.includes('incident.manage')
  const realtimeScope = useMemo(
    () =>
      scope.organization && scope.site
        ? { assetIds: [], organizationId: scope.organization.id, siteId: scope.site.id }
        : null,
    [scope.organization, scope.site],
  )
  const connectionState = useTelemetryScope(realtimeScope)

  const alertColumns = useMemo<readonly DataTableColumn<AlertSummary>[]>(
    () => [
      {
        cell: (alert) => {
          const view = alertSeverityPresentation[alert.severity]
          return (
            <Badge className={view.className} variant="outline">
              {view.label}
            </Badge>
          )
        },
        header: 'Severity',
        id: 'severity',
      },
      {
        cell: (alert) => {
          const view = alertStatusPresentation[alert.status]
          return (
            <Badge className={view.className} variant="outline">
              {view.label}
            </Badge>
          )
        },
        header: 'Status',
        id: 'status',
      },
      {
        cell: (alert) => (
          <span className="font-mono text-xs">
            {formatAlertDuration(alert.rule.durationSeconds)}
          </span>
        ),
        header: 'Duration',
        id: 'duration',
      },
      {
        cell: (alert) => (
          <div>
            <p className="font-mono text-xs font-semibold">{alert.asset.code}</p>
            <p className="text-muted-foreground mt-1 min-w-32 text-xs">{alert.asset.name}</p>
          </div>
        ),
        header: 'Asset',
        id: 'asset',
      },
      {
        cell: (alert) => (
          <div>
            <p className="min-w-52 font-medium">{alert.rule.name}</p>
            <p className="text-muted-foreground mt-1 font-mono text-xs">
              {alert.triggerMetric} = {alert.triggerValue} {alert.triggerUnit}
            </p>
          </div>
        ),
        header: 'Rule / trigger',
        id: 'rule',
      },
      {
        cell: (alert) => (
          <div>
            <p className="text-xs">{formatDate(alert.triggeredAt)}</p>
            <p className="text-muted-foreground mt-1 text-xs">
              {alert.acknowledgedAt
                ? `Acknowledged ${formatDate(alert.acknowledgedAt)}`
                : 'Awaiting acknowledgement'}
            </p>
          </div>
        ),
        className: 'min-w-48',
        header: 'Timing',
        id: 'timing',
      },
      {
        cell: (alert) => (
          <span className="text-xs">{alert.acknowledgedBy?.displayName ?? '—'}</span>
        ),
        className: 'min-w-36',
        header: 'Acknowledged by',
        id: 'acknowledgedBy',
      },
      {
        cell: (alert) => (
          <Button
            aria-label={`Inspect ${alert.title}`}
            onClick={() => setSelectedAlertId(alert.id)}
            size="icon"
            variant="ghost"
          >
            <Eye aria-hidden="true" className="size-4" />
          </Button>
        ),
        className: 'w-16 text-right',
        header: 'View',
        id: 'view',
      },
    ],
    [],
  )

  const ruleColumns = useMemo<readonly DataTableColumn<AlertRuleSummary>[]>(
    () => [
      {
        cell: (rule) => (
          <div>
            <p className="font-medium">{rule.name}</p>
            <p className="text-muted-foreground mt-1 max-w-72 truncate font-mono text-xs">
              {ruleConditionSummary(rule)}
            </p>
          </div>
        ),
        header: 'Rule / condition',
        id: 'rule',
      },
      {
        cell: (rule) => (
          <Badge className={alertSeverityPresentation[rule.severity].className} variant="outline">
            {alertSeverityPresentation[rule.severity].label}
          </Badge>
        ),
        header: 'Severity',
        id: 'severity',
      },
      {
        cell: (rule) => (
          <div>
            <p className="text-xs font-medium">{rule.scopeType.replace('_', ' ')}</p>
            <p className="text-muted-foreground mt-1 text-xs">
              {rule.asset?.code ?? rule.zone?.code ?? rule.assetType?.code ?? scope.site?.code}
            </p>
          </div>
        ),
        header: 'Scope',
        id: 'scope',
      },
      {
        cell: (rule) => (
          <div className="text-xs">
            <p>{formatAlertDuration(rule.durationSeconds)} persistence</p>
            <p className="text-muted-foreground mt-1">
              {formatAlertDuration(rule.recoveryDurationSeconds)} recovery ·{' '}
              {formatAlertDuration(rule.cooldownSeconds)} cooldown
            </p>
          </div>
        ),
        className: 'min-w-48',
        header: 'Timing',
        id: 'timing',
      },
      {
        cell: (rule) => (
          <Badge variant={rule.enabled ? 'default' : 'outline'}>
            {rule.enabled ? 'Enabled' : 'Disabled'}
          </Badge>
        ),
        header: 'State',
        id: 'state',
      },
      {
        cell: (rule) =>
          canManageRules ? (
            <div className="flex justify-end gap-1">
              <Button
                aria-label={`Edit ${rule.name}`}
                disabled={rule.conditions.conditions.some((condition) => !('metric' in condition))}
                onClick={() => {
                  setEditingRule(rule)
                  setRuleDialogOpen(true)
                }}
                size="icon"
                title={
                  rule.conditions.conditions.some((condition) => !('metric' in condition))
                    ? 'Nested condition groups are managed through the API in this version.'
                    : 'Edit rule'
                }
                variant="ghost"
              >
                <Pencil aria-hidden="true" className="size-4" />
              </Button>
              <Button
                aria-label={`${rule.enabled ? 'Disable' : 'Enable'} ${rule.name}`}
                disabled={setEnabled.isPending}
                onClick={() =>
                  void setEnabled
                    .mutateAsync({ enabled: !rule.enabled, ruleId: rule.id })
                    .catch((cause: unknown) =>
                      setActionError(
                        cause instanceof Error ? cause.message : 'Rule state change failed.',
                      ),
                    )
                }
                size="icon"
                variant="ghost"
              >
                <Power aria-hidden="true" className="size-4" />
              </Button>
              <Button
                aria-label={`Archive ${rule.name}`}
                disabled={archiveRule.isPending}
                onClick={() =>
                  void archiveRule
                    .mutateAsync(rule.id)
                    .catch((cause: unknown) =>
                      setActionError(
                        cause instanceof Error ? cause.message : 'Rule archive failed.',
                      ),
                    )
                }
                size="icon"
                variant="ghost"
              >
                <Trash2 aria-hidden="true" className="size-4" />
              </Button>
            </div>
          ) : null,
        className: 'w-32 text-right',
        header: 'Actions',
        id: 'actions',
      },
    ],
    [archiveRule, canManageRules, scope.site?.code, setEnabled],
  )

  const loading =
    scope.currentUser.isPending ||
    scope.sites.isPending ||
    alerts.isPending ||
    health.isPending ||
    rules.isPending ||
    assets.isPending ||
    zones.isPending ||
    assetTypes.isPending
  const failed =
    scope.currentUser.isError ||
    scope.sites.isError ||
    alerts.isError ||
    health.isError ||
    rules.isError ||
    assets.isError ||
    zones.isError ||
    assetTypes.isError

  if (loading) return <TableLoadingState rows={8} />
  if (failed || !health.data) {
    return (
      <div className="bg-card rounded-xl border">
        <ErrorState
          onRetry={() => {
            void alerts.refetch()
            void health.refetch()
            void rules.refetch()
            void assets.refetch()
            void zones.refetch()
            void assetTypes.refetch()
          }}
          title="Alert workspace unavailable"
        />
      </div>
    )
  }

  const displayedData = tab === 'RULES' ? (rules.data?.data ?? []) : (alerts.data?.data ?? [])

  return (
    <div className="space-y-6">
      <PageHeader
        actions={
          canManageRules ? (
            <Button
              onClick={() => {
                setEditingRule(null)
                setRuleDialogOpen(true)
              }}
            >
              <Plus aria-hidden="true" className="size-4" /> New rule
            </Button>
          ) : null
        }
        description="Durable telemetry rules, operator acknowledgement, recovery, and auditable resolution for the selected Site."
        eyebrow={`${scope.site?.code ?? 'SITE'} · Event intelligence · ${connectionState}`}
        title="Alerts"
      />

      {actionError ? (
        <p
          className="bg-destructive/10 text-destructive rounded-md border px-4 py-3 text-sm"
          role="alert"
        >
          {actionError}
        </p>
      ) : null}

      <section
        className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5"
        aria-label="Alert health metrics"
      >
        <MetricCard
          detail="Unresolved critical severity"
          icon={Siren}
          label="Active critical"
          tone={health.data.activeCritical > 0 ? 'critical' : 'default'}
          value={health.data.activeCritical}
        />
        <MetricCard
          detail="Unresolved high severity"
          icon={FileWarning}
          label="Active high"
          tone={health.data.activeHigh > 0 ? 'warning' : 'default'}
          value={health.data.activeHigh}
        />
        <MetricCard
          detail="Active and awaiting operator action"
          icon={BellRing}
          label="Unacknowledged"
          tone={health.data.unacknowledged > 0 ? 'warning' : 'default'}
          value={health.data.unacknowledged}
        />
        <MetricCard
          detail="Triggered since UTC day boundary"
          icon={BellRing}
          label="Alerts today"
          value={health.data.alertsToday}
        />
        <MetricCard
          detail="Across acknowledged alert history"
          icon={Clock3}
          label="Average acknowledge"
          value={formatAcknowledgeDuration(health.data.averageAcknowledgeSeconds)}
        />
      </section>

      <section className="bg-card rounded-lg border" aria-label="Alert filters">
        <div className="flex flex-wrap gap-2 border-b p-3" role="tablist">
          {(['ACTIVE', 'ACKNOWLEDGED', 'RESOLVED', 'RULES'] as const).map((candidate) => (
            <button
              aria-selected={tab === candidate}
              className={cn(
                'rounded-md px-3 py-1.5 text-xs font-medium',
                tab === candidate
                  ? 'bg-primary text-primary-foreground'
                  : 'text-muted-foreground hover:bg-muted',
              )}
              key={candidate}
              onClick={() => setTab(candidate)}
              role="tab"
              type="button"
            >
              {candidate === 'RULES' ? 'Rules' : alertStatusPresentation[candidate].label}
            </button>
          ))}
        </div>
        {tab !== 'RULES' ? (
          <div className="grid gap-3 p-3 sm:grid-cols-2 lg:grid-cols-6">
            <select aria-label="Site" className={fieldClassName} disabled value={siteId}>
              <option value={siteId}>{scope.site?.name ?? 'Current Site'}</option>
            </select>
            <select
              aria-label="Zone"
              className={fieldClassName}
              onChange={(event) => {
                setZoneId(event.target.value)
                setAssetId('')
              }}
              value={zoneId}
            >
              <option value="">All zones</option>
              {(zones.data?.data ?? []).map((zone) => (
                <option key={zone.id} value={zone.id}>
                  {zone.code}
                </option>
              ))}
            </select>
            <select
              aria-label="Asset"
              className={fieldClassName}
              onChange={(event) => setAssetId(event.target.value)}
              value={assetId}
            >
              <option value="">All assets</option>
              {(assets.data?.data ?? [])
                .filter((asset) => !zoneId || asset.zoneId === zoneId)
                .map((asset) => (
                  <option key={asset.id} value={asset.id}>
                    {asset.code}
                  </option>
                ))}
            </select>
            <select
              aria-label="Severity"
              className={fieldClassName}
              onChange={(event) => setSeverity(event.target.value as AlertSeverity | '')}
              value={severity}
            >
              <option value="">All severities</option>
              {(['INFO', 'WARNING', 'HIGH', 'CRITICAL'] as const).map((value) => (
                <option key={value}>{value}</option>
              ))}
            </select>
            <input
              aria-label="From date"
              className={fieldClassName}
              onChange={(event) => setDateFrom(event.target.value)}
              type="date"
              value={dateFrom}
            />
            <input
              aria-label="To date"
              className={fieldClassName}
              onChange={(event) => setDateTo(event.target.value)}
              type="date"
              value={dateTo}
            />
          </div>
        ) : null}
      </section>

      <div className="grid gap-6 2xl:grid-cols-[minmax(0,1fr)_18rem]">
        <section className="bg-card overflow-hidden rounded-lg border">
          {displayedData.length > 0 ? (
            <div className="overflow-x-auto">
              {tab === 'RULES' ? (
                <DataTable
                  caption="Alert rules"
                  columns={ruleColumns}
                  data={rules.data?.data ?? []}
                  getRowKey={(item) => item.id}
                />
              ) : (
                <DataTable
                  caption={`${tab.toLocaleLowerCase()} alerts`}
                  columns={alertColumns}
                  data={alerts.data?.data ?? []}
                  getRowKey={(item) => item.id}
                />
              )}
            </div>
          ) : (
            <EmptyState
              description={
                tab === 'RULES'
                  ? 'Create a threshold rule to evaluate committed telemetry.'
                  : 'No alerts match the selected lifecycle and filters.'
              }
              icon={BellRing}
              title={tab === 'RULES' ? 'No alert rules' : `No ${tab.toLocaleLowerCase()} alerts`}
            />
          )}
        </section>
        <aside className="bg-card rounded-lg border p-4" aria-labelledby="top-alerting-assets">
          <h2 className="text-sm font-semibold" id="top-alerting-assets">
            Top alerting assets
          </h2>
          <p className="text-muted-foreground mt-1 text-xs">Highest historical alert counts</p>
          <ol className="mt-4 space-y-3">
            {health.data.topAlertingAssets.map((asset, index) => (
              <li className="flex items-center gap-3 text-sm" key={asset.id}>
                <span className="bg-muted grid size-7 place-items-center rounded font-mono text-xs">
                  {index + 1}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{asset.code}</span>
                  <span className="text-muted-foreground block truncate text-xs">{asset.name}</span>
                </span>
                <Badge variant="outline">{asset.alertCount}</Badge>
              </li>
            ))}
          </ol>
        </aside>
      </div>

      <AlertDetailDrawer
        alertId={selectedAlertId}
        canAcknowledge={canAcknowledge}
        canCreateIncident={canCreateIncident}
        canResolve={canResolve}
        onOpenChange={(open) => {
          if (!open) setSelectedAlertId(null)
        }}
        open={selectedAlertId !== null}
        organizationId={organizationId}
        siteId={siteId}
      />
      {ruleDialogOpen ? (
        <RuleBuilderDialog
          assets={assets.data?.data ?? []}
          assetTypes={assetTypes.data?.data ?? []}
          key={editingRule?.id ?? 'new-rule'}
          onOpenChange={setRuleDialogOpen}
          onSubmit={(input) =>
            editingRule
              ? updateRule
                  .mutateAsync({
                    expectedVersion: editingRule.version,
                    input,
                    ruleId: editingRule.id,
                  })
                  .then(() => undefined)
              : createRule.mutateAsync(input).then(() => undefined)
          }
          open
          rule={editingRule}
          siteId={siteId}
          submitting={createRule.isPending || updateRule.isPending}
          zones={zones.data?.data ?? []}
        />
      ) : null}
    </div>
  )
}
