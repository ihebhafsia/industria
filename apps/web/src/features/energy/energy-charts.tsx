import { cn } from '@industria/ui'

import { formatEnergy, formatPower } from './presentation'

import type { EnergyDimensionSummary, EnergyTimelinePoint } from '@industria/types'

const chartColors = ['#2876c8', '#36a274', '#d4932f', '#7a65c7', '#c95a55'] as const

export function EnergyTimelineChart({
  metric,
  points,
}: {
  metric: 'energy' | 'power'
  points: readonly EnergyTimelinePoint[]
}) {
  const values = points.map((point) => (metric === 'power' ? point.avgPowerKw : point.energyKwh))
  const maximum = Math.max(1, ...values)
  const width = 760
  const height = 210
  const path = values
    .map((value, index) => {
      const x = values.length <= 1 ? width / 2 : (index / (values.length - 1)) * width
      const y = height - (value / maximum) * (height - 24) - 12
      return `${index === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`
    })
    .join(' ')
  return (
    <figure>
      <div className="relative h-60 overflow-hidden rounded-md border bg-[linear-gradient(to_bottom,transparent_24%,var(--border)_25%,transparent_26%,transparent_49%,var(--border)_50%,transparent_51%,transparent_74%,var(--border)_75%,transparent_76%)] p-3">
        {points.length > 0 ? (
          <svg
            aria-label={`${metric === 'power' ? 'Average demand' : 'Energy consumption'} over time`}
            className="size-full overflow-visible"
            preserveAspectRatio="none"
            role="img"
            viewBox={`0 0 ${width} ${height}`}
          >
            {metric === 'energy' ? (
              <path d={`${path} L ${width} ${height} L 0 ${height} Z`} fill="#2876c81c" />
            ) : null}
            <path
              d={path}
              fill="none"
              stroke="#2876c8"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth="3"
              vectorEffect="non-scaling-stroke"
            />
          </svg>
        ) : (
          <div className="text-muted-foreground grid size-full place-items-center text-sm">
            No covered energy buckets in this range.
          </div>
        )}
      </div>
      <figcaption className="text-muted-foreground mt-2 flex justify-between gap-4 text-xs">
        <span>{points[0] ? new Date(points[0].bucketStart).toLocaleString() : 'Range start'}</span>
        <span>{metric === 'power' ? formatPower(maximum) : formatEnergy(maximum)} scale</span>
        <span>
          {points.at(-1) ? new Date(points.at(-1)!.bucketEnd).toLocaleString() : 'Range end'}
        </span>
      </figcaption>
    </figure>
  )
}

export function ZoneAllocationChart({ zones }: { zones: readonly EnergyDimensionSummary[] }) {
  return (
    <figure>
      <div
        aria-label="Energy consumption share by zone"
        className="bg-muted flex h-10 overflow-hidden rounded-md border"
        role="img"
      >
        {zones.map((zone, index) => (
          <div
            className="min-w-1 transition-[width]"
            key={zone.zoneId}
            style={{
              backgroundColor: chartColors[index % chartColors.length],
              width: `${zone.percentage}%`,
            }}
            title={`${zone.zoneName ?? 'Unknown zone'} ${zone.percentage.toFixed(1)}%`}
          />
        ))}
      </div>
      <figcaption className="mt-4 grid gap-2 sm:grid-cols-2">
        {zones.map((zone, index) => (
          <div className="flex items-center justify-between gap-3 text-xs" key={zone.zoneId}>
            <span className="flex min-w-0 items-center gap-2">
              <span
                aria-hidden="true"
                className="size-2.5 shrink-0 rounded-sm"
                style={{ backgroundColor: chartColors[index % chartColors.length] }}
              />
              <span className="truncate">{zone.zoneName}</span>
            </span>
            <span className="font-mono tabular-nums">{zone.percentage.toFixed(1)}%</span>
          </div>
        ))}
      </figcaption>
    </figure>
  )
}

export function ConsumerBars({
  consumers,
  onSelect,
  selectedAssetId,
}: {
  consumers: readonly EnergyDimensionSummary[]
  onSelect(assetId: string): void
  selectedAssetId: string | null
}) {
  const maximum = Math.max(1, ...consumers.map((consumer) => consumer.energyKwh))
  return (
    <ul className="space-y-2.5">
      {consumers.map((consumer) => (
        <li key={consumer.assetId}>
          <button
            className={cn(
              'hover:bg-muted/70 w-full rounded-md border p-3 text-left transition-colors',
              selectedAssetId === consumer.assetId
                ? 'border-primary bg-accent/60'
                : 'border-transparent',
            )}
            onClick={() => consumer.assetId && onSelect(consumer.assetId)}
            type="button"
          >
            <span className="flex items-center justify-between gap-3 text-xs">
              <span className="truncate font-medium">
                <span className="mr-2 font-mono font-semibold">{consumer.assetCode}</span>
                {consumer.assetName}
              </span>
              <span className="shrink-0 font-mono tabular-nums">
                {formatEnergy(consumer.energyKwh)}
              </span>
            </span>
            <span className="bg-muted mt-2 block h-1.5 overflow-hidden rounded-full">
              <span
                className="bg-primary block h-full rounded-full"
                style={{ width: `${Math.max(2, (consumer.energyKwh / maximum) * 100)}%` }}
              />
            </span>
          </button>
        </li>
      ))}
    </ul>
  )
}
