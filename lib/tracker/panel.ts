/**
 * TRACKER DE ESCRITORIO · EL DÍA DE CADA PERSONA, PARA EL PANEL. PURO (se prueba en panel.prueba.ts).
 *
 * Con los minutos que mandó la app se calcula lo que enseña el panel:
 *   · conectado  = segundos con el contador en marcha;
 *   · inactivo   = segundos dentro de un periodo sin tocar teclado ni ratón más largo que el aviso (la app los marca);
 *   · trabajado  = conectado − inactivo;
 *   · actividad  = segundos con teclado o ratón / trabajado (el «%» de Hubstaff: nadie llega al 100 %; leer o escuchar
 *                  una llamada también es trabajo, por eso solo cuenta como inactivo lo que pasa del aviso).
 */

export interface MinutoDelDia {
  ms: number
  segundos: number
  activos: number
  inactivos: number
  teclado: number
  raton: number
  app: string | null
  dominio: string | null
}

export interface CapturaDelDia {
  id: string
  ms: number
  mini: string | null
  grande: string | null
  actividad: number | null
  app: string | null
  titulo: string | null
  dominio: string | null
  desenfocada: boolean
  pantallas: number | null
}

export interface ResumenDelDia {
  conectadoSeg: number
  trabajadoSeg: number
  inactivoSeg: number
  activosSeg: number
  tecladoSeg: number
  ratonSeg: number
  /** % de actividad sobre lo trabajado; null si no se ha trabajado nada */
  pct: number | null
  primeroMs: number | null
  /** El final del último minuto con el contador en marcha */
  ultimoMs: number | null
}

const MINUTO = 60_000
export const TRAMO_MS = 10 * MINUTO
/** Una persona cuya app habló hace menos de esto está «en línea» (la app manda cada minuto) */
export const EN_LINEA_MS = 3 * MINUTO

export function pctActividad(activos: number, trabajado: number): number | null {
  if (trabajado <= 0) return null
  return Math.max(0, Math.min(100, Math.round((100 * activos) / trabajado)))
}

export function resumenDeMinutos(minutos: readonly MinutoDelDia[]): ResumenDelDia {
  let conectado = 0
  let inactivo = 0
  let activos = 0
  let teclado = 0
  let raton = 0
  let primero: number | null = null
  let ultimo: number | null = null
  for (const m of minutos) {
    if (m.segundos <= 0) continue
    const ina = Math.min(m.inactivos, m.segundos)
    conectado += m.segundos
    inactivo += ina
    activos += Math.min(m.activos, m.segundos - ina)
    teclado += m.teclado
    raton += m.raton
    if (primero === null || m.ms < primero) primero = m.ms
    if (ultimo === null || m.ms + MINUTO > ultimo) ultimo = m.ms + MINUTO
  }
  const trabajado = conectado - inactivo
  return { conectadoSeg: conectado, trabajadoSeg: trabajado, inactivoSeg: inactivo, activosSeg: activos, tecladoSeg: teclado, ratonSeg: raton, pct: pctActividad(activos, trabajado), primeroMs: primero, ultimoMs: ultimo }
}

export interface TramoDeDiez {
  inicioMs: number
  conectadoSeg: number
  trabajadoSeg: number
  inactivoSeg: number
  activosSeg: number
  pct: number | null
  /** El programa o web con más tiempo en el tramo */
  principal: string | null
  capturas: CapturaDelDia[]
}

/**
 * LOS TRAMOS DE 10 MINUTOS (como Hubstaff): cada uno con su actividad y sus capturas. Solo salen los tramos con algo
 * (tiempo en marcha o una captura). Van alineados al reloj en UTC, que en las zonas de horas enteras (y de medias horas)
 * es lo mismo que alineados en la hora de quien mira.
 */
