'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Activity, Crown, Gauge, Lightbulb, ListChecks, OctagonAlert, RefreshCcw, ScrollText, Settings2, Swords, Truck } from 'lucide-react'
import { toast } from 'sonner'
import { CabeceraDeModulo, EstadoVacio, Boton, Pestanas, PanelDePestana, Segmentado, type Opcion } from '@/components/ui-ls'
import { EsqueletoTabla, EsqueletoTarjeta } from '@/components/ui-ls/Esqueleto'
import { deTabla, type FilaBB, type RespuestaBB, type TablaFilas } from '@/lib/buybox/tipos-ui'
import { hace, Pastilla, VendedoresCtx } from './piezas'
import { PestanaHoy } from './PestanaHoy'
import { PestanaProductos } from './PestanaProductos'
import { PestanaCanales } from './PestanaCanales'
import { PestanaCompetencia } from './PestanaCompetencia'
import { PestanaRegistro } from './PestanaRegistro'
import { PestanaAjustes } from './PestanaAjustes'
import { PuestaEnMarcha } from './PuestaEnMarcha'
import { PestanaDecisiones } from './PestanaDecisiones'
import { GuiaBuyBox } from './GuiaBuyBox'
import type { FiltroBB } from '@/lib/buybox/decisiones'

/**
 * BUY BOX · LA APP (/dashboard/buybox?c=<slug>&t=<pestaña>). El motor de precios dinámicos propio para dejar los de Amazon.
 *
 *   Hoy          cómo va: % de Buy Box y su curva, dónde está cada producto, qué hacer hoy, lo que ha hecho el motor y dónde ganar
 *   Decisiones   qué hacer ahora (por urgencia), la curva del margen mínimo, distancia a la Buy Box, a quién se la perdemos y cada país
 *   Productos    cada producto y país: Buy Box, precio para ganar, márgenes, suelo, techo, estrategia y el dinámico (uno, por marca o todos)
 *   FBA o FBM    «Mándalo a FBA»: qué productos FBM mandar, por qué y cuánto se ganaría al mes; y la comparación por unidad de los dos canales
 *   Competencia  el patrón de cada rival
 *   Registro     cada vez que se gana, se pierde o se cambia un precio, y por qué
 *   Ajustes      el motor de cada cuenta: vigilar, activo o simulación, países, margen mínimo, pasos, esperas y frecuencias
 */

export interface ClienteBB { slug: string; nombre: string; amazonClientId: string; arbitraje: boolean }
export type PestanaBB = 'panel' | 'decisiones' | 'productos' | 'canales' | 'competencia' | 'registro' | 'ajustes'

const PESTANAS: Array<Opcion<PestanaBB>> = [
  { id: 'panel', texto: 'Hoy', icono: Gauge },
  { id: 'decisiones', texto: 'Decisiones', icono: Lightbulb },
  { id: 'productos', texto: 'Productos', icono: ListChecks },
  { id: 'canales', texto: 'FBA o FBM', icono: Truck },
  { id: 'competencia', texto: 'Competencia', icono: Swords },
  { id: 'registro', texto: 'Registro', icono: ScrollText },
  { id: 'ajustes', texto: 'Ajustes', icono: Settings2 },
]

