import { Edges, Html } from '@react-three/drei'

import type { TwinZone } from '../types/twin'

export function ZoneRenderer({
  activeZoneId,
  zones,
}: {
  activeZoneId: string | null
  zones: readonly TwinZone[]
}) {
  return (
    <group name="factory-zones">
      {zones.map((zone) => {
        const active = zone.id === activeZoneId
        return (
          <group key={zone.id} name={`zone-${zone.id}`}>
            <mesh position={zone.layout.center} receiveShadow>
              <boxGeometry args={[zone.layout.size[0], 0.035, zone.layout.size[1]]} />
              <meshStandardMaterial
                color={zone.layout.color}
                depthWrite={false}
                opacity={active ? 0.24 : 0.1}
                roughness={0.95}
                transparent
              />
              <Edges
                color={active ? '#c6e0ff' : zone.layout.color}
                opacity={active ? 0.9 : 0.56}
                scale={1}
                threshold={15}
                transparent
              />
            </mesh>
            <Html
              center={false}
              distanceFactor={16}
              position={zone.layout.labelPosition}
              style={{ pointerEvents: 'none' }}
              zIndexRange={[10, 0]}
            >
              <div
                aria-hidden="true"
                className={`pointer-events-none rounded border px-2 py-1 font-mono text-[0.625rem] font-semibold tracking-[0.1em] uppercase shadow ${
                  active
                    ? 'border-blue-300/55 bg-slate-950/90 text-blue-100'
                    : 'border-white/15 bg-slate-950/68 text-slate-300'
                }`}
              >
                {zone.name}
              </div>
            </Html>
          </group>
        )
      })}
    </group>
  )
}
