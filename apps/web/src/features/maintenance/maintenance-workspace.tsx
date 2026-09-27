'use client'

import { Badge, Button } from '@industria/ui'
import {
  CalendarClock,
  CalendarPlus,
  CheckCircle2,
  ClipboardPlus,
  Eye,
  RefreshCw,
  Siren,
} from 'lucide-react'
import { useSearchParams } from 'next/navigation'
import { useMemo, useState } from 'react'

import type { DataTableColumn } from '@/components/common/data-table'
import type { WorkOrderSummary } from '@/lib/api/contracts'

import { DataTable } from '@/components/common/data-table'
import { EmptyState } from '@/components/common/empty-state'
import { ErrorState } from '@/components/common/error-state'
import { TableLoadingState } from '@/components/common/loading-state'
import { MetricCard } from '@/components/common/metric-card'
import { PageHeader } from '@/components/common/page-header'
import { Search } from '@/components/common/search'
import { useAssetsQuery, useFactoryScope } from '@/features/factory/queries'
import {
  MaintenancePlanDialog,
  WorkOrderCreateDialog,
} from '@/features/maintenance/maintenance-form-dialogs'
import { MaintenancePlanCard } from '@/features/maintenance/maintenance-plan-card'
import {
  useCreateMaintenancePlanMutation,
  useCreateWorkOrderMutation,
  useGenerateMaintenanceMutation,
} from '@/features/maintenance/mutations'
import {
  formatMaintenanceDue,
  maintenanceTimingPresentation,
  workOrderPriorityPresentation,
  workOrderStatusPresentation,
} from '@/features/maintenance/presentation'
import {
  useMaintenanceAssigneesQuery,
  useMaintenanceDashboardQuery,
  useMaintenancePlansQuery,
  useWorkOrdersQuery,
} from '@/features/maintenance/queries'
import { WorkOrderDrawer } from '@/features/maintenance/work-order-drawer'

