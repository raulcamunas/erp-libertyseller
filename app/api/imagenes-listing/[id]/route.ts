import { NextResponse, type NextRequest } from 'next/server'
import { fail, requireAppAccess } from '@/lib/auth/api'
import {
  aplicarKit, borrarProyecto, cambiarProyecto, elegirEscena, fijarAmbiente, guardarKitDesde, guardarPlanEditado, guardarTextosDeIdioma, lanzarEscena, lanzarPlan, lanzarTodasLasEscenas,
  lanzarTraducciones, leerProyecto, proyectoCompleto, reescribirTextos,
} from '@/lib/imagenes-listing/servidor'
import { esIdioma, type Idioma } from '@/lib/imagenes-listing/idiomas'
import { IMAGENES, type ClaveDeEscena, type Diseno, type IdImagen, type Plan, type Proyecto } from '@/lib/imagenes-listing/tipos'

/**
 * IMÁGENES DE LISTING · UN PROYECTO. Con la casilla 'imagenes-listing'.
 *
 *   GET                                         → el proyecto, su plan, sus escenas y los enlaces firmados (12 h) de todo
 *   PATCH { nombre?, marca?, notas?, diseno?, imagenes?, plan?, traducciones? }   → guarda lo del editor (no gasta IA); traducciones = { fr: { textos, origen } }
 *                                                                               con SOLO las rutas cambiadas
 *   DELETE                                      → borra el proyecto con todas sus fotos y escenas
 *   POST { accion: 'generar', que: 'todo' | 'textos' | 'escenas' }        → lanza la IA en segundo plano (la pantalla pregunta cada pocos segundos)
 *   POST { accion: 'escena', clave, instruccion? }                         → rehace UNA escena (con lo que pida la persona)
 *   POST { accion: 'elegir', clave, ruta?, aprobado? }                     → la escena que vale de entre sus intentos; si un render sustituye a la foto
 *   POST { accion: 'textos', imagen, instruccion }                         → la IA reescribe solo los textos de una imagen (≈ 1 céntimo)
 *   POST { accion: 'kit', kitId | null }                                    → aplica un kit de marca (diseño, logo, marca) o lo desvincula
 *   POST { accion: 'guardar-kit', nombre?, kitId? }                         → guarda el diseño y el logo de este producto como kit (nuevo o pisando uno)
 *   POST { accion: 'ambiente', ruta }                                       → una escena de este producto pasa a ser el ambiente de su kit
 *   POST { accion: 'traducir', idiomas: ['fr', …], todo? }                  → traduce los textos (todos, o solo lo nuevo o cambiado en español; ≈ 3 céntimos)
 */
export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

const CLAVES_FIJAS = new Set(['render', 'foto2', 'foto4', 'pasos', 'aplus3', 'generico'])
const claveValida = (c: unknown): c is ClaveDeEscena => typeof c === 'string' && (CLAVES_FIJAS.has(c) || /^render-f[0-9a-z]{3,16}$/.test(c))

export async function GET(_: NextRequest, { params }: { params: { id: string } }) {
  const s = await requireAppAccess('imagenes-listing')
  if (s instanceof NextResponse) return s
  try {
    const p = await proyectoCompleto(params.id)
    if (!p) return fail(404, 'Ese proyecto no existe')
    return NextResponse.json(p)
  } catch (e) {
    return fail(500, (e as Error).message)
  }
}

export async function PATCH(request: NextRequest, { params }: { params: { id: string } }) {
  const s = await requireAppAccess('imagenes-listing')
  if (s instanceof NextResponse) return s
  const b = (await request.json().catch(() => ({}))) as {
    nombre?: string; marca?: string; notas?: string; diseno?: Diseno; imagenes?: Proyecto['imagenes']; plan?: Plan; sinPersonas?: boolean; asin?: string; busquedas?: string
    traducciones?: Record<string, { textos?: Record<string, unknown>; origen?: Record<string, unknown> }>
  }
  try {
    const ids = new Set<string>(IMAGENES.map((i) => i.id))
    const p = await cambiarProyecto(params.id, (q) => {
      if (typeof b.nombre === 'string' && b.nombre.trim()) q.nombre = b.nombre.trim().slice(0, 140)
      if (typeof b.marca === 'string') q.marca = b.marca.trim().slice(0, 80)
      if (typeof b.notas === 'string') q.notas = b.notas.slice(0, 60_000)
      if (b.diseno && typeof b.diseno === 'object') q.diseno = b.diseno
      if (b.imagenes && typeof b.imagenes === 'object') q.imagenes = Object.fromEntries(Object.entries(b.imagenes).filter(([k]) => ids.has(k))) as Proyecto['imagenes']
      if (typeof b.sinPersonas === 'boolean') q.sinPersonas = b.sinPersonas
      if (typeof b.asin === 'string') q.asin = b.asin.trim().toUpperCase().slice(0, 10)
      if (typeof b.busquedas === 'string') q.busquedas = b.busquedas.slice(0, 3000)
    })
    if (!p) return fail(404, 'Ese proyecto no existe')
    if (b.plan && typeof b.plan === 'object' && b.plan.producto && b.plan.foto1) await guardarPlanEditado(params.id, b.plan)
    if (b.traducciones && typeof b.traducciones === 'object') {
      for (const [i, t] of Object.entries(b.traducciones)) {
        if (esIdioma(i) && t && typeof t === 'object') await guardarTextosDeIdioma(params.id, i, t.textos && typeof t.textos === 'object' ? t.textos : {}, t.origen && typeof t.origen === 'object' ? t.origen : {})
      }
    }
    return NextResponse.json({ ok: true, actualizado: p.actualizado })
  } catch (e) {
    return fail(500, (e as Error).message)
  }
}

