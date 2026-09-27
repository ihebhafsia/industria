import { OrbitControls } from '@react-three/drei'
import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useRef } from 'react'
import { Vector3 } from 'three'

import type { CameraView } from '../types/twin'
import type { ComponentRef } from 'react'

interface CameraTransition {
  position: Vector3
  target: Vector3
}

export function CameraController({
  reducedMotion,
  view,
}: {
  reducedMotion: boolean
  view: CameraView
}) {
  const camera = useThree((state) => state.camera)
  const controls = useRef<ComponentRef<typeof OrbitControls>>(null)
  const transition = useRef<CameraTransition | null>(null)
  const lastViewKey = useRef<string | null>(null)

  useEffect(() => {
    if (lastViewKey.current === view.key) return
    lastViewKey.current = view.key
    const next = {
      position: new Vector3(...view.position),
      target: new Vector3(...view.target),
    }

    if (reducedMotion) {
      camera.position.copy(next.position)
      controls.current?.target.copy(next.target)
      controls.current?.update()
      transition.current = null
      return
    }

    transition.current = next
  }, [camera, reducedMotion, view])

  useFrame((_, delta) => {
    const orbitControls = controls.current
    if (!orbitControls) return

    const activeTransition = transition.current
    if (activeTransition) {
      const factor = 1 - Math.exp(-5.4 * Math.min(delta, 0.1))
      camera.position.lerp(activeTransition.position, factor)
      orbitControls.target.lerp(activeTransition.target, factor)

      if (
        camera.position.distanceToSquared(activeTransition.position) < 0.0025 &&
        orbitControls.target.distanceToSquared(activeTransition.target) < 0.001
      ) {
        camera.position.copy(activeTransition.position)
        orbitControls.target.copy(activeTransition.target)
        transition.current = null
      }
    }

    orbitControls.target.x = Math.max(-14, Math.min(14, orbitControls.target.x))
    orbitControls.target.y = Math.max(0, Math.min(6, orbitControls.target.y))
    orbitControls.target.z = Math.max(-11, Math.min(17, orbitControls.target.z))
    camera.position.y = Math.max(0.6, camera.position.y)
    orbitControls.update()
  })

  return (
    <OrbitControls
      enableDamping
      enablePan
      makeDefault
      maxDistance={48}
      maxPolarAngle={Math.PI / 2 - 0.06}
      minDistance={3.2}
      minPolarAngle={0.16}
      onStart={() => {
        transition.current = null
      }}
      panSpeed={0.72}
      regress
      rotateSpeed={0.62}
      ref={controls}
      screenSpacePanning={false}
      zoomSpeed={0.8}
    />
  )
}
