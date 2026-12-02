import { Suspense, useEffect, useMemo, useRef, useState, type ReactNode } from "react"
import { Canvas, useFrame, useThree } from "@react-three/fiber"
import { Sparkles, useAnimations, useGLTF } from "@react-three/drei"
import { MathUtils, type AnimationAction, type Group, type Mesh } from "three"
import { clone as cloneSkinned } from "three/examples/jsm/utils/SkeletonUtils.js"
import { StudioEnvironment, useMounted } from "./shared"

/*
 * Personajes y objetos de videojuego que cruzan la pantalla entre secciones al hacer scroll.
 * Un único <Canvas> fijo y transparente encima de la página (sin capturar clics).
 * La posición horizontal de cada actor depende de dónde está el hueco entre secciones en la pantalla:
 * entra por un lado cuando el hueco aparece abajo y sale por el otro cuando llega arriba.
 *
 * Modelos: Fox (PixelMannen CC0; rig y animación tomkranis CC-BY 4.0, Khronos glTF-Sample-Assets)
 *          RobotExpressive (Tomás Laulhé / Quaternius, CC0, three.js). El resto es geometría procedural.
 */

type ActorKind = "fox" | "coins" | "ship" | "robot" | "gamepad" | "gems"
const SEQUENCE: ActorKind[] = ["coins", "ship", "fox", "gamepad", "robot", "gems"]
const TARGET_PX = 110 // alto aproximado de cada actor en pantalla

/** Posiciones (en px del documento) de los huecos entre secciones. */
function useBoundaries() {
  const [boundaries, setBoundaries] = useState<number[]>([])
  useEffect(() => {
    const measure = () => {
      const sections = [...document.querySelectorAll<HTMLElement>("main > section")]
      const ys: number[] = []
      for (let i = 0; i < sections.length - 1; i++) {
        const a = sections[i].getBoundingClientRect()
        const b = sections[i + 1].getBoundingClientRect()
        ys.push((a.bottom + b.top) / 2 + window.scrollY)
      }
      setBoundaries((prev) => (prev.length === ys.length && prev.every((v, i) => Math.abs(v - ys[i]) < 1) ? prev : ys))
    }
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(document.body)
    return () => ro.disconnect()
  }, [])
  return boundaries
}

/** Mueve el actor según el scroll: devuelve progreso, dirección de marcha y velocidad. */
function Mover({
  boundary,
  direction,
  children,
  onMove,
  orient = true,
}: {
  boundary: number
  direction: 1 | -1
  children: ReactNode
  onMove?: (speed: number) => void
  /** Si es false, el objeto no gira para mirar hacia donde avanza. */
  orient?: boolean
}) {
  const group = useRef<Group>(null)
  const facing = useRef<Group>(null)
  const last = useRef<number | null>(null)
  const heading = useRef(direction)
  const { viewport, size } = useThree()

  useFrame((state, delta) => {
    const g = group.current
    if (!g) return
    const vh = size.height
    const screenY = boundary - window.scrollY // posición del hueco en pantalla (px)
    const p = 1 - screenY / vh // 0 = hueco abajo, 1 = hueco arriba
    g.visible = p > -0.15 && p < 1.15
    if (!g.visible) {
      last.current = null
      return
    }
    const { width, height } = viewport.getCurrentViewport(state.camera, [0, 0, 0])
    const x = MathUtils.lerp(-0.62, 0.62, MathUtils.clamp(p, 0, 1)) * direction * width
    const y = (0.5 - screenY / vh) * height

    const dx = last.current === null ? 0 : x - last.current
    last.current = x
    g.position.x = x
    g.position.y = y + Math.sin(state.clock.elapsedTime * 2) * 0.04

    const speed = Math.abs(dx) / Math.max(delta, 1e-3) / width // anchos de pantalla por segundo
    if (Math.abs(dx) > 1e-4) heading.current = dx > 0 ? 1 : -1
    if (facing.current && orient) {
      const target = heading.current * (Math.PI / 2)
      facing.current.rotation.y = MathUtils.damp(facing.current.rotation.y, target, 8, delta)
    }
    onMove?.(speed)
  })

  return (
    <group ref={group} visible={false}>
      <group ref={facing} rotation={[0, orient ? (direction * Math.PI) / 2 : 0, 0]}>
        {children}
      </group>
    </group>
  )
}