export async function DELETE(_: NextRequest, { params }: { params: { id: string } }) {
  const s = await requireAppAccess('imagenes-listing')
  if (s instanceof NextResponse) return s
  try {
    if (!(await leerProyecto(params.id))) return fail(404, 'Ese proyecto no existe')
    await borrarProyecto(params.id)
    return NextResponse.json({ ok: true })
  } catch (e) {
    return fail(500, (e as Error).message)
  }
}

export async function POST(request: NextRequest, { params }: { params: { id: string } }) {
  const s = await requireAppAccess('imagenes-listing')
  if (s instanceof NextResponse) return s
  const b = (await request.json().catch(() => ({}))) as {
    accion?: string; que?: string; clave?: unknown; instruccion?: string; ruta?: string | null; aprobado?: boolean; imagen?: string; sinPersonas?: boolean; kitId?: string | null; nombre?: string
    idiomas?: unknown; todo?: boolean
  }
  try {
    const p = await leerProyecto(params.id)
    if (!p) return fail(404, 'Ese proyecto no existe')
    if (b.accion === 'generar') {
      if (!p.fotos.length) return fail(400, 'Sube al menos una foto del producto')
      if (b.que === 'escenas') {
        if (p.plan.estado !== 'listo') return fail(400, 'Primero hay que generar los textos (el plan)')
        return NextResponse.json({ lanzado: await lanzarTodasLasEscenas(params.id) })
      }
      if (p.plan.estado === 'generando' && p.plan.inicio && Date.now() - Date.parse(p.plan.inicio) < 12 * 60_000) return fail(409, 'Ya se está generando')
      return NextResponse.json({ lanzado: await lanzarPlan(params.id, b.que !== 'textos') })
    }
    if (b.accion === 'escena') {
      if (!claveValida(b.clave)) return fail(400, 'Escena desconocida')
      if (p.plan.estado !== 'listo') return fail(400, 'Primero hay que generar los textos (el plan)')
      const lanzado = await lanzarEscena(params.id, b.clave, typeof b.instruccion === 'string' && b.instruccion.trim() ? b.instruccion.trim() : undefined, typeof b.sinPersonas === 'boolean' ? { sinPersonas: b.sinPersonas } : {})
      if (!lanzado) return fail(409, 'Esa escena ya se está generando')
      return NextResponse.json({ lanzado })
    }
    if (b.accion === 'elegir') {
      if (!claveValida(b.clave)) return fail(400, 'Escena desconocida')
      await elegirEscena(params.id, b.clave, typeof b.ruta === 'string' ? b.ruta : null, typeof b.aprobado === 'boolean' ? b.aprobado : undefined)
      return NextResponse.json({ ok: true })
    }
    if (b.accion === 'textos') {
      if (!IMAGENES.some((i) => i.id === b.imagen)) return fail(400, 'Imagen desconocida')
      if (!b.instruccion?.trim()) return fail(400, 'Escribe qué quieres cambiar')
      const plan = await reescribirTextos(params.id, b.imagen as IdImagen, b.instruccion.trim())
      return NextResponse.json({ plan })
    }
    if (b.accion === 'kit') {
      await aplicarKit(params.id, typeof b.kitId === 'string' && b.kitId ? b.kitId : null)
      return NextResponse.json({ ok: true })
    }
    if (b.accion === 'guardar-kit') {
      const kit = await guardarKitDesde(params.id, { nombre: typeof b.nombre === 'string' ? b.nombre : undefined, kitId: typeof b.kitId === 'string' && b.kitId ? b.kitId : undefined })
      return NextResponse.json({ kit })
    }
    if (b.accion === 'traducir') {
      if (p.plan.estado !== 'listo') return fail(400, 'Primero hay que generar los textos en español')
      const idiomas = (Array.isArray(b.idiomas) ? b.idiomas : []).filter(esIdioma) as Idioma[]
      if (!idiomas.length) return fail(400, 'Elige a qué idiomas traducir')
      return NextResponse.json({ lanzados: await lanzarTraducciones(params.id, idiomas, b.todo === true) })
    }
    if (b.accion === 'ambiente') {
      if (typeof b.ruta !== 'string') return fail(400, 'Falta la escena')
      return NextResponse.json({ kit: await fijarAmbiente(params.id, b.ruta) })
    }
    return fail(400, 'Acción desconocida')
  } catch (e) {
    return fail(500, (e as Error).message)
  }
}
