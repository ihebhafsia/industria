import type { TwinTransform } from '../types/twin'

export interface TwinPlacementSnapshot {
  assetId: string
  assetVersion: number
  transform: TwinTransform
  zoneId: string
}

export type TwinPlacementDraft = TwinPlacementSnapshot

function sameTuple(left: readonly number[], right: readonly number[]): boolean {
  return left.every((value, index) => Math.abs(value - (right[index] ?? Number.NaN)) < 0.000001)
}

export function createTwinPlacementDraft(snapshot: TwinPlacementSnapshot): TwinPlacementDraft {
  return {
    ...snapshot,
    transform: {
      position: [...snapshot.transform.position],
      rotation: [...snapshot.transform.rotation],
      scale: [...snapshot.transform.scale],
    },
  }
}

export function isTwinPlacementDirty(
  draft: TwinPlacementDraft | null,
  snapshot: TwinPlacementSnapshot | null,
): boolean {
  if (draft === null || snapshot === null || draft.assetId !== snapshot.assetId) return false
  return (
    draft.zoneId !== snapshot.zoneId ||
    !sameTuple(draft.transform.position, snapshot.transform.position) ||
    !sameTuple(draft.transform.rotation, snapshot.transform.rotation) ||
    !sameTuple(draft.transform.scale, snapshot.transform.scale)
  )
}
