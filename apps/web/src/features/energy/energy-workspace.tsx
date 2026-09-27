'use client'

import { Badge, Button } from '@industria/ui'
import {
  AlertTriangle,
  ArrowUpRight,
  CalendarDays,
  Factory,
  Gauge,
  Leaf,
  Radio,
  TrendingUp,
  X,
  Zap,
} from 'lucide-react'
import Link from 'next/link'
import { useMemo, useState, type ReactNode } from 'react'

import type { EnergyInterval } from '@industria/types'

import { ErrorState } from '@/components/common/error-state'
import { LoadingState } from '@/components/common/loading-state'
import { MetricCard } from '@/components/common/metric-card'
import { PageHeader } from '@/components/common/page-header'
import {
  ConsumerBars,
  EnergyTimelineChart,
  ZoneAllocationChart,
} from '@/features/energy/energy-charts'
import {
  formatEnergy,
  formatPercent,
  formatPower,
  qualityLabel,
} from '@/features/energy/presentation'
import {
  useEnergyByAssetQuery,
  useEnergyByZoneQuery,
  useEnergyCurrentDemandQuery,
  useEnergyPeaksQuery,
  useEnergySummaryQuery,
  useEnergyTimelineQuery,
  useEnergyTopConsumersQuery,
  useEnergyTwinQuery,
  type EnergyRangeFilters,
} from '@/features/energy/queries'
import { useAssetsQuery, useFactoryScope, useZonesQuery } from '@/features/factory/queries'
import {
  useSiteTelemetry,
  useTelemetryScope,
} from '@/features/telemetry/telemetry-realtime-provider'
import { createTwinHref } from '@/features/twin/twin-navigation'

type RangePreset = '24h' | '7d' | '30d'

const nativeControl =
  'bg-background border-input h-9 rounded-md border px-3 text-sm shadow-xs outline-none focus-visible:ring-2 focus-visible:ring-ring'

function createRange(
  preset: RangePreset,
): Pick<EnergyRangeFilters, 'dateFrom' | 'dateTo' | 'interval'> {
  const to = new Date()
  const hours = preset === '24h' ? 24 : preset === '7d' ? 24 * 7 : 24 * 30
  const interval: EnergyInterval = preset === '24h' ? '15m' : preset === '7d' ? 'hour' : 'day'
  return {
    dateFrom: new Date(to.getTime() - hours * 60 * 60_000).toISOString(),
    dateTo: to.toISOString(),
    interval,
  }
}

