import { Folder, type LucideIcon } from 'lucide-react'
import { COLORES_DE_SECCION, colorDeSeccion } from '@/lib/inicio/colores'
import { armarMenu, ordenarMenu, type EntradaDelMenu, type GrupoParaElMenu } from './menu'
import { iconoDeGrupo } from './iconos-de-grupo'

/**
 * EL MENÚ DE CADA PERSONA («Editar menú», desde la barra lateral o el Inicio). Cada uno ordena su menú arrastrando, crea sus grupos, decide qué aplicaciones van
 * dentro de cada uno (o sueltas) y elige el icono y el color de cada sección. Lo mismo manda en la barra lateral, en el Inicio y en el Inicio del móvil.
 *
 *   · Sin menú propio (null), todo es como siempre: los grupos de lib/config/apps.ts (GRUPOS_DEL_MENU) en su orden y con los colores en orden.
 *   · Con menú propio, SUS grupos sustituyen a los de siempre (un grupo de siempre que conserva puede quedarse sin icono elegido: lleva el suyo). Un grupo suyo sale
 *     aunque tenga una sola aplicación; uno sin ninguna que pueda ver no sale (el editor sí lo enseña).
 *   · Los permisos no cambian: solo se colocan las aplicaciones que esa persona ya ve. Una que gane después y no esté en ningún grupo suyo sale suelta, en su sitio.
 *
 * Solo cálculo (se prueba en menu-personal.prueba.ts). La configuración se guarda como JSON en `menu_personal` (migración 363; lib/layout/menu-personal-servidor.ts).
 */

export interface GrupoPersonal {
  id: string
  nombre: string
  /** Clave de lib/layout/iconos-de-grupo.ts; null = el de siempre del grupo (o la carpeta) */
  icono: string | null
  /** Ids de las aplicaciones, en el orden en que se enseñan */
  apps: string[]
}

export interface MenuPersonal {
  version: 1
  grupos: GrupoPersonal[]
  /** Las entradas de primer nivel en su orden: el id de una aplicación suelta o «grupo:<id>» */
  orden: string[]
  /** El color de cada sección: «tus-apps» (las sueltas) y el id de cada grupo */
  colores: Record<string, string>
}

/** La sección de las aplicaciones sueltas («Tus apps» en el Inicio) */
export const SECCION_SUELTAS = 'tus-apps'
/** Los colores que se pueden elegir: los de siempre del Inicio y cuatro más */
export const PALETA_DEL_MENU: readonly string[] = [...COLORES_DE_SECCION, '#F87171', '#FB923C', '#A3E635', '#94A3B8']

export interface GrupoBase extends GrupoParaElMenu {
  name: string
  description: string
  icon: LucideIcon
}

const COLOR = /^#[0-9a-fA-F]{6}$/
const texto = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '')

/** Lo que llega de la base o del editor, saneado. Cualquier cosa rara = null (el menú de siempre) */
export function normalizarMenuPersonal(x: unknown): MenuPersonal | null {
  if (!x || typeof x !== 'object') return null
  const o = x as Record<string, unknown>
  if (!Array.isArray(o.grupos) || !Array.isArray(o.orden)) return null
  const vistos = new Set<string>()
  const grupos: GrupoPersonal[] = []
  for (const g of o.grupos.slice(0, 40)) {
    if (!g || typeof g !== 'object') continue
    const r = g as Record<string, unknown>
    const id = texto(r.id, 60)
    if (!id || vistos.has(id)) continue
    vistos.add(id)
    const apps = Array.isArray(r.apps) ? [...new Set(r.apps.filter((a): a is string => typeof a === 'string').map((a) => a.slice(0, 80)))].slice(0, 200) : []
    grupos.push({ id, nombre: texto(r.nombre, 40) || 'Grupo', icono: texto(r.icono, 30) || null, apps })
  }
  // Una aplicación solo puede estar en un grupo: gana el primero
  const usadas = new Set<string>()
  for (const g of grupos) {
    g.apps = g.apps.filter((a) => !usadas.has(a))
    g.apps.forEach((a) => usadas.add(a))
  }
  const orden = [...new Set(o.orden.filter((k): k is string => typeof k === 'string').map((k) => k.slice(0, 80)))].slice(0, 300)
  const colores: Record<string, string> = {}
  if (o.colores && typeof o.colores === 'object') {
    for (const [k, v] of Object.entries(o.colores as Record<string, unknown>)) if (typeof v === 'string' && COLOR.test(v) && k.length <= 60) colores[k] = v.toUpperCase()
  }
  return { version: 1, grupos, orden, colores }
}

