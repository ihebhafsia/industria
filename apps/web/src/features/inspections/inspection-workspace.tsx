'use client'

import { Badge, Button, cn } from '@industria/ui'
import {
  AlertTriangle,
  CalendarDays,
  CalendarPlus,
  CheckCircle2,
  Clock3,
  Eye,
  FilePlus2,
  List,
  ShieldAlert,
} from 'lucide-react'
import { useSearchParams } from 'next/navigation'
import { useMemo, useState } from 'react'

import type { DataTableColumn } from '@/components/common/data-table'
import type { InspectionSummary } from '@/lib/api/contracts'

import { DataTable } from '@/components/common/data-table'
import { EmptyState } from '@/components/common/empty-state'
import { ErrorState } from '@/components/common/error-state'
import { TableLoadingState } from '@/components/common/loading-state'
import { MetricCard } from '@/components/common/metric-card'
import { PageHeader } from '@/components/common/page-header'
import { Search } from '@/components/common/search'
import { useAssetsQuery, useFactoryScope } from '@/features/factory/queries'
import {
  InspectionDetailDialog,
  InspectionTypeDialog,
  ScheduleInspectionDialog,
} from '@/features/inspections/inspection-dialogs'
import {
  useCreateInspectionTypeMutation,
  useRecordInspectionMutation,
  useReferenceComplianceDocumentMutation,
  useScheduleInspectionMutation,
  useUploadComplianceDocumentMutation,
  useVerifyComplianceDocumentMutation,
} from '@/features/inspections/mutations'
import {
  formatFrequency,
  formatInspectionDate,
  inspectionCategoryLabel,
  inspectionDeadlinePresentation,
  inspectionResultPresentation,
} from '@/features/inspections/presentation'
import {
  useInspectionDashboardQuery,
  useInspectionsQuery,
  useInspectionTypesQuery,
} from '@/features/inspections/queries'

