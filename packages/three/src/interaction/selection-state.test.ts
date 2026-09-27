import { describe, expect, it } from 'vitest'

import {
  initialTwinSelectionState,
  resolveTwinSelection,
  twinSelectionReducer,
} from './selection-state'

describe('Twin selection state', () => {
  it('selects and hovers by canonical Asset ID without copying Asset records', () => {
    const selected = twinSelectionReducer(initialTwinSelectionState, {
      assetId: 'asset-m01',
      type: 'select',
    })
    const hovered = twinSelectionReducer(selected, { assetId: 'asset-r01', type: 'hover' })

    expect(hovered).toEqual({
      hoveredAssetId: 'asset-r01',
      selectedAssetId: 'asset-m01',
    })
  })

  it('rejects a deep-linked Asset ID that is outside the authorized result set', () => {
    expect(resolveTwinSelection('foreign-asset', new Set(['asset-m01']))).toBeNull()
  })

  it('reconciles stale selection and hover after a server snapshot changes', () => {
    const state = { hoveredAssetId: 'asset-r01', selectedAssetId: 'asset-m01' }

    expect(
      twinSelectionReducer(state, {
        availableAssetIds: new Set(['asset-m01']),
        type: 'reconcile',
      }),
    ).toEqual({ hoveredAssetId: null, selectedAssetId: 'asset-m01' })
  })
})
