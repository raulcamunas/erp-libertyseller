/**
 * EL INFORME AL CLIENTE (versión 2): un solo esqueleto para el resumen semanal, el quincenal y el mensual.
 *
 * Decisiones de Raúl (4 dic 2026):
 *   · Informativo: describe lo que ha pasado y lo que se ha hecho. NO lleva plan ni promete nada (casi todo lo hace el sistema solo).
 *   · Semanal = resumen corto por correo · quincenal = informe · mensual = informe completo.
 *   · Web y PDF.
 *
 * Todas las cifras las calcula el ERP con lo que ya tiene guardado (Sellerboard propio, Amazon Ads, Brand Analytics, la competencia que se sigue
 * y el registro de cambios). La lectura son frases construidas con esas cifras: nunca un número que no esté aquí.
 */

export type TipoInforme = 'semanal' | 'quincenal' | 'mensual'

/**
 * EL ENFOQUE DEL INFORME (7 dic 2026, configuración por cliente, migración 377). No es lo mismo una marca propia que una reventa:
 *   · marca_propia → SEO, PPC, BSR, mercado (Brand Analytics) y competencia
 *   · reventa      → Buy Box, precios (el motor sube y baja), stock y reposición; sin mercado ni competencia
 *   · mixto        → todo
 */
export type Enfoque = 'marca_propia' | 'reventa' | 'mixto'
export const NOMBRE_ENFOQUE: Record<Enfoque, string> = { marca_propia: 'Marca propia', reventa: 'Reventa / arbitraje', mixto: 'Mixto' }
export const EXPLICA_ENFOQUE: Record<Enfoque, string> = {
  marca_propia: 'SEO, PPC, BSR, cuota de mercado y competencia',
  reventa: 'Buy Box, precios, stock y reposición',
  mixto: 'Todo: lo de marca propia y lo de reventa',
}

/** Buy Box, precios y stock: lo que importa en una cuenta de reventa (lib/informes-cliente/reventa-servidor.ts) */
export interface DatosReventa {
  buybox: {
    ofertas: number
    nuestras: number
    /** Ofertas con la Buy Box ahora mismo */
    pct: number | null
    /** En el periodo: veces que se ganó y se perdió, y cambios de precio del motor */
    ganadas: number
    perdidas: number
    cambiosPrecio: number
    subidas: number
    bajadas: number
    ejemplos: Array<{ producto: string; antes: number; despues: number }>
    leidoAt: string | null
  } | null
  stock: {
    referencias: number
    vendibles: number
    deCamino: number
    coberturaDias: number | null
    roturas14: number
    roturas30: number
    agotadosConVentas: number
    unidadesPropuestas: number
    proximoEnvio: { salirAntesDe: string; unidades: number } | null
    calculadoAt: string | null
  } | null
}

export const DIAS: Record<TipoInforme, number> = { semanal: 7, quincenal: 14, mensual: 30 }
export const TITULO: Record<TipoInforme, string> = { semanal: 'Resumen semanal', quincenal: 'Informe quincenal', mensual: 'Informe mensual' }

/** Las cifras de negocio de un periodo (Sellerboard propio: todo lo vendido, no solo lo de publicidad) */
export interface CifrasNegocio {
  ventas: number
  unidades: number
  pedidos: number
  /** Lo invertido en publicidad (en positivo) */
  publicidad: number
  /** Lo vendido con un clic de anuncio */
  ventasPublicidad: number
  reembolsos: number
  /** % de unidades devueltas */
  tasaDevolucion: number | null
  ticketMedio: number | null
  /** Publicidad sobre ventas totales */
  tacos: number | null
  sesiones: number | null
  conversion: number | null
}

export interface Mercado {
  codigo: string
  nombre: string
  actual: CifrasNegocio
  anterior: CifrasNegocio
}

export interface ProductoInforme {
  asin: string
  nombre: string
  imagen: string | null
  mercado: string
  ventas: number
  ventasAntes: number
  unidades: number
  sesiones: number | null
  conversion: number | null
  publicidad: number
  ventasPublicidad: number
  /** Gasto / ventas de publicidad */
  acos: number | null
  /** % de lo que vende este producto que llega por publicidad */
  pesoPublicidad: number | null
  devueltas: number
  /** Ranking en su categoría (BSR) ahora y hace unos días; solo en marca propia */
  bsr?: number | null
  bsrAntes?: number | null
}

/** Publicidad: lo que da Amazon Ads (las ventas que Amazon atribuye a un clic en 7 días) */
export interface CifrasPublicidad {
  gasto: number
  ventas: number
  pedidos: number
  clics: number
  impresiones: number
}

