'use client'

import { cn } from '@industria/ui'
import { Box, MousePointer2 } from 'lucide-react'

import type {
  AssetSummary,
  AlertTwinAssetSummary,
  ComplianceTwinAssetSummary,
  MaintenanceTwinAssetSummary,
} from '@/lib/api/contracts'
import type { TwinMode } from '@industria/three/types/twin'
import type { AssetTelemetrySnapshot, EnergyTwinAssetSummary } from '@industria/types'

import { ErrorState } from '@/components/common/error-state'
import { operationalStatusPresentation } from '@/lib/status'

export function TwinInspector({
  assets,
  alertsByAssetId,
  error,
  energyByAssetId,
  loading,
  maintenanceByAssetId,
  complianceByAssetId,
  telemetryByAssetId,
  mode,
  onRetry,
  onSelect,
  selectedAssetId,
  zoneById,
}: {
  assets: readonly AssetSummary[]
  alertsByAssetId: ReadonlyMap<string, AlertTwinAssetSummary>
  error: boolean
  energyByAssetId: ReadonlyMap<string, EnergyTwinAssetSummary>
  loading: boolean
  maintenanceByAssetId: ReadonlyMap<string, MaintenanceTwinAssetSummary>
  complianceByAssetId: ReadonlyMap<string, ComplianceTwinAssetSummary>
  telemetryByAssetId: ReadonlyMap<string, AssetTelemetrySnapshot>
  mode: TwinMode
  onRetry(): void
  onSelect(assetId: string): void
  selectedAssetId: string | null
  zoneById: ReadonlyMap<string, string>
}) {
  return (
    <aside
      aria-label="Twin Asset browser"
      className="absolute top-20 right-3 bottom-20 left-3 z-20 flex flex-col overflow-hidden rounded-lg border border-white/12 bg-slate-950/90 shadow-2xl backdrop-blur-md lg:bottom-3 lg:left-auto lg:w-80"
    >
      <div className="border-b border-white/10 px-4 py-3.5">
        <div className="flex items-center gap-2">
          <MousePointer2 aria-hidden="true" className="size-4 text-blue-300" />
          <h2 className="text-sm font-semibold text-white">Asset browser</h2>
        </div>
        <p className="mt-1 text-xs text-slate-400">
          Keyboard-accessible alternative to scene selection
        </p>
      </div>

      {error ? (
        <div className="bg-background text-foreground">
          <ErrorState onRetry={onRetry} title="Assets unavailable" />
        </div>
      ) : null}

      <div className="min-h-0 flex-1 overflow-y-auto p-2">
        {loading ? (
          <p className="px-3 py-6 text-center text-xs text-slate-400">Loading authorized assets…</p>
        ) : (
          <ul className="space-y-1">
            {assets.map((asset) => {
              const selected = asset.id === selectedAssetId
              const maintenance = maintenanceByAssetId.get(asset.id)
              const alert = alertsByAssetId.get(asset.id)
              const compliance = complianceByAssetId.get(asset.id)
              const telemetry = telemetryByAssetId.get(asset.id)
              const energy = energyByAssetId.get(asset.id)
              const maintenanceColor = maintenance?.hasOpenCriticalWorkOrder
                ? 'bg-rose-400 shadow-[0_0_8px_rgba(251,113,133,0.8)]'
                : maintenance?.condition === 'OVERDUE'
                  ? 'bg-red-400'
                  : maintenance?.condition === 'DUE_SOON'
                    ? 'bg-amber-400'
                    : maintenance?.condition === 'IN_MAINTENANCE'
                      ? 'bg-blue-400'
                      : 'bg-slate-600'
              const complianceColor =
                compliance?.condition === 'OUT_OF_SERVICE'
                  ? 'bg-rose-400 shadow-[0_0_8px_rgba(251,113,133,0.8)]'
                  : compliance?.condition === 'NON_COMPLIANT' ||
                      compliance?.deadlineCategory === 'OVERDUE'
                    ? 'bg-red-400'
                    : compliance?.deadlineCategory === 'DUE_SOON'
                      ? 'bg-amber-400'
                      : compliance?.deadlineCategory === 'WARNING'
                        ? 'bg-yellow-400'
                        : compliance?.condition === 'NOT_APPLICABLE' || !compliance
                          ? 'bg-slate-600'
                          : 'bg-emerald-400'
              const liveColor =
                telemetry?.derivedOperationalStatus === 'FAULT' ||
                telemetry?.telemetryHealth === 'BAD'
                  ? 'bg-rose-400'
                  : telemetry?.derivedOperationalStatus === 'WARNING'
                    ? 'bg-amber-400'
                    : telemetry?.telemetryHealth === 'HEALTHY'
                      ? 'bg-emerald-400'
                      : 'bg-slate-500'
              const alertColor =
                alert?.severity === 'CRITICAL'
                  ? 'bg-rose-400 shadow-[0_0_8px_rgba(251,113,133,0.75)]'
                  : alert?.severity === 'HIGH'
                    ? 'bg-red-400'
                    : alert?.severity === 'WARNING'
                      ? 'bg-amber-400'
                      : alert?.severity === 'INFO'
                        ? 'bg-blue-400'
                        : 'bg-slate-600'
              const energyColor =
                !energy || energy.value === null
                  ? 'bg-slate-600'
                  : energy.intensity >= 0.75
                    ? 'bg-rose-400'
                    : energy.intensity >= 0.5
                      ? 'bg-amber-400'
                      : energy.intensity >= 0.25
                        ? 'bg-teal-400'
                        : 'bg-blue-400'
              return (
                <li key={asset.id}>
                  <button
                    aria-pressed={selected}
                    className={cn(
                      'flex w-full items-center gap-3 rounded-md px-3 py-2.5 text-left outline-none hover:bg-white/[0.07] focus-visible:ring-2 focus-visible:ring-blue-300',
                      selected && 'bg-blue-400/12 ring-1 ring-blue-300/35',
                    )}
                    onClick={() => onSelect(asset.id)}
                    type="button"
                  >
                    <Box aria-hidden="true" className="size-4 shrink-0 text-slate-500" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-xs font-medium text-slate-200">
                        {asset.name}
                      </span>
                      <span className="mt-0.5 block font-mono text-[0.625rem] text-slate-500">
                        {asset.code} · {zoneById.get(asset.zoneId) ?? 'Unknown zone'}
                      </span>
                      {mode === 'MAINTENANCE' ? (
                        <span className="mt-1 block text-[0.625rem] text-slate-400">
                          {maintenance?.hasOpenCriticalWorkOrder
                            ? 'Critical work open'
                            : (maintenance?.condition.replace('_', ' ').toLocaleLowerCase() ??
                              'Not planned')}
                        </span>
                      ) : null}
                      {mode === 'COMPLIANCE' ? (
                        <span className="mt-1 block text-[0.625rem] text-slate-400">
                          {compliance?.condition === 'NOT_APPLICABLE' || !compliance
                            ? 'No inspection requirement'
                            : `${compliance.condition.replaceAll('_', ' ').toLocaleLowerCase()} · ${compliance.deadlineCategory?.replace('_', ' ').toLocaleLowerCase() ?? 'no deadline'}`}
                        </span>
                      ) : null}
                      {mode === 'LIVE' ? (
                        <span className="mt-1 block text-[0.625rem] text-slate-400">
                          {telemetry
                            ? `${telemetry.telemetryHealth.toLocaleLowerCase()} · ${telemetry.readings.length} Sensors`
                            : 'No registered Sensor data'}
                        </span>
                      ) : null}
                      {mode === 'ALERTS' ? (
                        <span className="mt-1 block text-[0.625rem] text-slate-400">
                          {alert
                            ? `${alert.severity.toLocaleLowerCase()} · ${alert.count} unresolved`
                            : 'No unresolved alerts'}
                        </span>
                      ) : null}
                      {mode === 'ENERGY' ? (
                        <span className="mt-1 block text-[0.625rem] text-slate-400">
                          {energy?.value === null || energy?.value === undefined
                            ? 'No valid energy value'
                            : `${energy.value.toFixed(energy.value >= 100 ? 0 : 1)} ${energy.valueUnit} · ${Math.round(energy.qualityCoverageRatio * 100)}% covered`}
                        </span>
                      ) : null}
                    </span>
                    <span
                      aria-hidden="true"
                      className={cn(
                        'size-2 rounded-full',
                        mode === 'MAINTENANCE'
                          ? maintenanceColor
                          : mode === 'COMPLIANCE'
                            ? complianceColor
                            : mode === 'ALERTS'
                              ? alertColor
                              : mode === 'ENERGY'
                                ? energyColor
                                : mode === 'LIVE'
                                  ? liveColor
                                  : operationalStatusPresentation[asset.operationalStatus]
                                      .dotClassName,
                      )}
                    />
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </aside>
  )
}
