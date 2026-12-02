import { Suspense, useEffect, useState } from "react"
import { Canvas } from "@react-three/fiber"
import { Bounds, Center, ContactShadows, OrbitControls, useGLTF } from "@react-three/drei"
import type { Material, Mesh, Object3D } from "three"
import type { GLTF } from "three-stdlib"
import { MousePointer2, Pause, Play } from "lucide-react"
import { LoaderOverlay, Placeholder, StudioEnvironment, useInView, useMounted } from "./shared"

/*
 * Modelos de Khronos glTF-Sample-Assets (licencias CC0 / CC-BY 4.0, ver créditos en la sección).
 * Texturas convertidas a WebP y geometría comprimida con meshopt.
 */
type Product = {
  id: string
  name: string
  category: string
  url: string
  variants?: { label: string; color: string }[]
  description: string
}

const PRODUCTS: Product[] = [
  {
    id: "shoe",
    name: "Zapatilla urbana",
    category: "Moda",
    url: "/models/MaterialsVariantsShoe.glb",
    description: "Cambia de colorway en tiempo real, como en una tienda online.",
    variants: [
      { label: "Midnight", color: "#1e293b" },
      { label: "Beach", color: "#fcd34d" },
      { label: "Street", color: "#ef4444" },
    ],
  },
  {
    id: "chair",
    name: "Silla de terciopelo",
    category: "Hogar",
    url: "/models/SheenChair.glb",
    description: "Tela con brillo realista; elige el tapizado antes de comprar.",
    variants: [
      { label: "Mango", color: "#f59e0b" },
      { label: "Peacock", color: "#0e7490" },
    ],
  },
  {
    id: "car",
    name: "Carro de juguete",
    category: "Juguetes",
    url: "/models/ToyCar.glb",
    description: "Vidrio, laca y tela con materiales físicos (PBR).",
  },
  {
    id: "lamp",
    name: "Lámpara iridiscente",
    category: "Decoración",
    url: "/models/IridescenceLamp.glb",
    description: "Cristal iridiscente que cambia de color según el ángulo.",
  },
]

type VariantMapping = { material: number; variants: number[] }

/** Aplica una variante KHR_materials_variants a todas las mallas del modelo. */
async function applyVariant(gltf: GLTF, variantIndex: number) {
  const jobs: Promise<void>[] = []
  gltf.scene.traverse((object: Object3D) => {
    const mesh = object as Mesh
    if (!mesh.isMesh) return
    mesh.userData.originalMaterial ??= mesh.material
    const mappings: VariantMapping[] | undefined = mesh.userData.gltfExtensions?.KHR_materials_variants?.mappings
    if (!mappings) return
    const mapping = mappings.find((m) => m.variants.includes(variantIndex))
    if (!mapping) {
      mesh.material = mesh.userData.originalMaterial
      return
    }
    jobs.push(
      gltf.parser.getDependency("material", mapping.material).then((material: Material) => {
        mesh.material = material
        gltf.parser.assignFinalMaterial(mesh)
      }),
    )
  })
  await Promise.all(jobs)
}

function Model({ product, variant }: { product: Product; variant: number }) {
  const gltf = useGLTF(product.url) as unknown as GLTF

  useEffect(() => {
    if (product.variants) applyVariant(gltf, variant)
  }, [gltf, product, variant])

  useEffect(() => {
    gltf.scene.traverse((o) => {
      if ((o as Mesh).isMesh) o.castShadow = true
    })
  }, [gltf])

  return <primitive object={gltf.scene} />
}