export interface TipoDeCampana {
  /** En lenguaje de cliente: «Búsquedas exactas», «Descubrimiento automático»… */
  nombre: string
  explicacion: string
  gasto: number
  ventas: number
  pedidos: number
  clics: number
}

export interface Busqueda {
  termino: string
  clics: number
  gasto: number
  pedidos: number
  ventas: number
}

/** Un tipo de cambio hecho en la cuenta, agrupado y explicado */
export interface TrabajoHecho {
  clave: string
  titulo: string
  /** El título para una sola acción: «segmentación pausada» */
  singular: string
  porque: string
  cantidad: number
  /** Dos o tres ejemplos reales, ya escritos para el cliente */
  ejemplos: string[]
  /** El resultado medido, solo cuando ya se puede medir y es favorable */
  resultado: string | null
  /** Exclusiones: lo que esas búsquedas gastaban sin vender en las dos semanas anteriores */
  ahorro: number | null
}

export interface CambioDeFicha {
  asin: string
  producto: string
  fecha: string
  campos: string[]
}

/** Una búsqueda de Brand Analytics: cuánto del mercado es nuestro */
export interface BusquedaMercado {
  consulta: string
  volumen: number | null
  cuotaImpresiones: number | null
  cuotaClics: number | null
  cuotaCompras: number | null
  comprasSector: number | null
  precioSector: number | null
  precioNuestro: number | null
  /** En lenguaje de cliente y en positivo: «Búsqueda ganada», «Convierte por encima de la media», «En la media del mercado», «Con recorrido» */
  etiqueta: string
}

export interface Embudo {
  impresiones: { sector: number; nuestro: number }
  clics: { sector: number; nuestro: number }
  cesta: { sector: number; nuestro: number }
  compras: { sector: number; nuestro: number }
}

export interface Rival {
  nombre: string
  marca: string | null
  imagen: string | null
  precio: number | null
  ranking: number | null
  categoria: string | null
  frente: string
}

export interface MovimientoRival {
  fecha: string
  quien: string
  que: string
}

export interface InformeCliente {
  version: 2
  /** El periodo es un mes natural entero (del 1 al último día): se titula «Noviembre 2026» y se compara con el mes anterior. Si no, con los mismos días de antes */
  mesNatural?: boolean
  /** Marca propia, reventa o mixto (configuración del cliente). Sin él (informes de antes del 7 dic), marca propia */
  enfoque?: Enfoque
  /** Buy Box, precios y stock (reventa y mixto) */
  reventa?: DatosReventa | null
  tipo: TipoInforme
  cliente: string
  desde: string
  hasta: string
  anterior: { desde: string; hasta: string }
  dias: number
  moneda: string
  generadoAt: string

  negocio: {
    actual: CifrasNegocio
    anterior: CifrasNegocio
    mercados: Mercado[]
    /** Ventas e inversión por mes (los últimos que haya, hasta 12) */
    serie: Array<{ mes: string; ventas: number; publicidad: number }>
    diario: Array<{ dia: string; ventas: number; publicidad: number }>
    productos: ProductoInforme[]
  }

  publicidad: {
    actual: CifrasPublicidad
    anterior: CifrasPublicidad
    porTipo: TipoDeCampana[]
    queVenden: Busqueda[]
    sinVenta: Busqueda[]
    /** Lo gastado en búsquedas que no han vendido, y cuántas eran */
    gastoSinVenta: number
    /** Lo gastado en todas las búsquedas de esa misma foto: la base para el porcentaje */
    gastoBusquedas: number
    busquedasSinVenta: number
    busquedasConVenta: number
    /** Las semanas que cubren las búsquedas (Amazon las da por semana) */
    busquedasPeriodo: string | null
  }

  trabajo: {
    total: number
    hecho: TrabajoHecho[]
    fichas: CambioDeFicha[]
  }

  /** Brand Analytics. Null en el semanal o si no hay datos */
  mercado: {
    periodo: string
    embudo: Embudo
    busquedas: BusquedaMercado[]
  } | null

  /** La competencia que se sigue. Null en el semanal */
  competencia: {
    rivales: Rival[]
    movimientos: MovimientoRival[]
    seguidos: number
  } | null

  /** Fichas: avisos de Amazon. Null si no hay revisión */
  fichas: {
    revisadas: number
    conAvisos: number
    ocultas: number
  } | null

  /** Avisos del momento (stock, fichas ocultas…). SOLO para el gestor: no salen ni en el informe ni en el correo (Raúl, 4 dic 2026) */
  alertas: string[]

  lectura: {
    titular: string
    puntos: string[]
    /** Lo que destaca de las ventas del mes en el año: «el tercer mejor mes del año», «por encima de la media mensual del año»; null si nada */
    destacadoMes: string | null
  }

