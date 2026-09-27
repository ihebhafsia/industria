import { getAssetDimensions } from './twin-transform'

import type { CameraView, TwinAsset, TwinZone, Vector3Tuple } from '../types/twin'

const FACTORY_TARGET: Vector3Tuple = [0, 0.8, 3]
const FACTORY_POSITION: Vector3Tuple = [18, 18, 23]

function createIsometricPosition(target: Vector3Tuple, radius: number): Vector3Tuple {
  const distance = Math.max(radius * 2.25, 5.5)
  return [target[0] + distance * 0.76, target[1] + distance * 0.58, target[2] + distance]
}

export function createFactoryCameraView(key = 'factory'): CameraView {
  return {
    key,
    position: [...FACTORY_POSITION],
    target: [...FACTORY_TARGET],
  }
}

export function createAssetCameraView(asset: TwinAsset, key = `asset:${asset.id}`): CameraView {
  const dimensions = getAssetDimensions(asset.visualKind)
  const scaledDimensions = dimensions.map(
    (dimension, index) => dimension * (asset.transform.scale[index] ?? 1),
  ) as Vector3Tuple
  const target: Vector3Tuple = [
    asset.transform.position[0],
    asset.transform.position[1] + scaledDimensions[1] * 0.48,
    asset.transform.position[2],
  ]
  const radius = Math.max(...scaledDimensions) * 0.72

  return { key, position: createIsometricPosition(target, radius), target }
}

export function createZoneCameraView(zone: TwinZone, key = `zone:${zone.id}`): CameraView {
  const target: Vector3Tuple = [zone.layout.center[0], 0.25, zone.layout.center[2]]
  const radius = Math.max(...zone.layout.size) * 0.5
  return { key, position: createIsometricPosition(target, radius), target }
}
