/**
 * EL COGS QUE SALE DE UNAS REGLAS (ShoesF, 2 dic 2026). Lo puro: leer las reglas del Excel y calcular el coste de un producto. Lo que va a la tienda y a la
 * base está en costes-reglas-servidor.ts.
 *
 * ShoesF sube productos nuevos sin parar con su integrador y no se puede poner el coste a mano de cada uno. Su coste sale del PVP de la tienda y de la marca,
 * con las reglas que dio Enrique (el Excel «ShoesF_tablas_COGS_para_ERP.xlsx», cinco hojas):
 *
 *   Tabla        marca · PVP · coste neto: los escalones de precio de cada marca («a 119 € me cuesta 46,80»)
 *   Alias        el nombre de la marca en la tienda → el de la tabla, por orden («PANAMA JACK» → «PANAMA»; Munich prueba varias tablas)
 *   Porcentajes  el % de coste de cada marca para un PVP que no está en su tabla, y el general para una marca sin tabla
 *   Excepciones  marca + PVP + un trozo del modelo → un coste fijo (las J´hayber de 59,90 que no siguen la tabla)
 *   Parametros   tolerancia del escalón exacto, distancia máxima del escalón cercano, % general, diferencia mínima para cambiar, decimales
 *
 * EL ORDEN, igual que el motor con el que se revisó el Excel contra los 3.239 SKU importados el 12 nov:
 *   1. excepción (marca, PVP ± tolerancia y el modelo contiene el trozo)
 *   2. PVP exacto (± tolerancia) en alguna tabla de la marca, en el orden del alias
 *   3. el escalón más cercano a menos de `distancia` €
 *   4. PVP × el % de la marca
 *   5. PVP × el % general
 * Se redondea a 2 decimales «hacia arriba en el medio» (28,755 → 28,76), no como el redondeo de banquero de una hoja de cálculo.
 */

export interface ReglasCoste {
  tabla: Array<{ marca: string; pvp: number; coste: number }>
  alias: Array<{ marca: string; tabla: string; orden: number }>
  porcentajes: Array<{ marca: string; pct: number }>
  /** El % de coste de una marca sin tabla (0,4173 = 41,73 % del PVP) */
  general: number
  excepciones: Array<{ marca: string; pvp: number; modelo: string; coste: number }>
  tolerancia: number
  distancia: number
  decimales: number
  /** Un coste solo se cambia si la diferencia llega a esto (€) */
  diferenciaMinima: number
}

export type OrigenCoste = 'excepcion' | 'exacto' | 'cercano' | 'marca' | 'general'

export interface CosteCalculado {
  coste: number
  origen: OrigenCoste
  /** La tabla o el escalón que se ha usado, para enseñarlo («FLUCHOS 119») */
  detalle: string
}

