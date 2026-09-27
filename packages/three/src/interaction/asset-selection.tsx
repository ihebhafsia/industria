export function AssetSelection({ color, radius }: { color: string; radius: number }) {
  return (
    <group>
      <mesh position={[0, 0.035, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[radius * 0.88, radius, 40]} />
        <meshBasicMaterial color={color} depthWrite={false} opacity={0.84} transparent />
      </mesh>
      <pointLight color={color} decay={2} distance={5} intensity={1.1} position={[0, 2.2, 0]} />
    </group>
  )
}
