/**
 * EL EXAMEN DEL FINAL DE CADA MANUAL (Raúl, 22 dic 2026). PURO: lo usan el servidor, la ruta que corrige y la prueba. Aquí no se importa
 * ninguna pregunta (viven en lib/sops/examenes): este fichero también lo lee el navegador y las respuestas buenas no pueden viajar en él.
 *
 *   · Cada intento saca POR_EXAMEN preguntas al azar del montón de ese manual y baraja las respuestas.
 *   · Se aprueba con el 80 % (8 de 10). Se puede repetir las veces que haga falta: cada intento se guarda.
 *   · Al suspender se dice qué preguntas fallaste y en qué sección se explica, pero no cuál era la buena: así repetir sirve para algo.
 *     Al aprobar se enseñan también las buenas de las que fallaste.
 */
export interface Pregunta {
  /** Único dentro de su examen; se guarda en el historial */
  id: string
  t: string
  /** La respuesta buena */
  ok: string
  /** Dos o tres respuestas malas, creíbles */
  mal: string[]
  /** La sección del manual donde se explica */
  ver: string
  /** Por qué es esa (se enseña al aprobar) */
  por?: string
}
export interface Examen {
  manual: string
  /** Se cambia al reescribir preguntas: el historial dice con qué versión se hizo cada intento */
  version: string
  /** Cuántas salen en cada intento (POR_EXAMEN si no se dice) */
  cuantas?: number
  preguntas: Pregunta[]
}

export const POR_EXAMEN = 10
export const APROBADO = 0.8
export const cuantasDe = (e: Pick<Examen, 'cuantas' | 'preguntas'>) => Math.min(e.cuantas ?? POR_EXAMEN, e.preguntas.length)
export const hacenFalta = (total: number) => Math.ceil(total * APROBADO - 1e-9)

/** El id de una respuesta: un resumen de su texto. No dice cuál es la buena (no es su posición en la lista) */
export function idDeOpcion(pregunta: string, texto: string): string {
  let h = 0x811c9dc5
  for (const c of `${pregunta}|${texto}`) { h ^= c.codePointAt(0) ?? 0; h = Math.imul(h, 0x01000193) >>> 0 }
  return h.toString(36)
}

export function barajar<T>(l: readonly T[], azar: () => number = Math.random): T[] {
  const r = [...l]
  for (let i = r.length - 1; i > 0; i--) { const j = Math.floor(azar() * (i + 1)); [r[i], r[j]] = [r[j], r[i]] }
  return r
}

/** Lo que viaja al navegador: el enunciado y las respuestas barajadas, sin decir cuál es la buena */
export interface PreguntaParaHacer { id: string; t: string; opciones: { id: string; t: string }[] }

export function prepararExamen(e: Examen, azar: () => number = Math.random): PreguntaParaHacer[] {
  return barajar(e.preguntas, azar).slice(0, cuantasDe(e)).map((p) => ({
    id: p.id,
    t: p.t,
    opciones: barajar([p.ok, ...p.mal], azar).map((t) => ({ id: idDeOpcion(p.id, t), t })),
  }))
}

/** Lo que se guarda de cada pregunta: una copia del texto, para que el historial no cambie si luego se reescribe */
export interface RespuestaCorregida { id: string; pregunta: string; seccion: string; elegida: string | null; correcta: string; ok: boolean }
export interface Correccion { aciertos: number; total: number; aprobado: boolean; respuestas: RespuestaCorregida[] }

/**
 * Corrige un intento. `preguntas` son las que le salieron (en orden) y `elegidas`, pregunta → id de la respuesta. Una sin contestar o con un id
 * que no es de esa pregunta cuenta como fallada. Tienen que ser tantas como salen en un intento, sin repetir y todas de este examen.
 */
export function corregir(e: Examen, preguntas: readonly string[], elegidas: Readonly<Record<string, unknown>>): Correccion | { error: string } {
  const porId = new Map(e.preguntas.map((p) => [p.id, p]))
  if (new Set(preguntas).size !== preguntas.length || preguntas.length !== cuantasDe(e) || preguntas.some((id) => !porId.has(id))) {
    return { error: 'Las preguntas no cuadran con este examen. Vuelve a abrirlo y empieza otra vez.' }
  }
  const respuestas = preguntas.map((id): RespuestaCorregida => {
    const p = porId.get(id) as Pregunta
    const elegida = elegidas[id]
    const texto = typeof elegida === 'string' ? [p.ok, ...p.mal].find((t) => idDeOpcion(p.id, t) === elegida) ?? null : null
    return { id, pregunta: p.t, seccion: p.ver, elegida: texto, correcta: p.ok, ok: texto === p.ok }
  })
  const aciertos = respuestas.filter((r) => r.ok).length
  return { aciertos, total: respuestas.length, aprobado: aciertos >= hacenFalta(respuestas.length), respuestas }
}

/** Lo que vuelve al navegador al entregar. Suspendido: las falladas, sin la buena. Aprobado: las falladas con la buena y el porqué */
export interface Fallada { id: string; pregunta: string; donde: string; seccion: string; elegida: string | null; correcta?: string; por?: string }
export interface Resultado { aciertos: number; total: number; aprobado: boolean; hacenFalta: number; falladas: Fallada[] }

export function resultadoDe(e: Examen, c: Correccion, dondeDe: (seccion: string) => string): Resultado {
  const porId = new Map(e.preguntas.map((p) => [p.id, p]))
  return {
    aciertos: c.aciertos, total: c.total, aprobado: c.aprobado, hacenFalta: hacenFalta(c.total),
    falladas: c.respuestas.filter((r) => !r.ok).map((r) => ({
      id: r.id, pregunta: r.pregunta, seccion: r.seccion, donde: dondeDe(r.seccion), elegida: r.elegida,
      ...(c.aprobado ? { correcta: r.correcta, por: porId.get(r.id)?.por } : {}),
    })),
  }
}