/*
 * Medidas del modelo en su pose de reposo (unidades del glTF). Se usan valores fijos porque medir
 * un modelo animado antes del primer render da cajas degeneradas y escalas gigantes.
 */
const MODEL_HEIGHTS: Record<string, { height: number; minY: number }> = {
  "/models/Fox.glb": { height: 79, minY: -0.12 },
  "/models/RobotExpressive.glb": { height: 4.8, minY: -0.02 },
}

/** Escala un modelo para que mida `TARGET_PX` de alto y lo centra en el hueco. */
function useNormalized(url: string) {
  const { viewport, size, camera } = useThree()
  return useMemo(() => {
    const { height: modelHeight, minY } = MODEL_HEIGHTS[url]
    const { height } = viewport.getCurrentViewport(camera, [0, 0, 0])
    const worldPerPx = height / Math.max(size.height, 1)
    const scale = (TARGET_PX * worldPerPx) / modelHeight
    return { scale, offsetY: -minY * scale - (TARGET_PX * worldPerPx) / 2 }
  }, [url, viewport, size, camera])
}

function AnimatedCharacter({
  url,
  clip,
  boundary,
  direction,
}: {
  url: string
  clip: string
  boundary: number
  direction: 1 | -1
}) {
  const { scene, animations } = useGLTF(url)
  const model = useMemo(() => cloneSkinned(scene), [scene])
  const ref = useRef<Group>(null)
  const { actions } = useAnimations(animations, ref)
  const action = useRef<AnimationAction | null>(null)
  const { scale, offsetY } = useNormalized(url)

  useEffect(() => {
    model.traverse((o) => {
      if ((o as Mesh).isMesh) o.frustumCulled = false
    })
    action.current = actions[clip] ?? null
    action.current?.play()
  }, [actions, clip, model])

  return (
    <Mover
      boundary={boundary}
      direction={direction}
      onMove={(speed) => {
        // Corre más rápido cuanto más rápido haces scroll; casi quieto si no te mueves
        if (action.current) action.current.timeScale = MathUtils.lerp(action.current.timeScale, MathUtils.clamp(0.25 + speed * 4, 0.25, 2.2), 0.15)
      }}
    >
      <group ref={ref} scale={scale} position-y={offsetY}>
        <primitive object={model} />
      </group>
    </Mover>
  )
}

/* ----------------------------- Objetos procedurales ----------------------------- */

function usePx() {
  const { viewport, size, camera } = useThree()
  return viewport.getCurrentViewport(camera, [0, 0, 0]).height / size.height
}

