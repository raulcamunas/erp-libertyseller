import type { Bloque, Manual, Parte, Seccion, Termino } from './tipos'

/** Un trozo de texto ya marcado: n negrita, i cursiva, c código, r resaltado, u subrayado, a = id de la sección a la que enlaza, m = «manual/seccion» de otro manual, g = término del glosario */
export interface Pieza { t: string; n?: boolean; i?: boolean; c?: boolean; r?: boolean; u?: boolean; a?: string; m?: string; g?: string }

const MARCAS = /==(.+?)==|__(.+?)__|\*\*(.+?)\*\*|`([^`]+)`|\{([sl]):(\w+)\}|\{m:([\w-]+\/\w+)\|([^}|]+)\}|\*([^*\s][^*]*?)\*/g

/** Trocea un texto con marcas. `numero` da el número de una sección del mismo manual («14»); si no existe, el enlace se queda en su id y la prueba lo caza. */
export function piezas(txt: string, numero: (id: string) => string | undefined = () => undefined): Pieza[] {
  const out: Pieza[] = []
  const re = new RegExp(MARCAS.source, 'g')
  let u = 0
  for (let m = re.exec(txt); m; m = re.exec(txt)) {
    if (m.index > u) out.push({ t: txt.slice(u, m.index) })
    const dentro = (s: string, x: Partial<Pieza>) => piezas(s, numero).forEach((p) => out.push({ ...p, ...x }))
    if (m[1] !== undefined) dentro(m[1], { r: true })
    else if (m[2] !== undefined) dentro(m[2], { u: true })
    else if (m[3] !== undefined) dentro(m[3], { n: true })
    else if (m[4] !== undefined) out.push({ t: m[4], c: true })
    else if (m[5] !== undefined) {
      if (m[5] === 'l') out.push({ t: 'la ' })
      out.push({ t: `${m.index === 0 && m[5] === 's' ? 'Sección' : 'sección'} ${numero(m[6]) ?? m[6]}`, a: m[6] })
    } else if (m[7] !== undefined) out.push({ t: m[8], m: m[7] })
    else out.push({ t: m[9], i: true })
    u = re.lastIndex
  }
  if (u < txt.length) out.push({ t: txt.slice(u) })
  return out
}

export const plano = (txt: string, numero?: (id: string) => string | undefined) => piezas(txt, numero).map((p) => p.t).join('')

/** Todos los textos de un bloque, con sus marcas */
export function textosDe(b: Bloque): string[] {
  switch (b.k) {
    case 'p': case 'h2': case 'cita': return [b.t]
    case 'ul': case 'ol': case 'flow': case 'check': return b.l
    case 't': return [...(b.head ?? []), ...b.rows.flat()]
    case 'box': case 'black': return [b.h, ...b.t]
    case 'kpi': case 'qa': return b.l.flat()
    case 'fig': return [b.cap]
    case 'cap': return [b.pie, ...b.marcas]
    case 'copiar': return [b.h, ...b.l]
  }
}

export const textoDeSeccion = (s: Seccion) => [s.titulo, s.kicker, ...s.b.flatMap(textosDe)].map((t) => plano(t)).join(' ')
export const seccionesDe = (m: { partes: Parte[] }): Seccion[] => m.partes.flatMap((p) => p.s)
const palabras = (t: string) => t.split(/\s+/).filter(Boolean).length
/** Minutos de lectura: 210 palabras por minuto y 8 segundos por captura o figura */
export function minutosDe(secciones: Seccion[]): number {
  const pal = secciones.reduce((a, s) => a + palabras(textoDeSeccion(s)), 0)
  const imagenes = secciones.reduce((a, s) => a + s.b.filter((b) => b.k === 'cap' || b.k === 'fig').length, 0)
  return Math.max(1, Math.round(pal / 210 + (imagenes * 8) / 60))
}

/** Para buscar: sin tildes ni mayúsculas (la ñ se queda) */
export const normal = (t: string) => t.toLowerCase().replace(/ñ/g, '\u0001').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\u0001/g, 'ñ')
export const contiene = (texto: string, busqueda: string) => { const n = normal(texto); return normal(busqueda).split(/\s+/).filter(Boolean).every((p) => n.includes(p)) }

/** El trozo del texto donde está lo buscado, para enseñarlo en los resultados */
export function recorte(texto: string, busqueda: string, largo = 130): string {
  const p = normal(busqueda).split(/\s+/).filter(Boolean)[0]
  const i = p ? normal(texto).indexOf(p) : -1
  if (i < 0) return texto.length > largo ? `${texto.slice(0, largo).trimEnd()}…` : texto
  let d = Math.max(0, i - 45)
  if (d > 0) d = texto.indexOf(' ', d) + 1 || d
  const fin = Math.min(texto.length, d + largo)
  return `${d > 0 ? '…' : ''}${texto.slice(d, fin).trim()}${fin < texto.length ? '…' : ''}`
}

export interface FichaDeBusqueda { manual: string; id: string; n: string; titulo: string; donde: string; texto: string }
/** El índice del buscador: una ficha por sección. Va entero al navegador (unos 90 KB): se busca sin esperar a nadie */
export const indiceDeBusqueda = (manuales: Manual[]): FichaDeBusqueda[] =>
  manuales.flatMap((m) => m.partes.flatMap((p) => p.s.map((s) => ({ manual: m.id, id: s.id, n: s.n ?? '', titulo: s.titulo, donde: `${m.corto} · ${p.titulo}`, texto: s.b.flatMap(textosDe).map((t) => plano(t)).join(' ') }))))

/** Ordena los resultados: primero los que lo tienen en el título, luego por cuántas veces sale */
export function buscar(fichas: FichaDeBusqueda[], q: string, max = 12): FichaDeBusqueda[] {
  const ps = normal(q).split(/\s+/).filter(Boolean)
  if (!ps.length) return []
  return fichas
    .map((f) => {
      const t = normal(f.titulo), x = normal(f.texto)
      if (!ps.every((p) => t.includes(p) || x.includes(p))) return null
      return { f, peso: ps.reduce((a, p) => a + (t.includes(p) ? 50 : 0) + Math.min(20, x.split(p).length - 1), 0) }
    })
    .filter((r): r is { f: FichaDeBusqueda; peso: number } => r !== null)
    .sort((a, b) => b.peso - a.peso)
    .slice(0, max)
    .map((r) => r.f)
}

/** Expresión que encuentra los términos del glosario dentro de un texto, palabra completa, los más largos primero */
export function buscadorDeTerminos(terminos: Termino[]): { re: RegExp; de: Map<string, Termino> } {
  const de = new Map<string, Termino>()
  for (const t of terminos) if (!t.mudo) for (const f of [t.t, ...(t.alias ?? [])]) if (!de.has(f.toLowerCase())) de.set(f.toLowerCase(), t)
  const formas = [...de.keys()].sort((a, b) => b.length - a.length).map((f) => f.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
  return { re: new RegExp(`(?<![\\p{L}\\p{N}])(${formas.join('|')})(?![\\p{L}\\p{N}…])`, 'giu'), de }
}

/** Marca los términos del glosario dentro de unas piezas ya troceadas: solo en el texto corriente (ni negritas, ni código, ni enlaces) y una vez por sección (`usados`) */
export function conGlosario(ps: Pieza[], b: { re: RegExp; de: Map<string, Termino> }, usados: Set<string>, aqui: string): Pieza[] {
  return ps.flatMap((p) => {
    if (p.n || p.c || p.a || p.m || p.r || p.i) return [p]
    const out: Pieza[] = []
    let u = 0
    for (const m of p.t.matchAll(b.re)) {
      const t = b.de.get(m[0].toLowerCase())
      if (!t || usados.has(t.t) || t.ver === aqui) continue
      usados.add(t.t)
      const i = m.index ?? 0
      if (i > u) out.push({ ...p, t: p.t.slice(u, i) })
      out.push({ ...p, t: m[0], g: t.t })
      u = i + m[0].length
    }
    if (u < p.t.length) out.push({ ...p, t: p.t.slice(u) })
    return out
  })
}
