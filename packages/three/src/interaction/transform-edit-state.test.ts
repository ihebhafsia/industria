import { describe, expect, it } from 'vitest'

import {
  createTwinPlacementDraft,
  isTwinPlacementDirty,
  type TwinPlacementSnapshot,
} from './transform-edit-state'

const snapshot: TwinPlacementSnapshot = {
  assetId: 'asset-1',
  assetVersion: 3,
  transform: { position: [1, 0, 2], rotation: [0, 0, 0], scale: [1, 1, 1] },
  zoneId: 'zone-1',
}

describe('Twin transform edit state', () => {
  it('copies committed tuples so editing cannot mutate query-owned state', () => {
    const draft = createTwinPlacementDraft(snapshot)
    draft.transform.position[0] = 9

    expect(snapshot.transform.position[0]).toBe(1)
    expect(isTwinPlacementDirty(draft, snapshot)).toBe(true)
  })

  it('detects Zone assignment changes independently from transforms', () => {
    const draft = { ...createTwinPlacementDraft(snapshot), zoneId: 'zone-2' }

    expect(isTwinPlacementDirty(draft, snapshot)).toBe(true)
    expect(isTwinPlacementDirty(createTwinPlacementDraft(snapshot), snapshot)).toBe(false)
  })
})