/** Los desplegables de esa persona: los suyos si tiene menú propio; si no, los de siempre */
export function gruposDeLaPersona(defecto: readonly GrupoBase[], personal: MenuPersonal | null): GrupoBase[] {
  if (!personal) return [...defecto]
  const deSiempre = new Map(defecto.map((g) => [g.id, g]))
  // Las apps que esa persona ya colocó (en un grupo suyo o sueltas). Una que no está en ninguna parte es NUEVA (se creó después, o la ve desde hace poco): si es de
  // un grupo de siempre que la persona conserva, entra en él, en su sitio (Accesos de clientes, 30 nov 2026: se quedaba suelta para quien ya tenía menú propio)
  const colocadas = new Set<string>([...personal.grupos.flatMap((g) => g.apps), ...personal.orden.filter((k) => !k.startsWith('grupo:'))])
  return personal.grupos.map((g) => {
    const base = deSiempre.get(g.id)
    const apps = [...g.apps]
    if (base) {
      base.apps.forEach((id, i) => {
        if (colocadas.has(id) || apps.includes(id)) return
        // Delante de la siguiente de su grupo de siempre que ya esté; si no hay, al final
        const siguiente = base.apps.slice(i + 1).find((x) => apps.includes(x))
        apps.splice(siguiente ? apps.indexOf(siguiente) : apps.length, 0, id)
      })
    }
    return { id: g.id, name: g.nombre, description: base?.description ?? '', icon: iconoDeGrupo(g.icono) ?? base?.icon ?? Folder, apps, minimo: 1 }
  })
}

/** El menú de esa persona (barra lateral, Inicio y móvil): sus grupos y su orden */
export function menuDeLaPersona<A extends { id: string }>(visibles: readonly A[], defecto: readonly GrupoBase[], personal: MenuPersonal | null): Array<EntradaDelMenu<A, GrupoBase>> {
  const menu = armarMenu(visibles, gruposDeLaPersona(defecto, personal))
  return personal ? ordenarMenu(menu, personal.orden) : menu
}

/** El color de cada sección. Sin elegir, los de siempre: «Tus apps» el primero y cada desplegable el siguiente, en su orden (como el Inicio) */
export function coloresDelMenu<A extends { id: string }, G extends GrupoParaElMenu>(menu: ReadonlyArray<EntradaDelMenu<A, G>>, personal: MenuPersonal | null): { sueltas: string; grupos: Map<string, string> } {
  const haySueltas = menu.some((e) => e.tipo === 'app')
  const grupos = new Map<string, string>()
  let k = 0
  for (const e of menu) {
    if (e.tipo !== 'grupo') continue
    grupos.set(e.grupo.id, personal?.colores[e.grupo.id] ?? colorDeSeccion(k + (haySueltas ? 1 : 0)))
    k++
  }
  return { sueltas: personal?.colores[SECCION_SUELTAS] ?? colorDeSeccion(0), grupos }
}

/** Las secciones del Inicio: «Tus apps» con las sueltas (en su orden) y luego cada desplegable, con su color */
export function seccionesDelMenu<A extends { id: string }, G extends GrupoBase>(menu: ReadonlyArray<EntradaDelMenu<A, G>>, personal: MenuPersonal | null): Array<{ id: string; titulo: string; apps: A[]; color: string }> {
  const colores = coloresDelMenu(menu, personal)
  const sueltas: A[] = []
  const grupos: Array<{ id: string; titulo: string; apps: A[]; color: string }> = []
  for (const e of menu) {
    if (e.tipo === 'app') sueltas.push(e.app)
    else grupos.push({ id: e.grupo.id, titulo: e.grupo.name, apps: e.apps, color: colores.grupos.get(e.grupo.id) ?? colorDeSeccion(0) })
  }
  return [...(sueltas.length ? [{ id: SECCION_SUELTAS, titulo: 'Tus apps', apps: sueltas, color: colores.sueltas }] : []), ...grupos]
}

/* ------------------------------------------------------------------ */
/* El editor                                                            */
/* ------------------------------------------------------------------ */

/** Lo que maneja el editor mientras se arrastra: las entradas de arriba («app:<id>» o «grupo:<id>»), las de dentro de cada grupo y cómo es cada grupo */
export interface EstadoDelEditor {
  raiz: string[]
  hijos: Record<string, string[]>
  grupos: Record<string, { nombre: string; icono: string | null; color: string }>
  colorSueltas: string
}

export const claveApp = (id: string) => `app:${id}`
export const claveGrupo = (id: string) => `grupo:${id}`

