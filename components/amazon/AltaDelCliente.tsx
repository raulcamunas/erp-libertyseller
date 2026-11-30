'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { ArrowRight, Check, ExternalLink, Loader2, Lock, Megaphone, RotateCcw, ShieldCheck, Store } from 'lucide-react'
import type { EstadoDelAlta } from '@/lib/amazon/altas-servidor'

/**
 * EL ALTA DEL CLIENTE (/alta/<token>, migración 368). Pública y para el CLIENTE: él mismo nos da acceso a su tienda y a su publicidad, paso a paso.
 *
 *   · Cada paso abre Amazon en OTRA pestaña con un enlace de verdad (<a target="_blank">, preparado antes de pulsar: con window.open después de un fetch el
 *     navegador lo bloquearía). Esta página se queda aquí preguntando cada pocos segundos —y al volver a ella— y en cuanto ve el acceso, pasa sola al siguiente.
 *   · Lo que dice si un paso está hecho es lo que hay de verdad en el ERP (lib/amazon/altas-servidor.ts), no un clic: si ya estaba conectado, sale hecho.
 *   · Colores de la casa: negro, naranja y crema. Nada de verdes.
 */

type Paso = 'inicio' | 'tienda' | 'publicidad' | 'listo'

const NARANJA = '#F26212'

function pasoInicial(e: EstadoDelAlta): Paso {
  if (e.completado) return 'listo'
  if (e.tienda.conectada) return 'publicidad'
  return 'inicio'
}

