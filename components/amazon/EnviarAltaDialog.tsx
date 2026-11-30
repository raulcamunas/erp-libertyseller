'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { Check, ChevronDown, Copy, Link2, Loader2, Megaphone, MessageCircle, RefreshCw, Store } from 'lucide-react'
import { toast } from 'sonner'
import { AMAZON_REGIONS, AMAZON_REGION_IDS, type AmazonClient, type AmazonRegion } from '@/lib/types/amazon'
import type { AltaParaAdmin, EstadoDelAlta } from '@/lib/amazon/altas-servidor'
import { hace } from '@/components/plataforma/comun'
import { Dialogo } from './Dialogo'
import { errorBox, ghostButton, primaryButton } from './shared'

/**
 * «ENVIAR ALTA» (Amazon API → Cuentas, migración 368): el enlace que se le manda al cliente para que él mismo nos dé acceso a su tienda y a su publicidad.
 *
 *   · Al abrirse saca el alta del cliente en esa región (la que ya hay viva o una nueva) y enseña el enlace, un mensaje listo para pegar y el botón de WhatsApp.
 *   · Mientras está abierto, enseña EN DIRECTO cómo va (cada 4 s): si lo ha abierto, si ya ha dado la tienda, si ya ha dado la publicidad.
 *   · Abajo, plegados, los dos enlaces sueltos de Amazon de siempre (tienda: 24 h y una sola vez; publicidad: 7 días), por si se prefiere mandarlos así.
 */

const REGIONES = AMAZON_REGION_IDS.filter((r) => AMAZON_REGIONS[r].sellerCentralUrl)