  fuentes: Array<{ dato: string; fuente: string }>

  /** Lo que añade el gestor al editar (ver `aplicarEdiciones`): secciones que se quitan y su nota. No viene del motor */
  ocultas?: Seccion[]
  nota?: { titulo: string; texto: string } | null
}

/* ------------------------------------------------------------------ */
/* Lo que el gestor cambia antes de publicar                           */
/* ------------------------------------------------------------------ */

/** Las secciones del informe que se pueden quitar (el resumen de la primera página y el cierre van siempre) */
export type Seccion = 'serie' | 'productos' | 'trabajo' | 'buybox' | 'stock' | 'publicidad' | 'mercado' | 'competencia'
export const SECCIONES: ReadonlyArray<{ id: Seccion; nombre: string; soloMensual?: boolean; noSemanal?: boolean; reventa?: boolean }> = [
  { id: 'serie', nombre: 'Cómo viene la cuenta mes a mes', soloMensual: true },
  { id: 'productos', nombre: 'Producto a producto', noSemanal: true },
  { id: 'trabajo', nombre: 'El trabajo del periodo' },
  { id: 'buybox', nombre: 'Buy Box y precios', reventa: true },
  { id: 'stock', nombre: 'Stock y reposición', reventa: true },
  { id: 'publicidad', nombre: 'Publicidad', noSemanal: true },
  { id: 'mercado', nombre: 'Posición en el mercado', noSemanal: true },
  { id: 'competencia', nombre: 'Competencia', noSemanal: true },
]

/** Lo hecho fuera del ERP que añade el gestor (lo mismo que `extra` de los informes de antes) */
export interface TrabajoExtra {
  titulo: string
  cantidad: number
  porque: string
}

/**
 * LAS EDICIONES DEL GESTOR, guardadas aparte de las cifras (columna `ediciones`, migración 375). Las cifras del motor NO se tocan: el gestor cambia los
 * textos, quita lo que no quiere enseñar, añade lo que ha hecho fuera del ERP y una nota suya. Si vuelve a calcular las cifras, sus ediciones siguen ahí.
 */
export interface Ediciones {
  titular?: string | null
  /** «Cómo ha ido» entero, en el orden que quiere. null = el del motor */
  puntos?: string[] | null
  ocultas?: Seccion[]
  /** Por clave de cada tarjeta de «El trabajo del periodo» */
  trabajo?: Record<string, { titulo?: string; porque?: string; resultado?: string | null; oculto?: boolean }>
  extra?: TrabajoExtra[]
  nota?: { titulo: string; texto: string } | null
}

/** Lo que el administrativo escribe en el correo (el resto lo pone el informe) */
export interface TextosDelCorreo {
  para: string
  asunto: string
  saludo: string
  intro: string
  firma: string
}

const recorta = (t: unknown, n: number) => String(t ?? '').slice(0, n)

/** PURO. Limpia lo que llega del navegador antes de guardarlo */
export function limpiarEdiciones(e: unknown): Ediciones {
  const x = (e && typeof e === 'object' ? e : {}) as Record<string, unknown>
  const out: Ediciones = {}
  if (typeof x.titular === 'string' && x.titular.trim()) out.titular = recorta(x.titular.trim(), 300)
  if (Array.isArray(x.puntos)) out.puntos = x.puntos.map((p) => recorta(p, 600).trim()).filter(Boolean).slice(0, 14)
  if (Array.isArray(x.ocultas)) out.ocultas = x.ocultas.filter((s): s is Seccion => SECCIONES.some((k) => k.id === s))
  if (x.trabajo && typeof x.trabajo === 'object') {
    out.trabajo = {}
    for (const [k, v] of Object.entries(x.trabajo as Record<string, Record<string, unknown>>).slice(0, 20)) {
      if (!v || typeof v !== 'object') continue
      out.trabajo[recorta(k, 40)] = {
        ...(typeof v.titulo === 'string' ? { titulo: recorta(v.titulo, 120) } : {}),
        ...(typeof v.porque === 'string' ? { porque: recorta(v.porque, 400) } : {}),
        ...(v.resultado === null || typeof v.resultado === 'string' ? { resultado: v.resultado === null ? null : recorta(v.resultado, 400) } : {}),
        ...(v.oculto === true ? { oculto: true } : {}),
      }
    }
  }
  if (Array.isArray(x.extra))
    out.extra = (x.extra as Array<Record<string, unknown>>)
      .map((l) => ({ titulo: recorta(l?.titulo, 120).trim(), cantidad: Math.max(0, Math.min(9999, Math.round(Number(l?.cantidad) || 0))), porque: recorta(l?.porque, 300).trim() }))
      .filter((l) => l.titulo)
      .slice(0, 12)
  if (x.nota && typeof x.nota === 'object') {
    const n = x.nota as Record<string, unknown>
    const texto = recorta(n.texto, 2000).trim()
    if (texto) out.nota = { titulo: recorta(n.titulo, 120).trim() || 'Nota de tu gestor', texto }
  }
  return out
}

