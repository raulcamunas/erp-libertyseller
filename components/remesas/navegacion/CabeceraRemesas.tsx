'use client'

import type { ReactNode } from 'react'
import { Columns3, RefreshCw, Store, Truck, type LucideIcon } from 'lucide-react'
import { Boton, CabeceraDeModulo, Pestanas, type Opcion } from '@/components/ui-ls'
import type { SesionRemesas, VistaRemesas } from '../comun/tipos-ui'

/**
 * LA CABECERA DE REMESAS A FBA (spec remesas-pro §1.2 y §1.3).
 *
 * `CabeceraDeModulo` con el acento del módulo, una entradilla que dice qué responde la vista abierta, «Actualizar» a la derecha y, debajo,
 * las vistas en `Pestanas`:
 *   agencia          Cliente · Tablero (Hoy, Plan y Alertas se quitaron el 16 dic 2026)
 *   cliente de fuera Mi stock y, si tiene varias cuentas, Mis cuentas (el tablero reducido, D39). Con una sola cuenta no hay pestañas.
 *
 * No navega: llama a `onVista`. En el móvil, al pasarla, el kit deja arriba una barra compacta con el título.
 *
 *   <CabeceraRemesas sesion vista vistas onVista subtitulo? actualizando? onActualizar? acciones? />
 */

export interface CabeceraRemesasProps {
  sesion: Pick<SesionRemesas, 'actor'>
  vista: VistaRemesas
  /** Las vistas que puede abrir quien mira, en orden */
  vistas: readonly VistaRemesas[]
  onVista: (v: VistaRemesas) => void
  /** Lo que se pinta bajo el título (por defecto, lo que responde la vista) */
  subtitulo?: ReactNode
  actualizando?: boolean
  /** Sin él no sale «Actualizar» */
  onActualizar?: () => void
  /** Más botones a la derecha */
  acciones?: ReactNode
}

const VISTA: Record<VistaRemesas, { agencia: string; cliente: string; icono: LucideIcon; responde: { agencia: string; cliente: string } }> = {
  cliente: {
    agencia: 'Cliente',
    cliente: 'Mi stock',
    icono: Store,
    responde: {
      agencia: 'Todo lo de un cliente: stock, ventas, reposición, envíos, lotes y propuestas',
      cliente: 'Tu stock en Amazon, tus ventas, tus envíos y tus propuestas',
    },
  },
  tablero: {
    agencia: 'Tablero',
    cliente: 'Mis cuentas',
    icono: Columns3,
    responde: { agencia: 'Los envíos vivos de cada cliente y las propuestas por fases', cliente: 'Los envíos de cada una de tus cuentas' },
  },
}

export function textoDeVista(v: VistaRemesas, actor: 'agencia' | 'cliente'): string {
  return VISTA[v][actor]
}

export function CabeceraRemesas({ sesion, vista, vistas, onVista, subtitulo, actualizando = false, onActualizar, acciones }: CabeceraRemesasProps) {
  const actor = sesion.actor
  const opciones: Array<Opcion<VistaRemesas>> = vistas.map((v) => ({ id: v, texto: VISTA[v][actor], icono: VISTA[v].icono }))

  return (
    <CabeceraDeModulo
      // Al imprimir la hoja va sola, sin la cabecera ni las pestañas
      className="print:hidden"
      icono={Truck}
      acento="remesas"
      titulo="Remesas a FBA"
      subtitulo={subtitulo ?? (VISTA[vista].responde[actor] || undefined)}
      acciones={
        acciones || onActualizar ? (
          <>
            {acciones}
            {onActualizar && (
              <Boton
                variante="secundario"
                tamano="sm"
                icono={RefreshCw}
                cargando={actualizando}
                onClick={onActualizar}
                disabled={actualizando}
                title="Vuelve a leer lo que hay en pantalla (no pregunta a Amazon)"
              >
                Actualizar
              </Boton>
            )}
          </>
        ) : undefined
      }
      debajo={vistas.length > 1 ? <Pestanas etiqueta="Vistas de Remesas" opciones={opciones} valor={vista} onCambio={onVista} acento="remesas" /> : undefined}
    />
  )
}