export function AltaDelCliente({ token, inicial }: { token: string; inicial: EstadoDelAlta }) {
  const [estado, setEstado] = useState<EstadoDelAlta>(inicial)
  const [paso, setPaso] = useState<Paso>(() => pasoInicial(inicial))
  const [caducado, setCaducado] = useState<string | null>(null)
  const estadoRef = useRef(estado)
  estadoRef.current = estado

  const leer = useCallback(async () => {
    try {
      const r = await fetch(`/api/alta/${token}`, { cache: 'no-store' })
      const j = (await r.json().catch(() => ({}))) as EstadoDelAlta & { error?: string }
      if (r.status === 404) {
        setCaducado(j.error ?? 'Este enlace ha caducado.')
        return
      }
      if (r.ok) setEstado(j)
    } catch {
      // sin red un momento: lo vuelve a intentar en la siguiente vuelta
    }
  }, [token])

  // Mientras se espera a Amazon: preguntar cada pocos segundos y, sobre todo, al volver a esta pestaña
  useEffect(() => {
    if (paso !== 'tienda' && paso !== 'publicidad') return
    const t = window.setInterval(leer, 3500)
    const alVolver = () => {
      if (document.visibilityState === 'visible') void leer()
    }
    window.addEventListener('focus', alVolver)
    document.addEventListener('visibilitychange', alVolver)
    return () => {
      window.clearInterval(t)
      window.removeEventListener('focus', alVolver)
      document.removeEventListener('visibilitychange', alVolver)
    }
  }, [paso, leer])

  // Pasar solo al siguiente en cuanto se ve el acceso (con un respiro para que se lea el «hecho»)
  useEffect(() => {
    if (paso === 'tienda' && estado.tienda.conectada) {
      const t = window.setTimeout(() => setPaso(estadoRef.current.publicidad.conectada ? 'listo' : 'publicidad'), 2200)
      return () => window.clearTimeout(t)
    }
    if (paso === 'publicidad' && estado.publicidad.conectada) {
      const t = window.setTimeout(() => setPaso('listo'), 2200)
      return () => window.clearTimeout(t)
    }
  }, [paso, estado.tienda.conectada, estado.publicidad.conectada])

  async function omitir(valor: boolean) {
    const r = await fetch(`/api/alta/${token}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ accion: 'omitir', omitir: valor }) })
    if (r.ok) setEstado((await r.json()) as EstadoDelAlta)
    setPaso(valor ? 'listo' : 'publicidad')
  }

  if (caducado) return <Marco><Mensaje titulo="Este enlace ya no está activo" texto={caducado} /></Marco>

  return (
    <Marco>
      <Pasos paso={paso} estado={estado} />
      <div className="relative mt-6 min-h-[360px]">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div key={paso} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} transition={{ duration: 0.25 }}>
            {paso === 'inicio' && <Inicio estado={estado} onEmpezar={() => setPaso(estado.tienda.conectada ? 'publicidad' : 'tienda')} />}
            {paso === 'tienda' && (
              <PasoDeAmazon
                token={token}
                accion="tienda"
                numero={1}
                icono={Store}
                titulo="Danos acceso a tu tienda"
                texto="Así vemos tu catálogo, tus pedidos y tu stock, y podemos mantener al día precios e inventario sin pedirte ficheros."
                instrucciones={[
                  'Pulsa el botón: se abre Seller Central en una pestaña nueva.',
                  'Entra con el usuario principal de tu cuenta de vendedor.',
                  'Marca la casilla de autorización y pulsa «Confirmar».',
                ]}
                boton="Abrir Seller Central"
                hecho={estado.tienda.conectada}
                textoHecho={[estado.tienda.nombre, estado.tienda.paises.join(', ')].filter(Boolean).join(' · ') || 'Tienda conectada'}
                cubre={`Una sola autorización cubre ${estado.regionNombre}: ${estado.paisesDeLaRegion.slice(0, 7).join(', ')}${estado.paisesDeLaRegion.length > 7 ? ' y más.' : '.'}`}
              />
            )}
            {paso === 'publicidad' && (
              <PasoDeAmazon
                token={token}
                accion="publicidad"
                numero={2}
                icono={Megaphone}
                titulo="Danos acceso a tu publicidad"
                texto="Para ver y optimizar tus campañas de Amazon Ads (productos, marcas y display patrocinados)."
                instrucciones={[
                  'Pulsa el botón: se abre Amazon en una pestaña nueva.',
                  'Inicia sesión con el usuario que gestiona tu publicidad (suele ser el mismo de Seller Central).',
                  'Pulsa «Permitir».',
                ]}
                boton="Abrir Amazon Ads"
                hecho={estado.publicidad.conectada}
                textoHecho={`${estado.publicidad.cuentas} ${estado.publicidad.cuentas === 1 ? 'cuenta' : 'cuentas'} de publicidad${estado.publicidad.paises.length ? ` · ${estado.publicidad.paises.join(', ')}` : ''}`}
                pie={
                  <button type="button" onClick={() => omitir(true)} className="text-[13px] text-[#5E5852] underline decoration-[#B8AE9F] underline-offset-4 hover:text-[#141414]">
                    No hago publicidad en Amazon
                  </button>
                }
              />
            )}
            {paso === 'listo' && <Listo estado={estado} onPublicidad={() => omitir(false)} />}
          </motion.div>
        </AnimatePresence>
      </div>
    </Marco>
  )
}

/* ------------------------------------------------------------------ */
/* Piezas                                                              */
/* ------------------------------------------------------------------ */

function Marco({ children }: { children: React.ReactNode }) {
  return (
    <main className="min-h-screen bg-[#F7F5F2] text-[#141414]">
      <header className="bg-[#0E0E0E]">
        <div className="mx-auto flex h-14 max-w-[600px] items-center justify-between px-4">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logos/logo.png" alt="Liberty Seller" className="h-[22px] w-auto" />
          <span className="text-[12px] font-medium uppercase tracking-[0.14em] text-[#EDE6DC]/70">Alta de cuenta</span>
        </div>
        <div className="h-[3px] bg-[#F26212]" />
      </header>
      <div className="mx-auto max-w-[600px] px-4 pb-14 pt-8">
        <section className="rounded-2xl border border-[#E5E1DB] bg-white p-5 shadow-[0_1px_2px_rgba(20,20,20,0.04),0_8px_24px_rgba(20,20,20,0.05)] sm:p-8">{children}</section>
        <p className="mt-5 flex items-start justify-center gap-2 text-center text-[12px] leading-relaxed text-[#8A8279]">
          <Lock className="mt-[2px] h-3.5 w-3.5 shrink-0" />
          <span>Nunca vemos tu contraseña ni tus datos bancarios. Puedes retirarnos el acceso cuando quieras desde tu cuenta de Amazon.</span>
        </p>
      </div>
    </main>
  )
}

function Pasos({ paso, estado }: { paso: Paso; estado: EstadoDelAlta }) {
  const items: Array<{ id: Paso; rotulo: string; hecho: boolean }> = [
    { id: 'tienda', rotulo: 'Tu tienda', hecho: estado.tienda.conectada },
    { id: 'publicidad', rotulo: 'Tu publicidad', hecho: estado.publicidad.conectada || estado.publicidad.omitida },
    { id: 'listo', rotulo: 'Listo', hecho: paso === 'listo' },
  ]
  return (
    <ol className="flex items-center gap-2">
      {items.map((it, i) => {
        const actual = it.id === paso
        return (
          <li key={it.id} className="flex flex-1 items-center gap-2 min-w-0">
            <span
              className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[12px] font-semibold transition-colors ${
                it.hecho ? 'bg-[#F26212] text-white' : actual ? 'border-2 border-[#F26212] text-[#F26212]' : 'border border-[#E5E1DB] text-[#B8AE9F]'
              }`}
            >
              {it.hecho ? <Check className="h-4 w-4" strokeWidth={3} /> : i + 1}
            </span>
            <span className={`truncate text-[12.5px] ${actual ? 'font-semibold text-[#141414]' : 'hidden text-[#8A8279] sm:inline'}`}>{it.rotulo}</span>
            {i < items.length - 1 && <span className={`h-px flex-1 ${it.hecho ? 'bg-[#F26212]' : 'bg-[#E5E1DB]'}`} />}
          </li>
        )
      })}
    </ol>
  )
}