/** PURO. El informe tal como lo verá el cliente: las cifras del motor con las ediciones del gestor encima */
export function aplicarEdiciones(d: InformeCliente, e: Ediciones | null | undefined): InformeCliente {
  if (!e) return d
  const hecho = d.trabajo.hecho
    .filter((h) => !e.trabajo?.[h.clave]?.oculto)
    .map((h) => {
      const c = e.trabajo?.[h.clave]
      return c ? { ...h, titulo: c.titulo?.trim() || h.titulo, singular: c.titulo?.trim() || h.singular, porque: c.porque?.trim() || h.porque, resultado: c.resultado === undefined ? h.resultado : c.resultado?.trim() || null } : h
    })
  const extra = (e.extra ?? []).map((l, i) => ({ clave: `extra-${i}`, titulo: l.titulo, singular: l.titulo, porque: l.porque, cantidad: l.cantidad, ejemplos: [], resultado: null, ahorro: null }))
  const todo = [...hecho, ...extra]
  return {
    ...d,
    lectura: { ...d.lectura, titular: e.titular?.trim() || d.lectura.titular, puntos: e.puntos ?? d.lectura.puntos },
    trabajo: { ...d.trabajo, hecho: todo, total: todo.reduce((a, h) => a + h.cantidad, 0) },
    ocultas: e.ocultas ?? [],
    nota: e.nota ?? null,
  }
}

/** PURO. ¿Del 1 al último día de un mismo mes? */
export function esMesNatural(desde: string, hasta: string): boolean {
  if (desde.slice(0, 7) !== hasta.slice(0, 7) || desde.slice(8) !== '01') return false
  const siguiente = new Date(Date.parse(`${hasta}T12:00:00Z`) + 86_400_000).toISOString()
  return siguiente.slice(8, 10) === '01'
}

/* ------------------------------------------------------------------ */
/* Cálculos pequeños, iguales en la web, el PDF y el correo            */
/* ------------------------------------------------------------------ */

export const acosDe = (p: Pick<CifrasPublicidad, 'gasto' | 'ventas'>) => (p.ventas > 0 ? p.gasto / p.ventas : null)
export const roasDe = (p: Pick<CifrasPublicidad, 'gasto' | 'ventas'>) => (p.gasto > 0 ? p.ventas / p.gasto : null)
export const variacion = (a: number | null | undefined, b: number | null | undefined) => (a == null || b == null || b === 0 ? null : (a - b) / Math.abs(b))

/** «4.472 €» con punto de miles también en cuatro cifras */
export function euros(n: number | null | undefined, decimales = 0, moneda = 'EUR'): string {
  if (n == null || !Number.isFinite(n)) return '—'
  const [ent, fr] = Math.abs(n).toFixed(decimales).split('.')
  const s = `${n < -0.0049 ? '−' : ''}${ent.replace(/\B(?=(\d{3})+(?!\d))/g, '.')}${fr ? `,${fr}` : ''}`
  return `${s} ${moneda === 'USD' ? '$' : moneda === 'GBP' ? '£' : '€'}`
}

export function porcentaje(n: number | null | undefined, decimales = 1): string {
  if (n == null || !Number.isFinite(n)) return '—'
  return `${(n * 100).toFixed(decimales).replace('.', ',')} %`
}

export function entero(n: number | null | undefined): string {
  if (n == null || !Number.isFinite(n)) return '—'
  return Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.')
}

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']
export const fecha = (d: string) => `${Number(d.slice(8, 10))} de ${MESES[Number(d.slice(5, 7)) - 1]}`
export const mesLargo = (mes: string) => `${MESES[Number(mes.slice(5, 7)) - 1]} ${mes.slice(0, 4)}`
export const mesCorto = (mes: string) => MESES[Number(mes.slice(5, 7)) - 1].slice(0, 3)
export function periodoEnTexto(desde: string, hasta: string): string {
  return desde.slice(0, 7) === hasta.slice(0, 7)
    ? `del ${Number(desde.slice(8, 10))} al ${fecha(hasta)} de ${hasta.slice(0, 4)}`
    : `del ${fecha(desde)} al ${fecha(hasta)} de ${hasta.slice(0, 4)}`
}
