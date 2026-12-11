import { NextResponse } from 'next/server'
import { sesionDePortal } from '@/lib/portal/servidor'
import { resumenDelInicio } from '@/lib/portal/inicio-servidor'

/** LAS CIFRAS DEL INICIO DE UN CLIENTE (portal): cada panel con lo suyo, solo de lo que tiene dado (lib/portal/inicio-servidor.ts) */
export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'
export const maxDuration = 60

const sinCache = { 'Cache-Control': 'no-store' }

export async function GET() {
  try {
    const a = await sesionDePortal()
    if (!a) return NextResponse.json({ error: 'Tu sesión ha caducado o tu acceso está desactivado.' }, { status: 401, headers: sinCache })
    return NextResponse.json(await resumenDelInicio(a), { headers: sinCache })
  } catch (e) {
    console.error('[portal/inicio]', e)
    return NextResponse.json({ error: 'No se han podido leer las cifras.' }, { status: 500, headers: sinCache })
  }
}