export function EnergyWorkspace() {
  const scope = useFactoryScope()
  const assets = useAssetsQuery(scope.organization?.id, scope.site?.id)
  const zones = useZonesQuery(scope.organization?.id, scope.site?.id)
  const [preset, setPreset] = useState<RangePreset>('7d')
  const [metric, setMetric] = useState<'energy' | 'power'>('power')
  const [zoneId, setZoneId] = useState('')
  const [assetId, setAssetId] = useState('')
  const [selectedAssetId, setSelectedAssetId] = useState<string | null>(null)
  const range = useMemo(() => createRange(preset), [preset])
  const filters = useMemo<EnergyRangeFilters>(
    () => ({ ...range, ...(assetId ? { assetId } : {}), ...(zoneId ? { zoneId } : {}) }),
    [assetId, range, zoneId],
  )
  const summary = useEnergySummaryQuery(scope.organization?.id, scope.site?.id)
  const current = useEnergyCurrentDemandQuery(scope.organization?.id, scope.site?.id)
  const timeline = useEnergyTimelineQuery(scope.organization?.id, scope.site?.id, filters)
  const byZone = useEnergyByZoneQuery(scope.organization?.id, scope.site?.id, filters)
  const byAsset = useEnergyByAssetQuery(scope.organization?.id, scope.site?.id, filters)
  const top = useEnergyTopConsumersQuery(scope.organization?.id, scope.site?.id, filters)
  const peaks = useEnergyPeaksQuery(scope.organization?.id, scope.site?.id, filters)
  const twin = useEnergyTwinQuery(scope.organization?.id, scope.site?.id, 'ENERGY_TODAY')
  const selectedTimeline = useEnergyTimelineQuery(
    scope.organization?.id,
    scope.site?.id,
    { ...filters, ...(selectedAssetId ? { assetId: selectedAssetId } : {}) },
    selectedAssetId !== null,
  )
  const realtimeScope = useMemo(
    () =>
      scope.organization && scope.site
        ? { assetIds: [], organizationId: scope.organization.id, siteId: scope.site.id }
        : null,
    [scope.organization, scope.site],
  )
  const connectionState = useTelemetryScope(realtimeScope)
  const liveSnapshots = useSiteTelemetry()
  const liveDemand = useMemo(() => {
    let total = 0
    let count = 0
    for (const snapshot of liveSnapshots) {
      for (const reading of snapshot.readings) {
        if (
          reading.measurement === 'power' &&
          typeof reading.value === 'number' &&
          !['BAD', 'STALE', 'NO_DATA'].includes(reading.health)
        ) {
          total += reading.value
          count += 1
        }
      }
    }
    return count > 0 ? total : null
  }, [liveSnapshots])

  const loading =
    scope.currentUser.isPending ||
    scope.sites.isPending ||
    assets.isPending ||
    zones.isPending ||
    summary.isPending ||
    current.isPending ||
    timeline.isPending ||
    byZone.isPending ||
    byAsset.isPending ||
    top.isPending ||
    peaks.isPending ||
    twin.isPending
  const failed =
    scope.currentUser.isError ||
    scope.sites.isError ||
    assets.isError ||
    zones.isError ||
    summary.isError ||
    current.isError ||
    timeline.isError ||
    byZone.isError ||
    byAsset.isError ||
    top.isError ||
    peaks.isError ||
    twin.isError

  if (loading) return <LoadingState label="Loading energy intelligence" />
  if (failed || !summary.data || !current.data) {
    return (
      <div className="bg-card rounded-xl border">
        <ErrorState
          onRetry={() => {
            void summary.refetch()
            void current.refetch()
            void timeline.refetch()
            void byZone.refetch()
            void byAsset.refetch()
            void top.refetch()
            void peaks.refetch()
            void twin.refetch()
          }}
          title="Energy intelligence is unavailable"
        />
      </div>
    )
  }

  const selected = selectedAssetId
    ? twin.data?.assets.find((candidate) => candidate.assetId === selectedAssetId)
    : null
  const displayedDemand =
    connectionState === 'LIVE' && liveDemand !== null ? liveDemand : current.data.currentDemandKw
  const qualityWarnings = (timeline.data?.data ?? []).filter(
    (point) => point.quality.status !== 'GOOD',
  )
  const assetRows = assets.data?.data ?? []
  const zoneRows = zones.data?.data ?? []
  const filteredAssets = zoneId ? assetRows.filter((asset) => asset.zoneId === zoneId) : assetRows

  return (
    <div className="space-y-6">
      <PageHeader
        actions={
          <Button asChild>
            <Link href={createTwinHref(null, 'ENERGY')}>
              <Factory aria-hidden="true" className="size-4" />
              Open Energy Twin
            </Link>
          </Button>
        }
        description="Measured electrical demand and integrated consumption with explicit coverage, site-timezone buckets, and transparent historical baselines."
        eyebrow={`${scope.site?.code ?? 'SITE'} · ${summary.data.timezone}`}
        title="Energy intelligence"
      />

      <section
        aria-label="Energy filters"
        className="bg-card flex flex-wrap items-end gap-3 rounded-lg border p-4"
      >
        <label className="grid gap-1 text-xs font-medium">
          Range
          <select
            className={nativeControl}
            onChange={(event) => setPreset(event.target.value as RangePreset)}
            value={preset}
          >
            <option value="24h">Last 24 hours</option>
            <option value="7d">Last 7 days</option>
            <option value="30d">Last 30 days</option>
          </select>
        </label>
        <label className="grid gap-1 text-xs font-medium">
          Zone
          <select
            className={nativeControl}
            onChange={(event) => {
              setZoneId(event.target.value)
              setAssetId('')
            }}
            value={zoneId}
          >
            <option value="">All zones</option>
            {zoneRows.map((zone) => (
              <option key={zone.id} value={zone.id}>
                {zone.name}
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-1 text-xs font-medium">
          Asset
          <select
            className={nativeControl}
            onChange={(event) => setAssetId(event.target.value)}
            value={assetId}
          >
            <option value="">All assets</option>
            {filteredAssets.map((asset) => (
              <option key={asset.id} value={asset.id}>
                {asset.code} · {asset.name}
              </option>
            ))}
          </select>
        </label>
        <fieldset className="ml-auto flex rounded-md border p-1">
          <legend className="sr-only">Chart metric</legend>
          {(['power', 'energy'] as const).map((candidate) => (
            <button
              aria-pressed={metric === candidate}
              className={`rounded px-3 py-1.5 text-xs font-medium ${metric === candidate ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground'}`}
              key={candidate}
              onClick={() => setMetric(candidate)}
              type="button"
            >
              {candidate === 'power' ? 'Demand · kW' : 'Energy · kWh'}
            </button>
          ))}
        </fieldset>
      </section>

      <section aria-label="Energy KPIs" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <MetricCard
          detail={
            <span className="flex items-center gap-1.5">
              <Radio className="size-3" />
              {connectionState === 'LIVE'
                ? 'WebSocket live'
                : `REST · ${connectionState.toLowerCase()}`}
            </span>
          }
          icon={Gauge}
          label="Current demand"
          value={formatPower(displayedDemand)}
        />
        <MetricCard
          detail={qualityLabel(summary.data.quality.status)}
          icon={Zap}
          label="Energy today"
          value={formatEnergy(summary.data.energyTodayKwh)}
        />
        <MetricCard
          detail={summary.data.timezone}
          icon={CalendarDays}
          label="Energy this month"
          value={formatEnergy(summary.data.energyThisMonthKwh)}
        />
        <MetricCard
          detail="Highest coincident 15-minute demand"
          icon={TrendingUp}
          label="Peak demand today"
          value={formatPower(summary.data.peakDemandTodayKw)}
        />
        <MetricCard
          detail={
            summary.data.baseline.comparableDayCount > 0
              ? `${summary.data.baseline.comparableDayCount} same-weekday periods`
              : 'Awaiting comparable history'
          }
          icon={Leaf}
          label="Today vs baseline"
          tone={(summary.data.baseline.differencePercent ?? 0) > 10 ? 'warning' : 'default'}
          value={formatPercent(summary.data.baseline.differencePercent)}
        />
      </section>

      {qualityWarnings.length > 0 || summary.data.quality.status !== 'GOOD' ? (
        <div
          className="border-status-warning/40 bg-status-warning-muted text-status-warning-foreground flex items-start gap-3 rounded-lg border p-4 text-sm"
          role="status"
        >
          <AlertTriangle aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          <p>
            Data coverage is {Math.round(summary.data.quality.coverageRatio * 100)}%. Unknown gaps
            are not interpolated; {summary.data.quality.gapCount} long gap
            {summary.data.quality.gapCount === 1 ? '' : 's'} and{' '}
            {summary.data.quality.uncertainSampleCount} uncertain sample
            {summary.data.quality.uncertainSampleCount === 1 ? '' : 's'} remain visible in totals.
          </p>
        </div>
      ) : null}

      <section className="grid gap-5 xl:grid-cols-[minmax(0,1.35fr)_minmax(20rem,0.65fr)]">
        <EnergyPanel
          eyebrow={metric === 'power' ? 'kW · instantaneous rate' : 'kWh · integrated quantity'}
          title={metric === 'power' ? 'Demand over time' : 'Energy consumption trend'}
        >
          <EnergyTimelineChart metric={metric} points={timeline.data?.data ?? []} />
        </EnergyPanel>
        <EnergyPanel eyebrow="Integrated energy share" title="Consumption by zone">
          <ZoneAllocationChart zones={byZone.data?.data ?? []} />
        </EnergyPanel>
      </section>

      <section className="grid gap-5 xl:grid-cols-2">
        <EnergyPanel eyebrow="Ranked for selected range" title="Top consuming assets">
          <ConsumerBars
            consumers={top.data?.data ?? []}
            onSelect={setSelectedAssetId}
            selectedAssetId={selectedAssetId}
          />
        </EnergyPanel>
        <EnergyPanel eyebrow="Coincident 15-minute demand" title="Peak periods">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="text-muted-foreground border-b text-xs">
                <tr>
                  <th className="pb-2 font-medium">Started</th>
                  <th className="pb-2 font-medium">Ended</th>
                  <th className="pb-2 text-right font-medium">Demand</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {(peaks.data?.data ?? []).map((peak) => (
                  <tr key={peak.startedAt}>
                    <td className="py-3">{new Date(peak.startedAt).toLocaleString()}</td>
                    <td className="py-3">{new Date(peak.endedAt).toLocaleTimeString()}</td>
                    <td className="py-3 text-right font-mono font-semibold">
                      {formatPower(peak.demandKw)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </EnergyPanel>
      </section>

      <EnergyPanel eyebrow="Asset and zone allocation" title="Energy detail">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[48rem] text-left text-sm">
            <thead className="text-muted-foreground border-b text-xs">
              <tr>
                <th className="pb-2 font-medium">Asset</th>
                <th className="pb-2 font-medium">Zone</th>
                <th className="pb-2 text-right font-medium">Current</th>
                <th className="pb-2 text-right font-medium">Energy</th>
                <th className="pb-2 text-right font-medium">Share</th>
                <th className="pb-2 text-right font-medium">Coverage</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {(byAsset.data?.data ?? []).map((row) => (
                <tr
                  className="hover:bg-muted/60 cursor-pointer"
                  key={row.assetId}
                  onClick={() => row.assetId && setSelectedAssetId(row.assetId)}
                  onKeyDown={(event) => {
                    if ((event.key === 'Enter' || event.key === ' ') && row.assetId) {
                      setSelectedAssetId(row.assetId)
                    }
                  }}
                  tabIndex={0}
                >
                  <td className="py-3">
                    <span className="mr-2 font-mono font-semibold">{row.assetCode}</span>
                    {row.assetName}
                  </td>
                  <td className="py-3">{row.zoneName}</td>
                  <td className="py-3 text-right font-mono">
                    {row.currentPowerKw === null || row.currentPowerKw === undefined
                      ? '—'
                      : formatPower(row.currentPowerKw)}
                  </td>
                  <td className="py-3 text-right font-mono">{formatEnergy(row.energyKwh)}</td>
                  <td className="py-3 text-right font-mono">{row.percentage.toFixed(1)}%</td>
                  <td className="py-3 text-right">
                    <Badge variant="outline">{Math.round(row.quality.coverageRatio * 100)}%</Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </EnergyPanel>

      {selectedAssetId ? (
        <aside
          aria-label="Selected Asset energy detail"
          className="bg-card fixed inset-y-0 right-0 z-50 w-full max-w-lg overflow-y-auto border-l p-6 shadow-2xl"
        >
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-primary font-mono text-xs font-semibold tracking-wider uppercase">
                Asset energy
              </p>
              <h2 className="mt-2 text-xl font-semibold">
                {selected?.assetCode ?? 'Asset'} · {selected?.assetName ?? 'Loading detail'}
              </h2>
              <p className="text-muted-foreground mt-1 text-sm">{selected?.zoneName}</p>
            </div>
            <Button
              aria-label="Close Asset energy detail"
              onClick={() => setSelectedAssetId(null)}
              size="icon"
              variant="ghost"
            >
              <X aria-hidden="true" className="size-4" />
            </Button>
          </div>
          {selected ? (
            <>
              <dl className="mt-6 grid grid-cols-2 gap-3">
                <DetailMetric
                  label="Current power"
                  value={
                    selected.currentPowerKw === null
                      ? 'No valid live value'
                      : formatPower(selected.currentPowerKw)
                  }
                />
                <DetailMetric label="Energy today" value={formatEnergy(selected.energyTodayKwh)} />
                <DetailMetric
                  label="Energy this month"
                  value={formatEnergy(selected.energyMonthKwh)}
                />
                <DetailMetric
                  label="Today vs baseline"
                  value={formatPercent(selected.baselineDifferencePercent)}
                />
              </dl>
              <div className="mt-6">
                <h3 className="mb-3 text-sm font-semibold">Selected-range history</h3>
                {selectedTimeline.isPending ? (
                  <LoadingState label="Loading Asset energy history" />
                ) : (
                  <EnergyTimelineChart metric="energy" points={selectedTimeline.data?.data ?? []} />
                )}
              </div>
              <Button asChild className="mt-6 w-full">
                <Link href={createTwinHref(selected.assetId, 'ENERGY')}>
                  <ArrowUpRight aria-hidden="true" className="size-4" />
                  Open in Energy Twin
                </Link>
              </Button>
            </>
          ) : (
            <LoadingState label="Loading Asset energy metrics" />
          )}
        </aside>
      ) : null}
    </div>
  )
}

function EnergyPanel({
  children,
  eyebrow,
  title,
}: {
  children: ReactNode
  eyebrow: string
  title: string
}) {
  return (
    <section className="bg-card rounded-lg border p-5 shadow-[0_1px_2px_rgba(15,23,42,0.025)]">
      <div className="mb-5">
        <p className="text-primary font-mono text-[0.625rem] font-semibold tracking-[0.12em] uppercase">
          {eyebrow}
        </p>
        <h2 className="mt-1 text-base font-semibold">{title}</h2>
      </div>
      {children}
    </section>
  )
}

function DetailMetric({ label, value }: { label: string; value: string }) {
  return (
    <div className="bg-muted/50 rounded-md border p-3">
      <dt className="text-muted-foreground text-xs">{label}</dt>
      <dd className="mt-1 font-mono text-sm font-semibold">{value}</dd>
    </div>
  )
}
