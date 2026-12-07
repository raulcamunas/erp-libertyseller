import 'server-only'
import { createServiceClient } from '@/lib/supabase/service'
import { isMissingSchema } from '@/lib/plataforma/eventos'
import type { Enfoque, TipoInforme } from './tipos'

/**
 * LA CONFIGURACIÓN DE INFORMES DE CADA CLIENTE (migración 377). SOLO SERVIDOR.
 *
 * Sin fila, el cliente recibe los tres informes y su enfoque sale del modelo de negocio de la cuenta (amazon_clients.modelo_negocio, el que se pone
 * en Amazon API: marca_propia → marca propia, arbitraje → reventa, mix → mixto). Sin la 377, todo como si no hubiera filas.
 */
export interface ConfigDeCliente {
  amazonClientId: string
  /** null = el del modelo de negocio */
  enfoque: Enfoque | null
  /** El que se usa: el elegido o el del modelo de negocio */
  enfoqueEfectivo: Enfoque
  /** El del modelo de negocio de la cuenta (para enseñar «según la cuenta») */
  enfoqueDeLaCuenta: Enfoque
  activo: boolean
  semanal: boolean
  quincenal: boolean
  mensual: boolean
}

const DESDE_MODELO: Record<string, Enfoque> = { marca_propia: 'marca_propia', arbitraje: 'reventa', mix: 'mixto' }

export async function configuraciones(clientes: readonly string[]): Promise<{ porCliente: Map<string, ConfigDeCliente>; falta377: boolean }> {
  const s = createServiceClient()
  const [{ data: modelos }, cfg] = await Promise.all([
    clientes.length ? s.from('amazon_clients').select('id, modelo_negocio').in('id', [...clientes]) : Promise.resolve({ data: [] }),
    clientes.length ? s.from('informes_config').select('amazon_client_id, enfoque, activo, semanal, quincenal, mensual').in('amazon_client_id', [...clientes]) : Promise.resolve({ data: [], error: null }),
  ])
  const falta377 = Boolean(cfg.error && isMissingSchema(cfg.error))
  if (cfg.error && !falta377) throw cfg.error
  const modelo = new Map(((modelos ?? []) as Array<{ id: string; modelo_negocio: string | null }>).map((m) => [m.id, DESDE_MODELO[m.modelo_negocio ?? ''] ?? 'mixto']))
  const filas = new Map(((cfg.data ?? []) as Array<{ amazon_client_id: string; enfoque: Enfoque | null; activo: boolean; semanal: boolean; quincenal: boolean; mensual: boolean }>).map((f) => [f.amazon_client_id, f]))
  const porCliente = new Map<string, ConfigDeCliente>()
  for (const id of clientes) {
    const f = filas.get(id)
    const deLaCuenta = modelo.get(id) ?? 'mixto'
    porCliente.set(id, {
      amazonClientId: id,
      enfoque: f?.enfoque ?? null,
      enfoqueEfectivo: f?.enfoque ?? deLaCuenta,
      enfoqueDeLaCuenta: deLaCuenta,
      activo: f?.activo ?? true,
      semanal: f?.semanal ?? true,
      quincenal: f?.quincenal ?? true,
      mensual: f?.mensual ?? true,
    })
  }
  return { porCliente, falta377 }
}

export async function guardarConfig(amazonClientId: string, c: Partial<Pick<ConfigDeCliente, 'enfoque' | 'activo' | 'semanal' | 'quincenal' | 'mensual'>>, userId: string): Promise<void> {
  const fila: Record<string, unknown> = { amazon_client_id: amazonClientId, updated_at: new Date().toISOString(), updated_by: userId }
  if ('enfoque' in c) fila.enfoque = c.enfoque && ['marca_propia', 'reventa', 'mixto'].includes(c.enfoque) ? c.enfoque : null
  for (const k of ['activo', 'semanal', 'quincenal', 'mensual'] as const) if (typeof c[k] === 'boolean') fila[k] = c[k]
  const { error } = await createServiceClient().from('informes_config').upsert(fila, { onConflict: 'amazon_client_id' })
  if (error) throw error
}

/** ¿Recibe este cliente ese tipo de informe? */
export const recibe = (c: ConfigDeCliente | undefined, tipo: TipoInforme) => !c || (c.activo && c[tipo])

/** El buzón desde el que salen los correos de los informes (null = el de quien envía) */
export async function buzonDeEnvio(): Promise<string | null> {
  const { data, error } = await createServiceClient().from('informes_ajustes').select('buzon_envio').eq('id', 1).maybeSingle()
  if (error) {
    if (isMissingSchema(error)) return null
    throw error
  }
  return (data as { buzon_envio: string | null } | null)?.buzon_envio ?? null
}

export async function ponerBuzonDeEnvio(buzonId: string | null, userId: string): Promise<void> {
  const { error } = await createServiceClient().from('informes_ajustes').upsert({ id: 1, buzon_envio: buzonId, updated_at: new Date().toISOString(), updated_by: userId }, { onConflict: 'id' })
  if (error) throw error
}