function Inicio({ estado, onEmpezar }: { estado: EstadoDelAlta; onEmpezar: () => void }) {
  return (
    <div>
      <p className="text-[12px] font-semibold uppercase tracking-[0.14em] text-[#F26212]">Bienvenido</p>
      <h1 className="mt-2 text-[26px] font-semibold leading-tight tracking-[-0.01em]">Hola, {estado.cliente}</h1>
      <p className="mt-3 text-[15px] leading-relaxed text-[#5E5852]">
        Vamos a conectar tu cuenta de Amazon con Liberty Seller. Son <strong className="font-semibold text-[#141414]">dos pasos de un minuto</strong> y los haces tú desde aquí, sin
        compartir contraseñas.
      </p>
      <div className="mt-6 grid gap-3">
        <Tarjeta icono={Store} titulo="Tu tienda" texto="Catálogo, pedidos, stock y precios (Seller Central)." />
        <Tarjeta icono={Megaphone} titulo="Tu publicidad" texto="Tus campañas de Amazon Ads, para verlas y optimizarlas." />
      </div>
      <button type="button" onClick={onEmpezar} className="mt-7 inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#141414] text-[15px] font-semibold text-white transition-colors hover:bg-[#2A2A2A]">
        Empezar
        <ArrowRight className="h-4 w-4" />
      </button>
    </div>
  )
}

function Tarjeta({ icono: Icono, titulo, texto }: { icono: typeof Store; titulo: string; texto: string }) {
  return (
    <div className="flex items-start gap-3 rounded-xl border border-[#E5E1DB] bg-[#F7F5F2] p-4">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#FEF3EC] text-[#F26212]">
        <Icono className="h-[18px] w-[18px]" />
      </span>
      <span className="min-w-0">
        <span className="block text-[14px] font-semibold">{titulo}</span>
        <span className="mt-0.5 block text-[13px] leading-relaxed text-[#5E5852]">{texto}</span>
      </span>
    </div>
  )
}

