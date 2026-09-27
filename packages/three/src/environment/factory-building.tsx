function StructuralPart({
  position,
  size,
}: {
  position: [number, number, number]
  size: [number, number, number]
}) {
  return (
    <mesh castShadow position={position} receiveShadow>
      <boxGeometry args={size} />
      <meshStandardMaterial color="#536171" metalness={0.36} roughness={0.56} />
    </mesh>
  )
}

export function FactoryBuilding() {
  return (
    <group name="factory-building">
      <StructuralPart position={[0, 2, 13.85]} size={[22.4, 4, 0.3]} />
      <StructuralPart position={[-11.05, 2, 3]} size={[0.3, 4, 22]} />
      <StructuralPart position={[11.05, 2, 3]} size={[0.3, 4, 22]} />
      {[-10.9, -5.5, 0, 5.5, 10.9].map((x) => (
        <StructuralPart key={`rear-${x}`} position={[x, 4.4, 13.58]} size={[0.3, 4.8, 0.3]} />
      ))}
      {[-7.8, -1.8, 4.2, 10.2].map((z) => (
        <group key={`side-${z}`}>
          <StructuralPart position={[-10.92, 4.4, z]} size={[0.3, 4.8, 0.3]} />
          <StructuralPart position={[10.92, 4.4, z]} size={[0.3, 4.8, 0.3]} />
        </group>
      ))}
      <StructuralPart position={[0, 6.7, 13.55]} size={[22, 0.28, 0.28]} />
      <StructuralPart position={[-10.9, 6.7, 3]} size={[0.28, 0.28, 22]} />
      <StructuralPart position={[10.9, 6.7, 3]} size={[0.28, 0.28, 22]} />
    </group>
  )
}
