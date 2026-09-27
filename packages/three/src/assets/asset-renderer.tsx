import { memo } from 'react'

import { AssetMesh } from './asset-mesh'

import type { TwinAsset, TwinMode, TwinTransform, TwinTransformMode } from '../types/twin'

export const AssetRenderer = memo(function AssetRenderer({
  assets,
  editableAssetId,
  hoveredAssetId,
  mode,
  onHoverAsset,
  onSelectAsset,
  onTransformChange,
  selectedAssetId,
  transformMode,
}: {
  assets: readonly TwinAsset[]
  editableAssetId: string | null
  hoveredAssetId: string | null
  mode: TwinMode
  onHoverAsset(assetId: string | null): void
  onSelectAsset(assetId: string): void
  onTransformChange(assetId: string, transform: TwinTransform): void
  selectedAssetId: string | null
  transformMode: TwinTransformMode
}) {
  return (
    <group name="factory-assets">
      {assets.map((asset) => (
        <AssetMesh
          asset={asset}
          editEnabled={editableAssetId === asset.id}
          hovered={hoveredAssetId === asset.id}
          key={asset.id}
          mode={mode}
          onHoverAsset={onHoverAsset}
          onSelectAsset={onSelectAsset}
          onTransformChange={onTransformChange}
          selected={selectedAssetId === asset.id}
          transformMode={transformMode}
        />
      ))}
    </group>
  )
})
