import { useEffect, useMemo, useRef, useState } from "react"
import { Canvas, useFrame } from "@react-three/fiber"
import { AdditiveBlending, BufferAttribute, BufferGeometry, ShaderMaterial, type Group } from "three"
import { useInView, useMounted } from "./shared"

/*
 * Vórtice de partículas: líneas finas que giran formando un embudo que se abre en un disco.
 * Todo el movimiento ocurre en el shader (GPU): cada segmento conoce su altura, ángulo y velocidad
 * y calcula su posición a partir del tiempo, así no se recalcula nada en JavaScript por fotograma.
 */

const FUNNEL = 7000 // trazos del embudo
const DISK = 6000 // trazos del disco inferior
const SEGMENTS = 5 // tramos por trazo: permite dibujar arcos curvos en vez de guiones rectos

const vertexShader = /* glsl */ `
  attribute float aT;      // 0..1 posición inicial a lo largo de la forma
  attribute float aAngle;  // ángulo inicial
  attribute float aSpeed;  // velocidad angular
  attribute float aFlow;   // velocidad de avance (sube por el embudo / entra al disco)
  attribute float aLen;    // largo del trazo
  attribute float aTail;   // 0 = cabeza ... 1 = cola
  attribute float aKind;   // 0 = embudo, 1 = disco
  uniform float uTime;
  varying float vAlpha;

  const float TWIST = 0.9; // giro helicoidal: las líneas suben en diagonal

  vec3 funnel(float t, float a) {
    float y = mix(-1.45, 3.6, t);
    // Columna estrecha abajo (baja hasta el disco) y boca ancha arriba
    float r = y > 0.0 ? 0.38 + 0.27 * y * y : 0.38 + 0.03 * y * y;
    a += y * TWIST;
    return vec3(cos(a) * r, y, sin(a) * r);
  }

  vec3 disk(float t, float a) {
    float r = mix(0.42, 8.0, t * t);
    float y = -0.5 - 1.0 / (1.0 + r * r * 0.3);   // se curva hacia la cintura como un pozo
    a -= r * 0.35;                                 // brazos en espiral
    return vec3(cos(a) * r, y, sin(a) * r);
  }

  void main() {
    bool isDisk = aKind > 0.5;
    // Avance continuo: en el embudo sube, en el disco cae hacia el centro
    float t = isDisk ? fract(aT - uTime * aFlow) : fract(aT + uTime * aFlow);
    // La cola va detrás: menos ángulo y (en el embudo) un poco más abajo
    float a = aAngle + uTime * aSpeed - aTail * aLen;
    float tt = isDisk ? t + aTail * aLen * 0.02 : t - aTail * aLen * 0.035;
    vec3 p = isDisk ? disk(clamp(tt, 0.0, 1.0), a) : funnel(clamp(tt, 0.0, 1.0), a);

    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;

    // Bordes del embudo más brillantes (donde la superficie se ve de canto)
    vec3 radial = normalize(vec3(p.x, 0.0, p.z));
    vec3 toCam = normalize(cameraPosition - (modelMatrix * vec4(p, 1.0)).xyz);
    float rim = 1.0 - abs(dot(radial, normalize(vec3(toCam.x, 0.0, toCam.z))));
    rim = pow(rim, 2.0);

    float shape = isDisk
      ? smoothstep(1.0, 0.05, t) * (0.55 + 0.45 * smoothstep(0.35, 0.0, t))   // más luz cerca del centro
      : mix(0.3, 1.0, smoothstep(0.6, 0.18, t)) * mix(0.55, 1.0, rim);        // cintura y bordes
    float lifetime = smoothstep(0.0, 0.06, t) * smoothstep(1.0, 0.9, t);     // aparece y se va sin saltos
    float depth = smoothstep(-7.0, 2.5, mv.z + 7.0);
    vAlpha = shape * lifetime * mix(0.35, 1.0, depth) * (1.0 - aTail * 0.85);
  }
`

const fragmentShader = /* glsl */ `
  varying float vAlpha;
  uniform float uOpacity;
  void main() {
    gl_FragColor = vec4(vec3(0.93), vAlpha * uOpacity);
  }
`