export function MaintenanceWorkspace() {
  const searchParameters = useSearchParams()
  const scope = useFactoryScope()
  const organizationId = scope.organization?.id ?? ''
  const siteId = scope.site?.id ?? ''
  const dashboard = useMaintenanceDashboardQuery(scope.organization?.id, scope.site?.id)
  const plans = useMaintenancePlansQuery(scope.organization?.id, scope.site?.id)
  const workOrders = useWorkOrdersQuery(scope.organization?.id, scope.site?.id)
  const assignees = useMaintenanceAssigneesQuery(scope.organization?.id, scope.site?.id)
  const assets = useAssetsQuery(scope.organization?.id, scope.site?.id)
  const createPlan = useCreateMaintenancePlanMutation(organizationId, siteId)
  const createWorkOrder = useCreateWorkOrderMutation(organizationId, siteId)
  const generate = useGenerateMaintenanceMutation(organizationId, siteId)
  const [planDialogOpen, setPlanDialogOpen] = useState(false)
  const [workOrderDialogOpen, setWorkOrderDialogOpen] = useState(false)
  const [selectedWorkOrderId, setSelectedWorkOrderId] = useState<string | null>(
    searchParameters.get('workOrder'),
  )
  const [search, setSearch] = useState('')
  const [actionMessage, setActionMessage] = useState<string | null>(null)
  const permissions = scope.membership?.permissions ?? []
  const canManage = permissions.includes('maintenance.manage')
  const canExecutePermission = permissions.includes('maintenance.execute')
  const selectedWorkOrder =
    workOrders.data?.data.find((workOrder) => workOrder.id === selectedWorkOrderId) ?? null

  const visibleWorkOrders = useMemo(() => {
    const query = search.trim().toLocaleLowerCase()
    if (!query) return workOrders.data?.data ?? []
    return (workOrders.data?.data ?? []).filter(
      (workOrder) =>
        workOrder.number.toLocaleLowerCase().includes(query) ||
        workOrder.title.toLocaleLowerCase().includes(query) ||
        workOrder.asset?.code.toLocaleLowerCase().includes(query),
    )
  }, [search, workOrders.data?.data])

  const columns = useMemo<readonly DataTableColumn<WorkOrderSummary>[]>(
    () => [
      {
        cell: (workOrder) => (
          <div>
            <p className="text-primary font-mono text-xs font-semibold">{workOrder.number}</p>
            <p className="mt-1 min-w-56 font-medium">{workOrder.title}</p>
          </div>
        ),
        header: 'Work order',
        id: 'workOrder',
      },
      {
        cell: (workOrder) => (
          <div>
            <p className="font-mono text-xs font-semibold">{workOrder.asset?.code ?? '—'}</p>
            <p className="text-muted-foreground mt-1 text-xs">{workOrder.asset?.name}</p>
          </div>
        ),
        className: 'min-w-36',
        header: 'Asset',
        id: 'asset',
      },
      {
        cell: (workOrder) => {
          const view = workOrderStatusPresentation[workOrder.status]
          return (
            <Badge className={view.className} variant="outline">
              {view.label}
            </Badge>
          )
        },
        className: 'min-w-28',
        header: 'Status',
        id: 'status',
      },
      {
        cell: (workOrder) => {
          const view = workOrderPriorityPresentation[workOrder.priority]
          return (
            <Badge className={view.className} variant="outline">
              {view.label}
            </Badge>
          )
        },
        className: 'min-w-24',
        header: 'Priority',
        id: 'priority',
      },
      {
        cell: (workOrder) => (
          <div>
            <p className="text-sm font-medium">
              {formatMaintenanceDue({
                dueAt: workOrder.dueAt,
                dueRuntimeHours: workOrder.dueRuntimeHours,
              })}
            </p>
            <p className="text-muted-foreground mt-1 text-xs">
              {maintenanceTimingPresentation[workOrder.timing].label}
            </p>
          </div>
        ),
        className: 'min-w-40',
        header: 'Due',
        id: 'due',
      },
      {
        cell: (workOrder) => (
          <Button
            aria-label={`Inspect ${workOrder.number}`}
            onClick={() => setSelectedWorkOrderId(workOrder.id)}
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
    dashboard.isPending ||
    plans.isPending ||
    workOrders.isPending ||
    assets.isPending ||
    assignees.isPending
  const failed =
    scope.currentUser.isError ||
    scope.sites.isError ||
    dashboard.isError ||
    plans.isError ||
    workOrders.isError ||
    assets.isError ||
    assignees.isError

  if (loading) return <TableLoadingState rows={8} />
  if (failed || !dashboard.data) {
    return (
      <div className="bg-card rounded-xl border">
        <ErrorState
          onRetry={() => {
            void dashboard.refetch()
            void plans.refetch()
            void workOrders.refetch()
            void assets.refetch()
            void assignees.refetch()
          }}
          title="Maintenance workspace unavailable"
        />
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <PageHeader
        actions={
          canManage ? (
            <>
              <Button
                disabled={generate.isPending}
                onClick={() => {
                  setActionMessage(null)
                  void generate
                    .mutateAsync()
                    .then(({ generatedCount }) =>
                      setActionMessage(
                        generatedCount === 0
                          ? 'All due plans already have active work orders.'
                          : `${generatedCount} work order${generatedCount === 1 ? '' : 's'} generated.`,
                      ),
                    )
                    .catch((cause: unknown) =>
                      setActionMessage(
                        cause instanceof Error ? cause.message : 'Generation failed.',
                      ),
                    )
                }}
                variant="outline"
              >
                <RefreshCw aria-hidden="true" className="size-4" />
                Generate due
              </Button>
              <Button onClick={() => setPlanDialogOpen(true)} variant="outline">
                <CalendarPlus aria-hidden="true" className="size-4" />
                New plan
              </Button>
              <Button onClick={() => setWorkOrderDialogOpen(true)}>
                <ClipboardPlus aria-hidden="true" className="size-4" />
                New work order
              </Button>
            </>
          ) : null
        }
        description="Preventive obligations, assigned work, and auditable completion remain independent from operational machine condition."
        eyebrow={`${scope.site?.code ?? 'SITE'} · Maintenance control`}
        title="Maintenance"
      />

      {actionMessage ? (
        <p className="bg-muted/50 rounded-md border px-4 py-3 text-sm" role="status">
          {actionMessage}
        </p>
      ) : null}

      <section
        className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"
        aria-label="Maintenance metrics"
      >
        <MetricCard
          detail="Active work whose due basis has passed"
          icon={Siren}
          label="Overdue work orders"
          tone={dashboard.data.metrics.overdueWorkOrders > 0 ? 'critical' : 'default'}
          value={dashboard.data.metrics.overdueWorkOrders}
        />
        <MetricCard
          detail="Generated work approaching its due basis"
          icon={CalendarClock}
          label="Due soon"
          tone={dashboard.data.metrics.dueSoon > 0 ? 'warning' : 'default'}
          value={dashboard.data.metrics.dueSoon}
        />
        <MetricCard
          detail="Critical-priority work not completed or cancelled"
          icon={Siren}
          label="Open critical"
          tone={dashboard.data.metrics.openCriticalWorkOrders > 0 ? 'critical' : 'default'}
          value={dashboard.data.metrics.openCriticalWorkOrders}
        />
        <MetricCard
          detail={`Site calendar month · ${scope.site?.timezone ?? 'UTC'}`}
          icon={CheckCircle2}
          label="Completed this month"
          value={dashboard.data.metrics.completedThisMonth}
        />
      </section>

      <div className="grid gap-6 2xl:grid-cols-[minmax(0,1fr)_22rem]">
        <section
          className="bg-card overflow-hidden rounded-lg border"
          aria-labelledby="work-orders-title"
        >
          <div className="flex flex-col gap-3 border-b p-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="font-semibold" id="work-orders-title">
                Work orders
              </h2>
              <p className="text-muted-foreground mt-1 text-xs">
                Current and historical work for this Site
              </p>
            </div>
            <Search
              className="w-full sm:w-72"
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search number, title, asset…"
              value={search}
            />
          </div>
          {visibleWorkOrders.length > 0 ? (
            <div className="overflow-x-auto">
              <DataTable
                caption="Maintenance work orders"
                columns={columns}
                data={visibleWorkOrders}
                getRowKey={(workOrder) => workOrder.id}
              />
            </div>
          ) : (
            <EmptyState
              description="Create a manual work order or generate one from a due maintenance plan."
              icon={ClipboardPlus}
              title="No matching work orders"
            />
          )}
        </section>

        <aside className="bg-card rounded-lg border p-4" aria-labelledby="plans-title">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="font-semibold" id="plans-title">
                Preventive plans
              </h2>
              <p className="text-muted-foreground mt-1 text-xs">
                Calendar, runtime, and manual triggers
              </p>
            </div>
            <Badge variant="outline">{plans.data?.data.length ?? 0}</Badge>
          </div>
          <ul className="mt-4 space-y-3">
            {(plans.data?.data ?? []).map((plan) => (
              <MaintenancePlanCard
                canManage={canManage}
                key={plan.id}
                organizationId={organizationId}
                plan={plan}
                siteId={siteId}
              />
            ))}
          </ul>
        </aside>
      </div>

      <MaintenancePlanDialog
        assets={assets.data?.data ?? []}
        assignees={assignees.data?.data ?? []}
        onOpenChange={setPlanDialogOpen}
        onSubmit={(input) => createPlan.mutateAsync(input).then(() => undefined)}
        open={planDialogOpen}
        submitting={createPlan.isPending}
      />
      <WorkOrderCreateDialog
        assets={assets.data?.data ?? []}
        assignees={assignees.data?.data ?? []}
        onOpenChange={setWorkOrderDialogOpen}
        onSubmit={(input) => createWorkOrder.mutateAsync(input).then(() => undefined)}
        open={workOrderDialogOpen}
        submitting={createWorkOrder.isPending}
      />
      <WorkOrderDrawer
        assignees={assignees.data?.data ?? []}
        canExecute={
          canExecutePermission &&
          (canManage || selectedWorkOrder?.assignedMembershipId === scope.membership?.id)
        }
        canManage={canManage}
        key={selectedWorkOrderId ?? 'closed'}
        onOpenChange={(open) => {
          if (!open) setSelectedWorkOrderId(null)
        }}
        open={selectedWorkOrder !== null}
        organizationId={organizationId}
        siteId={siteId}
        workOrder={selectedWorkOrder}
      />
    </div>
  )
}
