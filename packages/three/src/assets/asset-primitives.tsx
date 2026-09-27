import type { AssetVisualState } from '../effects/asset-visual-state'
import type { AssetVisualKind, Vector3Tuple } from '../types/twin'

interface PartProps {
  color: string
  emissive?: string
  emissiveIntensity?: number
  opacity?: number
  position: Vector3Tuple
  rotation?: Vector3Tuple
  size: Vector3Tuple
}

function BoxPart({
  color,
  emissive = '#000000',
  emissiveIntensity = 0,
  opacity = 1,
  position,
  rotation = [0, 0, 0],
  size,
}: PartProps) {
  return (
    <mesh castShadow position={position} receiveShadow rotation={rotation}>
      <boxGeometry args={size} />
      <meshStandardMaterial
        color={color}
        emissive={emissive}
        emissiveIntensity={emissiveIntensity}
        metalness={0.28}
        opacity={opacity}
        roughness={0.58}
        transparent={opacity < 1}
      />
    </mesh>
  )
}

function CylinderPart({
  color,
  emissive = '#000000',
  emissiveIntensity = 0,
  opacity = 1,
  position,
  radius,
  rotation = [0, 0, 0],
  height,
}: Omit<PartProps, 'size'> & { height: number; radius: number }) {
  return (
    <mesh castShadow position={position} receiveShadow rotation={rotation}>
      <cylinderGeometry args={[radius, radius, height, 20]} />
      <meshStandardMaterial
        color={color}
        emissive={emissive}
        emissiveIntensity={emissiveIntensity}
        metalness={0.3}
        opacity={opacity}
        roughness={0.52}
        transparent={opacity < 1}
      />
    </mesh>
  )
}

function StatusBeacon({ color, position }: { color: string; position: Vector3Tuple }) {
  return (
    <mesh position={position}>
      <sphereGeometry args={[0.12, 12, 8]} />
      <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.7} />
    </mesh>
  )
}

function InjectionMachine({ visual }: { visual: AssetVisualState }) {
  return (
    <>
      <BoxPart color="#465362" position={[0, 0.16, 0]} size={[3.3, 0.32, 1.65]} />
      <BoxPart
        color={visual.body}
        emissive={visual.emissive}
        emissiveIntensity={visual.emissiveIntensity}
        opacity={visual.opacity}
        position={[-0.45, 0.95, 0]}
        size={[2.2, 1.35, 1.55]}
      />
      <BoxPart color={visual.panel} position={[1.05, 1.1, 0]} size={[0.62, 1.5, 1.35]} />
      <CylinderPart
        color="#9ba7b4"
        height={1.15}
        position={[1.68, 0.78, 0]}
        radius={0.28}
        rotation={[0, 0, Math.PI / 2]}
      />
      <mesh castShadow position={[-0.55, 1.92, 0]}>
        <coneGeometry args={[0.48, 0.75, 16]} />
        <meshStandardMaterial color="#aab4bf" metalness={0.25} roughness={0.55} />
      </mesh>
      <StatusBeacon color={visual.statusAccent} position={[1.05, 1.96, 0]} />
    </>
  )
}

function IndustrialRobot({ visual }: { visual: AssetVisualState }) {
  return (
    <>
      <CylinderPart color="#465362" height={0.28} position={[0, 0.14, 0]} radius={0.82} />
      <CylinderPart
        color={visual.body}
        emissive={visual.emissive}
        emissiveIntensity={visual.emissiveIntensity}
        opacity={visual.opacity}
        height={1.05}
        position={[0, 0.78, 0]}
        radius={0.48}
      />
      <BoxPart
        color={visual.panel}
        position={[0.35, 1.65, 0]}
        rotation={[0, 0, -0.48]}
        size={[0.55, 1.65, 0.58]}
      />
      <CylinderPart color="#56697d" height={0.75} position={[0.73, 2.34, 0]} radius={0.29} />
      <BoxPart
        color={visual.body}
        emissive={visual.emissive}
        emissiveIntensity={visual.emissiveIntensity}
        position={[1.1, 2.68, 0]}
        rotation={[0, 0, 0.78]}
        size={[0.46, 1.35, 0.48]}
      />
      <BoxPart color="#3f4c59" position={[1.55, 3.08, 0]} size={[0.52, 0.22, 0.75]} />
      <StatusBeacon color={visual.statusAccent} position={[0, 1.5, 0.52]} />
    </>
  )
}

function AirCompressor({ visual }: { visual: AssetVisualState }) {
  return (
    <>
      <BoxPart color="#465362" position={[0, 0.14, 0]} size={[2.9, 0.28, 1.45]} />
      <CylinderPart
        color={visual.body}
        emissive={visual.emissive}
        emissiveIntensity={visual.emissiveIntensity}
        opacity={visual.opacity}
        height={2.1}
        position={[-0.28, 0.83, 0]}
        radius={0.58}
        rotation={[0, 0, Math.PI / 2]}
      />
      <BoxPart color={visual.panel} position={[1.03, 0.9, 0]} size={[0.65, 1.32, 1.2]} />
      <CylinderPart color="#93a0ad" height={0.45} position={[-1.15, 1.4, 0]} radius={0.24} />
      <StatusBeacon color={visual.statusAccent} position={[1.03, 1.66, 0]} />
    </>
  )
}

