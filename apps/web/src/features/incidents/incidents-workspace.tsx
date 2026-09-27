'use client'

import { Badge, Button } from '@industria/ui'
import { Clock3, Eye, Plus, ShieldAlert, Siren, Wrench } from 'lucide-react'
import { useSearchParams } from 'next/navigation'
import { useMemo, useState } from 'react'

import type { DataTableColumn } from '@/components/common/data-table'
import type {
  IncidentRootCauseCategory,
  IncidentSeverity,
  IncidentStatus,
  IncidentSummary,
} from '@/lib/api/contracts'

import { DataTable } from '@/components/common/data-table'
import { EmptyState } from '@/components/common/empty-state'
import { ErrorState } from '@/components/common/error-state'
import { TableLoadingState } from '@/components/common/loading-state'
import { MetricCard } from '@/components/common/metric-card'
import { PageHeader } from '@/components/common/page-header'
import { Search } from '@/components/common/search'
import { useAlertsQuery } from '@/features/alerts/queries'
import { useAssetsQuery, useFactoryScope } from '@/features/factory/queries'
import { IncidentCreateDialog } from '@/features/incidents/incident-create-dialog'
import { IncidentDetailDrawer } from '@/features/incidents/incident-detail-drawer'
import { useCreateIncidentMutation } from '@/features/incidents/mutations'
import {
  formatIncidentDuration,
  incidentSeverityPresentation,
  incidentStatusPresentation,
} from '@/features/incidents/presentation'
import {
  useIncidentAssigneesQuery,
  useIncidentHealthQuery,
  useIncidentsQuery,
} from '@/features/incidents/queries'
import { useTelemetryScope } from '@/features/telemetry/telemetry-realtime-provider'

const fieldClassName =
  'h-9 rounded-md border border-input bg-background px-3 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/20'

function formatted(value: string): string {
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(
    new Date(value),
  )
}

