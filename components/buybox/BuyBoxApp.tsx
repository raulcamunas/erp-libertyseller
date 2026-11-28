'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Activity, BarChart3, Crown, ListChecks, RefreshCcw, ScrollText, Settings2, Swords, Truck } from 'lucide-react'
import { toast } from 'sonner'
import { CabeceraDeModulo, EstadoVacio, Boton, Pestanas, PanelDePestana, Segmentado, type Opcion } from '@/components/ui-ls'
import { EsqueletoTabla, EsqueletoTarjeta } from '@/components/ui-ls/Esqueleto'
import { deTabla, type FilaBB, type RespuestaBB, type TablaFilas } from '@/lib/buybox/tipos-ui'
import { hace, Pastilla, VendedoresCtx } from './piezas'
import { PestanaPanel } from './PestanaPanel'
import { PestanaProductos } from './PestanaProductos'
import { PestanaCanales } from './PestanaCanales'
import { PestanaCompetencia } from './PestanaCompetencia'
import { PestanaRegistro } from './PestanaRegistro'
import { PestanaAjustes } from './PestanaAjustes'

/**
 * BUY BOX · LA APP (/dashboard/buybox?c=<slug>&t=<pestaña>). El motor de precios dinámicos propio para dejar los de Amazon.
 *
 *   Panel        cómo va: % de Buy Box, dónde se gana y dónde se pierde, oportunidades y la evolución
 *   Productos    cada producto y país: Buy Box, precio para ganar, márgenes, suelo, techo, estrategia y el dinámico (uno, por marca o todos)
 *   FBA o FBM    qué canal deja más al precio de ganar y dónde ganaría sin Prime
 *   Competencia  el patrón de cada rival
 *   Registro     cada vez que se gana, se pierde o se cambia un precio, y por qué
 *   Ajustes      el motor de cada cuenta: vigilar, activo o simulación, países, margen mínimo, pasos, esperas y frecuencias
 */

export interface ClienteBB { slug: string; nombre: string; amazonClientId: string; arbitraje: boolean }
export type PestanaBB = 'panel' | 'productos' | 'canales' | 'competencia' | 'registro' | 'ajustes'

const PESTANAS: Array<Opcion<PestanaBB>> = [
  { id: 'panel', texto: 'Panel', icono: BarChart3 },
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
  const cambiarPestana = (t: PestanaBB) => {
    setPestana(t)
    router.replace(`/dashboard/buybox?c=${slug}&t=${t}`, { scroll: false })
  }

  const cuentas = datos?.cuentas ?? []
  const filas = useMemo(() => (datos?.filas ?? []).filter((f) => cuenta === 'todas' || f.connectionId === cuenta), [datos, cuenta])
  const vigiladas = cuentas.filter((c) => c.config.vigilar)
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
            <Boton icono={RefreshCcw} onClick={leerAhora} cargando={leyendo} disabled={!datos || cuentas.length === 0} title="Lee ya de Amazon lo que toca (y, en los productos en dinámico, actúa)">
              Leer ahora
            </Boton>
          </div>
        }
        debajo={
          <div className="flex min-w-0 flex-col gap-2 lg:flex-row lg:items-center lg:justify-between">
            <Pestanas etiqueta="Secciones de Buy Box" opciones={PESTANAS} valor={pestana} onCambio={cambiarPestana} acento="marketing" idPanel="panel-buybox" />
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

      <VendedoresCtx.Provider value={datos?.vendedores ?? {}}>
      <PanelDePestana id="panel-buybox" key={`${slug}:${pestana}`}>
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
          <PestanaAjustes cliente={cliente.amazonClientId} cuentas={cuentas.filter((c) => cuenta === 'todas' || c.connectionId === cuenta)} alGuardar={() => void cargar(true)} />
        ) : vigiladas.length === 0 && pestana !== 'registro' && pestana !== 'competencia' ? (
          <EstadoVacio
            icono={Crown}
            titulo="El motor no vigila todavía ninguna cuenta de este cliente"
            descripcion="Enciende «Vigilar la Buy Box» en Ajustes. Desde ese momento se leen cada pocos minutos los productos con stock de los países elegidos. Ningún precio cambia hasta que actives el dinámico en un producto."
            accion={{ texto: 'Ir a Ajustes', onClick: () => cambiarPestana('ajustes') }}
          />
        ) : pestana === 'panel' ? (
          <PestanaPanel filas={filas} evolucion={datos.evolucion} cliente={cliente.amazonClientId} onIr={cambiarPestana} />
        ) : pestana === 'productos' ? (
          <PestanaProductos filas={filas} cuentas={cuentas} cliente={cliente.amazonClientId} alCambiar={() => void cargar(true)} />
        ) : pestana === 'canales' ? (
          <PestanaCanales filas={filas} />
        ) : pestana === 'competencia' ? (
          <PestanaCompetencia cliente={cliente.amazonClientId} filas={filas} />
        ) : (
          <PestanaRegistro cliente={cliente.amazonClientId} filas={filas} />
        )}
      </PanelDePestana>
      </VendedoresCtx.Provider>
    </div>
  )
}
