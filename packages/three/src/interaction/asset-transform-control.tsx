import { TransformControls } from '@react-three/drei'
import { useCallback, useRef } from 'react'

import type { TwinTransform, TwinTransformMode, Vector3Tuple } from '../types/twin'
import type { ReactNode } from 'react'
import type { Group } from 'three'

function tuple(values: readonly number[]): Vector3Tuple {
  return [values[0] ?? 0, values[1] ?? 0, values[2] ?? 0]
}

export function AssetTransformControl({
  children,
  enabled,
  mode,
  onChange,
  transform,
}: {
  children: ReactNode
  enabled: boolean
  mode: TwinTransformMode
  onChange(transform: TwinTransform): void
  transform: TwinTransform
}) {
  const group = useRef<Group>(null)
  const emitTransform = useCallback(() => {
    const object = group.current
    if (!object) return
    onChange({
      position: tuple(object.position.toArray()),
      rotation: [object.rotation.x, object.rotation.y, object.rotation.z],
      scale: tuple(object.scale.toArray()),
    })
  }, [onChange])

  const content = (
    <group
      position={transform.position}
      ref={group}
      rotation={transform.rotation}
      scale={transform.scale}
    >
      {children}
    </group>
  )

  if (!enabled) return content

  return (
    <TransformControls
      mode={mode}
      onObjectChange={emitTransform}
      rotationSnap={Math.PI / 12}
      scaleSnap={0.1}
      translationSnap={0.25}
    >
      {content}
    </TransformControls>
  )
}
