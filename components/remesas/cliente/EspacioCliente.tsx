'use client'

import dynamic from 'next/dynamic'
import { useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { motion } from 'framer-motion'
import {
  Activity, BarChart3, Boxes, ChevronLeft, ClipboardList, Database, GanttChartSquare, Gauge, Layers, LayoutDashboard, Loader2, NotebookPen, Package, PackageCheck, Info, Plus, RefreshCcw, Sparkles, Target, Truck, Warehouse,
} from 'lucide-react'
import { Boton, EstadoVacio, Pestanas, Segmentado, type Opcion } from '@/components/ui-ls'
import type { PanelRemesas, RemesaDePanel } from '@/lib/fba/datos'
import { esEnvio, esPropuesta } from '@/lib/fba/vista'
import { VistaBaseDeDatos } from '../catalogo/VistaBaseDeDatos'
import type { CallbacksRemesas, ClienteRemesas, SeccionCliente, SesionRemesas } from '../comun/tipos-ui'
import { cx } from '../comun/ui'
import { invalidarRemesas } from '../comun/useAgencia'
import { usePulsoDeRemesas } from '../comun/usePulsoDeRemesas'
import { tocaContarlo } from '@/lib/fba/pulso'
import { SeccionEnvios } from '../envios/SeccionEnvios'
import { nuevosDe } from '../envios/useEnviosNuevos'
import { PanelInventario } from '../inventario/PanelInventario'
import { useLeerDeAmazon } from '../inventario/useInventario'
import { VistaLotes } from '../lotes/VistaLotes'
import { SelectorDeCliente } from '../navegacion/SelectorDeCliente'
import { EspacioPropuesta } from '../propuestas/EspacioPropuesta'
import { ListaPropuestas } from '../propuestas/ListaPropuestas'
import { VistaMultiplos } from '../multiplos/VistaMultiplos'
import { VistaPlanificador } from '../planificador/VistaPlanificador'
import { VistaReposicion } from '../reposicion/VistaReposicion'
import { VistaVentas } from '../ventas/VistaVentas'
import { EstudioFbaRemesas } from '../fba/EstudioFbaRemesas'
import { FichaCliente } from '../ficha/FichaCliente'
import { ComoVamosCliente } from '../hoy/ComoVamos'
import { HoyCliente } from '../hoy/HoyCliente'
import { ResumenCliente } from './ResumenCliente'

// Los mapas de Europa y EE. UU. pesan: solo se descargan al abrir «Almacenes»
const VistaAlmacenes = dynamic(() => import('../almacenes/VistaAlmacenes').then((m) => m.VistaAlmacenes), {
  ssr: false,
  loading: () => <div className="h-[420px] animate-pulse rounded-[16px] border border-[var(--ls-linea)] bg-[var(--ls-sup)]" />,
})

/**
 * LA VISTA «CLIENTE» DE REMESAS A FBA (`?vista=cliente&cliente=<id>&seccion=<s>`). Spec remesas-pro §1.2, §1.3, §8 y §11 D25, D38, D39, D41.
 *
 * Arriba, el selector de cliente (fila de clientes en el escritorio, hoja con buscador en el móvil) y las acciones del cliente (Nueva
 * propuesta, Propuesta a medida (IA)); debajo, las pestañas (16 dic 2026, Raúl: «simple y efectivo, quita lo que sobre»):
 *
 *   agencia   Hoy · Reponer · Pedidos · Stock · Ficha · Mandar a FBA (si la Buy Box vigila la cuenta) · Base de datos (si tiene catálogo, D40)
 *   cliente   Resumen · Stock · Ventas · Pedidos · Base de datos          (el que solo mira: Mi stock · Ventas)
 *
 * «Pedidos» junta Propuestas y Envíos (las dos siguen siendo `seccion=propuestas|envios` en la URL, con el selector «En preparación ·
 * Enviados» arriba). Las secciones que ya no tienen pestaña siguen abriéndose desde dentro y encienden la pestaña de su sitio:
 * «Plan detallado» (reposicion) desde Reponer, «Ventas por producto» desde Hoy/Stock y «Lotes» desde Pedidos. El «Resumen» de la agencia lo
 * sustituye «Hoy» (vista-url lleva allí `seccion=resumen`).
 *
 * Cada sección pide sus datos ella misma (useAgencia, memoria de 5 min), salvo Envíos y Propuestas, que usan el panel que sirve la página
 * (D25: la página solo lo calcula cuando estás en una de las dos o hay `?remesa=`). Mientras llega, una línea de carga.
 *
 * Propuestas se monta aquí (lista + espacio de la propuesta) con el mismo comportamiento de siempre: las cajas de una propuesta que se está
 * encajando llegan por la URL (`?remesa=`, una vez por propuesta y paso) y, en el móvil, lista y detalle van APILADOS con «← Volver» (D38).
 *
 * Los diálogos (Importar pedidos, Traer envío, Nueva propuesta, Propuesta a medida (IA)) y el panel del envío propuesto los monta UNA vez la
 * carcasa (EspacioRemesas), porque también se abren desde Hoy, Plan, Tablero y Alertas: aquí se piden con `callbacks` y los `on…`.
 *
 *   <EspacioCliente sesion cliente clientes seccion onSeccion onCliente panel remesaAbierta hoy callbacks … />
 */

export interface EspacioClienteProps {
  sesion: SesionRemesas
  cliente: ClienteRemesas
  clientes: readonly ClienteRemesas[]
  seccion: SeccionCliente
  onSeccion: (s: SeccionCliente) => void
  onCliente: (id: string) => void
  /** El cliente que se está cargando (cambio de cliente en curso) */
  cambiando?: string | null
  /** El panel de ESTE cliente, si la página lo ha calculado (Envíos y Propuestas). null = todavía no */
  panel: PanelRemesas | null
  /** La remesa que hay que abrir (`?remesa=` o la que se acaba de crear o enviar) */
  remesaAbierta: string | null
  hoy: string
  callbacks: CallbacksRemesas
  /** Envíos nuevos en Amazon por cliente (useEnviosNuevosDeTodos) */
  enviosNuevos: Record<string, number>
  /** La conexión de Amazon del cliente (solo la recibe un admin: «Leer de Amazon» en Ventas y Reposición) */
  conexionId: string | null
  onNuevaPropuesta: () => void
  onTraer: () => void
  /** Pide al servidor las cajas de una propuesta que se está encajando (router.replace con `?remesa=`) */
  onPedirCajas: (remesaId: string) => void
  /** Una propuesta se ha marcado como enviada: a Envíos con ella abierta */
  onEnviada: (remesaId: string) => void
  /** Se ha elegido otro envío o propuesta en la lista (para recordarlo, sin tocar el servidor) */
  onElegirRemesa?: (remesaId: string | null) => void
  /** «← Todos»: la vuelta al panel de todos los clientes (agencia), en la misma fila que el selector */
  volverATodos?: string
}

const SECCION: Record<SeccionCliente, { texto: string; icono: typeof Package }> = {
  hoy: { texto: 'Hoy', icono: Gauge },
  como_vamos: { texto: 'Cómo vamos', icono: Activity },
  planificador: { texto: 'Reponer', icono: Target },
  resumen: { texto: 'Resumen', icono: LayoutDashboard },
  stock: { texto: 'Stock', icono: Boxes },
  ventas: { texto: 'Ventas', icono: BarChart3 },
  reposicion: { texto: 'Plan detallado', icono: RefreshCcw },
  fba: { texto: 'Mandar a FBA', icono: Truck },
  envios: { texto: 'Enviados', icono: Package },
  lotes: { texto: 'Lotes', icono: GanttChartSquare },
  propuestas: { texto: 'Pedidos', icono: ClipboardList },
  base: { texto: 'Base de datos', icono: Database },
  ficha: { texto: 'Ficha', icono: NotebookPen },
  multiplos: { texto: 'Múltiplos', icono: Layers },
  almacenes: { texto: 'Almacenes', icono: Warehouse },
}

/** Qué hay en cada sección, en una frase: va debajo de las pestañas para que nadie tenga que adivinarlo */
const AYUDA: Record<SeccionCliente, { agencia: string; cliente?: string }> = {
  hoy: { agencia: 'Cuándo tiene que salir el próximo envío, qué se agota primero, qué va de camino y cuánto tiempo lleva el stock en Amazon.' },
  como_vamos: { agencia: '¿Estamos reponiendo bien? Días con stock, ventas perdidas, si acierta la previsión, si llegan los envíos y si mejora o empeora.' },
  ficha: { agencia: 'Los tiempos de envío del cliente (de aquí salen todas las fechas) y las anotaciones del equipo.' },
  multiplos: { agencia: 'Los productos que solo se mandan de N en N (cajas cerradas, palés): el plan y las propuestas nunca mandan ni más ni menos.' },
  almacenes: { agencia: 'El stock de Amazon en cada país o estado y en cada almacén (Europa, EE. UU. y México), cuántos días le dura y lo que Amazon mueve de un almacén a otro.' },
  planificador: { agencia: 'Qué mandar a Amazon, cuándo y cuánto dinero hace falta. Marca los productos y crea la propuesta en un clic.' },
  resumen: { agencia: 'Cómo está el cliente hoy: stock, ventas, envíos en marcha y lo que pide atención.', cliente: 'Cómo está tu cuenta hoy: stock, ventas y envíos en marcha.' },
  stock: { agencia: 'Lo que hay en Amazon y cuánto tiempo lleva allí (antigüedad y coste de almacenaje).', cliente: 'Lo que tienes en Amazon y cuánto tiempo lleva allí.' },
  ventas: { agencia: 'A qué ritmo se vende cada producto y qué productos tiran más.', cliente: 'A qué ritmo se vende cada producto.' },
  reposicion: { agencia: 'El plan con todo detalle: plazos, cobertura, ajustes por producto y la revisión de la IA.' },
  fba: { agencia: 'Qué productos que hoy van por FBM convendría mandar a FBA: visitas, Buy Box, precio de compra, tarifas y lo que ganarías. Marca y crea la propuesta.' },
  envios: {
    agencia: 'Lo que ya ha salido hacia Amazon: seguimiento, lo recibido y lo vendido de cada envío. Entran solos desde Seller Central cada media hora.',
    cliente: 'Cada envío a Amazon: lo que ha llegado, lo que se ha vendido y lo que queda. Se vende primero lo que entró antes (FIFO).',
  },
  lotes: { agencia: 'Cómo se va vaciando cada envío con el tiempo (lo primero que entra es lo primero que se vende).' },
  propuestas: { agencia: 'Los envíos que se están preparando: borrador → aprobada → encajando → lista. Con la lista se descargan los dos Excel para Seller Central.', cliente: 'Los envíos que estamos preparando contigo: revisar, aprobar y encajar.' },
  base: { agencia: 'El catálogo del cliente: referencia, color y talla de cada SKU.' },
}

/**
 * Las secciones que ve quien mira, en orden (reposición solo la agencia; base si hay catálogo).
 * Un cliente que solo mira (fba_accesos.puede_editar = false, el del portal de clientes) ve «Mi stock», «Ventas» (Raúl, 11 dic 2026) y «FIFO»
 * (18 dic 2026): la lista de sus envíos con el detalle de cada uno, sin botones que cambien nada (puedeEditar = false);
 * el que crea y corrige remesas sigue con envíos y propuestas, que es donde trabaja.
 */
export function seccionesDe(sesion: Pick<SesionRemesas, 'actor'>, cliente: Pick<ClienteRemesas, 'tieneCatalogo' | 'estudioFba' | 'puedeEditar'>): SeccionCliente[] {
  if (sesion.actor !== 'agencia' && !cliente.puedeEditar) return ['stock', 'ventas', 'envios']
  // La agencia ya no tiene «Resumen» (lo sustituye «Hoy»); conserva ventas, reposicion y lotes, que se abren desde dentro
  const todas: SeccionCliente[] =
    sesion.actor === 'agencia'
      ? ['hoy', 'como_vamos', 'planificador', 'propuestas', 'envios', 'stock', 'almacenes', 'multiplos', 'ficha', 'fba', 'base', 'ventas', 'reposicion', 'lotes']
      : ['resumen', 'stock', 'ventas', 'propuestas', 'envios', 'lotes', 'base']
  return todas.filter((s) => (s !== 'base' || cliente.tieneCatalogo) && (s !== 'fba' || cliente.estudioFba === true))
}

/** Las secciones SIN pestaña propia y la pestaña que encienden (la de su sitio) */
const PESTANA_DE: Partial<Record<SeccionCliente, SeccionCliente>> = { envios: 'propuestas', lotes: 'propuestas', reposicion: 'planificador' }

/** Las pestañas que se ven, en orden. «Pedidos» (propuestas) junta propuestas y envíos; la agencia ve las ventas desde Hoy y Stock */
export function pestanasDe(sesion: Pick<SesionRemesas, 'actor'>, cliente: Pick<ClienteRemesas, 'tieneCatalogo' | 'estudioFba' | 'puedeEditar'>): SeccionCliente[] {
  const posibles = seccionesDe(sesion, cliente)
  const sinPestana = (s: SeccionCliente) => (PESTANA_DE[s] !== undefined && posibles.includes(PESTANA_DE[s]!)) || (s === 'ventas' && sesion.actor === 'agencia')
  return posibles.filter((s) => !sinPestana(s))
}

/** La pestaña que se enciende con una sección */
export function pestanaDe(seccion: SeccionCliente, pestanas: readonly SeccionCliente[]): SeccionCliente {
  if (pestanas.includes(seccion)) return seccion
  if (seccion === 'ventas' && pestanas.includes('stock')) return 'stock'
  const padre = PESTANA_DE[seccion]
  return padre && pestanas.includes(padre) ? padre : seccion
}

/** ¿Esta sección usa el panel que calcula la página? (D25) */
export const seccionConPanel = (s: SeccionCliente): boolean => s === 'envios' || s === 'propuestas'

export function EspacioCliente({
  sesion,
  cliente,
  clientes,
  seccion,
  onSeccion,
  onCliente,
  cambiando = null,
  panel,
  remesaAbierta,
  hoy,
  callbacks,
  enviosNuevos,
  conexionId,
  onNuevaPropuesta,
  onTraer,
  onPedirCajas,
  onEnviada,
  onElegirRemesa,
  volverATodos,
}: EspacioClienteProps) {
  const esAgencia = sesion.actor === 'agencia'
  const puedeEditar = cliente.puedeEditar
  const conIa = esAgencia && puedeEditar
  const nuevos = nuevosDe(enviosNuevos, cliente.id, puedeEditar)
  const panelDeEste = panel && panel.clienteId === cliente.id ? panel : null

  // Las cuentas de las pestañas: del panel si está (al día), si no de los contadores de la página
  const cuentas = useMemo(() => {
    if (!panelDeEste) return { envios: cliente.contadores.envios, propuestas: cliente.contadores.propuestas }
    return { envios: panelDeEste.remesas.filter(esEnvio).length, propuestas: panelDeEste.remesas.filter(esPropuesta).length }
  }, [panelDeEste, cliente.contadores])

  const pestanas = pestanasDe(sesion, cliente)
  /** El cliente que solo mira tiene los envíos en su propia pestaña, «FIFO» (en los demás, «Enviados» va dentro de «Pedidos») */
  const fifo = (s: SeccionCliente) => s === 'envios' && !esAgencia && !puedeEditar
  const opciones: Array<Opcion<SeccionCliente>> = pestanas.map((s) => ({
    id: s,
    texto: s === 'stock' && !esAgencia ? 'Mi stock' : fifo(s) ? 'FIFO' : SECCION[s].texto,
    icono: fifo(s) ? Layers : SECCION[s].icono,
    ...(s === 'propuestas' && cuentas.propuestas > 0 ? { cuenta: cuentas.propuestas } : {}),
    ...(fifo(s) && cuentas.envios > 0 ? { cuenta: cuentas.envios } : {}),
  }))
  const activa = pestanaDe(seccion, pestanas)
  /** Dentro de «Pedidos»: en preparación (propuestas) o enviados (envíos) */
  const enPedidos = activa === 'propuestas' && (seccion === 'propuestas' || seccion === 'envios' || seccion === 'lotes')

  /**
   * «VOLVER ATRÁS» DESDE ENVÍOS (enviada → lista, D19): la remesa deja de ser un envío y pasa a Propuestas. Tras el `router.refresh()` de la
   * BarraAcciones, si el envío que se estaba mirando aparece ahora como propuesta, se salta a Propuestas con ella abierta (si no, la lista
   * de Envíos la perdía de vista y enseñaba otra). Solo en la TRANSICIÓN: un enlace viejo a una propuesta no mueve a nadie.
   */
  const mirandoEnvio = useRef<string | null>(seccion === 'envios' ? remesaAbierta : null)
  useEffect(() => {
    if (seccion === 'envios' && remesaAbierta) mirandoEnvio.current = remesaAbierta
  }, [seccion, remesaAbierta])
  const estadoAntes = useRef<Map<string, boolean>>(new Map())
  useEffect(() => {
    if (!panelDeEste) return
    const antes = estadoAntes.current
    estadoAntes.current = new Map(panelDeEste.remesas.map((r) => [r.id, esEnvio(r)]))
    if (seccion !== 'envios' || antes.size === 0) return
    const vueltas = panelDeEste.remesas.filter((r) => antes.get(r.id) === true && esPropuesta(r)).map((r) => r.id)
    // La que se miraba; si no se había elegido ninguna (se veía la de por defecto), la única que ha vuelto
    const id = mirandoEnvio.current && vueltas.includes(mirandoEnvio.current) ? mirandoEnvio.current : !mirandoEnvio.current && vueltas.length === 1 ? vueltas[0] : null
    if (id) callbacks.onIrA('cliente', 'propuestas', { cliente: cliente.id, remesa: id })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [panelDeEste])

  const elegirEnvio = (id: string | null) => {
    if (seccion === 'envios') mirandoEnvio.current = id
    onElegirRemesa?.(id)
  }

  // «Leer de Amazon» (solo admin: gasta cupo de informes). Al acabar, la pantalla se vuelve a leer
  const lector = useLeerDeAmazon(cliente.id)
  const leerAmazon = sesion.esAdmin && conexionId ? () => lector.leer(conexionId) : undefined

  const accionesCliente = (
    <>
      {/* «Importar pedidos» ya no está aquí (16 dic 2026): los envíos entran solos cada media hora (lib/fba/importar-solo.ts). Lo que no entra
          solo se ve en el aviso de Envíos, y el diálogo sigue en «Buscar envíos en Amazon», al pie de la lista */}
      {puedeEditar && seccion !== 'propuestas' && (
        <Boton variante={conIa ? 'secundario' : 'primario'} tamano="sm" icono={Plus} onClick={onNuevaPropuesta} title="Eliges tú qué mandar, producto a producto">
          Nueva propuesta
        </Boton>
      )}
      {conIa && seccion !== 'propuestas' && (
        <Boton
          variante="primario"
          tamano="sm"
          icono={Sparkles}
          onClick={() => callbacks.onPropuestaAMedida(cliente.id)}
          title="La IA mira el inventario, las ventas y lo que ya va de camino y propone qué mandar. Se revisa antes de crearla"
        >
          Propuesta a medida (IA)
        </Boton>
      )}
    </>
  )
  const hayAcciones = puedeEditar

  return (
    <div className="flex min-w-0 flex-col gap-4">
      {/* ================= CLIENTE Y SUS ACCIONES ================= */}
      {(clientes.length > 1 || hayAcciones || volverATodos) && (
        <div className="flex min-w-0 flex-col gap-2 lg:flex-row lg:items-center lg:gap-3">
          <div className="flex min-w-0 flex-1 items-center gap-2">
            {volverATodos && (
              <Link
                href={volverATodos}
                title="Todos los clientes"
                className="inline-flex h-9 shrink-0 items-center gap-1 rounded-[10px] border border-[var(--ls-linea)] pl-1.5 pr-2.5 text-[12.5px] font-medium text-[var(--ls-t3)] transition-colors hover:border-[var(--ls-linea2)] hover:bg-[var(--ls-sup2)] hover:text-[var(--ls-t1)]"
              >
                <ChevronLeft className="h-4 w-4" aria-hidden /> Todos
              </Link>
            )}
            {clientes.length > 1 ? (
              <SelectorDeCliente clientes={clientes} activo={cliente.id} onElegir={onCliente} cargando={cambiando} nuevos={enviosNuevos} />
            ) : (
              <p className="min-w-0 flex-1 truncate text-[15px] font-semibold text-[var(--ls-t1)]">{cliente.nombre}</p>
            )}
          </div>
          {hayAcciones && (
            // En el móvil la fila se desliza de lado dentro de su ancho: nada ensancha la página
            <div className="ls-sin-barra -mx-4 flex min-w-0 items-center gap-2 overflow-x-auto px-4 pb-px sm:mx-0 sm:px-0 lg:shrink-0 lg:overflow-visible">
              {accionesCliente}
            </div>
          )}
        </div>
      )}

      {/* ================= SECCIONES ================= */}
      <Pestanas
        etiqueta={`Secciones de ${cliente.nombre}`}
        opciones={opciones}
        valor={activa}
        onCambio={(s) => {
          // Pulsar «Pedidos» estando ya dentro (en Enviados o en Lotes) no cambia nada; desde fuera, a lo que se está preparando
          if (s === 'propuestas' && enPedidos) return
          onSeccion(s)
        }}
        acento="remesas"
        idPanel="panel-seccion-cliente"
      />
      {/* La línea de ayuda solo para el cliente (16 dic 2026: a la agencia le sobraba encima de cada pestaña) */}
      {(!esAgencia || (enPedidos && seccionesDe(sesion, cliente).includes('envios'))) && (
      <div className="-mt-1 flex min-w-0 flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        {!esAgencia ? (
          <p className="flex min-w-0 items-start gap-2 text-[12.5px] leading-[1.5] text-[var(--ls-t3)]">
            <Info className="mt-[3px] h-3.5 w-3.5 shrink-0 text-[var(--ls-mod-remesas)]" aria-hidden />
            <span className="min-w-0">{AYUDA[seccion].cliente || AYUDA[seccion].agencia}</span>
          </p>
        ) : (
          <span />
        )}
        {enPedidos && seccionesDe(sesion, cliente).includes('envios') && (
          <Segmentado<SeccionCliente>
            etiqueta="Qué pedidos ver"
            tamano="sm"
            className="shrink-0 self-start sm:self-auto"
            valor={seccion === 'lotes' ? 'envios' : seccion}
            onCambio={onSeccion}
            opciones={[
              { id: 'propuestas', texto: 'En preparación', icono: ClipboardList, ...(cuentas.propuestas > 0 ? { cuenta: cuentas.propuestas } : {}) },
              { id: 'envios', texto: 'Enviados', icono: PackageCheck, ...(cuentas.envios > 0 ? { cuenta: cuentas.envios } : {}) },
            ]}
          />
        )}
      </div>
      )}

      <motion.div
        key={`${cliente.id}:${seccion}`}
        id="panel-seccion-cliente"
        role="tabpanel"
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
        className={cx('min-w-0', cambiando && cambiando !== cliente.id && 'opacity-70 transition-opacity')}
      >
        {seccion === 'hoy' && esAgencia && <HoyCliente sesion={sesion} cliente={cliente} callbacks={callbacks} />}
        {seccion === 'como_vamos' && esAgencia && <ComoVamosCliente cliente={cliente} callbacks={callbacks} />}
        {seccion === 'ficha' && esAgencia && <FichaCliente sesion={sesion} cliente={cliente} />}
        {seccion === 'multiplos' && esAgencia && <VistaMultiplos cliente={cliente} />}
        {seccion === 'almacenes' && esAgencia && <VistaAlmacenes cliente={cliente} />}
        {seccion === 'planificador' && esAgencia && <VistaPlanificador sesion={sesion} cliente={cliente} callbacks={callbacks} onLeerAmazon={leerAmazon} leyendo={lector.leyendo} />}
        {seccion === 'resumen' && <ResumenCliente sesion={sesion} cliente={cliente} hoy={hoy} callbacks={callbacks} />}
        {seccion === 'stock' && <PanelInventario sesion={sesion} cliente={cliente} hoy={hoy} callbacks={callbacks} />}
        {seccion === 'ventas' && <VistaVentas sesion={sesion} cliente={cliente} onLeerAmazon={leerAmazon} leyendo={lector.leyendo} />}
        {seccion === 'reposicion' && esAgencia && <VistaReposicion sesion={sesion} cliente={cliente} {...callbacks} onLeerAmazon={leerAmazon} leyendo={lector.leyendo} />}
        {seccion === 'fba' && esAgencia && cliente.estudioFba && <EstudioFbaRemesas cliente={cliente} callbacks={callbacks} />}
        {seccion === 'lotes' && <VistaLotes clienteId={cliente.id} hoy={hoy} onAbrirEnvio={(remesaId) => callbacks.onIrA('cliente', 'envios', { cliente: cliente.id, remesa: remesaId })} />}
        {seccion === 'base' && cliente.tieneCatalogo && <VistaBaseDeDatos cliente={cliente} sesion={sesion} />}

        {seccionConPanel(seccion) &&
          (!panelDeEste ? (
            <CargandoPanel nombre={cliente.nombre} que={seccion === 'envios' ? 'los envíos' : 'las propuestas'} />
          ) : seccion === 'envios' ? (
            <SeccionEnvios
              cliente={cliente}
              sesion={sesion}
              panel={panelDeEste}
              remesaAbierta={remesaAbierta}
              enviosNuevos={nuevos}
              onImportar={() => callbacks.onImportarPedidos(cliente.id)}
              onTraer={onTraer}
              onElegir={elegirEnvio}
            />
          ) : (
            <SeccionPropuestas
              sesion={sesion}
              cliente={cliente}
              panel={panelDeEste}
              remesaAbierta={remesaAbierta}
              hoy={panelDeEste.hoy}
              onNueva={onNuevaPropuesta}
              onNuevaIa={conIa ? () => callbacks.onPropuestaAMedida(cliente.id) : undefined}
              onPedirCajas={onPedirCajas}
              onEnviada={onEnviada}
              onElegir={onElegirRemesa}
            />
          ))}
      </motion.div>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Carga del panel                                                     */
/* ------------------------------------------------------------------ */

function CargandoPanel({ nombre, que }: { nombre: string; que: string }) {
  return (
    <div className="flex flex-col gap-3" role="status" aria-live="polite">
      <p className="flex items-center gap-2 text-[12.5px] text-[var(--ls-t3)]">
        <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden />
        Leyendo {que} de {nombre}…
      </p>
      <div className="grid min-w-0 grid-cols-1 gap-4 lg:grid-cols-[minmax(280px,320px)_minmax(0,1fr)]">
        <div className="h-[260px] animate-pulse rounded-[14px] bg-[var(--ls-sup)] motion-reduce:animate-none" />
        <div className="hidden h-[360px] animate-pulse rounded-[14px] bg-[var(--ls-sup)] motion-reduce:animate-none lg:block" />
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Propuestas: lista + espacio de la propuesta                          */
/* ------------------------------------------------------------------ */

function SeccionPropuestas({
  sesion,
  cliente,
  panel,
  remesaAbierta,
  hoy,
  onNueva,
  onNuevaIa,
  onPedirCajas,
  onEnviada,
  onElegir,
}: {
  sesion: SesionRemesas
  cliente: ClienteRemesas
  panel: PanelRemesas
  remesaAbierta: string | null
  hoy: string
  onNueva: () => void
  onNuevaIa?: () => void
  onPedirCajas: (remesaId: string) => void
  onEnviada: (remesaId: string) => void
  onElegir?: (remesaId: string | null) => void
}) {
  const propuestas = useMemo(() => panel.remesas.filter(esPropuesta), [panel.remesas])
  const [elegida, setElegida] = useState<string | null>(remesaAbierta)

  /**
   * SE PONE AL DÍA SOLA (17 dic 2026, Raúl): si el cliente acepta la propuesta, cambia cantidades, encaja o termina —o lo hace un compañero—,
   * se relee el panel (y con él las cajas de la que está abierta) sin tener que recargar. Los editores con cambios sin guardar no se pisan: el
   * de cajas y el del boceto solo toman lo nuevo si no hay nada a medias. Lo que pasa se cuenta en una línea abajo; los guardados automáticos
   * del cliente, como mucho uno cada 5 minutos por envío. Solo la agencia: el cliente de fuera trabaja en su enlace.
   */
  const router = useRouter()
  const contados = useRef(new Map<string, number>())
  usePulsoDeRemesas(sesion.actor === 'agencia' ? cliente.id : null, (cambio, { primero }) => {
    invalidarRemesas(cliente.id)
    router.refresh()
    // Las tarjetas que leen lo suyo (el enlace del cliente, el historial) se vuelven a pedir
    window.dispatchEvent(new CustomEvent('remesas:cambio', { detail: { remesaId: cambio?.remesaId ?? null } }))
    if (primero || !cambio || !tocaContarlo(cambio, contados.current, Date.now())) return
    const envio = panel.remesas.find((r) => r.id === cambio.remesaId)?.nombre?.trim()
    toast(cambio.que, { id: `pulso:${cambio.remesaId}:${cambio.accion}`, description: [cambio.quien, envio ? `«${envio}»` : null].filter(Boolean).join(' · ') })
  })
  // En el móvil, ¿se ve el detalle (y no la lista)? Al llegar con ?remesa= de una propuesta, sí
  const [abierto, setAbierto] = useState<boolean>(() => !!remesaAbierta && propuestas.some((r) => r.id === remesaAbierta))
  const raiz = useRef<HTMLDivElement>(null)
  const scrollDeLaLista = useRef(0)

  // Si cambia la remesa pedida (una nueva recién creada, un enlace), se abre
  useEffect(() => {
    if (!remesaAbierta || !propuestas.some((r) => r.id === remesaAbierta)) return
    setElegida(remesaAbierta)
    setAbierto(true)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [remesaAbierta, propuestas.length])

  /**
   * LA ELEGIDA, DERIVADA Y NO CORREGIDA: si todavía no está en el panel (acaba de crearse y el servidor no ha contestado) se enseña la
   * primera, sin tocar la elección; cuando lleguen los datos, la elegida está ahí y se abre sola.
   */
  const propuesta: RemesaDePanel | null = propuestas.find((r) => r.id === elegida) ?? propuestas[0] ?? null

  // Las cajas de una propuesta que se está encajando llegan por la URL: es lo único que obliga a ir al servidor al elegir una. Se pide UNA
  // vez por propuesta y paso (la clave lo recuerda): si el servidor no las trae, no se queda preguntando en bucle.
  const cajasPedidas = useRef<string | null>(null)
  const clave = propuesta ? `${propuesta.id}:${propuesta.estado}` : null
  const cajasLlegadas = panel.cajasDe?.remesaId ?? null
  useEffect(() => {
    if (!propuesta || !clave) return
    const necesitaCajas = propuesta.estado === 'encajando' || propuesta.estado === 'lista'
    if (!necesitaCajas || cajasLlegadas === propuesta.id || cajasPedidas.current === clave) return
    cajasPedidas.current = clave
    onPedirCajas(propuesta.id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clave, cajasLlegadas])

  // D25: si las propuestas del panel cambian (aprobar, encajar, enviar, borrar…), la memoria de las rutas nuevas de este cliente ya no vale
  const firma = useMemo(() => propuestas.map((r) => `${r.id}:${r.estado}:${r.version ?? ''}`).join('|'), [propuestas])
  const firmaAnterior = useRef(firma)
  useEffect(() => {
    if (firmaAnterior.current === firma) return
    firmaAnterior.current = firma
    invalidarRemesas(cliente.id)
  }, [firma, cliente.id])

  const esMovil = () => typeof window !== 'undefined' && !window.matchMedia('(min-width: 1024px)').matches

  function elegir(id: string) {
    setElegida(id)
    onElegir?.(id)
    if (!esMovil()) return
    scrollDeLaLista.current = window.scrollY
    setAbierto(true)
    // La ventana sube al principio de la sección (no scrollIntoView: movía también contenedores con scroll)
    requestAnimationFrame(() => {
      const top = raiz.current ? raiz.current.getBoundingClientRect().top + window.scrollY - 72 : 0
      window.scrollTo({ top: Math.max(0, top), behavior: 'auto' })
    })
  }

  function volver() {
    setAbierto(false)
    const y = scrollDeLaLista.current
    requestAnimationFrame(() => window.scrollTo({ top: y, behavior: 'auto' }))
  }

  // Sin ninguna: solo la lista, con su estado vacío y sus botones (dos «No hay ninguna propuesta» lado a lado no dicen nada más)
  if (propuestas.length === 0) {
    return (
      <div className="mx-auto w-full min-w-0 max-w-[560px]">
        <ListaPropuestas propuestas={propuestas} sesion={sesion} cliente={cliente} seleccionada={null} onElegir={elegir} hoy={hoy} onNueva={onNueva} onNuevaIa={onNuevaIa} />
      </div>
    )
  }

  return (
    <div ref={raiz} className="grid min-w-0 grid-cols-1 gap-4 lg:grid-cols-[minmax(280px,340px)_minmax(0,1fr)] lg:items-start">
      <div className={cx('min-w-0 lg:sticky lg:top-4 lg:max-h-[calc(100vh-2rem)] lg:overflow-y-auto lg:pr-1', abierto && 'hidden lg:block')}>
        <ListaPropuestas
          propuestas={propuestas}
          sesion={sesion}
          cliente={cliente}
          seleccionada={propuesta?.id ?? null}
          onElegir={elegir}
          hoy={hoy}
          onNueva={onNueva}
          onNuevaIa={onNuevaIa}
        />
      </div>

      <section aria-label="Detalle de la propuesta" className={cx('min-w-0', !abierto && 'hidden lg:block', abierto && 'ls-aparecer lg:animate-none')}>
        {propuesta ? (
          <EspacioPropuesta
            key={propuesta.id}
            remesa={propuesta}
            sesion={sesion}
            cliente={cliente}
            cajas={panel.cajasDe?.remesaId === propuesta.id ? panel.cajasDe.datos : null}
            hoy={hoy}
            onEnviada={onEnviada}
            onVolver={volver}
          />
        ) : (
          <div className="rounded-[14px] border border-dashed border-[var(--ls-linea2)] bg-[var(--ls-sup)]">
            <EstadoVacio
              icono={ClipboardList}
              acento="remesas"
              titulo="No hay ninguna propuesta"
              descripcion="Se propone qué mandar, el cliente lo aprueba, etiqueta y encaja, y la agencia crea el envío en Amazon. Cuando está enviada pasa a Envíos."
            />
          </div>
        )}
      </section>
    </div>
  )
}
