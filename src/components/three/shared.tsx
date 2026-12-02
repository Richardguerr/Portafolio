import { useEffect, useRef, useState, type RefObject } from "react"
import { Environment, Lightformer, useProgress } from "@react-three/drei"

/** true solo en el navegador, tras montar (evita renderizar WebGL en SSR). */
export function useMounted() {
  const [mounted, setMounted] = useState(false)
  useEffect(() => setMounted(true), [])
  return mounted
}

/** Indica si el elemento está en pantalla, para pausar el render cuando no se ve. */
export function useInView<T extends HTMLElement>(): [RefObject<T | null>, boolean] {
  const ref = useRef<T>(null)
  const [inView, setInView] = useState(false)
  useEffect(() => {
    if (!ref.current) return
    const io = new IntersectionObserver(([entry]) => setInView(entry.isIntersecting), { rootMargin: "100px" })
    io.observe(ref.current)
    return () => io.disconnect()
  }, [])
  return [ref, inView]
}

/** Iluminación de estudio generada localmente (sin descargar HDRIs externos). */
export function StudioEnvironment() {
  return (
    <Environment resolution={256} frames={1}>
      <group rotation={[-Math.PI / 3, 0, 1]}>
        <Lightformer form="circle" intensity={4} rotation-x={Math.PI / 2} position={[0, 5, -9]} scale={2} />
        <Lightformer form="circle" intensity={2} rotation-y={Math.PI / 2} position={[-5, 1, -1]} scale={2} />
        <Lightformer form="circle" intensity={2} rotation-y={Math.PI / 2} position={[-5, -1, -1]} scale={2} />
        <Lightformer form="circle" intensity={2} rotation-y={-Math.PI / 2} position={[10, 1, 0]} scale={8} />
        <Lightformer form="ring" color="#a78bfa" intensity={8} onUpdate={(self) => self.lookAt(0, 0, 0)} position={[10, 10, 0]} scale={10} />
        <Lightformer form="ring" color="#facc15" intensity={4} onUpdate={(self) => self.lookAt(0, 0, 0)} position={[-10, 4, 6]} scale={6} />
      </group>
    </Environment>
  )
}

/** Barra de carga en el DOM (fuera del Canvas), visible mientras se descargan modelos. */
export function LoaderOverlay() {
  const { progress, active } = useProgress()
  if (!active) return null
  return (
    <div className="pointer-events-none absolute inset-0 grid place-items-center">
      <div className="flex flex-col items-center gap-2 text-xs font-medium text-white/80">
        <div className="h-1.5 w-32 overflow-hidden rounded-full bg-white/10">
          <div className="h-full bg-gradient-to-r from-yellow-300 to-violet-500 transition-[width]" style={{ width: `${progress}%` }} />
        </div>
        Cargando modelo… {Math.round(progress)}%
      </div>
    </div>
  )
}

export function Placeholder({ className = "" }: { className?: string }) {
  return <div className={`animate-pulse rounded-3xl bg-white/[0.03] ${className}`} />
}