export function EnviarAltaDialog({ cliente, regionInicial, onClose }: { cliente: AmazonClient; regionInicial?: AmazonRegion; onClose: (cambio: boolean) => void }) {
  const [region, setRegion] = useState<AmazonRegion>(regionInicial ?? 'eu')
  const [alta, setAlta] = useState<AltaParaAdmin | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [cargando, setCargando] = useState(false)
  const [estado, setEstado] = useState<EstadoDelAlta | null>(null)
  const [vistoEn, setVistoEn] = useState<string | null>(null)
  const [sueltos, setSueltos] = useState(false)
  const primero = useRef<{ tienda: boolean; publicidad: boolean } | null>(null)
  const [cambio, setCambio] = useState(false)

  const pedir = useCallback(
    async (nueva = false) => {
      setCargando(true)
      setError(null)
      try {
        const r = await fetch('/api/amazon/altas', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ clientId: cliente.id, region, nueva }) })
        const j = (await r.json().catch(() => ({}))) as { alta?: AltaParaAdmin; error?: string }
        if (!r.ok || !j.alta) throw new Error(j.error || 'No se ha podido preparar el enlace.')
        setAlta(j.alta)
        setVistoEn(j.alta.vistoEn)
        if (nueva) toast.success('Enlace nuevo listo: el de antes ya no abre')
      } catch (e) {
        setError(e instanceof Error ? e.message : 'No se ha podido preparar el enlace.')
      } finally {
        setCargando(false)
      }
    },
    [cliente.id, region],
  )

  useEffect(() => {
    setAlta(null)
    setEstado(null)
    primero.current = null
    void pedir()
  }, [pedir])

  // En directo: cómo va el alta mientras la ventana está abierta
  useEffect(() => {
    if (!alta) return
    let vivo = true
    const leer = async () => {
      try {
        const r = await fetch(`/api/amazon/altas/${alta.id}`, { cache: 'no-store' })
        if (!r.ok || !vivo) return
        const j = (await r.json()) as { estado: EstadoDelAlta; vistoEn: string | null }
        setEstado(j.estado)
        setVistoEn(j.vistoEn)
        const ahora = { tienda: j.estado.tienda.conectada, publicidad: j.estado.publicidad.conectada }
        if (!primero.current) primero.current = ahora
        else if ((ahora.tienda && !primero.current.tienda) || (ahora.publicidad && !primero.current.publicidad)) setCambio(true)
      } catch {
        // se reintenta en la siguiente vuelta
      }
    }
    void leer()
    const t = window.setInterval(leer, 4000)
    return () => {
      vivo = false
      window.clearInterval(t)
    }
  }, [alta])

  const url = alta ? `${window.location.origin}/alta/${alta.token}` : ''
  const nombre = cliente.name.trim()
  const mensaje = alta
    ? `Hola${nombre ? ` ${nombre}` : ''}, para empezar a trabajar en tu cuenta de Amazon necesitamos que nos des acceso a tu tienda y a tu publicidad. Son dos pasos de un minuto desde este enlace:\n\n${url}\n\nNo hace falta que nos pases ninguna contraseña.`
    : ''

  async function copiar(texto: string, aviso: string) {
    try {
      await navigator.clipboard.writeText(texto)
      toast.success(aviso)
    } catch {
      toast.error('No se ha podido copiar solo: selecciónalo y cópialo a mano')
    }
  }

  return (
    <Dialogo title={`Alta de ${nombre || 'cliente'}`} subtitle="Un enlace y el cliente nos da acceso a su tienda y a su publicidad él solo" onClose={() => onClose(cambio)} maxWidth="max-w-lg">
      <div className="space-y-4">
        {REGIONES.length > 1 && (
          <div className="flex items-center gap-2">
            <span className="text-[11px] uppercase tracking-wider text-white/45">Vende en</span>
            <div className="inline-flex rounded-full border border-white/10 p-0.5">
              {REGIONES.map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setRegion(r)}
                  className={`h-7 rounded-full px-3 text-[12px] font-medium transition-colors ${region === r ? 'bg-white/10 text-white' : 'text-white/45 hover:text-white'}`}
                >
                  {AMAZON_REGIONS[r].label}
                </button>
              ))}
            </div>
          </div>
        )}

        {error ? (
          <div className={errorBox}>{error}</div>
        ) : !alta ? (
          <div className="flex h-24 items-center justify-center text-white/45">
            <Loader2 className="h-5 w-5 animate-spin" />
          </div>
        ) : (
          <>
            {/* El enlace */}
            <div className="rounded-xl border border-white/10 bg-white/[0.02] p-3">
              <div className="flex items-center gap-2">
                <Link2 className="h-4 w-4 shrink-0 text-white/45" />
                <input readOnly value={url} onFocus={(e) => e.currentTarget.select()} className="min-w-0 flex-1 bg-transparent text-[12.5px] text-white outline-none" />
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                <button type="button" onClick={() => copiar(url, 'Enlace copiado')} className={primaryButton}>
                  <Copy className="h-3.5 w-3.5" />
                  Copiar enlace
                </button>
                <button type="button" onClick={() => copiar(mensaje, 'Mensaje copiado')} className={ghostButton}>
                  <Copy className="h-3.5 w-3.5" />
                  Copiar mensaje
                </button>
                <a href={`https://wa.me/?text=${encodeURIComponent(mensaje)}`} target="_blank" rel="noopener noreferrer" className={ghostButton}>
                  <MessageCircle className="h-3.5 w-3.5" />
                  WhatsApp
                </a>
              </div>
              <p className="mt-2 text-[11px] text-white/35">Vale 30 días y lo puede abrir las veces que quiera. Caduca {new Date(alta.caducaEn).toLocaleDateString('es-ES', { day: 'numeric', month: 'long' })}.</p>
            </div>

            {/* En directo */}
            <div>
              <div className="mb-2 flex items-center justify-between">
                <span className="text-[11px] uppercase tracking-wider text-white/45">Cómo va</span>
                <span className="flex items-center gap-1.5 text-[11px] text-white/45">
                  <span className="relative flex h-2 w-2">
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#FF6600] opacity-60" />
                    <span className="relative inline-flex h-2 w-2 rounded-full bg-[#FF6600]" />
                  </span>
                  en directo · {vistoEn ? `lo abrió ${hace(vistoEn)}` : 'aún no lo ha abierto'}
                </span>
              </div>
              <div className="space-y-2">
                <FilaEstado
                  icono={Store}
                  titulo="Tienda"
                  hecho={estado?.tienda.conectada ?? false}
                  cargando={!estado}
                  texto={estado?.tienda.conectada ? [estado.tienda.nombre, estado.tienda.paises.join(', ')].filter(Boolean).join(' · ') || 'Conectada' : 'Esperando a que la conecte'}
                />
                <FilaEstado
                  icono={Megaphone}
                  titulo="Publicidad"
                  hecho={estado?.publicidad.conectada ?? false}
                  cargando={!estado}
                  texto={
                    estado?.publicidad.conectada
                      ? `${estado.publicidad.cuentas} ${estado.publicidad.cuentas === 1 ? 'cuenta' : 'cuentas'} de anunciante${estado.publicidad.paises.length ? ` · ${estado.publicidad.paises.join(', ')}` : ''}`
                      : estado?.publicidad.omitida
                        ? 'Dice que no hace publicidad'
                        : 'Esperando a que la conecte'
                  }
                />
              </div>
            </div>

            {/* Los dos enlaces sueltos de Amazon */}
            <div className="border-t border-white/10 pt-3">
              <button type="button" onClick={() => setSueltos((v) => !v)} className="flex w-full items-center justify-between text-[12px] text-white/45 hover:text-white">
                ¿Prefieres mandarle los dos enlaces de Amazon sueltos?
                <ChevronDown className={`h-4 w-4 transition-transform ${sueltos ? 'rotate-180' : ''}`} />
              </button>
              {sueltos && <EnlacesSueltos clientId={cliente.id} region={region} />}
            </div>

            <div className="flex items-center justify-between gap-2 pt-1">
              <button type="button" onClick={() => pedir(true)} disabled={cargando} className="inline-flex items-center gap-1.5 text-[11.5px] text-white/45 hover:text-white disabled:opacity-40" title="El enlace de ahora deja de abrir y sale otro">
                <RefreshCw className={`h-3.5 w-3.5 ${cargando ? 'animate-spin' : ''}`} />
                Enlace nuevo
              </button>
              <button type="button" onClick={() => onClose(cambio)} className={ghostButton}>
                Hecho
              </button>
            </div>
          </>
        )}
      </div>
    </Dialogo>
  )
}

