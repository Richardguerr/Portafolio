import { Suspense, useEffect, useRef, useState } from "react"
import { Canvas } from "@react-three/fiber"
import { ContactShadows, OrbitControls, useAnimations, useGLTF } from "@react-three/drei"
import { LoopOnce, type Group, type Mesh } from "three"
import { LoaderOverlay, Placeholder, StudioEnvironment, useInView, useMounted } from "./shared"

// RobotExpressive por Tomás Laulhé (Quaternius), CC0 — repositorio de ejemplos de three.js
const URL = "/models/RobotExpressive.glb"

const ACTIONS = [
  { id: "Idle", label: "😐 Reposo", loop: true },
  { id: "Dance", label: "🕺 Bailar", loop: true },
  { id: "Wave", label: "👋 Saludar", loop: false },
  { id: "Running", label: "🏃 Correr", loop: true },
  { id: "Jump", label: "🦘 Saltar", loop: false },
  { id: "Punch", label: "🥊 Golpe", loop: false },
  { id: "ThumbsUp", label: "👍 Genial", loop: false },
  { id: "Yes", label: "✅ Sí", loop: false },
  { id: "No", label: "❌ No", loop: false },
]

const EXPRESSIONS = [
  { id: "Angry", label: "Enojo" },
  { id: "Surprised", label: "Sorpresa" },
  { id: "Sad", label: "Tristeza" },
]

function Robot({ action, onDone, expressions }: { action: string; onDone: () => void; expressions: Record<string, number> }) {
  const group = useRef<Group>(null)
  const { scene, animations } = useGLTF(URL)
  const { actions, mixer } = useAnimations(animations, group)

  useEffect(() => {
    scene.traverse((o) => {
      if ((o as Mesh).isMesh) o.castShadow = true
    })
  }, [scene])

  useEffect(() => {
    const config = ACTIONS.find((a) => a.id === action)
    const current = actions[action]
    if (!current || !config) return
    current.reset().fadeIn(0.3).play()
    if (!config.loop) {
      current.setLoop(LoopOnce, 1)
      current.clampWhenFinished = true
      const finished = () => onDone()
      mixer.addEventListener("finished", finished)
      return () => {
        mixer.removeEventListener("finished", finished)
        current.fadeOut(0.3)
      }
    }
    return () => {
      current.fadeOut(0.3)
    }
  }, [action, actions, mixer, onDone])

  // Expresiones faciales (morph targets de la cabeza)
  useEffect(() => {
    scene.traverse((o) => {
      const mesh = o as Mesh
      if (!mesh.morphTargetDictionary || !mesh.morphTargetInfluences) return
      for (const [name, value] of Object.entries(expressions)) {
        const idx = mesh.morphTargetDictionary[name]
        if (idx !== undefined) mesh.morphTargetInfluences[idx] = value
      }
    })
  }, [expressions, scene])

  return (
    <group ref={group} position={[0, -1.4, 0]} scale={0.55}>
      <primitive object={scene} />
    </group>
  )
}

export default function RobotPlayground() {
  const mounted = useMounted()
  const [ref, inView] = useInView<HTMLDivElement>()
  const [action, setAction] = useState("Wave")
  const [expressions, setExpressions] = useState<Record<string, number>>({ Angry: 0, Surprised: 0, Sad: 0 })
  const backToIdle = useRef(() => setAction("Idle")).current

  return (
    <div className="grid gap-5 lg:grid-cols-[1fr_16rem]">
      <div
        ref={ref}
        className="relative h-[24rem] overflow-hidden rounded-3xl border border-violet-500/20 bg-[radial-gradient(ellipse_at_bottom,rgba(250,204,21,0.15),rgba(5,6,15,0.95)_70%)] sm:h-[28rem]"
      >
        {mounted ? (
          <Canvas
            shadows
            dpr={[1, 2]}
            frameloop={inView ? "always" : "never"}
            camera={{ position: [0, 0.6, 6.2], fov: 40 }}
            className="cursor-grab active:cursor-grabbing"
          >
            <ambientLight intensity={0.5} />
            <directionalLight position={[3, 5, 4]} intensity={2.5} castShadow />
            <StudioEnvironment />
            <Suspense fallback={null}>
              <Robot action={action} onDone={backToIdle} expressions={expressions} />
              <ContactShadows position={[0, -1.4, 0]} opacity={0.7} scale={8} blur={2} far={3} />
            </Suspense>
            <OrbitControls enablePan={false} enableDamping minDistance={3} maxDistance={8} maxPolarAngle={Math.PI / 1.9} target={[0, 0.2, 0]} />
          </Canvas>
        ) : (
          <Placeholder className="size-full" />
        )}
        <LoaderOverlay />
        <div className="pointer-events-none absolute left-4 top-4 rounded-full bg-black/40 px-3 py-1 text-xs font-medium text-white/80 backdrop-blur">
          🎮 Personaje animado · arrastra para rodearlo
        </div>
      </div>

      <aside className="space-y-4 rounded-3xl border border-gray-200 bg-white/70 p-5 backdrop-blur dark:border-white/10 dark:bg-white/[0.04]">
        <div>
          <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-gray-500 dark:text-gray-400">Animaciones</p>
          <div className="grid grid-cols-3 gap-1.5 lg:grid-cols-2">
            {ACTIONS.map((a) => (
              <button
                key={a.id}
                type="button"
                onClick={() => setAction(a.id)}
                className={`rounded-xl px-2 py-2 text-xs font-semibold transition ${
                  action === a.id
                    ? "bg-violet-500 text-white shadow-[0_0_20px_rgba(139,92,246,0.5)]"
                    : "bg-gray-900/5 text-gray-700 hover:bg-gray-900/10 dark:bg-white/5 dark:text-gray-200 dark:hover:bg-white/10"
                }`}
              >
                {a.label}
              </button>
            ))}
          </div>
        </div>
        <div>
          <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-gray-500 dark:text-gray-400">Expresión facial</p>
          <div className="space-y-2">
            {EXPRESSIONS.map((e) => (
              <label key={e.id} className="flex items-center gap-3 text-xs text-gray-700 dark:text-gray-300">
                <span className="w-16">{e.label}</span>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.01}
                  value={expressions[e.id]}
                  onChange={(ev) => setExpressions((s) => ({ ...s, [e.id]: Number(ev.target.value) }))}
                  className="w-full accent-violet-500"
                />
              </label>
            ))}
          </div>
        </div>
        <p className="text-xs text-gray-500 dark:text-gray-400">
          Así se integra un personaje de juego (rig, animaciones y blend shapes) directamente en la web con WebGL.
        </p>
      </aside>
    </div>
  )
}