export function tramosDeDiezMinutos(minutos: readonly MinutoDelDia[], capturas: readonly CapturaDelDia[]): TramoDeDiez[] {
  const tramos = new Map<number, TramoDeDiez & { apps: Map<string, number> }>()
  const tramo = (ms: number) => {
    const inicio = Math.floor(ms / TRAMO_MS) * TRAMO_MS
    let t = tramos.get(inicio)
    if (!t) {
      t = { inicioMs: inicio, conectadoSeg: 0, trabajadoSeg: 0, inactivoSeg: 0, activosSeg: 0, pct: null, principal: null, capturas: [], apps: new Map() }
      tramos.set(inicio, t)
    }
    return t
  }
  for (const m of minutos) {
    if (m.segundos <= 0) continue
    const t = tramo(m.ms)
    const ina = Math.min(m.inactivos, m.segundos)
    t.conectadoSeg += m.segundos
    t.inactivoSeg += ina
    t.trabajadoSeg += m.segundos - ina
    t.activosSeg += Math.min(m.activos, m.segundos - ina)
    const nombre = m.dominio ?? m.app
    if (nombre && m.segundos - ina > 0) t.apps.set(nombre, (t.apps.get(nombre) ?? 0) + (m.segundos - ina))
  }
  for (const c of capturas) tramo(c.ms).capturas.push(c)
  return [...tramos.values()]
    .sort((a, b) => a.inicioMs - b.inicioMs)
    .map(({ apps, ...t }) => {
      let principal: string | null = null
      let max = 0
      for (const [nombre, s] of apps) {
        if (s > max) {
          max = s
          principal = nombre
        }
      }
      return { ...t, pct: pctActividad(t.activosSeg, t.trabajadoSeg), principal, capturas: [...t.capturas].sort((a, b) => a.ms - b.ms) }
    })
}

export interface PeriodoInactivo {
  desdeMs: number
  hastaMs: number
  segundos: number
}

/**
 * LOS PERIODOS DE INACTIVIDAD: minutos seguidos con segundos inactivos, juntos. La inactividad ocupa el FINAL del primer
 * minuto (hasta ahí hubo teclado o ratón) y el PRINCIPIO del último (ahí volvió), así que las horas de inicio y fin salen
 * a la del segundo. Un hueco (ordenador apagado o contador parado) parte el periodo.
 */
export function periodosInactivos(minutos: readonly MinutoDelDia[], minimoSeg = 60): PeriodoInactivo[] {
  const conInactividad = minutos.filter((m) => m.segundos > 0 && m.inactivos > 0).sort((a, b) => a.ms - b.ms)
  const salida: PeriodoInactivo[] = []
  let grupo: MinutoDelDia[] = []
  const cerrar = () => {
    if (grupo.length === 0) return
    const primero = grupo[0]
    const ultimo = grupo[grupo.length - 1]
    const segundos = grupo.reduce((s, m) => s + Math.min(m.inactivos, m.segundos), 0)
    const desdeMs = primero.ms + Math.max(0, primero.segundos - Math.min(primero.inactivos, primero.segundos)) * 1000
    const hastaMs = grupo.length === 1 ? desdeMs + segundos * 1000 : ultimo.ms + Math.min(ultimo.inactivos, ultimo.segundos) * 1000
    if (segundos >= minimoSeg) salida.push({ desdeMs, hastaMs, segundos })
    grupo = []
  }
  for (const m of conInactividad) {
    const anterior = grupo[grupo.length - 1]
    if (anterior && m.ms - anterior.ms !== MINUTO) cerrar()
    grupo.push(m)
  }
  cerrar()
  return salida
}

export interface FilaUsoResumen {
  app: string
  dominio: string | null
  titulo: string | null
  segundos: number
  veces: number
  url: string | null
}

export interface UsoAgrupado {
  clave: string
  /** Lo que se enseña: el dominio si es una web, el programa si no */
  nombre: string
  esWeb: boolean
  /** En una web, el navegador donde más tiempo pasó */
  app: string
  segundos: number
  veces: number
  titulos: Array<{ titulo: string; segundos: number; url: string | null }>
}