export function BuyBoxApp({ clientes, clienteInicial, pestanaInicial }: { clientes: ClienteBB[]; clienteInicial: string; pestanaInicial: PestanaBB }) {
  const router = useRouter()
  const [slug, setSlug] = useState(clienteInicial)
  const [pestana, setPestana] = useState<PestanaBB>(pestanaInicial)
  const [datos, setDatos] = useState<RespuestaBB | null>(null)
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [cuenta, setCuenta] = useState<string>('todas')
  const [leyendo, setLeyendo] = useState(false)
  const [quitandoFreno, setQuitandoFreno] = useState<string | null>(null)
  const cliente = clientes.find((c) => c.slug === slug) ?? clientes[0]

  // El refresco de cada minuto pide SOLO lo leído desde la última vez (con 3 min de margen: el motor guarda al final de su pasada lo que leyó al
  // principio) y lo mezcla con lo que hay. La carga completa, al abrir, al cambiar de cliente o tras un cambio.
  const hastaRef = useRef<string | null>(null)
  const cargar = useCallback(async (silencio = false, soloNuevo = false) => {
    if (!silencio) setCargando(true)
    setError(null)
    try {
      const desde = soloNuevo && hastaRef.current ? new Date(Date.parse(hastaRef.current) - 3 * 60_000).toISOString() : null
      const r = await fetch(`/api/buybox?cliente=${cliente.amazonClientId}${desde ? `&desde=${encodeURIComponent(desde)}` : ''}`, { cache: 'no-store' })
      const j = await r.json().catch(() => null)
      if (!r.ok) throw new Error(j?.error ?? `Error ${r.status}`)
      const { tabla, ...resto } = j as Omit<RespuestaBB, 'filas'> & { tabla: TablaFilas }
      const nuevas = deTabla<FilaBB>(tabla)
      if (resto.hasta) hastaRef.current = resto.hasta
      if (resto.parcial) {
        if (nuevas.length === 0) return
        setDatos((prev) => {
          if (!prev) return prev
          const clave = (f: FilaBB) => `${f.connectionId}|${f.mkt}|${f.sku}`
          const cambiadas = new Map(nuevas.map((f) => [clave(f), f]))
          const filas = prev.filas.map((f) => cambiadas.get(clave(f)) ?? f)
          const ya = new Set(prev.filas.map(clave))
          for (const f of nuevas) if (!ya.has(clave(f))) filas.push(f)
          return { ...prev, cuentas: resto.cuentas, filas }
        })
      } else {
        setDatos({ ...resto, filas: nuevas } as RespuestaBB)
      }
    } catch (e) {
      if (!silencio) setError(e instanceof Error ? e.message : 'No se han podido leer los datos')
    } finally {
      setCargando(false)
    }
  }, [cliente.amazonClientId])

  useEffect(() => { setDatos(null); setCuenta('todas'); void cargar() }, [cargar])
  // Se refresca solo cada minuto mientras la pestaña está a la vista (el motor corre cada minuto)
  useEffect(() => {
    const t = setInterval(() => { if (document.visibilityState === 'visible') void cargar(true, true) }, 60_000)
    return () => clearInterval(t)
  }, [cargar])

  const irA = (s: string, t: PestanaBB = pestana) => {
    setSlug(s)
    router.replace(`/dashboard/buybox?c=${s}&t=${t}`, { scroll: false })
  }
  // Desde Decisiones se llega a Productos ya filtrado (y buscado); al pulsar la pestaña a mano, Productos sale sin filtros
  const [inicialProductos, setInicialProductos] = useState<{ filtro?: FiltroBB; texto?: string } | null>(null)
  const cambiarPestana = (t: PestanaBB, inicial?: { filtro?: FiltroBB; texto?: string }) => {
    setInicialProductos(t === 'productos' && inicial ? inicial : null)
    setPestana(t)
    if (typeof window !== 'undefined') window.scrollTo({ top: 0, behavior: 'smooth' })
    router.replace(`/dashboard/buybox?c=${slug}&t=${t}`, { scroll: false })
  }

  const cuentas = datos?.cuentas ?? []
  const filas = useMemo(() => (datos?.filas ?? []).filter((f) => cuenta === 'todas' || f.connectionId === cuenta), [datos, cuenta])
  const vigiladas = cuentas.filter((c) => c.config.vigilar)
  const cuentasVisibles = cuentas.filter((c) => cuenta === 'todas' || c.connectionId === cuenta)
  const filasDe = (id: string) => (datos?.filas ?? []).filter((f) => f.connectionId === id)
  // FRENO DE EMERGENCIA: Amazon rechazó muchos precios seguidos y la cuenta no escribe precios durante media hora
  const frenadas = cuentas.filter((c) => c.config.frenadoHasta != null && Date.parse(c.config.frenadoHasta) > Date.now())
  async function quitarFreno(connectionId: string) {
    setQuitandoFreno(connectionId)
    try {
      const r = await fetch('/api/buybox/puesta-en-marcha', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ cliente: cliente.amazonClientId, connectionId, quitarFreno: true }) })
      const j = await r.json().catch(() => null)
      if (!r.ok) throw new Error(j?.error ?? `Error ${r.status}`)
      toast.success('Freno quitado: el motor vuelve a escribir precios en la próxima pasada')
      await cargar(true)
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'No se ha podido quitar el freno')
    } finally {
      setQuitandoFreno(null)
    }
  }
  const ultimaLectura = filas.reduce<string | null>((m, f) => (f.leidoAt && (!m || f.leidoAt > m) ? f.leidoAt : m), null)

  async function leerAhora() {
    const objetivo = cuenta !== 'todas' ? [cuenta] : cuentas.map((c) => c.connectionId)
    if (objetivo.length === 0) return
    setLeyendo(true)
    try {
      let leidos = 0, cambios = 0, simulados = 0
      for (const connectionId of objetivo) {
        const r = await fetch('/api/buybox/leer', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ cliente: cliente.amazonClientId, connectionId }) })
        const j = await r.json().catch(() => null)
        if (!r.ok) throw new Error(j?.error ?? `Error ${r.status}`)
        leidos += j.leidos ?? 0; cambios += j.cambios ?? 0; simulados += j.simulados ?? 0
        if (j.errores?.length) toast.warning(j.errores[0])
      }
      toast.success(`Leídos ${leidos} productos${cambios ? ` · ${cambios} precios cambiados` : ''}${simulados ? ` · ${simulados} simulados` : ''}`)
      await cargar(true)
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'No se ha podido leer')
    } finally {
      setLeyendo(false)
    }
  }

  const estadoMotor = !datos ? null : vigiladas.length === 0
    ? <Pastilla tono="gris">Motor apagado</Pastilla>
    : vigiladas.some((c) => c.config.modo === 'simulacion')
      ? <Pastilla tono="ambar">Simulando</Pastilla>
      : <Pastilla tono="verde"><Activity className="h-3 w-3" aria-hidden />Motor activo</Pastilla>

  return (
    <div className="mx-auto flex w-full min-w-0 max-w-[1500px] flex-col">
      <CabeceraDeModulo
        icono={Crown}
        acento="marketing"
        titulo="Buy Box"
        junto={estadoMotor}
        subtitulo={
          datos && vigiladas.length > 0
            ? `Precios dinámicos propios · ${filas.length.toLocaleString('es-ES')} productos vigilados · última lectura ${hace(ultimaLectura)}`
            : 'Precios dinámicos propios: quién tiene la Buy Box, a qué precio se gana y con qué margen'
        }
        acciones={
          <div className="flex items-center gap-2">
            <select
              value={slug}
              onChange={(e) => irA(e.target.value)}
              aria-label="Cliente"
              className="h-10 max-w-[220px] rounded-[10px] border border-[var(--ls-linea)] bg-[var(--ls-sup)] px-3 text-[13px] text-[var(--ls-t1)]"
            >
              {clientes.map((c) => (
                <option key={c.slug} value={c.slug}>{c.nombre}{c.arbitraje ? ' · arbitraje' : ''}</option>
              ))}
            </select>
            <GuiaBuyBox />
            <Boton icono={RefreshCcw} onClick={leerAhora} cargando={leyendo} disabled={!datos || cuentas.length === 0} title="Lee ya de Amazon lo que toca (y, en los productos en dinámico, actúa)">
              Leer ahora
            </Boton>
          </div>
        }
        debajo={
          <div className="flex min-w-0 flex-col gap-2 lg:flex-row lg:items-center lg:justify-between">
            <Pestanas etiqueta="Secciones de Buy Box" opciones={PESTANAS} valor={pestana} onCambio={(t) => cambiarPestana(t)} acento="marketing" idPanel="panel-buybox" />
            {cuentas.length > 1 && (
              <Segmentado
                etiqueta="Cuenta"
                tamano="sm"
                opciones={[{ id: 'todas', texto: 'Todas las cuentas' }, ...cuentas.map((c) => ({ id: c.connectionId, texto: c.nombre }))]}
                valor={cuenta}
                onCambio={setCuenta}
              />
            )}
          </div>
        }
      />

      {frenadas.map((c) => (
        <div key={c.connectionId} role="alert" className="mb-3 flex min-w-0 flex-wrap items-center gap-3 rounded-[14px] border px-4 py-3" style={{ borderColor: 'color-mix(in srgb, var(--ls-e-rojo) 45%, transparent)', background: 'color-mix(in srgb, var(--ls-e-rojo) 8%, var(--ls-sup))' }}>
          <OctagonAlert className="h-5 w-5 shrink-0 text-[var(--ls-e-rojo)]" />
          <p className="min-w-0 flex-1 text-[13px] text-[var(--ls-t2)]">
            <b className="text-[var(--ls-t1)]">Freno de emergencia en {c.nombre}</b> hasta las {new Date(c.config.frenadoHasta as string).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })}: no se escribe ningún precio. {c.config.frenadoMotivo ?? 'Amazon rechazó muchos precios seguidos.'} Mira los fallos en el Registro antes de quitarlo.
          </p>
          <Boton tamano="sm" variante="peligro" cargando={quitandoFreno === c.connectionId} onClick={() => void quitarFreno(c.connectionId)}>Quitar el freno</Boton>
        </div>
      ))}

      <VendedoresCtx.Provider value={datos?.vendedores ?? {}}>
      <PanelDePestana id="panel-buybox" key={`${slug}:${pestana}:${inicialProductos ? JSON.stringify(inicialProductos) : ''}`}>
        {cargando && !datos ? (
          <div className="space-y-4" role="status" aria-label="Cargando">
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{[0, 1, 2, 3].map((i) => <EsqueletoTarjeta key={i} />)}</div>
            <EsqueletoTabla filas={8} />
          </div>
        ) : error ? (
          <EstadoVacio icono={Crown} titulo="No se han podido leer los datos" descripcion={error} accion={{ texto: 'Volver a intentar', onClick: () => void cargar() }} />
        ) : !datos || cuentas.length === 0 ? (
          <EstadoVacio icono={Crown} titulo={`${cliente.nombre} no tiene ninguna cuenta de Amazon conectada`} descripcion="Se conecta en Amazon API · Cuentas." />
        ) : datos.faltaMigracion ? (
          <EstadoVacio icono={Crown} titulo="Falta lanzar la migración 358" descripcion="Lanza supabase/migrations/358_buybox_precios_dinamicos.sql en Supabase y recarga." />
        ) : pestana === 'ajustes' ? (
          <PestanaAjustes cliente={cliente.amazonClientId} cuentas={cuentasVisibles} alGuardar={() => void cargar(true)} />
        ) : vigiladas.length === 0 && pestana !== 'registro' && pestana !== 'competencia' ? (
          // Cuenta nueva: la puesta en marcha guía (vigilar → costes → perfil → simular o activar)
          <div className="min-w-0 space-y-3">
            <p className="text-[13px] leading-[1.5] text-[var(--ls-t3)]">El motor no vigila todavía ninguna cuenta de este cliente. Empieza por vigilar: se leen cada pocos minutos los productos con stock de los países elegidos y <b className="text-[var(--ls-t1)]">ningún precio cambia</b> hasta que lo actives. Los costes salen de Ventas › Productos.</p>
            {cuentasVisibles.map((c) => <PuestaEnMarcha key={c.connectionId} cliente={cliente.amazonClientId} cuenta={c} filas={filasDe(c.connectionId)} alCambiar={() => void cargar(true)} onIr={cambiarPestana} mostrarNombre={cuentasVisibles.length > 1} />)}
          </div>
        ) : pestana === 'panel' ? (
          <PestanaHoy filas={filas} evolucion={datos.evolucion} cliente={cliente.amazonClientId} cuentas={cuentasVisibles} porEuro={datos.porEuro} onIr={cambiarPestana}
            puestaEnMarcha={cuentasVisibles.filter((c) => c.config.vigilar).map((c) => <PuestaEnMarcha key={c.connectionId} cliente={cliente.amazonClientId} cuenta={c} filas={filasDe(c.connectionId)} alCambiar={() => void cargar(true)} onIr={cambiarPestana} mostrarNombre={cuentasVisibles.length > 1} />)} />
        ) : pestana === 'decisiones' ? (
          <PestanaDecisiones filas={filas} porEuro={datos.porEuro} cliente={cliente.amazonClientId} cuentas={cuentasVisibles} onIr={cambiarPestana} />
        ) : pestana === 'productos' ? (
          <PestanaProductos filas={filas} cuentas={cuentas} cliente={cliente.amazonClientId} alCambiar={() => void cargar(true)} inicial={inicialProductos} />
        ) : pestana === 'canales' ? (
          <PestanaCanales filas={filas} cliente={cliente.amazonClientId} cuenta={cuenta} />
        ) : pestana === 'competencia' ? (
          <PestanaCompetencia cliente={cliente.amazonClientId} filas={filas} porEuro={datos.porEuro} onIr={cambiarPestana} />
        ) : (
          <PestanaRegistro cliente={cliente.amazonClientId} filas={filas} />
        )}
      </PanelDePestana>
      </VendedoresCtx.Provider>
    </div>
  )
}
