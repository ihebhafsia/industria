'use client'

import dynamic from 'next/dynamic'

import { TwinCanvasBoundary } from './twin-canvas-boundary'

import type {
  CameraView,
  TwinAsset,
  TwinMode,
  TwinTransform,
  TwinTransformMode,
  TwinZone,
} from '@industria/three/types/twin'

const FactoryCanvas = dynamic(
  () => import('@industria/three/components/factory-canvas').then((module) => module.FactoryCanvas),
  {
    loading: () => (
      <div
        className="grid size-full place-items-center bg-slate-900 text-sm text-slate-400"
        role="status"
      >
        Preparing 3D renderer…
      </div>
    ),
    ssr: false,
  },
)

export function TwinViewport({
  activeZoneId,
  assets,
  cameraView,
  editableAssetId,
  hoveredAssetId,
  mode,
  onClearSelection,
  onHoverAsset,
  onSelectAsset,
  onTransformChange,
  performancePanel,
  reducedMotion,
  selectedAssetId,
  transformMode,
  zones,
}: {
  activeZoneId: string | null
  assets: readonly TwinAsset[]
  cameraView: CameraView
  editableAssetId: string | null
  hoveredAssetId: string | null
  mode: TwinMode
  onClearSelection(): void
  onHoverAsset(assetId: string | null): void
  onSelectAsset(assetId: string): void
  onTransformChange(assetId: string, transform: TwinTransform): void
  performancePanel: boolean
  reducedMotion: boolean
  selectedAssetId: string | null
  transformMode: TwinTransformMode
  zones: readonly TwinZone[]
}) {
  return (
    <TwinCanvasBoundary>
      <FactoryCanvas
        activeZoneId={activeZoneId}
        assets={assets}
        cameraView={cameraView}
        editableAssetId={editableAssetId}
        hoveredAssetId={hoveredAssetId}
        mode={mode}
        onClearSelection={onClearSelection}
        onHoverAsset={onHoverAsset}
        onSelectAsset={onSelectAsset}
        onTransformChange={onTransformChange}
        performancePanel={performancePanel}
        reducedMotion={reducedMotion}
        selectedAssetId={selectedAssetId}
        transformMode={transformMode}
        zones={zones}
      />
    </TwinCanvasBoundary>
  )
}
