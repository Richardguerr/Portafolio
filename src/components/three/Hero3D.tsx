import { useEffect, useRef, useState } from "react"
import { Canvas, useFrame } from "@react-three/fiber"
import { Float, MeshDistortMaterial, Sparkles } from "@react-three/drei"
import type { Group, Mesh } from "three"
import { StudioEnvironment, useInView, useMounted } from "./shared"

function Shapes() {
  const group = useRef<Group>(null)
  const ring = useRef<Mesh>(null)

  useFrame((state, delta) => {
    if (!group.current) return
    // Paralaje: el grupo sigue suavemente al cursor
    group.current.rotation.y += (state.pointer.x * 0.5 - group.current.rotation.y) * 0.05
    group.current.rotation.x += (-state.pointer.y * 0.3 - group.current.rotation.x) * 0.05
    if (ring.current) ring.current.rotation.z += delta * 0.3
  })

  return (
    <group ref={group}>
      {/* Anillo de alambre detrás de la foto */}
      <mesh ref={ring} rotation={[Math.PI / 2.4, 0, 0]}>
        <torusGeometry args={[2.35, 0.012, 16, 160]} />
        <meshBasicMaterial color="#a78bfa" transparent opacity={0.6} />
      </mesh>
      <mesh rotation={[Math.PI / 2.1, 0.3, 0]}>
        <torusGeometry args={[2.7, 0.008, 16, 160]} />
        <meshBasicMaterial color="#facc15" transparent opacity={0.35} />
      </mesh>

      <Float speed={2} rotationIntensity={1.5} floatIntensity={2}>
        <mesh position={[-1.9, 1.3, 0.6]} scale={0.42}>
          <icosahedronGeometry args={[1, 0]} />
          <meshStandardMaterial color="#facc15" metalness={0.6} roughness={0.15} />
        </mesh>
      </Float>
      <Float speed={1.6} rotationIntensity={2} floatIntensity={1.5}>
        <mesh position={[2.05, -1.1, 0.8]} scale={0.32}>
          <torusKnotGeometry args={[1, 0.32, 128, 16]} />
          <meshStandardMaterial color="#8b5cf6" metalness={0.8} roughness={0.1} />
        </mesh>
      </Float>
      <Float speed={2.4} rotationIntensity={1} floatIntensity={2.5}>
        <mesh position={[1.7, 1.6, -0.4]} scale={0.38}>
          <sphereGeometry args={[1, 64, 64]} />
          <MeshDistortMaterial color="#38bdf8" distort={0.45} speed={2.5} metalness={0.4} roughness={0.1} />
        </mesh>
      </Float>
      <Float speed={1.8} rotationIntensity={2} floatIntensity={1.2}>
        <mesh position={[-1.7, -1.5, 0.3]} scale={0.3}>
          <octahedronGeometry args={[1, 0]} />
          <meshStandardMaterial color="#f472b6" metalness={0.7} roughness={0.2} />
        </mesh>
      </Float>
      <Sparkles count={60} scale={6} size={2.2} speed={0.4} color="#fde68a" />
    </group>
  )
}

export default function Hero3D() {
  const mounted = useMounted()
  const [ref, inView] = useInView<HTMLDivElement>()
  const [reduced, setReduced] = useState(false)
  useEffect(() => setReduced(window.matchMedia("(prefers-reduced-motion: reduce)").matches), [])

  return (
    <div ref={ref} className="pointer-events-none absolute -inset-24 sm:-inset-28" aria-hidden="true">
      {mounted && (
        <Canvas
          dpr={[1, 1.75]}
          frameloop={reduced ? "demand" : inView ? "always" : "never"}
          camera={{ position: [0, 0, 7.6], fov: 45 }}
          eventSource={document.body}
          eventPrefix="client"
          gl={{ alpha: true, antialias: true }}
          style={{ pointerEvents: "none" }}
        >
          <ambientLight intensity={0.6} />
          <directionalLight position={[3, 4, 5]} intensity={2} />
          <StudioEnvironment />
          <Shapes />
        </Canvas>
      )}
    </div>
  )
}