function HvacUnit({ visual }: { visual: AssetVisualState }) {
  return (
    <>
      <BoxPart color="#465362" position={[0, 0.12, 0]} size={[3.1, 0.24, 1.8]} />
      <BoxPart
        color={visual.body}
        emissive={visual.emissive}
        emissiveIntensity={visual.emissiveIntensity}
        opacity={visual.opacity}
        position={[0, 1.15, 0]}
        size={[3, 1.85, 1.72]}
      />
      {[-0.56, 0, 0.56].map((x) => (
        <BoxPart color="#c3ccd5" key={x} position={[x, 1.2, 0.88]} size={[0.06, 1.3, 0.05]} />
      ))}
      <BoxPart color={visual.panel} position={[1.16, 1.2, 0.9]} size={[0.46, 0.72, 0.07]} />
      <StatusBeacon color={visual.statusAccent} position={[1.3, 2.2, 0.55]} />
    </>
  )
}

function ElectricalCabinet({ visual }: { visual: AssetVisualState }) {
  return (
    <>
      <BoxPart color="#465362" position={[0, 0.1, 0]} size={[1.45, 0.2, 0.86]} />
      <BoxPart
        color={visual.body}
        emissive={visual.emissive}
        emissiveIntensity={visual.emissiveIntensity}
        opacity={visual.opacity}
        position={[0, 1.3, 0]}
        size={[1.4, 2.35, 0.82]}
      />
      <BoxPart color={visual.panel} position={[0, 1.42, 0.43]} size={[1.22, 1.85, 0.05]} />
      <BoxPart color="#3e4955" position={[0.48, 1.38, 0.49]} size={[0.08, 0.5, 0.08]} />
      <StatusBeacon color={visual.statusAccent} position={[0.5, 2.3, 0.47]} />
    </>
  )
}

function StorageTank({ visual }: { visual: AssetVisualState }) {
  return (
    <>
      <CylinderPart color="#465362" height={0.18} position={[0, 0.09, 0]} radius={1.12} />
      <CylinderPart
        color={visual.body}
        emissive={visual.emissive}
        emissiveIntensity={visual.emissiveIntensity}
        opacity={visual.opacity}
        height={3.1}
        position={[0, 1.72, 0]}
        radius={1.02}
      />
      <mesh castShadow position={[0, 3.3, 0]}>
        <sphereGeometry args={[1.02, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2]} />
        <meshStandardMaterial color={visual.panel} metalness={0.3} roughness={0.5} />
      </mesh>
      <CylinderPart color="#657484" height={0.55} position={[0, 3.66, 0]} radius={0.2} />
      <StatusBeacon color={visual.statusAccent} position={[0.68, 3.38, 0.68]} />
    </>
  )
}

function AutomaticDoor({ visual }: { visual: AssetVisualState }) {
  return (
    <>
      <BoxPart color="#465362" position={[-1.55, 1.5, 0]} size={[0.25, 3, 0.42]} />
      <BoxPart color="#465362" position={[1.55, 1.5, 0]} size={[0.25, 3, 0.42]} />
      <BoxPart color="#465362" position={[0, 2.9, 0]} size={[3.35, 0.25, 0.42]} />
      <BoxPart
        color={visual.body}
        emissive={visual.emissive}
        emissiveIntensity={visual.emissiveIntensity}
        opacity={Math.min(visual.opacity, 0.86)}
        position={[0, 1.42, 0]}
        size={[2.85, 2.65, 0.16]}
      />
      <BoxPart color={visual.panel} position={[0, 1.42, 0.1]} size={[0.06, 2.5, 0.06]} />
      <StatusBeacon color={visual.statusAccent} position={[1.2, 2.9, 0.3]} />
    </>
  )
}

function GenericAsset({ visual }: { visual: AssetVisualState }) {
  return (
    <>
      <BoxPart color="#465362" position={[0, 0.12, 0]} size={[1.75, 0.24, 1.75]} />
      <BoxPart
        color={visual.body}
        emissive={visual.emissive}
        emissiveIntensity={visual.emissiveIntensity}
        opacity={visual.opacity}
        position={[0, 0.98, 0]}
        size={[1.55, 1.55, 1.55]}
      />
      <StatusBeacon color={visual.statusAccent} position={[0.55, 1.85, 0.55]} />
    </>
  )
}

export function AssetPrimitive({
  kind,
  visual,
}: {
  kind: AssetVisualKind
  visual: AssetVisualState
}) {
  switch (kind) {
    case 'AIR_COMPRESSOR':
      return <AirCompressor visual={visual} />
    case 'AUTOMATIC_DOOR':
      return <AutomaticDoor visual={visual} />
    case 'ELECTRICAL_CABINET':
      return <ElectricalCabinet visual={visual} />
    case 'HVAC':
      return <HvacUnit visual={visual} />
    case 'INDUSTRIAL_ROBOT':
      return <IndustrialRobot visual={visual} />
    case 'INJECTION_MACHINE':
      return <InjectionMachine visual={visual} />
    case 'STORAGE_TANK':
      return <StorageTank visual={visual} />
    case 'GENERIC':
      return <GenericAsset visual={visual} />
  }
}
