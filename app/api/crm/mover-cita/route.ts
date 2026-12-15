import { NextResponse, type NextRequest } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { getUserProfile } from '@/lib/supabase/get-user-profile'
import { alcanceDelCrmDe } from '@/lib/crm/acceso-servidor'

/**
 * «MOVER A CRM CLIENTES» DESDE LA FICHA DE UNA CITA DE LA AGENDA.
 * ===============================================================
 * Desde la migración 396 el CRM de clientes solo enseña lo que el equipo mete: la ficha que crea sola cada cita nace oculta (`en_crm = false`). Este botón la pasa al CRM.
 *
 *   GET  ?cita=<id>         → { puede, enCrm, clienteId }   (para pintar el botón, o «Ver en CRM clientes» si ya está)
 *   POST { cita: <id> }     → { clienteId }
 *
 * Va con la sesión de quien pulsa, NO con la clave de servicio: la RLS del CRM (212, 261) decide igual que en la pantalla del CRM. Encima se mira el alcance para no ofrecer el
 * botón a quien no entra en el CRM (un comercial que solo agenda).
 *
 * Al moverla: queda en el CRM, si estaba en «nuevo» pasa a «En seguimiento» (es lo que es: un lead que se va a trabajar) y, si quien la mueve es dirección, pasa a ser el
 * responsable (como la «Persona» del Notion). El comercial que agendó la cita no pierde nada: su comisión sale de la cita, no de esta ficha.
 */
export const dynamic = 'force-dynamic'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const SIN_CACHE = { 'Cache-Control': 'no-store' }
const fallo = (status: number, error: string) => NextResponse.json({ error }, { status, headers: SIN_CACHE })
const faltaLaColumna = (error: unknown) => (error as { code?: string } | null)?.code === '42703'

async function contexto() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return null
  const profile = await getUserProfile()
  if (!profile) return null
  const alcance = await alcanceDelCrmDe(profile.role, user.id)
  return { supabase, userId: user.id, alcance }
}

type Ficha = { id: string; en_crm: boolean; owner_id: string | null; stage: string }

export async function GET(request: NextRequest) {
  const cita = request.nextUrl.searchParams.get('cita') ?? ''
  if (!UUID.test(cita)) return fallo(400, 'Esa cita no existe.')
  const ctx = await contexto()
  if (!ctx) return fallo(401, 'Tienes que iniciar sesión.')
  if (!ctx.alcance.entra || !ctx.alcance.puedeMover) return NextResponse.json({ puede: false, enCrm: false, clienteId: null }, { headers: SIN_CACHE })

  const { data, error } = await ctx.supabase.from('crm_clients').select('id, en_crm, owner_id, stage').eq('appointment_id', cita).maybeSingle()
  if (error) {
    if (faltaLaColumna(error)) return NextResponse.json({ puede: false, enCrm: false, clienteId: null, falta: true }, { headers: SIN_CACHE })
    console.error('[mover-cita] no se pudo leer la ficha:', error)
    return fallo(500, 'No se ha podido leer la ficha del CRM.')
  }
  const ficha = data as Ficha | null
  // Quien solo ve los suyos solo puede mover la suya (si no es suya, ni la ve: la RLS la esconde)
  const puede = ctx.alcance.veTodos ? true : Boolean(ficha && ficha.owner_id === ctx.userId)
  return NextResponse.json({ puede, enCrm: Boolean(ficha?.en_crm), clienteId: ficha?.id ?? null }, { headers: SIN_CACHE })
}

export async function POST(request: NextRequest) {
  let cita = ''
  try {
    cita = String(((await request.json()) as { cita?: unknown })?.cita ?? '')
  } catch {
    return fallo(400, 'No se ha entendido lo que se ha mandado.')
  }
  if (!UUID.test(cita)) return fallo(400, 'Esa cita no existe.')
  const ctx = await contexto()
  if (!ctx) return fallo(401, 'Tienes que iniciar sesión.')
  if (!ctx.alcance.entra || !ctx.alcance.puedeMover) return fallo(403, 'No tienes acceso al CRM de clientes.')

  const { data: citaRow } = await ctx.supabase.from('appointments').select('id, is_external').eq('id', cita).maybeSingle()
  if (!citaRow) return fallo(404, 'Esa cita no existe.')
  if ((citaRow as { is_external: boolean }).is_external) return fallo(400, 'Es un evento importado de Google Calendar, no un lead.')

  const { data, error } = await ctx.supabase.from('crm_clients').select('id, en_crm, owner_id, stage').eq('appointment_id', cita).maybeSingle()
  if (error) {
    if (faltaLaColumna(error)) return fallo(409, 'Falta lanzar la migración 396 en Supabase.')
    console.error('[mover-cita] no se pudo leer la ficha:', error)
    return fallo(500, 'No se ha podido leer la ficha del CRM.')
  }
  const ficha = data as Ficha | null

  if (!ficha) {
    // Toda cita del ERP tiene su ficha (la crea el disparador de la 153); si faltara, se crea aquí
    if (!ctx.alcance.puedeAlta) return fallo(403, 'No puedes dar de alta clientes en el CRM.')
    const { data: nueva, error: errorAlta } = await ctx.supabase
      .from('crm_clients')
      .insert({ appointment_id: cita, owner_id: ctx.userId, stage: 'seguimiento', en_crm: true })
      .select('id')
      .single()
    if (errorAlta || !nueva) {
      console.error('[mover-cita] no se pudo crear la ficha:', errorAlta)
      return fallo(500, 'No se ha podido pasar al CRM.')
    }
    return NextResponse.json({ clienteId: (nueva as { id: string }).id }, { headers: SIN_CACHE })
  }

  if (!ctx.alcance.veTodos && ficha.owner_id !== ctx.userId) return fallo(403, 'Solo puedes mover tus propios clientes.')
  const cambios: Record<string, unknown> = { en_crm: true }
  if (ficha.stage === 'nuevo') cambios.stage = 'seguimiento'
  if (ctx.alcance.puedeImportes && !ficha.en_crm) cambios.owner_id = ctx.userId
  // `.select('id')` para saber cuántas filas se tocaron: una política que no deja actualizar no da error, deja 0 filas
  const { data: tocadas, error: errorCambio } = await ctx.supabase.from('crm_clients').update(cambios).eq('id', ficha.id).select('id')
  if (errorCambio || !tocadas || tocadas.length === 0) {
    console.error('[mover-cita] no se pudo mover:', errorCambio)
    return fallo(errorCambio ? 500 : 403, errorCambio ? 'No se ha podido pasar al CRM.' : 'Tu usuario no puede mover este cliente.')
  }
  return NextResponse.json({ clienteId: ficha.id }, { headers: SIN_CACHE })
}
