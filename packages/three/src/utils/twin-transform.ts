import type { AssetVisualKind, TwinTransform, Vector3Tuple } from '../types/twin'

export interface TwinTransformInput {
  positionX: number
  positionY: number
  positionZ: number
  rotationX: number
  rotationY: number
  rotationZ: number
  scaleX: number
  scaleY: number
  scaleZ: number
}

const ASSET_DIMENSIONS: Readonly<Record<AssetVisualKind, Vector3Tuple>> = {
  AIR_COMPRESSOR: [3, 1.8, 1.6],
  AUTOMATIC_DOOR: [3.4, 3, 0.45],
  ELECTRICAL_CABINET: [1.5, 2.5, 0.9],
  GENERIC: [1.8, 1.8, 1.8],
  HVAC: [3.2, 2.2, 1.9],
  INDUSTRIAL_ROBOT: [2.5, 3.5, 2.5],
  INJECTION_MACHINE: [3.5, 2.2, 1.8],
  STORAGE_TANK: [2.4, 3.8, 2.4],
}

function finiteTuple(values: Vector3Tuple): values is Vector3Tuple {
  return values.every(Number.isFinite)
}

export function parseTwinTransform(input: TwinTransformInput): TwinTransform | null {
  const position: Vector3Tuple = [input.positionX, input.positionY, input.positionZ]
  const rotation: Vector3Tuple = [input.rotationX, input.rotationY, input.rotationZ]
  const scale: Vector3Tuple = [input.scaleX, input.scaleY, input.scaleZ]

  if (!finiteTuple(position) || !finiteTuple(rotation) || !finiteTuple(scale)) return null
  if (scale.some((value) => value <= 0 || value > 100)) return null

  return { position, rotation, scale }
}

export function getAssetVisualKind(typeCode: string): AssetVisualKind {
  switch (typeCode) {
    case 'AIR_COMPRESSOR':
    case 'AUTOMATIC_DOOR':
    case 'ELECTRICAL_CABINET':
    case 'HVAC':
    case 'INDUSTRIAL_ROBOT':
    case 'INJECTION_MACHINE':
    case 'STORAGE_TANK':
      return typeCode
    default:
      return 'GENERIC'
  }
}

export function getAssetDimensions(kind: AssetVisualKind): Vector3Tuple {
  return [...ASSET_DIMENSIONS[kind]]
}