/** El estado de partida del editor: el menú tal como lo ve ahora (con sus colores). Los grupos suyos que se han quedado sin ninguna aplicación visible, al final */
export function estadoDelEditor<A extends { id: string }>(menu: ReadonlyArray<EntradaDelMenu<A, GrupoBase>>, personal: MenuPersonal | null): EstadoDelEditor {
  const colores = coloresDelMenu(menu, personal)
  const iconoPropio = new Map((personal?.grupos ?? []).map((g) => [g.id, g.icono]))
  const estado: EstadoDelEditor = { raiz: [], hijos: {}, grupos: {}, colorSueltas: colores.sueltas }
  for (const e of menu) {
    if (e.tipo === 'app') {
      estado.raiz.push(claveApp(e.app.id))
      continue
    }
    estado.raiz.push(claveGrupo(e.grupo.id))
    estado.hijos[e.grupo.id] = e.apps.map((a) => claveApp(a.id))
    estado.grupos[e.grupo.id] = { nombre: e.grupo.name, icono: iconoPropio.get(e.grupo.id) ?? null, color: colores.grupos.get(e.grupo.id) ?? colorDeSeccion(0) }
  }
  for (const g of personal?.grupos ?? []) {
    if (estado.grupos[g.id]) continue
    estado.raiz.push(claveGrupo(g.id))
    estado.hijos[g.id] = []
    estado.grupos[g.id] = { nombre: g.nombre, icono: g.icono, color: personal?.colores[g.id] ?? PALETA_DEL_MENU[Object.keys(estado.grupos).length % PALETA_DEL_MENU.length] }
  }
  return estado
}

/** Lo que se guarda al pulsar «Guardar» */
export function menuDelEditor(e: EstadoDelEditor): MenuPersonal {
  const grupos: GrupoPersonal[] = []
  const colores: Record<string, string> = { [SECCION_SUELTAS]: e.colorSueltas }
  for (const k of e.raiz) {
    if (!k.startsWith('grupo:')) continue
    const id = k.slice('grupo:'.length)
    const g = e.grupos[id]
    if (!g) continue
    grupos.push({ id, nombre: g.nombre.trim() || 'Grupo', icono: g.icono, apps: (e.hijos[id] ?? []).map((a) => a.slice('app:'.length)) })
    colores[id] = g.color
  }
  const orden = e.raiz.map((k) => (k.startsWith('app:') ? k.slice('app:'.length) : k))
  return { version: 1, grupos, orden, colores }
}

/** Dónde está una entrada del editor: «raiz» o el id del grupo */
export function contenedorDe(e: EstadoDelEditor, clave: string): string | null {
  if (e.raiz.includes(clave)) return 'raiz'
  for (const [id, lista] of Object.entries(e.hijos)) if (lista.includes(clave)) return id
  return null
}

/**
 * Mueve una aplicación a otro sitio (arrastrar entre grupos): `hacia` es «raiz» o el id de un grupo; `antesDe`, la clave delante de la que se coloca (null = al final).
 * Un grupo solo se mueve dentro de «raiz» (no hay grupos dentro de grupos).
 */
export function moverEnElEditor(e: EstadoDelEditor, clave: string, hacia: string, antesDe: string | null): EstadoDelEditor {
  if (clave.startsWith('grupo:') && hacia !== 'raiz') return e
  if (hacia !== 'raiz' && !e.hijos[hacia]) return e
  const desde = contenedorDe(e, clave)
  if (!desde) return e
  const quitar = (l: string[]) => l.filter((k) => k !== clave)
  const raiz = desde === 'raiz' ? quitar(e.raiz) : [...e.raiz]
  const hijos = { ...e.hijos }
  if (desde !== 'raiz') hijos[desde] = quitar(hijos[desde])
  const destino = hacia === 'raiz' ? raiz : [...hijos[hacia]]
  const i = antesDe == null ? -1 : destino.indexOf(antesDe)
  destino.splice(i < 0 ? destino.length : i, 0, clave)
  return hacia === 'raiz' ? { ...e, raiz: destino, hijos } : { ...e, raiz, hijos: { ...hijos, [hacia]: destino } }
}

/** Borra un grupo: sus aplicaciones se quedan sueltas en su sitio */
export function borrarGrupoDelEditor(e: EstadoDelEditor, id: string): EstadoDelEditor {
  const i = e.raiz.indexOf(claveGrupo(id))
  if (i < 0) return e
  const raiz = [...e.raiz.slice(0, i), ...(e.hijos[id] ?? []), ...e.raiz.slice(i + 1)]
  const hijos = { ...e.hijos }
  delete hijos[id]
  const grupos = { ...e.grupos }
  delete grupos[id]
  return { ...e, raiz, hijos, grupos }
}

/** Un grupo nuevo, arriba del todo y vacío, con el primer color que no use ninguna otra sección */
export function grupoNuevoEnElEditor(e: EstadoDelEditor, id: string, nombre = 'Nuevo grupo'): EstadoDelEditor {
  const usados = new Set([e.colorSueltas, ...Object.values(e.grupos).map((g) => g.color)])
  const color = PALETA_DEL_MENU.find((c) => !usados.has(c)) ?? PALETA_DEL_MENU[Object.keys(e.grupos).length % PALETA_DEL_MENU.length]
  return { ...e, raiz: [claveGrupo(id), ...e.raiz], hijos: { ...e.hijos, [id]: [] }, grupos: { ...e.grupos, [id]: { nombre, icono: 'carpeta', color } } }
}