export function InspectionWorkspace() {
  const searchParameters = useSearchParams()
  const scope = useFactoryScope()
  const organizationId = scope.organization?.id ?? ''
  const siteId = scope.site?.id ?? ''
  const dashboard = useInspectionDashboardQuery(scope.organization?.id, scope.site?.id)
  const inspections = useInspectionsQuery(scope.organization?.id, scope.site?.id)
  const types = useInspectionTypesQuery(scope.organization?.id)
  const assets = useAssetsQuery(scope.organization?.id, scope.site?.id)
  const createType = useCreateInspectionTypeMutation(organizationId, siteId)
  const schedule = useScheduleInspectionMutation(organizationId, siteId)
  const record = useRecordInspectionMutation(organizationId, siteId)
  const referenceDocument = useReferenceComplianceDocumentMutation(organizationId, siteId)
  const uploadDocument = useUploadComplianceDocumentMutation(organizationId, siteId)
  const verifyDocument = useVerifyComplianceDocumentMutation(organizationId, siteId)
  const [view, setView] = useState<'LIST' | 'CALENDAR'>('LIST')
  const [search, setSearch] = useState('')
  const [typeDialogOpen, setTypeDialogOpen] = useState(false)
  const [scheduleDialogOpen, setScheduleDialogOpen] = useState(false)
  const [selectedInspectionId, setSelectedInspectionId] = useState<string | null>(
    searchParameters.get('inspection'),
  )
  const permissions = scope.membership?.permissions ?? []
  const canManage = permissions.includes('inspection.manage')
  const canExecute = permissions.includes('inspection.execute')
  const selectedInspection =
    inspections.data?.data.find(({ id }) => id === selectedInspectionId) ?? null

  const visibleInspections = useMemo(() => {
    const query = search.trim().toLocaleLowerCase()
    if (!query) return inspections.data?.data ?? []
    return (inspections.data?.data ?? []).filter(
      (inspection) =>
        inspection.asset?.code.toLocaleLowerCase().includes(query) ||
        inspection.asset?.name.toLocaleLowerCase().includes(query) ||
        inspection.inspectionType.code.toLocaleLowerCase().includes(query) ||
        inspection.inspectionType.name.toLocaleLowerCase().includes(query),
    )
  }, [inspections.data?.data, search])

  const columns = useMemo<readonly DataTableColumn<InspectionSummary>[]>(
    () => [
      {
        cell: (inspection) => (
          <div>
            <p className="text-primary font-mono text-xs font-semibold">
              {inspection.inspectionType.code}
            </p>
            <p className="mt-1 min-w-56 font-medium">{inspection.inspectionType.name}</p>
            <p className="text-muted-foreground mt-1 text-xs">
              {inspectionCategoryLabel[inspection.inspectionType.category]}
            </p>
          </div>
        ),
        header: 'Requirement',
        id: 'requirement',
      },
      {
        cell: (inspection) => (
          <div>
            <p className="font-mono text-xs font-semibold">{inspection.asset?.code ?? '—'}</p>
            <p className="text-muted-foreground mt-1 text-xs">{inspection.asset?.name}</p>
          </div>
        ),
        header: 'Asset',
        id: 'asset',
      },
      {
        cell: (inspection) => (
          <div>
            <p className="font-medium">{formatInspectionDate(inspection.dueAt)}</p>
            <p className="text-muted-foreground mt-1 text-xs">
              {inspection.daysRemaining === null
                ? inspection.status.toLocaleLowerCase()
                : inspection.daysRemaining < 0
                  ? `${Math.abs(inspection.daysRemaining)} days late`
                  : `${inspection.daysRemaining} days remaining`}
            </p>
          </div>
        ),
        header: 'Deadline',
        id: 'deadline',
      },
      {
        cell: (inspection) => {
          if (inspection.deadlineCategory) {
            const presentation = inspectionDeadlinePresentation[inspection.deadlineCategory]
            return (
              <Badge className={presentation.className} variant="outline">
                {presentation.label}
              </Badge>
            )
          }
          if (inspection.result) {
            const presentation = inspectionResultPresentation[inspection.result]
            return (
              <Badge className={presentation.className} variant="outline">
                {presentation.label}
              </Badge>
            )
          }
          return <Badge variant="outline">{inspection.status}</Badge>
        },
        header: 'Compliance',
        id: 'compliance',
      },
      {
        cell: (inspection) => (
          <Button
            aria-label={`Open ${inspection.inspectionType.name}`}
            onClick={() => setSelectedInspectionId(inspection.id)}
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
    inspections.isPending ||
    types.isPending ||
    assets.isPending
  const failed =
    scope.currentUser.isError ||
    scope.sites.isError ||
    dashboard.isError ||
    inspections.isError ||
    types.isError ||
    assets.isError

  if (loading) return <TableLoadingState rows={8} />
  if (failed || !dashboard.data) {
    return (
      <div className="bg-card rounded-xl border">
        <ErrorState
          onRetry={() => {
            void dashboard.refetch()
            void inspections.refetch()
            void types.refetch()
            void assets.refetch()
          }}
          title="Compliance workspace unavailable"
        />
      </div>
    )
  }

  const calendarGroups = visibleInspections
    .filter(({ status }) => status === 'SCHEDULED')
    .reduce((groups, inspection) => {
      const month = new Intl.DateTimeFormat(undefined, {
        month: 'long',
        year: 'numeric',
      }).format(new Date(inspection.dueAt))
      groups.set(month, [...(groups.get(month) ?? []), inspection])
      return groups
    }, new Map<string, InspectionSummary[]>())

  return (
    <div className="space-y-6">
      <PageHeader
        actions={
          canManage ? (
            <>
              <Button onClick={() => setTypeDialogOpen(true)} variant="outline">
                <FilePlus2 aria-hidden="true" className="size-4" />
                New type
              </Button>
              <Button onClick={() => setScheduleDialogOpen(true)}>
                <CalendarPlus aria-hidden="true" className="size-4" />
                Schedule inspection
              </Button>
            </>
          ) : null
        }
        description="Configurable obligations, deadlines, outcomes, and evidence—kept independent from operational machine state."
        eyebrow={`${scope.site?.code ?? 'SITE'} · Compliance control`}
        title="Regulatory inspections"
      />

      <section aria-label="Compliance metrics" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard
          detail="Missed scheduled deadlines"
          icon={ShieldAlert}
          label="Overdue"
          tone="critical"
          value={dashboard.data.metrics.overdue}
        />
        <MetricCard
          detail="Inside the configured due-soon window"
          icon={Clock3}
          label="Due soon"
          tone="warning"
          value={dashboard.data.metrics.dueSoon}
        />
        <MetricCard
          detail="Future inspection occurrences"
          icon={CalendarDays}
          label="Scheduled"
          value={dashboard.data.metrics.scheduled}
        />
        <MetricCard
          detail="Recorded non-compliant or out-of-service outcomes"
          icon={AlertTriangle}
          label="Non-compliant results"
          tone={dashboard.data.metrics.nonCompliantResults > 0 ? 'critical' : 'default'}
          value={dashboard.data.metrics.nonCompliantResults}
        />
      </section>

      <section className="bg-card overflow-hidden rounded-xl border shadow-[0_1px_2px_rgba(15,23,42,0.025)]">
        <div className="flex flex-col gap-3 border-b p-4 sm:flex-row sm:items-center sm:justify-between">
          <div aria-label="Inspection view" className="flex rounded-md border p-0.5" role="group">
            <Button
              aria-pressed={view === 'LIST'}
              onClick={() => setView('LIST')}
              size="sm"
              variant={view === 'LIST' ? 'secondary' : 'ghost'}
            >
              <List aria-hidden="true" className="size-4" />
              List
            </Button>
            <Button
              aria-pressed={view === 'CALENDAR'}
              onClick={() => setView('CALENDAR')}
              size="sm"
              variant={view === 'CALENDAR' ? 'secondary' : 'ghost'}
            >
              <CalendarDays aria-hidden="true" className="size-4" />
              Calendar
            </Button>
          </div>
          <Search
            className="w-full sm:max-w-sm"
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search Asset or inspection type"
            value={search}
          />
        </div>
        {visibleInspections.length === 0 ? (
          <EmptyState
            description="Schedule an inspection from a configurable type to begin the compliance record."
            icon={CheckCircle2}
            title="No inspections found"
          />
        ) : view === 'LIST' ? (
          <div className="overflow-x-auto">
            <DataTable
              caption="Inspection register"
              columns={columns}
              data={visibleInspections}
              getRowKey={(inspection) => inspection.id}
            />
          </div>
        ) : (
          <div className="grid gap-5 p-5 lg:grid-cols-2">
            {[...calendarGroups.entries()].map(([month, items]) => (
              <section className="rounded-lg border" key={month}>
                <h2 className="border-b px-4 py-3 text-sm font-semibold">{month}</h2>
                <ul className="divide-y">
                  {items.map((inspection) => (
                    <li key={inspection.id}>
                      <button
                        className="hover:bg-muted/40 focus-visible:ring-ring flex w-full items-center gap-3 px-4 py-3 text-left outline-none focus-visible:ring-2"
                        onClick={() => setSelectedInspectionId(inspection.id)}
                        type="button"
                      >
                        <span
                          aria-hidden="true"
                          className={cn(
                            'mt-0.5 size-2 rounded-full',
                            inspection.deadlineCategory === 'OVERDUE'
                              ? 'bg-red-500'
                              : inspection.deadlineCategory === 'DUE_SOON'
                                ? 'bg-amber-500'
                                : inspection.deadlineCategory === 'WARNING'
                                  ? 'bg-yellow-500'
                                  : 'bg-emerald-500',
                          )}
                        />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-medium">
                            {inspection.asset?.code} · {inspection.inspectionType.name}
                          </span>
                          <span className="text-muted-foreground mt-1 block text-xs">
                            {formatInspectionDate(inspection.dueAt)}
                          </span>
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        )}
      </section>

      <section aria-label="Configured inspection types" className="grid gap-3 lg:grid-cols-3">
        {(types.data?.data ?? []).map((type) => (
          <article className="bg-card rounded-lg border p-4" key={type.id}>
            <p className="text-primary font-mono text-xs font-semibold">{type.code}</p>
            <h2 className="mt-2 text-sm font-semibold">{type.name}</h2>
            <p className="text-muted-foreground mt-2 text-xs">
              {formatFrequency(type.frequencyValue, type.frequencyUnit)} ·{' '}
              {inspectionCategoryLabel[type.category]}
            </p>
          </article>
        ))}
      </section>

      <InspectionTypeDialog
        onOpenChange={setTypeDialogOpen}
        onSubmit={async (input) => {
          await createType.mutateAsync(input)
        }}
        open={typeDialogOpen}
        submitting={createType.isPending}
      />
      <ScheduleInspectionDialog
        assets={assets.data?.data ?? []}
        onOpenChange={setScheduleDialogOpen}
        onSubmit={async (input) => {
          await schedule.mutateAsync(input)
        }}
        open={scheduleDialogOpen}
        submitting={schedule.isPending}
        types={types.data?.data ?? []}
      />
      <InspectionDetailDialog
        canExecute={canExecute}
        canManage={canManage}
        inspection={selectedInspection}
        onAddDocument={async (input) => {
          if (!selectedInspection) return
          const metadata = {
            assetId: selectedInspection.assetId,
            documentType: input.documentType,
            inspectionId: selectedInspection.id,
            title: input.title,
          }
          if (input.file) await uploadDocument.mutateAsync({ ...metadata, file: input.file })
          else if (input.externalUrl)
            await referenceDocument.mutateAsync({ ...metadata, externalUrl: input.externalUrl })
          else throw new Error('Choose a file or provide an HTTPS reference URL.')
        }}
        onOpenChange={(open) => {
          if (!open) setSelectedInspectionId(null)
        }}
        onRecord={async (input) => {
          if (!selectedInspection) return
          await record.mutateAsync({
            ...input,
            expectedVersion: selectedInspection.version,
            inspectionId: selectedInspection.id,
          })
        }}
        onVerifyDocument={async (input) => {
          await verifyDocument.mutateAsync(input)
        }}
        open={selectedInspection !== null}
        submitting={
          record.isPending ||
          referenceDocument.isPending ||
          uploadDocument.isPending ||
          verifyDocument.isPending
        }
      />
    </div>
  )
}