function Coins({ boundary, direction }: { boundary: number; direction: 1 | -1 }) {
  const px = usePx()
  const coins = useRef<Group>(null)
  useFrame((state) => {
    coins.current?.children.forEach((c, i) => {
      c.rotation.y = state.clock.elapsedTime * 4 + i * 0.6
      c.position.y = Math.sin(state.clock.elapsedTime * 3 + i * 0.9) * 18 * px
    })
  })
  return (
    <Mover boundary={boundary} direction={direction} orient={false}>
      <group ref={coins}>
        {[0, 1, 2, 3, 4].map((i) => (
          <mesh key={i} position={[-i * 70 * px * direction, 0, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[26 * px, 26 * px, 7 * px, 32]} />
            <meshStandardMaterial color="#fde047" metalness={0.55} roughness={0.2} emissive="#f59e0b" emissiveIntensity={0.55} />
          </mesh>
        ))}
      </group>
      <Sparkles count={20} scale={[320 * px, 80 * px, 40 * px]} size={3} speed={0.6} color="#fde68a" />
    </Mover>
  )
}

function Ship({ boundary, direction }: { boundary: number; direction: 1 | -1 }) {
  const px = usePx()
  const flame = useRef<Mesh>(null)
  const body = useRef<Group>(null)
  useFrame((state) => {
    if (flame.current) flame.current.scale.setScalar(0.8 + Math.random() * 0.4)
    if (body.current) body.current.rotation.z = Math.sin(state.clock.elapsedTime * 2) * 0.25
  })
  const s = 55 * px
  return (
    <Mover boundary={boundary} direction={direction}>
      {/* La nave apunta hacia +Z, que el Mover orienta en la dirección de marcha */}
      <group ref={body} scale={s}>
        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <coneGeometry args={[0.45, 1.8, 6]} />
          <meshStandardMaterial color="#e5e7eb" metalness={0.7} roughness={0.25} flatShading />
        </mesh>
        <mesh position={[0, 0.12, 0.2]}>
          <sphereGeometry args={[0.25, 16, 16, 0, Math.PI * 2, 0, Math.PI / 2]} />
          <meshStandardMaterial color="#38bdf8" emissive="#0ea5e9" emissiveIntensity={0.6} metalness={0.3} roughness={0.1} />
        </mesh>
        <mesh position={[0, -0.05, -0.35]}>
          <boxGeometry args={[2.2, 0.08, 0.6]} />
          <meshStandardMaterial color="#8b5cf6" metalness={0.6} roughness={0.3} flatShading />
        </mesh>
        <mesh position={[0, 0.35, -0.6]}>
          <boxGeometry args={[0.08, 0.6, 0.4]} />
          <meshStandardMaterial color="#8b5cf6" metalness={0.6} roughness={0.3} />
        </mesh>
        <mesh ref={flame} position={[0, 0, -1.1]} rotation={[-Math.PI / 2, 0, 0]}>
          <coneGeometry args={[0.22, 0.7, 12]} />
          <meshBasicMaterial color="#fb923c" transparent opacity={0.9} />
        </mesh>
      </group>
      <Sparkles count={25} scale={[200 * px, 40 * px, 40 * px]} size={4} speed={2} color="#fb923c" />
    </Mover>
  )
}

function Gamepad({ boundary, direction }: { boundary: number; direction: 1 | -1 }) {
  const px = usePx()
  const pad = useRef<Group>(null)
  useFrame((state) => {
    if (!pad.current) return
    pad.current.rotation.x = 1.15 + Math.sin(state.clock.elapsedTime * 1.5) * 0.15
    pad.current.rotation.z = Math.sin(state.clock.elapsedTime * 2.2) * 0.25
  })
  const button = (color: string, x: number, z: number) => (
    <mesh position={[x, 0.2, z]}>
      <cylinderGeometry args={[0.09, 0.09, 0.08, 16]} />
      <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.5} />
    </mesh>
  )
  return (
    <Mover boundary={boundary} direction={direction} orient={false}>
      <group>
        <group ref={pad} scale={48 * px}>
          <mesh>
            <boxGeometry args={[1.8, 0.3, 0.9]} />
            <meshStandardMaterial color="#1f2937" metalness={0.3} roughness={0.4} />
          </mesh>
          {[-0.85, 0.85].map((x) => (
            <mesh key={x} position={[x, 0, 0.35]}>
              <sphereGeometry args={[0.42, 24, 24]} />
              <meshStandardMaterial color="#1f2937" metalness={0.3} roughness={0.4} />
            </mesh>
          ))}
          {/* Cruceta */}
          <mesh position={[-0.55, 0.19, 0]}>
            <boxGeometry args={[0.36, 0.06, 0.1]} />
            <meshStandardMaterial color="#9ca3af" />
          </mesh>
          <mesh position={[-0.55, 0.19, 0]}>
            <boxGeometry args={[0.1, 0.06, 0.36]} />
            <meshStandardMaterial color="#9ca3af" />
          </mesh>
          {button("#facc15", 0.55, -0.15)}
          {button("#22c55e", 0.7, 0)}
          {button("#ef4444", 0.4, 0)}
          {button("#3b82f6", 0.55, 0.15)}
        </group>
      </group>
      <Sparkles count={15} scale={[150 * px, 100 * px, 40 * px]} size={3} speed={0.5} color="#a78bfa" />
    </Mover>
  )
}