export function IncidentsWorkspace() {
  const searchParameters = useSearchParams()
  const initialAlertId = searchParameters.get('alert')
  const scope = useFactoryScope()
  const organizationId = scope.organization?.id ?? ''
  const siteId = scope.site?.id ?? ''
  const [createOpen, setCreateOpen] = useState(searchParameters.get('create') === 'true')
  const [selectedIncidentId, setSelectedIncidentId] = useState<string | null>(
    searchParameters.get('incident'),
  )
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState<IncidentStatus | ''>('')
  const [severity, setSeverity] = useState<IncidentSeverity | ''>('')
  const [assetId, setAssetId] = useState('')
  const [assignedToUserId, setAssignedToUserId] = useState('')
  const [rootCauseCategory, setRootCauseCategory] = useState<IncidentRootCauseCategory | ''>('')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const filters = useMemo(
    () => ({
      ...(assetId ? { assetId } : {}),
      ...(assignedToUserId ? { assignedToUserId } : {}),
      ...(dateFrom ? { dateFrom: new Date(`${dateFrom}T00:00:00`).toISOString() } : {}),
      ...(dateTo ? { dateTo: new Date(`${dateTo}T23:59:59.999`).toISOString() } : {}),
      ...(rootCauseCategory ? { rootCauseCategory } : {}),
      ...(severity ? { severity } : {}),
      ...(status ? { status } : {}),
    }),
    [assetId, assignedToUserId, dateFrom, dateTo, rootCauseCategory, severity, status],
  )
  const incidents = useIncidentsQuery(scope.organization?.id, scope.site?.id, filters)
  const health = useIncidentHealthQuery(scope.organization?.id, scope.site?.id)
  const assignees = useIncidentAssigneesQuery(scope.organization?.id, scope.site?.id)
  const assets = useAssetsQuery(scope.organization?.id, scope.site?.id)
  const alerts = useAlertsQuery(scope.organization?.id, scope.site?.id, {})
  const createIncident = useCreateIncidentMutation(organizationId)
  const permissions = scope.membership?.permissions ?? []
  const canManage = permissions.includes('incident.manage')
  const canRespond = permissions.includes('incident.respond')
  const realtimeScope = useMemo(
    () =>
      scope.organization && scope.site
        ? { assetIds: [], organizationId: scope.organization.id, siteId: scope.site.id }
        : null,
    [scope.organization, scope.site],
  )
  useTelemetryScope(realtimeScope)

  const visibleIncidents = useMemo(() => {
    const query = search.trim().toLocaleLowerCase()
    if (!query) return incidents.data?.data ?? []
    return (incidents.data?.data ?? []).filter(
      (incident) =>
        incident.reference.toLocaleLowerCase().includes(query) ||
        incident.title.toLocaleLowerCase().includes(query) ||
        incident.primaryAsset.code.toLocaleLowerCase().includes(query) ||
        incident.assignedTo?.displayName.toLocaleLowerCase().includes(query),
    )
  }, [incidents.data?.data, search])

  const columns = useMemo<readonly DataTableColumn<IncidentSummary>[]>(
    () => [
      {
        cell: (incident) => (
          <div>
            <p className="text-primary font-mono text-xs font-semibold">{incident.reference}</p>
            <p className="mt-1 min-w-60 font-medium">{incident.title}</p>
          </div>
        ),
        header: 'Incident',
        id: 'incident',
      },
      {
        cell: (incident) => (
          <Badge
            className={incidentSeverityPresentation[incident.severity].className}
            variant="outline"
          >
            {incidentSeverityPresentation[incident.severity].label}
          </Badge>
        ),
        header: 'Severity',
        id: 'severity',
      },
      {
        cell: (incident) => (
          <Badge
            className={incidentStatusPresentation[incident.status].className}
            variant="outline"
          >
            {incidentStatusPresentation[incident.status].label}
          </Badge>
        ),
        header: 'Status',
        id: 'status',
      },
      {
        cell: (incident) => (
          <div>
            <p className="font-mono text-xs font-semibold">{incident.primaryAsset.code}</p>
            <p className="text-muted-foreground mt-1 text-xs">{incident.primaryAsset.name}</p>
          </div>
        ),
        header: 'Primary asset',
        id: 'asset',
      },
      {
        cell: (incident) => (
          <span className="text-sm">{incident.assignedTo?.displayName ?? 'Unassigned'}</span>
        ),
        header: 'Owner',
        id: 'owner',
      },
      {
        cell: (incident) => (
          <div className="text-xs">
            <p>{formatted(incident.detectedAt)}</p>
            <p className="text-muted-foreground mt-1">
              {incident.resolvedAt
                ? `Resolved ${formatted(incident.resolvedAt)}`
                : incident.acknowledgedAt
                  ? `Acknowledged ${formatted(incident.acknowledgedAt)}`
                  : 'Awaiting acknowledgement'}
            </p>
          </div>
        ),
        className: 'min-w-48',
        header: 'Timing',
        id: 'timing',
      },
      {
        cell: (incident) => (
          <Button
            aria-label={`Inspect ${incident.reference}`}
            onClick={() => setSelectedIncidentId(incident.id)}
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

  const loading =
    scope.currentUser.isPending ||
    scope.sites.isPending ||
    incidents.isPending ||
    health.isPending ||
    assignees.isPending ||
    assets.isPending ||
    alerts.isPending
  const failed =
    scope.currentUser.isError ||
    scope.sites.isError ||
    incidents.isError ||
    health.isError ||
    assignees.isError ||
    assets.isError ||
    alerts.isError
  if (loading) return <TableLoadingState rows={8} />
  if (failed || !health.data) {
    return (
      <div className="bg-card rounded-xl border">
        <ErrorState
          onRetry={() => {
            void incidents.refetch()
            void health.refetch()
            void assignees.refetch()
            void assets.refetch()
            void alerts.refetch()
          }}
          title="Incident workspace unavailable"
        />
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <PageHeader
        actions={
          canManage ? (
            <Button onClick={() => setCreateOpen(true)}>
              <Plus aria-hidden="true" className="size-4" /> New incident
            </Button>
          ) : null
        }
        description="Operator-owned incident response, linked evidence, corrective work, root cause, and deterministic Digital Twin replay."
        eyebrow={`${scope.site?.code ?? 'SITE'} · Operational response`}
        title="Incidents"
      />

      <section
        aria-label="Incident health metrics"
        className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"
      >
        <MetricCard
          detail="All incidents not yet resolved"
          icon={Siren}
          label="Open incidents"
          tone={health.data.openIncidents > 0 ? 'warning' : 'default'}
          value={health.data.openIncidents}
        />
        <MetricCard
          detail="Open critical-severity response"
          icon={ShieldAlert}
          label="Critical incidents"
          tone={health.data.criticalIncidents > 0 ? 'critical' : 'default'}
          value={health.data.criticalIncidents}
        />
        <MetricCard
          detail={`Across ${health.data.sample.acknowledged} acknowledged incidents`}
          icon={Clock3}
          label="Mean acknowledge"
          value={formatIncidentDuration(health.data.meanTimeToAcknowledgeSeconds)}
        />
        <MetricCard
          detail={`Across ${health.data.sample.resolved} resolved incidents`}
          icon={Wrench}
          label="Mean resolution"
          value={formatIncidentDuration(health.data.meanTimeToResolveSeconds)}
        />
      </section>

      <section aria-label="Incident filters" className="bg-card rounded-lg border p-3">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-8">
          <div className="xl:col-span-2">
            <Search
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Reference, title, asset, owner…"
              value={search}
            />
          </div>
          <select
            aria-label="Status"
            className={fieldClassName}
            onChange={(event) => setStatus(event.target.value as IncidentStatus | '')}
            value={status}
          >
            <option value="">All statuses</option>
            {(['OPEN', 'INVESTIGATING', 'MITIGATED', 'RESOLVED'] as const).map((value) => (
              <option key={value}>{value}</option>
            ))}
          </select>
          <select
            aria-label="Severity"
            className={fieldClassName}
            onChange={(event) => setSeverity(event.target.value as IncidentSeverity | '')}
            value={severity}
          >
            <option value="">All severities</option>
            {(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'] as const).map((value) => (
              <option key={value}>{value}</option>
            ))}
          </select>
          <select
            aria-label="Asset"
            className={fieldClassName}
            onChange={(event) => setAssetId(event.target.value)}
            value={assetId}
          >
            <option value="">All assets</option>
            {(assets.data?.data ?? []).map((asset) => (
              <option key={asset.id} value={asset.id}>
                {asset.code}
              </option>
            ))}
          </select>
          <select
            aria-label="Owner"
            className={fieldClassName}
            onChange={(event) => setAssignedToUserId(event.target.value)}
            value={assignedToUserId}
          >
            <option value="">All owners</option>
            {(assignees.data ?? []).map((assignee) => (
              <option key={assignee.id} value={assignee.user.id}>
                {assignee.user.displayName}
              </option>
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
        <div className="mt-3 flex items-center gap-3">
          <select
            aria-label="Root cause"
            className={fieldClassName}
            onChange={(event) =>
              setRootCauseCategory(event.target.value as IncidentRootCauseCategory | '')
            }
            value={rootCauseCategory}
          >
            <option value="">All root-cause categories</option>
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
            ].map((value) => (
              <option key={value}>{value}</option>
            ))}
          </select>
          <span className="text-muted-foreground ml-auto font-mono text-xs">
            {visibleIncidents.length} results
          </span>
        </div>
      </section>

      <div className="grid gap-6 2xl:grid-cols-[minmax(0,1fr)_19rem]">
        <section className="bg-card overflow-hidden rounded-lg border">
          {visibleIncidents.length ? (
            <div className="overflow-x-auto">
              <DataTable
                caption="Operational incidents"
                columns={columns}
                data={visibleIncidents}
                getRowKey={(incident) => incident.id}
              />
            </div>
          ) : (
            <EmptyState
              description="No incidents match the selected Site and filters."
              icon={Siren}
              title="No incidents found"
            />
          )}
        </section>
        <aside className="space-y-6">
          <section aria-labelledby="incident-assets-kpi" className="bg-card rounded-lg border p-4">
            <h2 className="text-sm font-semibold" id="incident-assets-kpi">
              Incident-prone assets
            </h2>
            <ol className="mt-4 space-y-3">
              {health.data.incidentsByAsset.map((asset, index) => (
                <li className="flex items-center gap-3 text-sm" key={asset.id}>
                  <span className="bg-muted grid size-7 place-items-center rounded font-mono text-xs">
                    {index + 1}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-mono text-xs font-semibold">{asset.code}</span>
                    <span className="text-muted-foreground block truncate text-xs">
                      {asset.name}
                    </span>
                  </span>
                  <Badge variant="outline">{asset.incidentCount}</Badge>
                </li>
              ))}
            </ol>
          </section>
          <section aria-labelledby="root-cause-kpi" className="bg-card rounded-lg border p-4">
            <h2 className="text-sm font-semibold" id="root-cause-kpi">
              Root-cause distribution
            </h2>
            <ul className="mt-4 space-y-2">
              {health.data.incidentsByRootCause.map((cause) => (
                <li
                  className="flex items-center justify-between gap-3 text-xs"
                  key={cause.category}
                >
                  <span>{cause.category.replaceAll('_', ' ')}</span>
                  <Badge variant="outline">{cause.incidentCount}</Badge>
                </li>
              ))}
            </ul>
          </section>
        </aside>
      </div>

      {createOpen ? (
        <IncidentCreateDialog
          alerts={alerts.data?.data ?? []}
          assets={assets.data?.data ?? []}
          assignees={assignees.data ?? []}
          initialAlertId={initialAlertId}
          onInspectExisting={(incident) => {
            setCreateOpen(false)
            setSelectedIncidentId(incident.id)
          }}
          onOpenChange={setCreateOpen}
          onSubmit={(input) =>
            createIncident.mutateAsync(input).then((created) => {
              setSelectedIncidentId(created.id)
            })
          }
          open
          organizationId={scope.organization?.id}
          siteId={siteId}
          submitting={createIncident.isPending}
        />
      ) : null}
      <IncidentDetailDrawer
        alerts={alerts.data?.data ?? []}
        assets={assets.data?.data ?? []}
        assignees={assignees.data ?? []}
        canManage={canManage}
        canRespond={canRespond}
        incidentId={selectedIncidentId}
        onOpenChange={(open) => {
          if (!open) setSelectedIncidentId(null)
        }}
        open={selectedIncidentId !== null}
        organizationId={organizationId}
      />
    </div>
  )
}
