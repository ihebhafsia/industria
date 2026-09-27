'use client'

import { Button, cn } from '@industria/ui'
import { Move3d, Rotate3d, Scale3d, Save, Undo2 } from 'lucide-react'

import type { AssetSummary, ZoneSummary } from '@/lib/api/contracts'
import type { TwinPlacementDraft } from '@industria/three/interaction/transform-edit-state'
import type { TwinTransform, TwinTransformMode } from '@industria/three/types/twin'

const numberInputClass =
  'h-8 min-w-0 rounded border border-white/12 bg-white/[0.06] px-2 font-mono text-xs text-slate-100 outline-none focus-visible:ring-2 focus-visible:ring-blue-300'

function updateAxis(
  transform: TwinTransform,
  group: keyof TwinTransform,
  index: number,
  value: number,
): TwinTransform {
  const tuple = [...transform[group]] as [number, number, number]
  tuple[index] = value
  return { ...transform, [group]: tuple }
}

export function TwinEditPanel({
  asset,
  dirty,
  draft,
  error,
  onCancel,
  onSave,
  onTransformChange,
  onTransformModeChange,
  onZoneChange,
  saving,
  transformMode,
  zones,
}: {
  asset: AssetSummary | undefined
  dirty: boolean
  draft: TwinPlacementDraft | null
  error: string | null
  onCancel(): void
  onSave(): void
  onTransformChange(transform: TwinTransform): void
  onTransformModeChange(mode: TwinTransformMode): void
  onZoneChange(zoneId: string): void
  saving: boolean
  transformMode: TwinTransformMode
  zones: readonly ZoneSummary[]
}) {
  return (
    <aside
      aria-label="Twin placement editor"
      className="absolute top-20 right-3 bottom-20 z-30 flex w-[min(22rem,calc(100%-1.5rem))] flex-col overflow-hidden rounded-lg border border-blue-300/25 bg-slate-950/94 shadow-2xl backdrop-blur-md lg:bottom-3"
    >
      <div className="border-b border-white/10 px-4 py-3.5">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="font-mono text-[0.625rem] font-semibold tracking-[0.12em] text-blue-300 uppercase">
              Authorized edit mode
            </p>
            <h2 className="mt-1 text-sm font-semibold text-white">
              {asset ? `${asset.code} · ${asset.name}` : 'Select an Asset'}
            </h2>
          </div>
          {dirty ? (
            <span className="rounded-full bg-amber-300/15 px-2 py-1 text-[0.625rem] font-semibold text-amber-200">
              Unsaved
            </span>
          ) : null}
        </div>
        <p className="mt-2 text-xs leading-5 text-slate-400">
          Use the gizmo or exact values below. Snapping: 0.25 m, 15°, and 0.1 scale.
        </p>
      </div>

      {!draft ? (
        <div className="grid flex-1 place-items-center p-6 text-center text-sm text-slate-400">
          Select a placed Asset in the scene or Asset browser to begin.
        </div>
      ) : (
        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-4">
          <div aria-label="Transform tool" className="grid grid-cols-3 gap-1" role="group">
            {(
              [
                ['translate', Move3d, 'Move'],
                ['rotate', Rotate3d, 'Rotate'],
                ['scale', Scale3d, 'Scale'],
              ] as const
            ).map(([mode, Icon, label]) => (
              <button
                aria-pressed={transformMode === mode}
                className={cn(
                  'flex items-center justify-center gap-1.5 rounded border px-2 py-2 text-xs font-medium outline-none focus-visible:ring-2 focus-visible:ring-blue-300',
                  transformMode === mode
                    ? 'border-blue-300/45 bg-blue-400/15 text-blue-100'
                    : 'border-white/10 bg-white/[0.04] text-slate-400 hover:text-white',
                )}
                key={mode}
                onClick={() => onTransformModeChange(mode)}
                type="button"
              >
                <Icon aria-hidden="true" className="size-3.5" />
                {label}
              </button>
            ))}
          </div>

          <label className="grid gap-1.5 text-xs font-medium text-slate-300">
            Zone assignment
            <select
              className={numberInputClass}
              onChange={(event) => onZoneChange(event.target.value)}
              value={draft.zoneId}
            >
              {zones.map((zone) => (
                <option className="bg-slate-900" key={zone.id} value={zone.id}>
                  {zone.name}
                </option>
              ))}
            </select>
          </label>

          {(['position', 'rotation', 'scale'] as const).map((group) => (
            <fieldset className="grid gap-2" key={group}>
              <legend className="text-xs font-semibold text-slate-300 capitalize">
                {group} {group === 'rotation' ? '(radians)' : ''}
              </legend>
              <div className="grid grid-cols-3 gap-2">
                {(['X', 'Y', 'Z'] as const).map((axis, index) => (
                  <label className="grid gap-1 text-[0.625rem] text-slate-500" key={axis}>
                    {axis}
                    <input
                      className={numberInputClass}
                      max={group === 'scale' ? 100 : group === 'position' ? 10000 : 100000}
                      min={group === 'scale' ? 0.01 : group === 'position' ? -10000 : -100000}
                      onChange={(event) => {
                        const value = event.currentTarget.valueAsNumber
                        if (Number.isFinite(value)) {
                          onTransformChange(updateAxis(draft.transform, group, index, value))
                        }
                      }}
                      step={group === 'position' ? 0.25 : group === 'rotation' ? 0.1 : 0.1}
                      type="number"
                      value={Number((draft.transform[group][index] ?? 0).toFixed(4))}
                    />
                  </label>
                ))}
              </div>
            </fieldset>
          ))}

          {error ? (
            <p
              className="rounded border border-red-400/25 bg-red-400/10 p-3 text-xs leading-5 text-red-200"
              role="alert"
            >
              {error}
            </p>
          ) : null}
        </div>
      )}

      <div className="grid grid-cols-2 gap-2 border-t border-white/10 p-3">
        <Button
          className="border-white/15 bg-white/[0.04] text-slate-200 hover:bg-white/10 hover:text-white"
          disabled={!dirty || saving}
          onClick={onCancel}
          variant="outline"
        >
          <Undo2 aria-hidden="true" className="size-4" />
          Cancel
        </Button>
        <Button disabled={!dirty || saving} onClick={onSave}>
          <Save aria-hidden="true" className="size-4" />
          {saving ? 'Saving…' : 'Save placement'}
        </Button>
      </div>
    </aside>
  )
}
