import { Activity, Radio, RadioTower } from 'lucide-react'

import type { TelemetryConnectionState } from './telemetry-realtime-provider'
import type { AssetTelemetrySnapshot } from '@industria/types'

export function LiveTelemetrySummary({
  connectionState,
  snapshot,
}: {
  connectionState: TelemetryConnectionState
  snapshot: AssetTelemetrySnapshot | null
}) {
  return (
    <section
      className="rounded-lg border bg-slate-50/80 p-4"
      aria-labelledby="live-telemetry-title"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Activity aria-hidden="true" className="text-primary size-4" />
            <h3 className="text-sm font-semibold" id="live-telemetry-title">
              Live telemetry
            </h3>
          </div>
          <p className="text-muted-foreground mt-1 text-xs">
            PostgreSQL latest snapshot with WebSocket updates
          </p>
        </div>
        <ConnectionBadge state={connectionState} />
      </div>

      {snapshot === null ? (
        <div className="text-muted-foreground mt-4 flex items-center gap-2 rounded-md border border-dashed p-3 text-xs">
          <Radio aria-hidden="true" className="size-4" />
          No registered Sensor value is available for this Asset.
        </div>
      ) : (
        <>
          <div className="mt-4 grid grid-cols-2 gap-2 text-xs">
            <SummaryValue label="Telemetry health" value={snapshot.telemetryHealth} />
            <SummaryValue
              label="Derived operation"
              value={snapshot.derivedOperationalStatus ?? 'NOT_DERIVED'}
            />
          </div>
          <p className="text-muted-foreground mt-3 text-xs leading-5">{snapshot.reason}</p>
          <ul className="mt-4 divide-y rounded-md border bg-white">
            {snapshot.readings.map((reading) => (
              <li className="flex items-center gap-3 px-3 py-2.5" key={reading.sensorId}>
                <span
                  aria-label={`Quality ${reading.quality}`}
                  className={`size-2 shrink-0 rounded-full ${qualityColor(reading.quality)}`}
                />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-xs font-medium">{reading.sensorName}</span>
                  <span className="text-muted-foreground block font-mono text-[0.625rem]">
                    {reading.measurement.replaceAll('_', ' ')} · {reading.health}
                  </span>
                </span>
                <span className="font-mono text-xs font-semibold tabular-nums">
                  {formatValue(reading.value)}{' '}
                  {reading.canonicalUnit === 'state' ? '' : reading.canonicalUnit}
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  )
}

function ConnectionBadge({ state }: { state: TelemetryConnectionState }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border bg-white px-2 py-1 font-mono text-[0.625rem] font-semibold">
      <RadioTower aria-hidden="true" className="size-3" />
      {state}
    </span>
  )
}

function SummaryValue({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-md border bg-white p-2.5">
      <span className="text-muted-foreground block text-[0.625rem] tracking-wide uppercase">
        {label}
      </span>
      <span className="mt-1 block font-mono text-xs font-semibold">{value}</span>
    </div>
  )
}

function formatValue(value: string | number): string {
  return typeof value === 'number'
    ? new Intl.NumberFormat('en', { maximumFractionDigits: 2 }).format(value)
    : value
}

function qualityColor(quality: 'GOOD' | 'UNCERTAIN' | 'BAD'): string {
  if (quality === 'GOOD') return 'bg-emerald-500'
  if (quality === 'UNCERTAIN') return 'bg-amber-500'
  return 'bg-rose-500'
}
