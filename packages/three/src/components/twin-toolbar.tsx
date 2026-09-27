import { IMPLEMENTED_TWIN_MODES, TWIN_MODES } from '../types/twin'

import type { TwinMode, TwinZone } from '../types/twin'

const controlClassName =
  'rounded px-2.5 py-1.5 text-xs font-medium text-slate-300 outline-none transition-colors hover:bg-white/10 hover:text-white focus-visible:ring-2 focus-visible:ring-blue-300 disabled:cursor-not-allowed disabled:opacity-40'

export function TwinModeControl({
  mode,
  onModeChange,
}: {
  mode: TwinMode
  onModeChange(mode: TwinMode): void
}) {
  return (
    <div
      aria-label="Digital Twin visualization mode"
      className="absolute top-24 left-1/2 z-20 hidden -translate-x-1/2 items-center rounded-md border border-white/12 bg-slate-950/72 p-1 shadow-xl backdrop-blur-sm md:flex"
      role="group"
    >
      {TWIN_MODES.map((candidate) => (
        <button
          aria-pressed={candidate === mode}
          className={`${controlClassName} font-mono text-[0.625rem] tracking-[0.04em] ${
            candidate === mode ? 'bg-white/12 text-white' : 'text-slate-500'
          }`}
          disabled={!IMPLEMENTED_TWIN_MODES.some((implemented) => implemented === candidate)}
          key={candidate}
          onClick={() => onModeChange(candidate)}
          title={
            candidate === 'NORMAL'
              ? 'Normal operational view'
              : candidate === 'MAINTENANCE'
                ? 'Maintenance obligations and active work'
                : candidate === 'COMPLIANCE'
                  ? 'Inspection deadlines, outcomes, and evidence'
                  : candidate === 'ALERTS'
                    ? 'Unresolved alert severity and operator attention'
                    : candidate === 'ENERGY'
                      ? 'Measured demand and integrated consumption intensity'
                      : candidate === 'LIVE'
                        ? 'Live telemetry health and derived operational state'
                        : candidate === 'INCIDENT'
                          ? 'Affected assets for the selected incident'
                          : candidate === 'REPLAY'
                            ? 'Historical incident reconstruction; never live'
                            : `${candidate} mode is planned for a later phase`
          }
          type="button"
        >
          {candidate}
        </button>
      ))}
    </div>
  )
}

export function TwinToolbar({
  assetBrowserOpen,
  canEditLayout,
  canFocusSelected,
  onFitFactory,
  onFocusSelected,
  onFocusZone,
  onResetCamera,
  onToggleAssetBrowser,
  onToggleEdit,
  onTogglePerformance,
  performanceEnabled,
  performanceToggleVisible,
  zones,
  editMode,
}: {
  assetBrowserOpen: boolean
  canEditLayout: boolean
  canFocusSelected: boolean
  onFitFactory(): void
  onFocusSelected(): void
  onFocusZone(zoneId: string): void
  onResetCamera(): void
  onToggleAssetBrowser(): void
  onToggleEdit(): void
  onTogglePerformance(): void
  performanceEnabled: boolean
  performanceToggleVisible: boolean
  zones: readonly TwinZone[]
  editMode: boolean
}) {
  return (
    <div className="absolute bottom-4 left-1/2 z-20 flex max-w-[calc(100%-1.5rem)] -translate-x-1/2 items-center gap-1 rounded-lg border border-white/12 bg-slate-950/78 p-1.5 shadow-xl backdrop-blur-sm">
      <label className="sr-only" htmlFor="twin-zone-focus">
        Focus factory zone
      </label>
      <select
        className="max-w-32 rounded border border-white/10 bg-white/[0.06] px-2 py-1.5 text-xs text-slate-200 outline-none focus-visible:ring-2 focus-visible:ring-blue-300 sm:max-w-none"
        defaultValue=""
        id="twin-zone-focus"
        onChange={(event) => {
          if (event.target.value) onFocusZone(event.target.value)
          event.target.value = ''
        }}
      >
        <option className="bg-slate-900" value="">
          Focus zone
        </option>
        {zones.map((zone) => (
          <option className="bg-slate-900" key={zone.id} value={zone.id}>
            {zone.name}
          </option>
        ))}
      </select>
      <span aria-hidden="true" className="mx-0.5 h-5 w-px bg-white/12" />
      <button className={controlClassName} onClick={onResetCamera} type="button">
        Reset
      </button>
      <button
        className={controlClassName}
        disabled={!canFocusSelected}
        onClick={onFocusSelected}
        type="button"
      >
        Focus
      </button>
      <button className={controlClassName} onClick={onFitFactory} type="button">
        Fit
      </button>
      <span aria-hidden="true" className="mx-0.5 h-5 w-px bg-white/12" />
      <button
        aria-pressed={assetBrowserOpen}
        className={controlClassName}
        onClick={onToggleAssetBrowser}
        type="button"
      >
        Assets
      </button>
      {canEditLayout ? (
        <button
          aria-pressed={editMode}
          className={`${controlClassName} ${editMode ? 'bg-blue-400/15 text-blue-100' : ''}`}
          onClick={onToggleEdit}
          type="button"
        >
          {editMode ? 'Exit edit' : 'Edit layout'}
        </button>
      ) : null}
      {performanceToggleVisible ? (
        <button
          aria-pressed={performanceEnabled}
          className={`${controlClassName} hidden sm:block`}
          onClick={onTogglePerformance}
          type="button"
        >
          Perf
        </button>
      ) : null}
    </div>
  )
}