export default function ProductViewer() {
  const mounted = useMounted()
  const [ref, inView] = useInView<HTMLDivElement>()
  const [active, setActive] = useState(0)
  const [variant, setVariant] = useState(0)
  const [autoRotate, setAutoRotate] = useState(true)
  const product = PRODUCTS[active]

  // Precarga el resto de modelos cuando el visor ya está en pantalla
  useEffect(() => {
    if (inView) PRODUCTS.forEach((p) => useGLTF.preload(p.url))
  }, [inView])

  const select = (i: number) => {
    setActive(i)
    setVariant(0)
  }

  return (
    <div className="grid gap-5 lg:grid-cols-[1fr_17rem]">
      <div
        ref={ref}
        className="relative h-[24rem] overflow-hidden rounded-3xl border border-white/10 bg-[radial-gradient(ellipse_at_center,rgba(255,255,255,0.09),#050505_70%)] sm:h-[30rem]"
      >
        {mounted ? (
          <Canvas
            shadows
            dpr={[1, 2]}
            frameloop={inView ? "always" : "never"}
            camera={{ position: [0, 0.6, 3.2], fov: 40 }}
            className="cursor-grab active:cursor-grabbing"
          >
            <ambientLight intensity={0.4} />
            <spotLight position={[4, 6, 4]} angle={0.4} penumbra={1} intensity={60} castShadow />
            <StudioEnvironment />
            <Suspense fallback={null}>
              <Bounds key={product.id} fit clip observe margin={1.25}>
                <Center>
                  <Model product={product} variant={variant} />
                </Center>
              </Bounds>
              <ContactShadows position={[0, -0.55, 0]} opacity={0.6} scale={6} blur={2.4} far={2} />
            </Suspense>
            <OrbitControls
              makeDefault
              autoRotate={autoRotate}
              autoRotateSpeed={1.2}
              enablePan={false}
              enableDamping
              minPolarAngle={0.2}
              maxPolarAngle={Math.PI / 1.8}
            />
          </Canvas>
        ) : (
          <Placeholder className="size-full" />
        )}
        <LoaderOverlay />

        <div className="pointer-events-none absolute left-4 top-4 flex items-center gap-1.5 rounded-full bg-black/40 px-3 py-1 text-xs font-medium text-white/80 backdrop-blur">
          <MousePointer2 className="size-3.5" aria-hidden="true" /> Arrastra para girar · rueda o pellizca para hacer zoom
        </div>
        <button
          type="button"
          onClick={() => setAutoRotate((v) => !v)}
          className="absolute bottom-4 right-4 flex min-h-9 items-center gap-1.5 rounded-full bg-black/60 px-3.5 py-2 text-xs font-semibold text-white backdrop-blur transition hover:bg-black/70"
        >
          {autoRotate ? <Pause className="size-3.5" aria-hidden="true" /> : <Play className="size-3.5" aria-hidden="true" />}
          {autoRotate ? "Pausar giro" : "Girar solo"}
        </button>
      </div>

      <aside className="flex flex-col gap-3">
        <ul className="grid grid-cols-2 gap-2 lg:grid-cols-1">
          {PRODUCTS.map((p, i) => (
            <li key={p.id}>
              <button
                type="button"
                onClick={() => select(i)}
                aria-pressed={i === active}
                className={`w-full rounded-2xl border p-3 text-left transition ${
                  i === active
                    ? "border-white/60 bg-white/[0.06]"
                    : "border-white/10 bg-neutral-950 hover:border-white/30"
                }`}
              >
                <span className="block text-[11px] uppercase tracking-wider text-neutral-500">{p.category}</span>
                <span className="block font-semibold text-white">{p.name}</span>
              </button>
            </li>
          ))}
        </ul>

        <div className="rounded-2xl border border-white/10 bg-neutral-950 p-4">
          <p className="text-sm text-neutral-400">{product.description}</p>
          {product.variants && (
            <div className="mt-3">
              <p className="mb-2 eyebrow !text-[11px]">Acabado</p>
              <div className="flex flex-wrap gap-2">
                {product.variants.map((v, i) => (
                  <button
                    key={v.label}
                    type="button"
                    onClick={() => setVariant(i)}
                    aria-pressed={i === variant}
                    className={`flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-medium transition ${
                      i === variant
                        ? "border-white text-white"
                        : "border-white/15 text-neutral-400 hover:border-white/40"
                    }`}
                  >
                    <span className="size-3 rounded-full ring-1 ring-black/20" style={{ background: v.color }} />
                    {v.label}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </aside>
    </div>
  )
}
