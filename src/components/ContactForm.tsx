import { useState, type SyntheticEvent } from "react"
import { Check, Send } from "lucide-react"

/*
 * Envío del formulario con Web3Forms (https://web3forms.com): el sitio es estático y no tiene servidor
 * propio para enviar correos, así que Web3Forms recibe el mensaje y lo reenvía a tu email.
 * La access key es pública por diseño (solo permite enviarte mensajes a ti), por eso puede ir aquí.
 * Se puede sobrescribir con la variable de entorno PUBLIC_WEB3FORMS_KEY.
 * Si el servicio falla, se ofrece abrir el cliente de correo con el mensaje ya escrito.
 */
const CONTACT_EMAIL = "oscarguerr0205@gmail.com"
const WEB3FORMS_KEY: string =
  (import.meta.env.PUBLIC_WEB3FORMS_KEY as string | undefined) || "5acf3920-aad8-4ac0-988a-d16f0530bd24"
const TIMEOUT_MS = 15000

const PROJECT_TYPES = ["Sitio web", "Aplicación web", "Experiencia 3D", "Videojuego", "IoT / Backend", "Otro"]

type Status = "idle" | "sending" | "sent" | "error"
type Payload = { nombre: string; email: string; mensaje: string; tipo: string }

async function send(payload: Payload) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS)
  const subject = `Nuevo mensaje del portafolio — ${payload.nombre}`
  try {
    const res = await fetch("https://api.web3forms.com/submit", {
      method: "POST",
      signal: controller.signal,
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({
        access_key: WEB3FORMS_KEY,
        subject,
        from_name: "Portafolio — Ricardo Guerrero",
        name: payload.nombre,
        email: payload.email,
        replyto: payload.email,
        tipo_de_proyecto: payload.tipo,
        message: payload.mensaje,
      }),
    })
    const json = await res.json().catch(() => ({}))
    // Web3Forms responde { success: true } cuando el envío fue correcto
    if (!res.ok || String(json.success) !== "true") throw new Error(json.message ?? "Error al enviar")
  } finally {
    clearTimeout(timer)
  }
}

function mailtoLink(p: Payload) {
  const body = `Hola Ricardo,\n\n${p.mensaje}\n\n— ${p.nombre} (${p.email})\nTipo de proyecto: ${p.tipo}`
  return `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent(`Proyecto: ${p.tipo} — ${p.nombre}`)}&body=${encodeURIComponent(body)}`
}

export default function ContactForm() {
  const [status, setStatus] = useState<Status>("idle")
  const [type, setType] = useState(PROJECT_TYPES[0])
  const [lastPayload, setLastPayload] = useState<Payload | null>(null)

  const onSubmit = async (e: SyntheticEvent<HTMLFormElement>) => {
    e.preventDefault()
    const form = e.currentTarget
    const data = new FormData(form)
    if (data.get("_honey")) return // bot

    const payload: Payload = {
      nombre: String(data.get("nombre") ?? "").trim(),
      email: String(data.get("email") ?? "").trim(),
      mensaje: String(data.get("mensaje") ?? "").trim(),
      tipo: type,
    }
    setLastPayload(payload)
    setStatus("sending")
    try {
      await send(payload)
      setStatus("sent")
      form.reset()
    } catch {
      setStatus("error")
    }
  }

  const input =
    "w-full rounded-xl border border-white/10 bg-black px-4 py-3 text-white placeholder:text-neutral-600 outline-none transition focus:border-white/50 focus:ring-4 focus:ring-white/10"

  if (status === "sent") {
    return (
      <div className="flex flex-col items-center justify-center rounded-3xl border border-green-500/30 bg-green-500/10 p-10 text-center">
        <div className="mb-4 grid size-16 place-items-center rounded-full bg-green-500 text-white">
          <Check className="size-8" strokeWidth={2.5} aria-hidden="true" />
        </div>
        <h3 className="mb-2 text-2xl font-bold text-white">¡Mensaje enviado!</h3>
        <p className="mb-6 text-neutral-400">Gracias por escribir. Te responderé lo antes posible.</p>
        <button
          type="button"
          onClick={() => setStatus("idle")}
          className="rounded-xl border border-white/15 px-5 py-2.5 font-medium text-white transition hover:bg-white/10"
        >
          Enviar otro mensaje
        </button>
      </div>
    )
  }

  return (
    <form
      onSubmit={onSubmit}
      className="space-y-5 rounded-3xl border border-white/10 bg-neutral-950 p-6 sm:p-8"
    >
      <input type="text" name="_honey" className="hidden" tabIndex={-1} autoComplete="off" />

      <div className="grid gap-5 sm:grid-cols-2">
        <label className="block">
          <span className="mb-1.5 block text-sm font-medium text-neutral-300">Nombre</span>
          <input name="nombre" required minLength={2} placeholder="Tu nombre" className={input} />
        </label>
        <label className="block">
          <span className="mb-1.5 block text-sm font-medium text-neutral-300">Email</span>
          <input name="email" type="email" required placeholder="tu@correo.com" className={input} />
        </label>
      </div>

      <fieldset>
        <legend className="mb-2 text-sm font-medium text-neutral-300">¿Qué necesitas?</legend>
        <div className="flex flex-wrap gap-2">
          {PROJECT_TYPES.map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setType(t)}
              aria-pressed={type === t}
              className={`rounded-full px-4 py-2 text-sm font-medium transition ${
                type === t
                  ? "bg-white text-black"
                  : "border border-white/10 text-neutral-300 hover:border-white/30"
              }`}
            >
              {t}
            </button>
          ))}
        </div>
      </fieldset>

      <label className="block">
        <span className="mb-1.5 block text-sm font-medium text-neutral-300">Mensaje</span>
        <textarea
          name="mensaje"
          required
          minLength={10}
          rows={5}
          placeholder="Cuéntame sobre tu proyecto, plazos y presupuesto aproximado…"
          className={`${input} resize-y`}
        />
      </label>

      {status === "error" && (
        <p role="alert" className="rounded-xl bg-red-500/10 px-4 py-3 text-sm text-red-300">
          No se pudo enviar el mensaje desde la web.{" "}
          <a className="font-semibold underline" href={lastPayload ? mailtoLink(lastPayload) : `mailto:${CONTACT_EMAIL}`}>
            Envíalo desde tu correo
          </a>{" "}
          (tu mensaje ya va escrito) o inténtalo de nuevo.
        </p>
      )}

      <button
        type="submit"
        disabled={status === "sending"}
        className="group relative w-full overflow-hidden rounded-full bg-white px-6 py-3.5 font-medium text-black transition hover:bg-neutral-200 disabled:opacity-70"
      >
        <span className="absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/60 to-transparent transition-transform duration-700 group-hover:translate-x-full" />
        <span className="relative inline-flex items-center justify-center gap-2">
          {status === "sending" ? (
            <span className="size-4 animate-spin rounded-full border-2 border-black/30 border-t-black" aria-hidden="true" />
          ) : (
            <Send className="size-4" aria-hidden="true" />
          )}
          {status === "sending" ? "Enviando…" : "Enviar mensaje"}
        </span>
      </button>
    </form>
  )
}
