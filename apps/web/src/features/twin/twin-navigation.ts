import type { TwinMode } from '@industria/three/types/twin'

const IMPLEMENTED_MODES = new Set<TwinMode>([
  'NORMAL',
  'MAINTENANCE',
  'COMPLIANCE',
  'ALERTS',
  'ENERGY',
  'INCIDENT',
  'LIVE',
  'REPLAY',
])

export function createTwinHref(
  assetId: string | null,
  mode: TwinMode = 'NORMAL',
  edit = false,
  incidentId: string | null = null,
) {
  const parameters = new URLSearchParams({ mode })
  if (assetId) parameters.set('asset', assetId)
  if (edit) parameters.set('edit', 'true')
  if (incidentId) parameters.set('incident', incidentId)
  return `/twin?${parameters.toString()}`
}

export function resolveImplementedTwinMode(value: string | null): TwinMode {
  return value !== null && IMPLEMENTED_MODES.has(value as TwinMode) ? (value as TwinMode) : 'NORMAL'
}
