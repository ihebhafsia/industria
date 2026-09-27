export function FactoryEnvironment() {
  return (
    <>
      <color args={['#18222d']} attach="background" />
      <fog args={['#18222d', 34, 70]} attach="fog" />
      <hemisphereLight color="#dcecff" groundColor="#18202a" intensity={1.45} />
      <ambientLight intensity={0.42} />
      <directionalLight
        castShadow
        color="#fff7e8"
        intensity={2.3}
        position={[10, 18, 9]}
        shadow-bias={-0.00025}
        shadow-camera-bottom={-16}
        shadow-camera-far={48}
        shadow-camera-left={-18}
        shadow-camera-right={18}
        shadow-camera-top={16}
        shadow-mapSize-height={1024}
        shadow-mapSize-width={1024}
      />
    </>
  )
}
