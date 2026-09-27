import { memo, useCallback } from 'react'

import { getAssetVisualState } from '../effects/asset-visual-state'
import { AssetSelection } from '../interaction/asset-selection'
import { AssetTransformControl } from '../interaction/asset-transform-control'
import { AssetLabel } from '../labels/asset-label'
import { getAssetDimensions } from '../utils/twin-transform'

import { AssetPrimitive } from './asset-primitives'

import type { TwinAsset, TwinMode, TwinTransform, TwinTransformMode } from '../types/twin'
import type { ThreeEvent } from '@react-three/fiber'

interface AssetMeshProps {
  asset: TwinAsset
  editEnabled: boolean
  hovered: boolean
  mode: TwinMode
  onHoverAsset(assetId: string | null): void
  onSelectAsset(assetId: string): void
  onTransformChange(assetId: string, transform: TwinTransform): void
  selected: boolean
  transformMode: TwinTransformMode
}

export const AssetMesh = memo(function AssetMesh({
  asset,
  editEnabled,
  hovered,
  mode,
  onHoverAsset,
  onSelectAsset,
  onTransformChange,
  selected,
  transformMode,
}: AssetMeshProps) {
  const dimensions = getAssetDimensions(asset.visualKind)
  const visual = getAssetVisualState({
    alertVisualState: asset.alertVisualState,
    complianceVisualState: asset.complianceVisualState,
    energyIntensity: asset.energyIntensity,
    energyValue: asset.energyValue,
    hovered,
    incidentSeverity: asset.incidentSeverity,
    incidentVisualState: asset.incidentVisualState,
    maintenanceVisualState: asset.maintenanceVisualState,
    liveVisualState: asset.liveVisualState,
    mode,
    operationalStatus: asset.operationalStatus,
    replayVisualState: asset.replayVisualState,
    selected,
  })

  const handleClick = useCallback(
    (event: ThreeEvent<MouseEvent>) => {
      event.stopPropagation()
      onSelectAsset(asset.id)
    },
    [asset.id, onSelectAsset],
  )
  const handlePointerOut = useCallback(
    (event: ThreeEvent<PointerEvent>) => {
      event.stopPropagation()
      onHoverAsset(null)
    },
    [onHoverAsset],
  )
  const handlePointerOver = useCallback(
    (event: ThreeEvent<PointerEvent>) => {
      event.stopPropagation()
      onHoverAsset(asset.id)
    },
    [asset.id, onHoverAsset],
  )

  return (
    <AssetTransformControl
      enabled={editEnabled}
      mode={transformMode}
      onChange={(transform) => onTransformChange(asset.id, transform)}
      transform={asset.transform}
    >
      <group name={`asset-${asset.id}`}>
        <AssetPrimitive kind={asset.visualKind} visual={visual} />
        {(mode === 'ALERTS' && asset.alertVisualState !== 'NORMAL') ||
        ((mode === 'INCIDENT' || mode === 'REPLAY') &&
          asset.incidentVisualState !== 'SECONDARY') ? (
          <>
            <mesh position={[0, 0.035, 0]} rotation={[-Math.PI / 2, 0, 0]}>
              <ringGeometry
                args={[
                  Math.max(dimensions[0], dimensions[2]) * 0.62,
                  Math.max(dimensions[0], dimensions[2]) * 0.72,
                  48,
                ]}
              />
              <meshBasicMaterial
                color={visual.statusAccent}
                depthWrite={false}
                opacity={0.42}
                transparent
              />
            </mesh>
            <mesh position={[dimensions[0] * 0.42, dimensions[1] + 0.14, 0]}>
              <sphereGeometry args={[0.07, 16, 16]} />
              <meshBasicMaterial color={visual.statusAccent} toneMapped={false} />
            </mesh>
          </>
        ) : null}
        {mode === 'ENERGY' && asset.energyValue !== null ? (
          <>
            <mesh position={[0, 0.032, 0]} rotation={[-Math.PI / 2, 0, 0]}>
              <ringGeometry
                args={[
                  Math.max(dimensions[0], dimensions[2]) * 0.64,
                  Math.max(dimensions[0], dimensions[2]) * 0.76,
                  48,
                ]}
              />
              <meshBasicMaterial
                color={visual.statusAccent}
                depthWrite={false}
                opacity={0.5}
                transparent
              />
            </mesh>
            <group position={[dimensions[0] * 0.62, 0, 0]}>
              <mesh position={[0, 0.75 * asset.energyIntensity + 0.12, 0]}>
                <boxGeometry args={[0.11, 1.5 * asset.energyIntensity + 0.24, 0.11]} />
                <meshBasicMaterial color={visual.statusAccent} opacity={0.88} transparent />
              </mesh>
              <AssetLabel
                code={`${asset.energyValue.toFixed(asset.energyValue >= 100 ? 0 : 1)} ${asset.energyUnit}`}
                height={1.5 * asset.energyIntensity + 0.32}
                hovered={hovered}
                name=""
                selected={selected}
              />
            </group>
          </>
        ) : null}
        <mesh
          onClick={handleClick}
          onPointerOut={handlePointerOut}
          onPointerOver={handlePointerOver}
          position={[0, dimensions[1] / 2, 0]}
        >
          <boxGeometry args={dimensions} />
          <meshBasicMaterial colorWrite={false} depthWrite={false} opacity={0} transparent />
        </mesh>
        {selected ? (
          <AssetSelection
            color={visual.outline}
            radius={Math.max(dimensions[0], dimensions[2]) * 0.64}
          />
        ) : null}
        {asset.aiHighlighted && !selected ? (
          <AssetSelection color="#22d3ee" radius={Math.max(dimensions[0], dimensions[2]) * 0.76} />
        ) : null}
        <AssetLabel
          code={asset.code}
          height={dimensions[1]}
          hovered={hovered}
          name={asset.name}
          selected={selected}
        />
      </group>
    </AssetTransformControl>
  )
})