/* ------------------------------------------------------------------ El panel de los administradores */
export interface Intento { user_id: string; manual: string; aciertos: number; total: number; aprobado: boolean; respuestas: RespuestaCorregida[]; entregado_at: string }
export interface Persona { id: string; nombre: string; puesto: string | null }

export interface NotaDeManual {
  manual: string
  intentos: number
  suspensos: number
  /** Cuándo aprobó por primera vez */
  aprobado: string | null
  mejor: { aciertos: number; total: number }
  ultimo: string
  /** Los intentos, del primero al último */
  historial: { fecha: string; aciertos: number; total: number; aprobado: boolean }[]
  /** Las que ha fallado alguna vez, la que más primero, con lo que contestó */
  falladas: { id: string; pregunta: string; seccion: string; veces: number; elegidas: string[] }[]
}
export interface FichaDePersona extends Persona { intentos: number; suspensos: number; aprobados: number; ultimo: string | null; manuales: NotaDeManual[] }
export interface PreguntaFallada { manual: string; id: string; pregunta: string; seccion: string; falladas: number; preguntadas: number; personas: number }
export interface PanelDeExamenes { personas: FichaDePersona[]; preguntas: PreguntaFallada[]; totales: { intentos: number; aprobados: number; suspensos: number; personas: number } }

/**
 * Junta los intentos por persona y manual. `equipo` son los que tendrían que hacerlos (salen aunque no hayan hecho ninguno); quien hizo alguno
 * sale siempre. `nombres` pone nombre a los demás.
 */
export function resumirIntentos(intentos: readonly Intento[], equipo: readonly Persona[], nombres: ReadonlyMap<string, Persona>): PanelDeExamenes {
  const orden = [...intentos].sort((a, b) => a.entregado_at.localeCompare(b.entregado_at))
  const porPersona = new Map<string, Intento[]>()
  for (const i of orden) porPersona.set(i.user_id, [...(porPersona.get(i.user_id) ?? []), i])
  const ids = [...new Set([...equipo.map((p) => p.id), ...porPersona.keys()])]
  const personas = ids.map((id): FichaDePersona => {
    const p = equipo.find((x) => x.id === id) ?? nombres.get(id) ?? { id, nombre: 'Alguien que ya no está', puesto: null }
    const suyos = porPersona.get(id) ?? []
    const manuales = [...new Set(suyos.map((i) => i.manual))].map((manual): NotaDeManual => {
      const de = suyos.filter((i) => i.manual === manual)
      const falladas = new Map<string, NotaDeManual['falladas'][number]>()
      for (const i of de) for (const r of i.respuestas) {
        if (r.ok) continue
        const f = falladas.get(r.id) ?? { id: r.id, pregunta: r.pregunta, seccion: r.seccion, veces: 0, elegidas: [] }
        f.veces += 1
        if (r.elegida && !f.elegidas.includes(r.elegida)) f.elegidas.push(r.elegida)
        falladas.set(r.id, f)
      }
      const mejor = de.reduce((m, i) => (i.aciertos / i.total > m.aciertos / m.total ? { aciertos: i.aciertos, total: i.total } : m), { aciertos: de[0].aciertos, total: de[0].total })
      return {
        manual, intentos: de.length, suspensos: de.filter((i) => !i.aprobado).length,
        aprobado: de.find((i) => i.aprobado)?.entregado_at ?? null, mejor, ultimo: de[de.length - 1].entregado_at,
        historial: de.map((i) => ({ fecha: i.entregado_at, aciertos: i.aciertos, total: i.total, aprobado: i.aprobado })),
        falladas: [...falladas.values()].sort((a, b) => b.veces - a.veces),
      }
    }).sort((a, b) => b.ultimo.localeCompare(a.ultimo))
    return {
      ...p, manuales,
      intentos: suyos.length, suspensos: suyos.filter((i) => !i.aprobado).length,
      aprobados: manuales.filter((m) => m.aprobado).length, ultimo: suyos.length ? suyos[suyos.length - 1].entregado_at : null,
    }
  }).sort((a, b) => (b.ultimo ?? '').localeCompare(a.ultimo ?? '') || a.nombre.localeCompare(b.nombre, 'es'))

  const preguntas = new Map<string, PreguntaFallada & { quien: Set<string> }>()
  for (const i of orden) for (const r of i.respuestas) {
    const k = `${i.manual}/${r.id}`
    const q = preguntas.get(k) ?? { manual: i.manual, id: r.id, pregunta: r.pregunta, seccion: r.seccion, falladas: 0, preguntadas: 0, personas: 0, quien: new Set<string>() }
    q.preguntadas += 1
    q.pregunta = r.pregunta
    if (!r.ok) { q.falladas += 1; q.quien.add(i.user_id) }
    preguntas.set(k, q)
  }
  return {
    personas,
    preguntas: [...preguntas.values()].filter((q) => q.falladas > 0).map(({ quien, ...q }) => ({ ...q, personas: quien.size }))
      .sort((a, b) => b.falladas - a.falladas || b.falladas / b.preguntadas - a.falladas / a.preguntadas),
    totales: { intentos: orden.length, aprobados: orden.filter((i) => i.aprobado).length, suspensos: orden.filter((i) => !i.aprobado).length, personas: porPersona.size },
  }
}
