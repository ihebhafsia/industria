export interface TwinSelectionState {
  hoveredAssetId: string | null
  selectedAssetId: string | null
}

export type TwinSelectionAction =
  | { assetId: string; type: 'select' }
  | { assetId: string | null; type: 'hover' }
  | { availableAssetIds: ReadonlySet<string>; type: 'reconcile' }
  | { type: 'clear' }

export const initialTwinSelectionState: TwinSelectionState = {
  hoveredAssetId: null,
  selectedAssetId: null,
}

export function resolveTwinSelection(
  requestedAssetId: string | null,
  availableAssetIds: ReadonlySet<string>,
): string | null {
  return requestedAssetId !== null && availableAssetIds.has(requestedAssetId)
    ? requestedAssetId
    : null
}

export function twinSelectionReducer(
  state: TwinSelectionState,
  action: TwinSelectionAction,
): TwinSelectionState {
  switch (action.type) {
    case 'clear':
      return initialTwinSelectionState
    case 'hover':
      return state.hoveredAssetId === action.assetId
        ? state
        : { ...state, hoveredAssetId: action.assetId }
    case 'reconcile': {
      const selectedAssetId = resolveTwinSelection(state.selectedAssetId, action.availableAssetIds)
      const hoveredAssetId = resolveTwinSelection(state.hoveredAssetId, action.availableAssetIds)
      return { hoveredAssetId, selectedAssetId }
    }
    case 'select':
      return state.selectedAssetId === action.assetId
        ? state
        : { ...state, selectedAssetId: action.assetId }
  }
}
