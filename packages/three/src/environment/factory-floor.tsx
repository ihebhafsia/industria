export function FactoryFloor() {
  return (
    <group name="factory-floor">
      <mesh position={[0, -0.14, 3]} receiveShadow>
        <boxGeometry args={[22, 0.28, 22]} />
        <meshStandardMaterial color="#303b47" metalness={0.05} roughness={0.9} />
      </mesh>
      <gridHelper args={[22, 22, '#718096', '#465463']} position={[0, 0.035, 3]} renderOrder={2} />
    </group>
  )
}
