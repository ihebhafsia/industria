import { describe, expect, it } from 'vitest'

import { createAssetCameraView, createFactoryCameraView } from './camera-view'

import type { TwinAsset } from '../types/twin'

const asset: TwinAsset = {
  aiHighlighted: false,
  alertVisualState: 'NORMAL',
  category: 'PRODUCTION',
  code: 'M01',
  complianceVisualState: 'SECONDARY',
  energyIntensity: 0,
  energyUnit: 'kW',
  energyValue: null,
  id: 'asset-m01',
  incidentSeverity: null,
  incidentVisualState: 'SECONDARY',
  liveVisualState: 'NO_DATA',
  maintenanceVisualState: 'SECONDARY',
  model3dId: 'asset-m01',
  name: 'Injection Machine 01',
  operationalStatus: 'RUNNING',
  replayVisualState: 'SECONDARY',
  transform: {
    position: [-4, 0, -3],
    rotation: [0, Math.PI / 2, 0],
    scale: [1, 1, 1],
  },
  typeCode: 'INJECTION_MACHINE',
  typeName: 'Injection Machine',
  visualKind: 'INJECTION_MACHINE',
  zoneId: 'production',
}

describe('camera focus views', () => {
  it('targets the selected database placement and a safe elevated camera position', () => {
    const view = createAssetCameraView(asset)

    expect(view.target[0]).toBe(-4)
    expect(view.target[2]).toBe(-3)
    expect(view.position[1]).toBeGreaterThan(view.target[1])
    expect(view.position[2]).toBeGreaterThan(view.target[2])
  })

  it('returns fresh immutable tuples for factory reset intents', () => {
    const first = createFactoryCameraView()
    const second = createFactoryCameraView()

    expect(first).toEqual(second)
    expect(first.position).not.toBe(second.position)
  })
})