function buildGeometry() {
  const total = FUNNEL + DISK
  const vertsPerStrand = SEGMENTS * 2 // cada tramo es un par de vértices (LineSegments)
  const n = total * vertsPerStrand
  const geo = new BufferGeometry()
  const pos = new Float32Array(n * 3)
  const t = new Float32Array(n)
  const angle = new Float32Array(n)
  const speed = new Float32Array(n)
  const flow = new Float32Array(n)
  const len = new Float32Array(n)
  const tail = new Float32Array(n)
  const kind = new Float32Array(n)
  let k = 0
  for (let i = 0; i < total; i++) {
    const isDisk = i >= FUNNEL
    const ti = Math.random()
    const ai = Math.random() * Math.PI * 2
    const si = isDisk ? 0.18 + Math.random() * 0.3 : 0.35 + Math.random() * 0.55
    const fi = isDisk ? 0.012 + Math.random() * 0.02 : 0.02 + Math.random() * 0.035
    const li = isDisk ? 0.35 + Math.random() * 0.9 : 0.5 + Math.random() * 1.1
    for (let s = 0; s < SEGMENTS; s++) {
      for (const end of [s / SEGMENTS, (s + 1) / SEGMENTS]) {
        t[k] = ti
        angle[k] = ai
        speed[k] = si
        flow[k] = fi
        len[k] = li
        tail[k] = end
        kind[k] = isDisk ? 1 : 0
        k++
      }
    }
  }
  geo.setAttribute("position", new BufferAttribute(pos, 3))
  geo.setAttribute("aT", new BufferAttribute(t, 1))
  geo.setAttribute("aAngle", new BufferAttribute(angle, 1))
  geo.setAttribute("aSpeed", new BufferAttribute(speed, 1))
  geo.setAttribute("aFlow", new BufferAttribute(flow, 1))
  geo.setAttribute("aLen", new BufferAttribute(len, 1))
  geo.setAttribute("aTail", new BufferAttribute(tail, 1))
  geo.setAttribute("aKind", new BufferAttribute(kind, 1))
  return geo
}

function VortexLines({ animate }: { animate: boolean }) {
  const group = useRef<Group>(null)
  const geometry = useMemo(buildGeometry, [])
  const material = useMemo(
    () =>
      new ShaderMaterial({
        vertexShader,
        fragmentShader,
        uniforms: { uTime: { value: 12 }, uOpacity: { value: 0 } },
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
      }),
    [],
  )

  useFrame((state, delta) => {
    const u = material.uniforms
    u.uOpacity.value = Math.min(0.6, u.uOpacity.value + delta * 0.5) // aparición suave
    if (animate) u.uTime.value += delta
    if (group.current) {
      // Paralaje leve con el cursor
      group.current.rotation.x += (0.12 - state.pointer.y * 0.06 - group.current.rotation.x) * 0.04
      group.current.rotation.z += (state.pointer.x * 0.05 - group.current.rotation.z) * 0.04
    }
  })

  return (
    <group ref={group} position={[0, -0.6, 0]}>
      <lineSegments geometry={geometry} material={material} frustumCulled={false} />
    </group>
  )
}

export default function Vortex() {
  const mounted = useMounted()
  const [ref, inView] = useInView<HTMLDivElement>()
  const [reduced, setReduced] = useState(false)
  useEffect(() => setReduced(window.matchMedia("(prefers-reduced-motion: reduce)").matches), [])

  return (
    <div ref={ref} className="pointer-events-none absolute inset-0" aria-hidden="true">
      {mounted && (
        <Canvas
          dpr={[1, 1.5]}
          frameloop={inView ? "always" : "never"}
          camera={{ position: [0, 0.9, 7.2], fov: 50 }}
          eventSource={document.body}
          eventPrefix="client"
          gl={{ alpha: true, antialias: true }}
          style={{ pointerEvents: "none" }}
        >
          <VortexLines animate={!reduced} />
        </Canvas>
      )}
    </div>
  )
}
