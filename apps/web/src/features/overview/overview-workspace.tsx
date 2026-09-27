'use client'

import { Button } from '@industria/ui'
import { AlertTriangle, Boxes, Factory, Map, PlayCircle } from 'lucide-react'
import Link from 'next/link'

import { EmptyState } from '@/components/common/empty-state'
import { ErrorState } from '@/components/common/error-state'
import { LoadingState } from '@/components/common/loading-state'
import { MetricCard } from '@/components/common/metric-card'
import { PageHeader } from '@/components/common/page-header'
import { StatusBadge } from '@/components/common/status-badge'
import { useAssetsQuery, useFactoryScope, useZonesQuery } from '@/features/factory/queries'

export function OverviewWorkspace() {
  const scope = useFactoryScope()
  const assets = useAssetsQuery(scope.organization?.id, scope.site?.id)
  const zones = useZonesQuery(scope.organization?.id, scope.site?.id)

  if (scope.currentUser.isPending || scope.sites.isPending || assets.isPending || zones.isPending) {
    return <LoadingState label="Loading factory overview" />
  }

  if (scope.currentUser.isError || scope.sites.isError || assets.isError || zones.isError) {
    return (
      <div className="bg-card rounded-xl border">
        <ErrorState
          onRetry={() => {
            void scope.currentUser.refetch()
            void scope.sites.refetch()
            void assets.refetch()
            void zones.refetch()
          }}
        />
      </div>
    )
  }

  const assetRows = assets.data?.data ?? []
  const zoneRows = zones.data?.data ?? []
  const runningCount = assetRows.filter((asset) => asset.operationalStatus === 'RUNNING').length
  const attentionAssets = assetRows.filter((asset) =>
    ['FAULT', 'WARNING', 'OFFLINE'].includes(asset.operationalStatus),
  )

  return (
    <div className="space-y-6">
      <PageHeader
        actions={
          <Button asChild>
            <Link href="/twin">
              <Factory aria-hidden="true" className="size-4" />
              Open Digital Twin
            </Link>
          </Button>
        }
        description="A precise operational snapshot of the active site. Maintenance, compliance, and telemetry health remain independent as their modules come online."
        eyebrow={scope.site?.code ?? 'Active site'}
        title={scope.site?.name ?? 'Factory overview'}
      />

      <section aria-label="Factory metrics" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard
          detail="Canonical registry records"
          icon={Boxes}
          label="Total assets"
          value={assetRows.length}
        />
        <MetricCard
          detail={`${assetRows.length - runningCount} not currently running`}
          icon={PlayCircle}
          label="Running now"
          value={runningCount}
        />
        <MetricCard
          detail="Fault, warning, or offline operational states"
          icon={AlertTriangle}
          label="Needs attention"
          tone={attentionAssets.length > 0 ? 'warning' : 'default'}
          value={attentionAssets.length}
        />
        <MetricCard
          detail="Production, Utilities, Storage, Maintenance"
          icon={Map}
          label="Factory zones"
          value={zoneRows.length}
        />
      </section>

      <section className="grid gap-5 xl:grid-cols-[minmax(0,1.35fr)_minmax(20rem,0.65fr)]">
        <div className="bg-card overflow-hidden rounded-lg border shadow-[0_1px_2px_rgba(15,23,42,0.025)]">
          <div className="flex items-center justify-between gap-4 border-b px-5 py-4">
            <div>
              <h2 className="text-sm font-semibold tracking-tight">Operational attention</h2>
              <p className="text-muted-foreground mt-1 text-xs">Current operational state only</p>
            </div>
            <Button asChild size="sm" variant="outline">
              <Link href="/assets">View registry</Link>
            </Button>
          </div>
          {attentionAssets.length > 0 ? (
            <ul className="divide-y">
              {attentionAssets.map((asset) => (
                <li className="flex items-center gap-4 px-5 py-3.5" key={asset.id}>
                  <span className="text-foreground w-16 shrink-0 font-mono text-xs font-semibold">
                    {asset.code}
                  </span>
                  <div className="min-w-0 flex-1">
                    <Link
                      className="hover:text-primary truncate text-sm font-medium hover:underline"
                      href={`/assets/${asset.id}`}
                    >
                      {asset.name}
                    </Link>
                    <p className="text-muted-foreground mt-0.5 truncate text-xs">
                      {asset.assetType.name}
                    </p>
                  </div>
                  <StatusBadge status={asset.operationalStatus} />
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState
              description="No asset is currently in a fault, warning, or offline operational state."
              icon={PlayCircle}
              title="No operational attention needed"
            />
          )}
        </div>

        <div className="bg-card rounded-lg border p-5 shadow-[0_1px_2px_rgba(15,23,42,0.025)]">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-primary font-mono text-[0.6875rem] font-semibold tracking-[0.12em] uppercase">
                Site context
              </p>
              <h2 className="mt-2 text-lg font-semibold tracking-tight">{scope.site?.name}</h2>
              <p className="text-muted-foreground mt-1 text-sm">{scope.site?.locationName}</p>
            </div>
            <div className="bg-accent text-accent-foreground grid size-10 place-items-center rounded-md">
              <Factory aria-hidden="true" className="size-5" />
            </div>
          </div>
          <dl className="mt-6 divide-y border-y text-sm">
            <div className="flex justify-between gap-4 py-3">
              <dt className="text-muted-foreground">Organization</dt>
              <dd className="text-right font-medium">{scope.organization?.name}</dd>
            </div>
            <div className="flex justify-between gap-4 py-3">
              <dt className="text-muted-foreground">Site code</dt>
              <dd className="font-mono text-xs font-semibold">{scope.site?.code}</dd>
            </div>
            <div className="flex justify-between gap-4 py-3">
              <dt className="text-muted-foreground">Timezone</dt>
              <dd className="font-mono text-xs">{scope.site?.timezone}</dd>
            </div>
          </dl>
          <p className="text-muted-foreground mt-4 text-xs leading-5">
            Live telemetry, maintenance, and compliance indicators are intentionally not synthesized
            before their authoritative modules exist.
          </p>
        </div>
      </section>
    </div>
  )
}