/** Mayúsculas, sin tildes ni signos raros y con un solo espacio: «J´hayber» y «J´HAYBER» son la misma marca, «Niño» es «NINO» */
export function normMarca(s: unknown): string {
  return String(s ?? '')
    .replace(/[´`'’‘]/g, ' ')
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^\x20-\x7E]/g, ' ')
    .toUpperCase()
    .replace(/\s+/g, ' ')
    .trim()
}

/** Redondeo «al alza en el medio»: el binario guarda 28,755 como 28,75499…, y sin el empujón saldría 28,75 */
export function redondear(x: number, decimales = 2): number {
  const f = 10 ** decimales
  return Math.round((x + Math.sign(x) * 1e-9) * f) / f
}

/**
 * El código de artículo de la tienda que lleva un SKU de Amazon: «779490-39» → «779490», «FBA023997-39» → «023997», «FBA-787141-41» y «FBA_787141-41» → «787141». Con ceros
 * delante hasta 6 cifras, que es como lo escribe la tienda. null si el SKU no empieza por un código.
 */
export function codigoDeSku(sku: string): string | null {
  const m = /^(?:[A-Za-z]+[-_]?)?(\d{1,6})(?=$|[-_ .])/.exec(sku.trim())
  return m ? m[1].padStart(6, '0') : null
}

/** La referencia de talla de la tienda que corresponde a un SKU: «FBA023997-39» → «023997-39». null si no lleva talla */
export function referenciaDeSku(sku: string): string | null {
  const m = /^(?:[A-Za-z]+[-_]?)?(\d{1,6})-([^\s]+)$/.exec(sku.trim())
  return m ? `${m[1].padStart(6, '0')}-${m[2]}` : null
}

interface Preparadas {
  tabla: Map<string, Array<[number, number]>>
  alias: Map<string, string[]>
  pct: Map<string, number>
  general: number
  excepciones: Array<{ marca: string; pvp: number; modelo: string; coste: number }>
  tolerancia: number
  distancia: number
  decimales: number
}

/** Las reglas en mapas por marca normalizada, para calcular miles de SKU sin recorrer listas */
export function prepararReglas(r: ReglasCoste): Preparadas {
  const tabla = new Map<string, Array<[number, number]>>()
  for (const f of r.tabla) {
    const k = normMarca(f.marca)
    tabla.set(k, [...(tabla.get(k) ?? []), [f.pvp, f.coste]])
  }
  const alias = new Map<string, string[]>()
  for (const a of [...r.alias].sort((x, y) => x.orden - y.orden)) {
    const k = normMarca(a.marca)
    alias.set(k, [...(alias.get(k) ?? []), normMarca(a.tabla)])
  }
  return {
    tabla,
    alias,
    pct: new Map(r.porcentajes.map((p) => [normMarca(p.marca), p.pct])),
    general: r.general,
    excepciones: r.excepciones.map((e) => ({ ...e, marca: normMarca(e.marca), modelo: normMarca(e.modelo) })),
    tolerancia: r.tolerancia,
    distancia: r.distancia,
    decimales: r.decimales,
  }
}

/** El coste de un producto. null sin PVP. Una marca vacía o desconocida va al % general */
export function costeDe(p: Preparadas, marca: string | null, pvp: number | null, modelo: string | null): CosteCalculado | null {
  if (pvp == null || !Number.isFinite(pvp) || pvp <= 0) return null
  const m = normMarca(marca)
  const mod = normMarca(modelo)
  const dec = p.decimales
  const eps = 1e-9
  for (const e of p.excepciones) {
    if (e.marca === m && Math.abs(e.pvp - pvp) <= p.tolerancia + eps && e.modelo && mod.includes(e.modelo)) {
      return { coste: redondear(e.coste, dec), origen: 'excepcion', detalle: `${e.marca} ${e.pvp} · ${e.modelo}` }
    }
  }
  const candidatas = p.alias.get(m) ?? (m && (p.tabla.has(m) || p.pct.has(m)) ? [m] : [])
  for (const t of candidatas) {
    for (const [pv, c] of p.tabla.get(t) ?? []) {
      if (Math.abs(pv - pvp) <= p.tolerancia + eps) return { coste: redondear(c, dec), origen: 'exacto', detalle: `${t} ${pv}` }
    }
  }
  for (const t of candidatas) {
    let mejor: [number, number, number] | null = null
    for (const [pv, c] of p.tabla.get(t) ?? []) {
      const d = Math.abs(pv - pvp)
      if (d <= p.distancia + eps && (!mejor || d < mejor[0] || (d === mejor[0] && pv < mejor[1]))) mejor = [d, pv, c]
    }
    if (mejor) return { coste: redondear(mejor[2], dec), origen: 'cercano', detalle: `${t} ${mejor[1]}` }
  }
  for (const t of candidatas) {
    const pct = p.pct.get(t)
    if (pct != null) return { coste: redondear(pvp * pct, dec), origen: 'marca', detalle: `${t} ${redondear(pct * 100, 2)} %` }
  }
  return { coste: redondear(pvp * p.general, dec), origen: 'general', detalle: `${redondear(p.general * 100, 2)} %` }
}

/* ------------------------------------------------------------------ */
/* Leer las reglas del Excel                                            */
/* ------------------------------------------------------------------ */

/** Un número de una celda: 119, «119», «119,00», «41,73 %» (→ 0,4173 si `pct`) */
function numero(v: unknown, pct = false): number | null {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null
  if (typeof v !== 'string') return null
  const t = v.replace(/\s|€/g, '')
  if (!t) return null
  const conPct = t.endsWith('%')
  const limpio = t.replace('%', '')
  const n = Number(limpio.includes(',') ? limpio.replace(/\./g, '').replace(',', '.') : limpio)
  if (!Number.isFinite(n)) return null
  return pct && conPct ? n / 100 : n
}

const texto = (v: unknown) => (v == null ? '' : String(v).trim())

/** Las hojas por nombre sin tildes ni mayúsculas («Parámetros» = «Parametros») */
function hoja(hojas: Record<string, unknown[][]>, nombre: string): unknown[][] | null {
  const k = Object.keys(hojas).find((x) => normMarca(x) === normMarca(nombre))
  return k ? hojas[k] : null
}

export type LecturaReglas = { ok: true; reglas: ReglasCoste; avisos: string[] } | { ok: false; error: string }

/**
 * Las reglas a partir de las hojas del Excel (cada hoja, sus filas con la cabecera en la primera). Lo que no se entiende se cuenta en `avisos` y no corta;
 * lo que falta del todo (sin tabla, sin % general) es un error.
 */
export function reglasDelExcel(hojas: Record<string, unknown[][]>): LecturaReglas {
  const avisos: string[] = []
  const filas = (nombre: string) => (hoja(hojas, nombre) ?? []).slice(1).filter((f) => Array.isArray(f) && f.some((c) => texto(c) !== ''))

  if (!hoja(hojas, 'Tabla')) return { ok: false, error: 'Falta la hoja «Tabla» (marca, PVP, coste neto).' }
  const tabla: ReglasCoste['tabla'] = []
  let malas = 0
  for (const f of filas('Tabla')) {
    const marca = texto(f[0])
    const pvp = numero(f[1])
    const coste = numero(f[2])
    if (marca && pvp != null && pvp > 0 && coste != null && coste >= 0) tabla.push({ marca, pvp, coste })
    else malas++
  }
  if (malas) avisos.push(`${malas} ${malas === 1 ? 'fila de la tabla no se entiende' : 'filas de la tabla no se entienden'} (sin marca, PVP o coste) y no cuentan.`)
  if (!tabla.length) return { ok: false, error: 'La hoja «Tabla» no tiene ninguna fila con marca, PVP y coste.' }

  const alias = filas('Alias')
    .map((f) => ({ marca: texto(f[0]), tabla: texto(f[1]), orden: numero(f[2]) ?? 1 }))
    .filter((a) => a.marca && a.tabla)

  let general: number | null = null
  const porcentajes: ReglasCoste['porcentajes'] = []
  for (const f of filas('Porcentajes')) {
    const marca = texto(f[0])
    // Marca · escalones · %: la 2.ª columna es cuántos escalones tiene la tabla, no un %
    const pct = numero(f[2], true)
    if (!marca || pct == null) continue
    const v = pct > 1 ? pct / 100 : pct
    if (/^\(?GENERAL/.test(normMarca(marca))) general = v
    else porcentajes.push({ marca, pct: v })
  }

  const excepciones = filas('Excepciones')
    .map((f) => ({ marca: texto(f[0]), pvp: numero(f[1]) ?? NaN, modelo: texto(f[2]), coste: numero(f[3]) ?? NaN }))
    .filter((e) => e.marca && e.modelo && Number.isFinite(e.pvp) && Number.isFinite(e.coste))

  const par = new Map<string, number>()
  for (const f of filas('Parametros')) {
    const n = numero(f[1], true)
    if (n != null) par.set(normMarca(f[0]), n)
  }
  const parametro = (trozo: string) => [...par.entries()].find(([k]) => k.includes(trozo))?.[1]
  const pctGeneral = parametro('GENERAL')
  if (pctGeneral != null) general = pctGeneral > 1 ? pctGeneral / 100 : pctGeneral
  if (general == null || !(general > 0 && general < 1)) return { ok: false, error: 'Falta el % de coste general (fila «(GENERAL…)» de «Porcentajes» o el parámetro «% coste general»).' }

  const decimales = Math.round(parametro('REDONDEO') ?? 2)
  return {
    ok: true,
    avisos,
    reglas: {
      tabla,
      alias,
      porcentajes,
      general,
      excepciones,
      tolerancia: parametro('TOLERANCIA') ?? 0.01,
      distancia: parametro('DISTANCIA') ?? 1,
      decimales: decimales >= 0 && decimales <= 4 ? decimales : 2,
      diferenciaMinima: parametro('DIFERENCIA') ?? 0.01,
    },
  }
}

/** Lo que se enseña de unas reglas sin mandar las 300 filas al navegador */
export function resumenDeReglas(r: ReglasCoste) {
  return {
    marcasConTabla: new Set(r.tabla.map((t) => normMarca(t.marca))).size,
    escalones: r.tabla.length,
    alias: r.alias.length,
    porcentajes: r.porcentajes.length,
    excepciones: r.excepciones.length,
    general: r.general,
    tolerancia: r.tolerancia,
    distancia: r.distancia,
    diferenciaMinima: r.diferenciaMinima,
  }
}