function PasoDeAmazon({
  token,
  accion,
  numero,
  icono: Icono,
  titulo,
  texto,
  instrucciones,
  boton,
  hecho,
  textoHecho,
  cubre,
  pie,
}: {
  token: string
  accion: 'tienda' | 'publicidad'
  numero: number
  icono: typeof Store
  titulo: string
  texto: string
  instrucciones: string[]
  boton: string
  hecho: boolean
  textoHecho: string
  cubre?: string
  pie?: React.ReactNode
}) {
  const [url, setUrl] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [esperando, setEsperando] = useState(false)

  // El enlace de Amazon se prepara ANTES de pulsar (sirve una sola vez: tras usarlo se prepara otro, por si hay que repetir)
  const preparar = useCallback(async () => {
    setError(null)
    setUrl(null)
    try {
      const r = await fetch(`/api/alta/${token}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ accion }) })
      const j = (await r.json().catch(() => ({}))) as { url?: string; error?: string }
      if (!r.ok || !j.url) throw new Error(j.error || 'No se ha podido preparar el enlace de Amazon.')
      setUrl(j.url)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se ha podido preparar el enlace de Amazon.')
    }
  }, [token, accion])

  useEffect(() => {
    if (!hecho) void preparar()
  }, [hecho, preparar])

  return (
    <div>
      <p className="text-[12px] font-semibold uppercase tracking-[0.14em] text-[#F26212]">Paso {numero} de 2</p>
      <div className="mt-2 flex items-center gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FEF3EC] text-[#F26212]">
          <Icono className="h-5 w-5" />
        </span>
        <h1 className="text-[22px] font-semibold leading-tight tracking-[-0.01em]">{titulo}</h1>
      </div>
      <p className="mt-3 text-[15px] leading-relaxed text-[#5E5852]">{texto}</p>

      <AnimatePresence mode="wait" initial={false}>
        {hecho ? (
          <motion.div key="hecho" initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} className="mt-6 flex items-center gap-4 rounded-xl border border-[#F26212]/30 bg-[#FEF3EC] p-5">
            <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 320, damping: 16 }} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#F26212] text-white">
              <Check className="h-6 w-6" strokeWidth={3} />
            </motion.span>
            <span className="min-w-0">
              <span className="block text-[15px] font-semibold">¡Hecho! Ya tenemos acceso</span>
              <span className="mt-0.5 block text-[13px] text-[#5E5852]">{textoHecho}</span>
            </span>
          </motion.div>
        ) : (
          <motion.div key="pendiente" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <ol className="mt-5 space-y-2.5">
              {instrucciones.map((t, i) => (
                <li key={i} className="flex items-start gap-3 text-[14px] leading-relaxed text-[#141414]">
                  <span className="mt-[1px] flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#141414] text-[11.5px] font-semibold text-white">{i + 1}</span>
                  <span>{t}</span>
                </li>
              ))}
            </ol>
            {cubre && <p className="mt-4 text-[12.5px] leading-relaxed text-[#8A8279]">{cubre}</p>}

            {error ? (
              <div className="mt-6 rounded-xl border border-[#C0432E]/30 bg-[#C0432E]/5 p-4 text-[13.5px] text-[#C0432E]">
                {error}
                <button type="button" onClick={preparar} className="ml-2 inline-flex items-center gap-1 font-semibold underline underline-offset-2">
                  <RotateCcw className="h-3.5 w-3.5" />
                  Reintentar
                </button>
              </div>
            ) : (
              <a
                href={url ?? undefined}
                target="_blank"
                rel="noopener noreferrer"
                aria-disabled={!url}
                onClick={(e) => {
                  if (!url) {
                    e.preventDefault()
                    return
                  }
                  setEsperando(true)
                  // Ese enlace ya está gastado: se prepara otro por si cierra la pestaña sin terminar
                  window.setTimeout(() => void preparar(), 400)
                }}
                className={`mt-6 inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl text-[15px] font-semibold text-white transition-colors ${
                  url ? 'bg-[#F26212] hover:bg-[#E0560A]' : 'pointer-events-none bg-[#F26212]/50'
                }`}
              >
                {url ? (
                  <>
                    {esperando ? 'Abrir otra vez' : boton}
                    <ExternalLink className="h-4 w-4" />
                  </>
                ) : (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Preparando…
                  </>
                )}
              </a>
            )}

            {esperando && (
              <div className="mt-4 flex items-center gap-3 rounded-xl border border-[#E5E1DB] bg-[#F7F5F2] p-4">
                <span className="relative flex h-3 w-3 shrink-0">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full opacity-60" style={{ background: NARANJA }} />
                  <span className="relative inline-flex h-3 w-3 rounded-full" style={{ background: NARANJA }} />
                </span>
                <span className="text-[13.5px] leading-relaxed text-[#5E5852]">
                  <strong className="font-semibold text-[#141414]">Esperando a que termines en Amazon…</strong> Cuando acabes, vuelve a esta pestaña: se actualiza sola.
                </span>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {pie && !hecho && <div className="mt-5 text-center">{pie}</div>}
    </div>
  )
}

function Listo({ estado, onPublicidad }: { estado: EstadoDelAlta; onPublicidad: () => void }) {
  return (
    <div className="text-center">
      <motion.span
        initial={{ scale: 0, rotate: -20 }}
        animate={{ scale: 1, rotate: 0 }}
        transition={{ type: 'spring', stiffness: 260, damping: 14 }}
        className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-[#F26212] text-white shadow-[0_10px_30px_rgba(242,98,18,0.35)]"
      >
        <ShieldCheck className="h-8 w-8" />
      </motion.span>
      <h1 className="mt-5 text-[26px] font-semibold leading-tight tracking-[-0.01em]">¡Todo listo, {estado.cliente}!</h1>
      <p className="mx-auto mt-3 max-w-[420px] text-[15px] leading-relaxed text-[#5E5852]">Gracias. El equipo de Liberty Seller ya está avisado y se pone con tu cuenta. Ya puedes cerrar esta página.</p>

      <div className="mt-7 space-y-2.5 text-left">
        <Resumen icono={Store} titulo="Tienda" hecho={estado.tienda.conectada} texto={[estado.tienda.nombre, estado.tienda.paises.join(', ')].filter(Boolean).join(' · ') || 'Conectada'} />
        <Resumen
          icono={Megaphone}
          titulo="Publicidad"
          hecho={estado.publicidad.conectada}
          texto={
            estado.publicidad.conectada
              ? `${estado.publicidad.cuentas} ${estado.publicidad.cuentas === 1 ? 'cuenta' : 'cuentas'}${estado.publicidad.paises.length ? ` · ${estado.publicidad.paises.join(', ')}` : ''}`
              : 'Sin publicidad por ahora'
          }
          accion={
            !estado.publicidad.conectada ? (
              <button type="button" onClick={onPublicidad} className="shrink-0 text-[12.5px] font-semibold text-[#F26212] underline underline-offset-2">
                Dar acceso
              </button>
            ) : null
          }
        />
      </div>
    </div>
  )
}

function Resumen({ icono: Icono, titulo, texto, hecho, accion }: { icono: typeof Store; titulo: string; texto: string; hecho: boolean; accion?: React.ReactNode }) {
  return (
    <div className="flex items-center gap-3 rounded-xl border border-[#E5E1DB] bg-[#F7F5F2] p-3.5">
      <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${hecho ? 'bg-[#F26212] text-white' : 'bg-[#E5E1DB] text-[#8A8279]'}`}>
        {hecho ? <Check className="h-4 w-4" strokeWidth={3} /> : <Icono className="h-4 w-4" />}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[13.5px] font-semibold">{titulo}</span>
        <span className="block truncate text-[12.5px] text-[#5E5852]">{texto}</span>
      </span>
      {accion}
    </div>
  )
}

function Mensaje({ titulo, texto }: { titulo: string; texto: string }) {
  return (
    <div className="py-10 text-center">
      <h1 className="text-[20px] font-semibold">{titulo}</h1>
      <p className="mx-auto mt-2 max-w-[400px] text-[14px] leading-relaxed text-[#5E5852]">{texto}</p>
    </div>
  )
}