function FilaEstado({ icono: Icono, titulo, texto, hecho, cargando }: { icono: typeof Store; titulo: string; texto: string; hecho: boolean; cargando: boolean }) {
  return (
    <div className={`flex items-center gap-3 rounded-xl border p-3 transition-colors ${hecho ? 'border-[#FF6600]/40 bg-[#FF6600]/[0.08]' : 'border-white/10 bg-white/[0.02]'}`}>
      <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${hecho ? 'bg-[#FF6600] text-white' : 'bg-white/[0.06] text-white/45'}`}>
        {cargando ? <Loader2 className="h-4 w-4 animate-spin" /> : hecho ? <Check className="h-4 w-4" strokeWidth={3} /> : <Icono className="h-4 w-4" />}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[12.5px] font-semibold text-white">{titulo}</span>
        <span className="block truncate text-[11.5px] text-white/45">{texto}</span>
      </span>
    </div>
  )
}

/** Los enlaces de Amazon de siempre, por separado (el de la tienda caduca en 24 h y sirve una vez; el de publicidad, 7 días) */
function EnlacesSueltos({ clientId, region }: { clientId: string; region: AmazonRegion }) {
  const [tienda, setTienda] = useState<string | null>(null)
  const [publicidad, setPublicidad] = useState<string | null>(null)
  const [cargando, setCargando] = useState<'tienda' | 'publicidad' | null>(null)

  async function generar(cual: 'tienda' | 'publicidad') {
    setCargando(cual)
    try {
      const r =
        cual === 'tienda'
          ? await fetch('/api/amazon/connect', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ clientId, region }) })
          : await fetch('/api/ads/conectar', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ clienteId: clientId, region, paraCliente: true }) })
      const j = (await r.json().catch(() => ({}))) as { url?: string; error?: string }
      if (!r.ok || !j.url) throw new Error(j.error || 'No se ha podido generar el enlace.')
      if (cual === 'tienda') setTienda(j.url)
      else setPublicidad(j.url)
      try {
        await navigator.clipboard.writeText(j.url)
        toast.success('Enlace copiado')
      } catch {
        // se ve abajo para copiarlo a mano
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'No se ha podido generar el enlace.')
    } finally {
      setCargando(null)
    }
  }

  return (
    <div className="mt-3 space-y-2">
      {(
        [
          ['tienda', 'Tienda (Seller Central)', 'Caduca en 24 h y sirve una sola vez', tienda],
          ['publicidad', 'Publicidad (Amazon Ads)', 'Caduca en 7 días', publicidad],
        ] as const
      ).map(([cual, titulo, nota, enlace]) => (
        <div key={cual} className="rounded-xl border border-white/10 bg-white/[0.02] p-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="min-w-0">
              <span className="block text-[12px] font-medium text-white">{titulo}</span>
              <span className="block text-[11px] text-white/35">{nota}</span>
            </span>
            <button type="button" onClick={() => generar(cual)} disabled={cargando !== null} className={ghostButton}>
              {cargando === cual ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Copy className="h-3.5 w-3.5" />}
              {enlace ? 'Otro' : 'Generar y copiar'}
            </button>
          </div>
          {enlace && <input readOnly value={enlace} onFocus={(e) => e.currentTarget.select()} className="mt-2 w-full truncate rounded-lg border border-white/10 bg-white/[0.02] px-2 py-1 text-[11px] text-white/75 outline-none" />}
        </div>
      ))}
    </div>
  )
}