function Gems({ boundary, direction }: { boundary: number; direction: 1 | -1 }) {
  const px = usePx()
  const gems = useRef<Group>(null)
  useFrame((state) => {
    gems.current?.children.forEach((g, i) => {
      g.rotation.y = state.clock.elapsedTime * 2 + i
      g.position.y = Math.sin(state.clock.elapsedTime * 2.5 + i * 1.3) * 20 * px
    })
  })
  const colors = ["#a78bfa", "#22d3ee", "#f472b6"]
  return (
    <Mover boundary={boundary} direction={direction} orient={false}>
      <group ref={gems}>
        {colors.map((c, i) => (
          <mesh key={c} position={[(i - 1) * 80 * px, 0, 0]} scale={[26 * px, 38 * px, 26 * px]}>
            <octahedronGeometry args={[1, 0]} />
            <meshStandardMaterial color={c} emissive={c} emissiveIntensity={0.35} metalness={0.4} roughness={0.05} flatShading />
          </mesh>
        ))}
      </group>
      <Sparkles count={25} scale={[260 * px, 100 * px, 40 * px]} size={3} speed={0.8} color="#e9d5ff" />
    </Mover>
  )
}

function Actor({ kind, boundary, direction }: { kind: ActorKind; boundary: number; direction: 1 | -1 }) {
  switch (kind) {
    case "fox":
      return <AnimatedCharacter url="/models/Fox.glb" clip="Run" boundary={boundary} direction={direction} />
    case "robot":
      return <AnimatedCharacter url="/models/RobotExpressive.glb" clip="Running" boundary={boundary} direction={direction} />
    case "coins":
      return <Coins boundary={boundary} direction={direction} />
    case "ship":
      return <Ship boundary={boundary} direction={direction} />
    case "gamepad":
      return <Gamepad boundary={boundary} direction={direction} />
    case "gems":
      return <Gems boundary={boundary} direction={direction} />
  }
}

// Precarga los personajes en cuanto se hidrata el componente
useGLTF.preload("/models/Fox.glb")
useGLTF.preload("/models/RobotExpressive.glb")

export default function ScrollActors() {
  const mounted = useMounted()
  const boundaries = useBoundaries()
  const [reduced, setReduced] = useState(false)

  useEffect(() => {
    setReduced(window.matchMedia("(prefers-reduced-motion: reduce)").matches)
  }, [])

  if (!mounted || reduced || boundaries.length < 2) return null

  return (
    <div className="pointer-events-none fixed inset-0 z-30" aria-hidden="true">
      <Canvas
        dpr={[1, 1.75]}
        camera={{ position: [0, 0, 10], fov: 40 }}
        gl={{ alpha: true, antialias: true }}
        style={{ pointerEvents: "none" }}
      >
        <ambientLight intensity={0.8} />
        <directionalLight position={[4, 6, 8]} intensity={2.2} />
        <StudioEnvironment />
        <Suspense fallback={null}>
          {/* El primer cruce (bajo el vórtice y la cinta de tecnologías) se omite para no tapar el hero */}
          {boundaries.slice(1).map((y, i) => (
            <Actor key={i} kind={SEQUENCE[i % SEQUENCE.length]} boundary={y} direction={i % 2 === 0 ? 1 : -1} />
          ))}
        </Suspense>
      </Canvas>
    </div>
  )
}
