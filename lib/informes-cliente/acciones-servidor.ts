import 'server-only'
import * as XLSX from 'xlsx'
import { createServiceClient } from '@/lib/supabase/service'
import { cuentasDeCliente } from '@/lib/ads/cuenta'
import { NOMBRE_ACCION, clasificarAccion, desgloseDe, type AccionPpc, type FilaDelRegistro, type TipoAccion } from './acciones'

/**
 * LAS ACCIONES DE PUBLICIDAD DE UN PERIODO, del registro de cambios (ads_cambios_log, solo lo aplicado). SOLO SERVIDOR, solo lectura.
 * El informe guarda el resumen por tipo y una muestra; el Excel se hace al pedirlo, con TODAS (el registro del pasado no cambia).
 */

const DIA = 86_400_000
const masUnDia = (d: string) => new Date(Date.parse(`${d}T00:00:00Z`) + DIA).toISOString().slice(0, 10)

export interface AccionesLeidas {
  acciones: AccionPpc[]
  /** Por campaña tocada: qué tipo de acción y cuándo (para medir lo que vendió después) */
  campanas: Array<{ tipo: TipoAccion; campaignId: string; fecha: string }>
}

/** Las cuentas de publicidad en euros del cliente (las mismas que usa el informe) */
export async function perfilesDelCliente(amazonClientId: string): Promise<Array<{ id: string; pais: string | null }>> {
  return (await cuentasDeCliente(amazonClientId)).filter((a) => (a.moneda ?? 'EUR') === 'EUR').map((a) => ({ id: a.id, pais: a.pais ? a.pais.toUpperCase() : null }))
}

export async function leerAcciones(perfiles: ReadonlyArray<{ id: string; pais: string | null }>, desde: string, hasta: string): Promise<AccionesLeidas> {
  if (!perfiles.length) return { acciones: [], campanas: [] }
  const s = createServiceClient()
  const pais = new Map(perfiles.map((p) => [p.id, p.pais]))
  const filas: FilaDelRegistro[] = []
  for (let i = 0; i < 50_000; i += 1000) {
    const { data, error } = await s
      .from('ads_cambios_log')
      .select('creado_at, accion, entidad, campo, valor_anterior, valor_nuevo, motivo, nombre_campana, origen, perfil_id, campaign_id')
      .in('perfil_id', perfiles.map((p) => p.id))
      .eq('ok', true)
      .gte('creado_at', `${desde}T00:00:00Z`)
      .lt('creado_at', `${masUnDia(hasta)}T00:00:00Z`)
      .order('creado_at')
      .order('id')
      .range(i, i + 999)
    if (error) throw error
    const lote = (data ?? []) as FilaDelRegistro[]
    filas.push(...lote)
    if (lote.length < 1000) break
  }
  const acciones: AccionPpc[] = []
  const campanas: AccionesLeidas['campanas'] = []
  for (const f of filas) {
    const a = clasificarAccion(f, pais.get(f.perfil_id ?? '') ?? null)
    if (!a) continue
    acciones.push(a)
    if (f.campaign_id) campanas.push({ tipo: a.tipo, campaignId: String(f.campaign_id), fecha: a.fecha })
  }
  return { acciones, campanas }
}

/** El Excel con todas las acciones: una hoja de resumen y otra con una fila por acción */
export function excelDeAcciones(e: { cliente: string; periodo: string; acciones: readonly AccionPpc[] }): Buffer {
  const d = desgloseDe(e.acciones)
  const wb = XLSX.utils.book_new()
  const resumen: Array<Array<string | number>> = [
    [`Acciones de publicidad · ${e.cliente}`],
    [e.periodo],
    [],
    ['Tipo de acción', 'Cantidad'],
    ...d.porTipo.map((t) => [capital(NOMBRE_ACCION[t.tipo][1]), t.cantidad]),
    [],
    ['Total', d.total],
  ]
  const h1 = XLSX.utils.aoa_to_sheet(resumen)
  h1['!cols'] = [{ wch: 46 }, { wch: 12 }]
  XLSX.utils.book_append_sheet(wb, h1, 'Resumen')

  const cabecera = ['Fecha', 'País', 'Producto', 'Tipo de campaña', 'Acción', 'Sobre qué', 'Antes', 'Después', 'Motivo', 'Quién']
  const filas = [...e.acciones]
    .sort((a, b) => a.fecha.localeCompare(b.fecha))
    .map((a) => [a.fecha.split('-').reverse().join('/'), a.pais ?? '', a.producto, a.campana, capital(NOMBRE_ACCION[a.tipo][0]), a.objeto, a.antes ?? '', a.despues ?? '', a.motivo, a.quien])
  const h2 = XLSX.utils.aoa_to_sheet([cabecera, ...filas])
  h2['!cols'] = [{ wch: 11 }, { wch: 5 }, { wch: 34 }, { wch: 28 }, { wch: 30 }, { wch: 40 }, { wch: 14 }, { wch: 24 }, { wch: 70 }, { wch: 22 }]
  h2['!autofilter'] = { ref: `A1:J${filas.length + 1}` }
  XLSX.utils.book_append_sheet(wb, h2, 'Acciones')
  return XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer
}

const capital = (t: string) => t.charAt(0).toUpperCase() + t.slice(1)

/** El nombre del fichero: «acciones-publicidad-opinas-2026-11.xlsx» */
export function nombreDelExcel(cliente: string, desde: string, hasta: string): string {
  const limpio = cliente
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
  return `acciones-publicidad-${limpio || 'cliente'}-${desde}_${hasta}.xlsx`
}