/** Los programas y las webs del día, cada uno con sus títulos más largos (de más a menos tiempo) */
export function agruparUsos(filas: readonly FilaUsoResumen[], maxTitulos = 6): UsoAgrupado[] {
  const grupos = new Map<string, UsoAgrupado & { apps: Map<string, number>; porTitulo: Map<string, { segundos: number; url: string | null }> }>()
  for (const f of filas) {
    if (!f.app || f.segundos <= 0) continue
    const esWeb = !!f.dominio
    const clave = esWeb ? `web:${f.dominio}` : `app:${f.app}`
    let g = grupos.get(clave)
    if (!g) {
      g = { clave, nombre: esWeb ? (f.dominio as string) : f.app, esWeb, app: f.app, segundos: 0, veces: 0, titulos: [], apps: new Map(), porTitulo: new Map() }
      grupos.set(clave, g)
    }
    g.segundos += f.segundos
    g.veces += f.veces
    g.apps.set(f.app, (g.apps.get(f.app) ?? 0) + f.segundos)
    const titulo = f.titulo ?? '(sin título)'
    const previo = g.porTitulo.get(titulo)
    if (previo) previo.segundos += f.segundos
    else g.porTitulo.set(titulo, { segundos: f.segundos, url: f.url })
  }
  return [...grupos.values()]
    .map(({ apps, porTitulo, ...g }) => {
      let app = g.app
      let max = -1
      for (const [a, s] of apps) {
        if (s > max) {
          max = s
          app = a
        }
      }
      const titulos = [...porTitulo.entries()]
        .map(([titulo, v]) => ({ titulo, segundos: v.segundos, url: v.url }))
        .sort((a, b) => b.segundos - a.segundos)
        .slice(0, maxTitulos)
      return { ...g, app, titulos }
    })
    .sort((a, b) => b.segundos - a.segundos)
}

export type EstadoDePersona = 'trabajando' | 'inactivo' | 'parado' | 'desconectado' | 'sin_app'

export interface FilaEquipo {
  id: string
  user_id: string
  estado: string
  estado_desde: string | null
  ultimo_contacto_at: string | null
  app_ahora: string | null
  titulo_ahora: string | null
  dominio_ahora: string | null
  version_app: string | null
  nombre_equipo: string | null
  revocado_at: string | null
  creado_at: string
}

export interface Presencia {
  estado: EstadoDePersona
  desdeMs: number | null
  app: string | null
  titulo: string | null
  dominio: string | null
  ultimoContactoMs: number | null
  equipo: string | null
  version: string | null
}

const ms = (v: string | null | undefined): number | null => {
  if (!v) return null
  const n = Date.parse(v)
  return Number.isFinite(n) ? n : null
}

/**
 * CÓMO ESTÁ UNA PERSONA AHORA, con todos sus ordenadores: manda el que habló el último. Si ese habló hace menos de
 * 3 minutos, su estado (trabajando, inactivo o parado); si no, «desconectado». Sin ningún ordenador con la sesión
 * abierta, «sin_app».
 */
export function presenciaDe(equipos: readonly FilaEquipo[], ahoraMs: number): Presencia {
  const abiertos = equipos.filter((e) => !e.revocado_at)
  const todos = abiertos.length > 0 ? abiertos : equipos
  let elegido: FilaEquipo | null = null
  for (const e of todos) {
    if (!elegido || (ms(e.ultimo_contacto_at) ?? 0) > (ms(elegido.ultimo_contacto_at) ?? 0)) elegido = e
  }
  const ultimo = elegido ? ms(elegido.ultimo_contacto_at) : null
  const base = {
    ultimoContactoMs: ultimo,
    equipo: elegido?.nombre_equipo ?? null,
    version: elegido?.version_app ?? null,
  }
  if (abiertos.length === 0) return { estado: 'sin_app', desdeMs: null, app: null, titulo: null, dominio: null, ...base }
  if (ultimo === null || ahoraMs - ultimo > EN_LINEA_MS) return { estado: 'desconectado', desdeMs: ultimo, app: null, titulo: null, dominio: null, ...base }
  const estado: EstadoDePersona = elegido!.estado === 'trabajando' || elegido!.estado === 'inactivo' ? elegido!.estado : 'parado'
  return {
    estado,
    desdeMs: ms(elegido!.estado_desde),
    app: estado === 'parado' ? null : elegido!.app_ahora,
    titulo: estado === 'parado' ? null : elegido!.titulo_ahora,
    dominio: estado === 'parado' ? null : elegido!.dominio_ahora,
    ...base,
  }
}

/** El orden de «En directo»: primero quien trabaja, luego inactivo, parado, desconectado y sin la app; dentro, por nombre */
export const ORDEN_DE_ESTADO: Record<EstadoDePersona, number> = { trabajando: 0, inactivo: 1, parado: 2, desconectado: 3, sin_app: 4 }
