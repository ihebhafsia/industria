import { Badge } from '@industria/ui'

import { formatEnergy, formatPercent, formatPower } from './presentation'

import type { EnergyTwinAssetSummary } from '@industria/types'

export function EnergyAssetSummaryCard({
  sharePercent,
  summary,
}: {
  sharePercent: number
  summary: EnergyTwinAssetSummary | null
}) {
  return (
    <section aria-label="Asset energy summary" className="rounded-lg border p-4">
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-sm font-semibold">Energy intelligence</h3>
        <Badge variant="outline">
          {summary ? `${Math.round(summary.qualityCoverageRatio * 100)}% covered` : 'No data'}
        </Badge>
      </div>
      {summary ? (
        <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
          <Metric
            label="Current power"
            value={summary.currentPowerKw === null ? '—' : formatPower(summary.currentPowerKw)}
          />
          <Metric label="Energy today" value={formatEnergy(summary.energyTodayKwh)} />
          <Metric label="Energy this month" value={formatEnergy(summary.energyMonthKwh)} />
          <Metric label="Site share today" value={`${sharePercent.toFixed(1)}%`} />
          <Metric label="Peak today" value={formatPower(summary.peakDemandTodayKw)} />
          <Metric
            label="Today vs baseline"
            value={formatPercent(summary.baselineDifferencePercent)}
          />
        </dl>
      ) : (
        <p className="text-muted-foreground mt-3 text-xs leading-5">
          This Asset has no valid power Sensor or covered energy buckets.
        </p>
      )}
    </section>
  )
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-muted-foreground text-xs">{label}</dt>
      <dd className="mt-1 font-mono text-xs font-semibold tabular-nums">{value}</dd>
    </div>
  )
}
