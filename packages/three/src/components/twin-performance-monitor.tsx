import { Html } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import { useRef, useState } from 'react'

import type { TwinRendererSnapshot } from '../types/twin'

const SAMPLE_INTERVAL_SECONDS = 0.5

export function TwinPerformanceMonitor({
  assetCount,
  enabled,
}: {
  assetCount: number
  enabled: boolean
}) {
  const frameCount = useRef(0)
  const sampleStartedAt = useRef(0)
  const [snapshot, setSnapshot] = useState<TwinRendererSnapshot>({
    assetCount,
    drawCalls: 0,
    fps: 0,
    geometries: 0,
    renderer: 'WebGL 1',
    textures: 0,
    triangles: 0,
  })

  useFrame(({ clock, gl }) => {
    if (!enabled) return
    frameCount.current += 1
    const elapsed = clock.elapsedTime
    const sampleDuration = elapsed - sampleStartedAt.current
    if (sampleDuration < SAMPLE_INTERVAL_SECONDS) return

    setSnapshot({
      assetCount,
      drawCalls: gl.info.render.calls,
      fps: Math.round(frameCount.current / sampleDuration),
      geometries: gl.info.memory.geometries,
      renderer: gl.capabilities.isWebGL2 ? 'WebGL 2' : 'WebGL 1',
      textures: gl.info.memory.textures,
      triangles: gl.info.render.triangles,
    })
    frameCount.current = 0
    sampleStartedAt.current = elapsed
  })

  if (!enabled) return null

  return (
    <Html fullscreen style={{ pointerEvents: 'none' }} zIndexRange={[30, 0]}>
      <aside
        aria-label="Digital Twin renderer performance"
        className="pointer-events-none absolute bottom-3 left-3 rounded-md border border-white/12 bg-slate-950/82 px-3 py-2 font-mono text-[0.625rem] leading-4 text-slate-300 shadow-xl backdrop-blur-sm"
      >
        <div className="mb-1 text-[0.5625rem] font-semibold tracking-[0.1em] text-slate-500 uppercase">
          Development renderer
        </div>
        <div className="grid grid-cols-3 gap-x-3 gap-y-0.5">
          <span>{snapshot.fps} FPS</span>
          <span>{snapshot.assetCount} assets</span>
          <span>{snapshot.drawCalls} draws</span>
          <span>{snapshot.triangles.toLocaleString()} tris</span>
          <span>{snapshot.geometries} geometry</span>
          <span>{snapshot.textures} textures</span>
        </div>
        <div className="mt-1 text-slate-500">{snapshot.renderer}</div>
      </aside>
    </Html>
  )
}
