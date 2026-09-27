import { AdaptiveDpr } from '@react-three/drei'
import { Canvas } from '@react-three/fiber'
import { PCFSoftShadowMap, SRGBColorSpace } from 'three'

import { AssetRenderer } from '../assets/asset-renderer'
import { CameraController } from '../camera/camera-controller'
import { FactoryBuilding } from '../environment/factory-building'
import { FactoryEnvironment } from '../environment/factory-environment'
import { FactoryFloor } from '../environment/factory-floor'

import { TwinPerformanceMonitor } from './twin-performance-monitor'
import { ZoneRenderer } from './zone-renderer'

import type {
  CameraView,
  TwinAsset,
  TwinMode,
  TwinTransform,
  TwinTransformMode,
  TwinZone,
} from '../types/twin'

export function FactoryCanvas({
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
  const indicatedZoneId =
    activeZoneId ?? assets.find((asset) => asset.id === selectedAssetId)?.zoneId ?? null

  return (
    <Canvas
      aria-label="Interactive 3D factory Digital Twin"
      camera={{ far: 100, fov: 42, near: 0.1, position: cameraView.position }}
      className="size-full cursor-grab active:cursor-grabbing"
      dpr={[1, 1.75]}
      fallback={
        <div
          className="grid size-full place-items-center bg-slate-900 p-8 text-center text-sm text-slate-300"
          role="status"
        >
          WebGL is unavailable. Use the Asset browser to inspect the same factory records.
        </div>
      }
      gl={{ alpha: false, antialias: true, powerPreference: 'high-performance' }}
      onCreated={({ gl }) => {
        gl.outputColorSpace = SRGBColorSpace
        gl.shadowMap.type = PCFSoftShadowMap
      }}
      onPointerMissed={onClearSelection}
      performance={{ debounce: 250, max: 1, min: 0.55 }}
      shadows
    >
      <FactoryEnvironment />
      <FactoryFloor />
      <ZoneRenderer activeZoneId={indicatedZoneId} zones={zones} />
      <FactoryBuilding />
      <AssetRenderer
        assets={assets}
        editableAssetId={editableAssetId}
        hoveredAssetId={hoveredAssetId}
        mode={mode}
        onHoverAsset={onHoverAsset}
        onSelectAsset={onSelectAsset}
        onTransformChange={onTransformChange}
        selectedAssetId={selectedAssetId}
        transformMode={transformMode}
      />
      <CameraController reducedMotion={reducedMotion} view={cameraView} />
      <AdaptiveDpr />
      <TwinPerformanceMonitor assetCount={assets.length} enabled={performancePanel} />
    </Canvas>
  )
}
