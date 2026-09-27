import { Zap } from 'lucide-react'

import type { EnergyTwinMetric } from '@industria/types'

const metrics = [
  ['CURRENT_POWER', 'Current kW'],
  ['ENERGY_TODAY', 'Today kWh'],
  ['ENERGY_MONTH', 'Month kWh'],
] as const satisfies readonly (readonly [EnergyTwinMetric, string])[]

export function EnergyTwinLegend({
  generatedAt,
  maximumValue,
  metric,
  onMetricChange,
}: {
  generatedAt: string | undefined
  maximumValue: number
  metric: EnergyTwinMetric
  onMetricChange(metric: EnergyTwinMetric): void
}) {
  return (
    <aside
      aria-label="Energy mode legend"
      className="absolute top-40 left-4 z-20 w-56 rounded-lg border border-white/12 bg-slate-950/84 p-3 shadow-xl backdrop-blur-sm"
    >
      <div className="flex items-center gap-2 text-xs font-semibold text-white">
        <Zap aria-hidden="true" className="size-3.5 text-amber-300" />
        Energy intensity
      </div>
      <label className="mt-3 block text-[0.625rem] font-medium tracking-wide text-slate-400 uppercase">
        Metric
        <select
          className="mt-1.5 w-full rounded border border-white/12 bg-slate-900 px-2 py-1.5 text-xs text-slate-100 outline-none focus-visible:ring-2 focus-visible:ring-blue-300"
          onChange={(event) => onMetricChange(event.target.value as EnergyTwinMetric)}
          value={metric}
        >
          {metrics.map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </label>
      <div className="mt-3 h-2 rounded-full bg-gradient-to-r from-blue-400 via-amber-400 via-teal-400 to-rose-400" />
      <div className="mt-1 flex justify-between font-mono text-[0.625rem] text-slate-500">
        <span>Low</span>
        <span>
          {maximumValue.toFixed(maximumValue >= 100 ? 0 : 1)}{' '}
          {metric === 'CURRENT_POWER' ? 'kW' : 'kWh'}
        </span>
      </div>
      <p className="mt-3 text-[0.625rem] leading-4 text-slate-400">
        Bars and halos compare Assets within this Site. Grey means missing or invalid data.
      </p>
      {generatedAt ? (
        <p className="mt-2 font-mono text-[0.625rem] text-slate-500">
          Snapshot {new Date(generatedAt).toLocaleTimeString()}
        </p>
      ) : null}
    </aside>
  )
}
