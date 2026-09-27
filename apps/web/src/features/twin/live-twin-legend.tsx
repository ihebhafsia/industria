import { RadioTower } from 'lucide-react'

import type { TelemetryConnectionState } from '@/features/telemetry/telemetry-realtime-provider'

const legend = [
  ['Healthy', 'bg-emerald-400'],
  ['Degraded', 'bg-yellow-400'],
  ['Warning', 'bg-amber-400'],
  ['Fault / bad quality', 'bg-rose-400'],
  ['Stale / no data', 'bg-slate-400'],
] as const

export function LiveTwinLegend({ connectionState }: { connectionState: TelemetryConnectionState }) {
  return (
    <div className="absolute top-40 left-4 z-20 max-w-52 rounded-lg border border-white/12 bg-slate-950/80 p-3 shadow-xl backdrop-blur-sm">
      <div className="flex items-center gap-2 text-xs font-semibold text-white">
        <RadioTower aria-hidden="true" className="size-3.5 text-blue-300" />
        Live telemetry
      </div>
      <p className="mt-1 font-mono text-[0.625rem] text-slate-400">Connection: {connectionState}</p>
      <ul className="mt-3 space-y-1.5">
        {legend.map(([label, color]) => (
          <li className="flex items-center gap-2 text-[0.6875rem] text-slate-300" key={label}>
            <span aria-hidden="true" className={`size-2 rounded-full ${color}`} />
            {label}
          </li>
        ))}
      </ul>
      <p className="mt-3 text-[0.625rem] leading-4 text-slate-500">
        Simulated observations. Registry, maintenance, and compliance truth remain independent.
      </p>
    </div>
  )
}
