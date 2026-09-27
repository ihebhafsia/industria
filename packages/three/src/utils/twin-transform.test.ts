import { describe, expect, it } from 'vitest'

import { getAssetVisualKind, parseTwinTransform } from './twin-transform'

const validTransform = {
  positionX: -4,
  positionY: 0,
  positionZ: -3,
  rotationX: 0,
  rotationY: Math.PI / 2,
  rotationZ: 0,
  scaleX: 1,
  scaleY: 1,
  scaleZ: 1,
}

describe('database placement adapter', () => {
  it('preserves finite database position, rotation, and scale tuples', () => {
    expect(parseTwinTransform(validTransform)).toEqual({
      position: [-4, 0, -3],
      rotation: [0, Math.PI / 2, 0],
      scale: [1, 1, 1],
    })
  })

  it('rejects invalid or non-positive transforms instead of inventing placement', () => {
    expect(parseTwinTransform({ ...validTransform, positionX: Number.NaN })).toBeNull()
    expect(parseTwinTransform({ ...validTransform, scaleY: 0 })).toBeNull()
  })

  it('falls back to a generic primitive for unknown visual types', () => {
    expect(getAssetVisualKind('CUSTOM_LATHE')).toBe('GENERIC')
    expect(getAssetVisualKind('INDUSTRIAL_ROBOT')).toBe('INDUSTRIAL_ROBOT')
  })
})
