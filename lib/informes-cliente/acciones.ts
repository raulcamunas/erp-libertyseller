/**
 * EL DESGLOSE DE LAS ACCIONES DE PUBLICIDAD (Raúl, 7 dic 2026: «un reporte de qué cosas hemos negativizado, qué pujas hemos subido o bajado, presupuestos…
 * un desglose de todas las acciones, igual en un Excel, pero que se vea»). PURO: se prueba sin base de datos.
 *
 * Cada fila del registro de cambios (ads_cambios_log) se traduce a una acción que entiende el cliente: qué tipo de acción es, sobre qué producto y qué
 * búsqueda, cómo estaba y cómo queda, y por qué, sin la jerga interna (ni «Cerebro», ni «REVISAR», ni el CPA objetivo). Lo que no es un cambio en su
 * cuenta no sale: las propuestas descartadas, la firma de la ficha, el modo del motor, los ensayos y lo que no se llegó a aplicar.
 */

export type TipoAccion =
  | 'negativa'
  | 'negativa-producto'
  | 'negativa-orden'
  | 'puja-sube'
  | 'puja-baja'
  | 'presupuesto-sube'
  | 'presupuesto-baja'
  | 'pausa'
  | 'activa'
  | 'promovida'
  | 'keyword-nueva'
  | 'producto-nuevo'
  | 'campana-nueva'
  | 'estructura'
  | 'segmentacion'

/** [singular, plural] en minúscula, para «312 búsquedas excluidas» */
export const NOMBRE_ACCION: Record<TipoAccion, [string, string]> = {
  negativa: ['búsqueda excluida', 'búsquedas excluidas'],
  'negativa-producto': ['ficha de producto excluida', 'fichas de producto excluidas'],
  'negativa-orden': ['exclusión para ordenar campañas', 'exclusiones para ordenar campañas'],
  'puja-sube': ['puja subida', 'pujas subidas'],
  'puja-baja': ['puja bajada', 'pujas bajadas'],
  'presupuesto-sube': ['presupuesto subido', 'presupuestos subidos'],
  'presupuesto-baja': ['presupuesto bajado', 'presupuestos bajados'],
  pausa: ['segmentación pausada', 'segmentaciones pausadas'],
  activa: ['segmentación activada', 'segmentaciones activadas'],
  promovida: ['búsqueda ganadora con campaña propia', 'búsquedas ganadoras con campaña propia'],
  'keyword-nueva': ['palabra clave nueva', 'palabras clave nuevas'],
  'producto-nuevo': ['ficha de la competencia nueva', 'fichas de la competencia nuevas'],
  'campana-nueva': ['campaña nueva', 'campañas nuevas'],
  estructura: ['grupo o anuncio creado', 'grupos y anuncios creados'],
  segmentacion: ['ajuste de la segmentación automática', 'ajustes de la segmentación automática'],
}

/** El orden en que se enseñan: primero lo que recorta gasto, luego lo que impulsa, luego lo que capta */
export const ORDEN_ACCIONES: readonly TipoAccion[] = [
  'negativa',
  'negativa-producto',
  'puja-baja',
  'pausa',
  'presupuesto-baja',
  'puja-sube',
  'presupuesto-sube',
  'activa',
  'promovida',
  'keyword-nueva',
  'producto-nuevo',
  'campana-nueva',
  'segmentacion',
  'negativa-orden',
  'estructura',
]

/** El motivo genérico de cada tipo, cuando el del registro no se puede traducir */
const PORQUE: Record<TipoAccion, string> = {
  negativa: 'Búsqueda que atraía clics sin ventas o que no corresponde al producto',
  'negativa-producto': 'Ficha donde el anuncio gastaba sin vender',
  'negativa-orden': 'Para que dos campañas propias no compitan por la misma búsqueda',
  'puja-sube': 'Segmentación rentable con margen para ganar visibilidad',
  'puja-baja': 'Se ajusta lo que se paga por clic al valor real de la venta',
  'presupuesto-sube': 'Campaña rentable que se quedaba sin presupuesto',
  'presupuesto-baja': 'El presupuesto se concentra en lo que convierte',
  pausa: 'Gastaba sin traducirse en ventas',
  activa: 'Vuelve a anunciarse',
  promovida: 'Ha demostrado que vende: pasa a gestionarse con su propia puja',
  'keyword-nueva': 'Palabra clave del estudio de búsquedas del producto',
  'producto-nuevo': 'Producto de la competencia donde interesa anunciarse',
  'campana-nueva': 'Estructura de campañas del producto',
  estructura: 'Estructura de campañas del producto',
  segmentacion: 'Se ajusta dónde enseña Amazon el anuncio automático',
}

export interface AccionPpc {
  /** AAAA-MM-DD */
  fecha: string
  tipo: TipoAccion
  /** El producto de la campaña, legible */
  producto: string
  /** País de la cuenta de publicidad (ES, DE…) */
  pais: string | null
  /** El tipo de campaña en lenguaje de cliente */
  campana: string
  /** Sobre qué: la búsqueda, la segmentación, la ficha, «la campaña» */
  objeto: string
  antes: string | null
  despues: string | null
  motivo: string
  quien: string
}

/** Una acción tal y como la ve el cliente en el informe web (todas, una a una): sin «quién» (lo hacemos siempre nosotros) y con el motivo ya sin «gestor» */
export type AccionDelInforme = Omit<AccionPpc, 'quien'>

export interface DesgloseAcciones {
  total: number
  /** Con `montaje`, solo las optimizaciones; sin él (informes de antes del 11 dic 2026), todas */
  porTipo: Array<{ tipo: TipoAccion; cantidad: number; ejemplos: string[] }>
  /** Lo que es poner en marcha las campañas nuevas (grupos, anuncios, segmentación, activarlas), aparte de las optimizaciones */
  montaje?: { total: number; campanas: number; porTipo: Array<{ tipo: TipoAccion; cantidad: number; ejemplos: string[] }> }
  /** Unas cuantas, las últimas de los tipos que más pesan, para enseñar en el informe (todas van en el Excel) */
  muestra: AccionPpc[]
}

export interface FilaDelRegistro {
  creado_at: string
  accion: string
  entidad: string | null
  campo: string | null
  valor_anterior: string | null
  valor_nuevo: string | null
  motivo: string | null
  nombre_campana: string | null
  origen: string | null
  perfil_id?: string | null
  campaign_id?: string | null
}

/* ------------------------------------------------------------------ */
/* Las campañas, en lenguaje de cliente                                */
/* ------------------------------------------------------------------ */

/** El último trozo del nombre de campaña es la estrategia (ASIN | SKU | PRODUCTO | ESTRATEGIA) */
const TIPOS_CAMPANA: Array<{ re: RegExp; nombre: string; explicacion: string }> = [
  { re: /EXACTA|ESTABILIDAD|DOMINIO/i, nombre: 'Búsquedas exactas que ya venden', explicacion: 'Las búsquedas que han demostrado vender, cada una con su propia puja' },
  { re: /AMPLIA|FRASE/i, nombre: 'Búsquedas relacionadas', explicacion: 'Palabras elegidas para el producto y sus variaciones' },
  { re: /AUTO/i, nombre: 'Descubrimiento automático', explicacion: 'Amazon elige dónde enseñar el anuncio: sirve para encontrar búsquedas nuevas' },
  { re: /ATAQUE|ASIN/i, nombre: 'En fichas de la competencia', explicacion: 'El anuncio aparece dentro de productos parecidos' },
]
export function tipoDeCampana(nombre: string): { nombre: string; explicacion: string } {
  const estrategia = nombre.split('|').at(-1) ?? nombre
  return TIPOS_CAMPANA.find((t) => t.re.test(estrategia)) ?? { nombre: 'Otras campañas', explicacion: 'Marca, vídeo y campañas anteriores a la estructura actual' }
}

/** «MONTEVALLE SERRANO - PATA» → «Montevalle Serrano - Pata». Lo que no va en mayúsculas se deja como está */
export function nombreLegible(t: string): string {
  const x = t.trim()
  if (!x || x !== x.toUpperCase() || !/[A-ZÁÉÍÓÚÑ]{3}/.test(x)) return x
  return x.toLowerCase().replace(/(^|[\s\-/(+])([a-záéíóúñü])/g, (_, a: string, b: string) => a + b.toUpperCase())
}

/** El producto de una campaña: el tercer trozo del nombre (ASIN | SKU | PRODUCTO | ESTRATEGIA) */
export function productoDeCampana(nombre: string | null): string {
  const partes = (nombre ?? '').split('|').map((x) => x.trim())
  if (partes.length >= 3 && partes[2]) return nombreLegible(partes[2])
  return partes[0] ? nombreLegible(partes[0]) : 'Toda la cuenta'
}

/* ------------------------------------------------------------------ */
/* Una fila del registro → una acción                                   */
/* ------------------------------------------------------------------ */

const num = (v: string | null) => Number(String(v ?? '').replace(/\s*(€|al día)/g, '').replace(',', '.'))
const dinero = (v: string | null) => (Number.isFinite(num(v)) ? `${num(v).toFixed(2).replace('.', ',')} €` : String(v ?? ''))
const capital = (t: string) => t.charAt(0).toUpperCase() + t.slice(1)
const ASIN = /^B0[A-Z0-9]{8}$/i

/** La segmentación de una puja o un estado: «reseñas google», «búsquedas muy parecidas al producto», la ficha de un competidor */
function segmentacionDe(campo: string | null): string | null {
  const m = /«([^»]+)»/.exec(campo ?? '')
  if (!m) return null
  const t = m[1].trim()
  const asin = /^ASIN (B0[A-Z0-9]{8})/i.exec(t)
  if (asin) return `Ficha de un competidor (${asin[1].toUpperCase()})`
  if (/^coincidencia cercana$/i.test(t)) return 'Búsquedas muy parecidas al producto'
  if (/^coincidencia amplia$/i.test(t)) return 'Búsquedas relacionadas con el producto'
  if (/^sustitutos$/i.test(t)) return 'Productos que sustituyen al nuestro'
  if (/^complementarios$/i.test(t)) return 'Productos que se compran junto al nuestro'
  return `«${t}»`
}

/** El motivo del registro, traducido. Si no se reconoce, el genérico del tipo: nunca se enseña el texto interno tal cual */
export function motivoParaElCliente(tipo: TipoAccion, motivo: string | null): string {
  const m = (motivo ?? '').trim()
  let x: RegExpExecArray | null
  if ((x = /([\d.,]+) ?€? gastad[oa]s en (\d+) clics? sin ning[uú]n pedido/i.exec(m))) return `${dinero(x[1])} en ${x[2]} clics sin ninguna venta`
  if ((x = /ACoS ([\d.,]+) ?% con (\d+) pedidos?, por encima del objetivo \(([\d.,]+) ?%\)/i.exec(m)))
    return `La publicidad costaba el ${x[1]} % de lo vendido (${x[2]} ${x[2] === '1' ? 'pedido' : 'pedidos'}), por encima del objetivo del ${x[3]} %`
  if ((x = /ACoS ([\d.,]+) ?% con (\d+) pedidos?, por debajo del objetivo \(([\d.,]+) ?%\)/i.exec(m)))
    return `Rentable: la publicidad cuesta el ${x[1]} % de lo vendido (${x[2]} ${x[2] === '1' ? 'pedido' : 'pedidos'}), por debajo del objetivo del ${x[3]} %`
  if (/presupuesto sobredimensionado/i.test(m)) return 'La campaña usaba mucho menos presupuesto del que tenía: se ajusta a lo que gasta de verdad'
  if (/se queda sin presupuesto|agota (el|su) presupuesto|sin presupuesto antes/i.test(m)) return 'Campaña rentable que se quedaba sin presupuesto antes de acabar el día'
  if (/recorte del mes/i.test(m)) return 'Ajuste para que el mes cierre dentro del presupuesto acordado'
  if (/para que no compita/i.test(m)) return PORQUE['negativa-orden']
  if (/no comparte ninguna palabra|no tiene que ver|no corresponde|irrelevante|otro producto|marca ajena/i.test(m)) return 'Búsqueda que no corresponde al producto'
  // Las búsquedas que se excluyen al estudiar el producto («Cerebro · Marca competidora»): su porqué, no el de una palabra clave nueva
  if (/^cerebro/i.test(m) && (tipo === 'negativa' || tipo === 'negativa-producto')) {
    const porque = Object.entries(EXCLUIDA_DEL_ESTUDIO).find(([clave]) => m.toLowerCase().includes(clave))
    return porque ? porque[1] : 'Búsqueda que no corresponde al producto'
  }
  if ((x = /^cerebro: ?([\d.]+) búsquedas al mes/i.exec(m))) return `Palabra clave del estudio de búsquedas del producto: ${x[1]} búsquedas al mes`
  if (/^cerebro/i.test(m)) return PORQUE['keyword-nueva']
  if (/asin grabber/i.test(m)) {
    const caro = /más caro/i.test(m)
    const valorado = /peor valorado \(([\d.,]+)★\)/i.exec(m)
    if (caro && valorado) return 'Competidor más caro y peor valorado que el nuestro: buen escaparate para el anuncio'
    if (valorado) return `Competidor peor valorado (${valorado[1]}★): buen escaparate para el anuncio`
    if (caro) return 'Competidor más caro que el nuestro: buen escaparate para el anuncio'
    return PORQUE['producto-nuevo']
  }
  if ((x = /se lleva clics en \d+ búsquedas? del producto \(«([^»]+)»/i.exec(m))) return `Competidor que aparece en las búsquedas del producto («${x[1]}»)`
  if (/brand analytics|desde seo/i.test(m)) return 'Búsqueda con potencial en los datos de búsqueda de Amazon'
  // Sin el «(17.65 % del presupuesto)» del registro: es el reparto interno del presupuesto entre las campañas del arranque y al cliente no le dice nada
  if (/estructura de arranque/i.test(m)) return PORQUE['campana-nueva']
  if (/cambio a mano|edición a mano|lo cambia una persona/i.test(m)) return AJUSTE_REVISADO
  return PORQUE[tipo]
}

/** El porqué de las búsquedas que se excluyen al estudiar el producto, como lo apunta el registro («Cerebro · Otra categoría o falso amigo») */
const EXCLUIDA_DEL_ESTUDIO: Record<string, string> = {
  'otra categoría': 'Búsqueda de otra categoría: no corresponde al producto',
  'formato incompatible': 'Busca otro formato del producto',
  'producto ajeno': 'Búsqueda que no corresponde al producto',
  'marca competidora': 'Busca otra marca',
  'aparatos o servicios': 'Busca aparatos o servicios, no este producto',
  'intención no comercial': 'Búsqueda sin intención de compra',
  'segmento equivocado': 'Busca otro tipo de producto o de cliente',
}

/**
 * Lo que hace una persona del equipo a mano. Sin «gestor de la cuenta» ni «sistema de optimización»: para el cliente lo hacemos
 * siempre nosotros (Raúl, 11 dic 2026). Los informes guardados antes de ese día traen el texto viejo: `motivoSinGestor` lo cambia al pintarlos.
 */
const AJUSTE_REVISADO = 'Ajuste tras revisar la campaña'
export const motivoSinGestor = (m: string): string => (/gestor de la cuenta/i.test(m) ? AJUSTE_REVISADO : m)

const QUIEN: Record<string, string> = { agente: 'Sistema de optimización', automatico: 'Sistema de optimización', manual: 'Gestor de la cuenta', estructura: 'Montaje de campañas' }

/** PURO. Una fila del registro → la acción para el cliente; null si no es un cambio en su cuenta */
export function clasificarAccion(r: FilaDelRegistro, pais: string | null = null): AccionPpc | null {
  const campo = (r.campo ?? '').toLowerCase()
  const entidad = (r.entidad ?? '').toLowerCase()
  if (r.origen === 'ensayo') return null
  if (r.accion === 'descartar' || r.accion === 'firmar') return null
  if (entidad === 'motor' || entidad === 'ficha' || entidad === 'propuesta') return null
  if (campo.includes('modo del motor') || campo.includes('tacosobjetivo') || campo === 'deshacer') return null

  let tipo: TipoAccion | null = null
  if (r.accion === 'negativizar') {
    if (/^para que no compita/i.test(r.motivo ?? '')) tipo = 'negativa-orden'
    else tipo = campo.includes('producto') || ASIN.test((r.valor_nuevo ?? '').trim()) ? 'negativa-producto' : 'negativa'
  } else if (r.accion === 'promover') tipo = 'promovida'
  else if (r.accion === 'pausar' || r.accion === 'archivar') tipo = 'pausa'
  else if (r.accion === 'activar') tipo = 'activa'
  else if (r.accion === 'crear') tipo = entidad === 'keyword' ? 'keyword-nueva' : entidad === 'target' ? 'producto-nuevo' : entidad === 'campaña' || entidad === 'campana' ? 'campana-nueva' : 'estructura'
  else if (r.accion === 'cambiar') {
    const a = num(r.valor_anterior)
    const b = num(r.valor_nuevo)
    const numeros = Number.isFinite(a) && Number.isFinite(b)
    if (campo.includes('puja') || campo.includes('bid')) {
      if (numeros && a === b) return null
      tipo = !numeros || b > a ? 'puja-sube' : 'puja-baja'
    } else if (campo.includes('presupuesto') || campo.includes('budget')) {
      if (numeros && a === b) return null
      tipo = !numeros || b > a ? 'presupuesto-sube' : 'presupuesto-baja'
    } else if (campo.includes('estado')) tipo = /PAUS/i.test(r.valor_nuevo ?? '') ? 'pausa' : 'activa'
    else if (campo.includes('grupos de segmentación') || campo.includes('grupos de segmentacion')) tipo = 'segmentacion'
  }
  if (!tipo) return null

  const nuevo = (r.valor_nuevo ?? '').trim()
  let objeto = 'La campaña'
  let antes: string | null = null
  let despues: string | null = null
  switch (tipo) {
    case 'negativa':
    case 'negativa-orden':
      objeto = `«${nuevo}»`
      break
    case 'negativa-producto':
      objeto = ASIN.test(nuevo) ? `Ficha del producto ${nuevo.toUpperCase()}` : `«${nuevo}»`
      break
    case 'puja-sube':
    case 'puja-baja':
      objeto = segmentacionDe(r.campo) ?? 'Puja de la segmentación'
      antes = dinero(r.valor_anterior)
      despues = dinero(r.valor_nuevo)
      break
    case 'presupuesto-sube':
    case 'presupuesto-baja':
      objeto = 'Presupuesto diario de la campaña'
      antes = `${dinero(r.valor_anterior)} al día`
      despues = `${dinero(r.valor_nuevo)} al día`
      break
    case 'pausa':
    case 'activa':
      objeto = segmentacionDe(r.campo) ?? 'La campaña'
      antes = r.valor_anterior ? capital(r.valor_anterior.toLowerCase()) : null
      despues = tipo === 'pausa' ? 'Pausada' : 'Activa'
      break
    case 'promovida': {
      const [termino] = nuevo.split('→').map((x) => x.trim())
      objeto = `«${termino}»`
      despues = 'Campaña propia de búsqueda exacta'
      break
    }
    case 'keyword-nueva': {
      const [termino, puja] = nuevo.split('·').map((x) => x.trim())
      objeto = `«${termino}»`
      despues = puja ? `Puja de ${dinero(puja)}` : null
      break
    }
    case 'producto-nuevo': {
      const [destino, puja] = nuevo.split('·').map((x) => x.trim())
      objeto = ASIN.test(destino) ? `Ficha del producto ${destino.toUpperCase()}` : destino
      despues = puja ? `Puja de ${dinero(puja)}` : null
      break
    }
    case 'campana-nueva': {
      objeto = `Campaña «${tipoDeCampana(r.nombre_campana ?? '').nombre}»`
      const pres = /([\d.,]+) al día/.exec(nuevo)
      despues = pres ? `${dinero(pres[1])} al día` : null
      break
    }
    case 'estructura':
      objeto = entidad === 'grupo' ? 'Grupo de anuncios' : entidad === 'anuncio' ? 'Anuncio del producto' : capital(entidad || 'Estructura')
      break
    case 'segmentacion':
      objeto = 'Segmentación automática'
      despues = nuevo || null
      break
  }

  return {
    fecha: r.creado_at.slice(0, 10),
    tipo,
    producto: productoDeCampana(r.nombre_campana),
    pais,
    campana: r.nombre_campana ? tipoDeCampana(r.nombre_campana).nombre : '—',
    objeto,
    antes,
    despues,
    motivo: motivoParaElCliente(tipo, r.motivo),
    quien: QUIEN[r.origen ?? ''] ?? 'Gestor de la cuenta',
  }
}

/** Una línea corta de ejemplo: «reseñas google: de 0,83 € a 0,63 €», «"serrano schinken"» */
export function ejemploDeAccion(a: AccionPpc): string {
  if (a.antes && a.despues) return `${a.objeto}: de ${a.antes} a ${a.despues}`
  return a.objeto
}

const resumenPorTipo = (acciones: readonly AccionPpc[]) => {
  const porTipo = new Map<TipoAccion, { cantidad: number; ejemplos: string[] }>()
  for (const a of acciones) {
    const x = porTipo.get(a.tipo) ?? { cantidad: 0, ejemplos: [] }
    x.cantidad++
    const ej = ejemploDeAccion(a)
    if (x.ejemplos.length < 3 && !x.ejemplos.includes(ej)) x.ejemplos.push(ej)
    porTipo.set(a.tipo, x)
  }
  return ORDEN_ACCIONES.filter((t) => porTipo.has(t)).map((t) => ({ tipo: t, ...porTipo.get(t)! }))
}

/** La muestra: de cada tipo que pesa (sin la estructura), las más recientes, repartidas; con antes y después primero porque se entienden solas */
const muestraDe = (acciones: readonly AccionPpc[], cuantas: number): AccionPpc[] => {
  const utiles = resumenPorTipo(acciones).filter((t) => t.tipo !== 'estructura' && t.tipo !== 'negativa-orden')
  const elegidas: AccionPpc[] = []
  for (let vuelta = 0; elegidas.length < cuantas && vuelta < 10; vuelta++) {
    for (const t of utiles) {
      const delTipo = acciones.filter((a) => a.tipo === t.tipo).sort((a, b) => b.fecha.localeCompare(a.fecha) || Number(Boolean(b.antes)) - Number(Boolean(a.antes)))
      const sig = delTipo[vuelta]
      if (sig && elegidas.length < cuantas) elegidas.push(sig)
    }
  }
  return elegidas
}

/**
 * PURO. El resumen por tipo y una muestra para el informe (todas las acciones van en el Excel). Con `esMontaje`, lo que es poner en marcha una campaña nueva
 * va aparte (11 dic 2026: el mensual de Solter decía «27 optimizaciones» arriba y «Las 260 acciones» abajo) y la muestra enseña primero optimizaciones.
 */
export function desgloseDe(acciones: readonly AccionPpc[], muestra = 10, esMontaje?: (i: number) => boolean, campanasNuevas = 0): DesgloseAcciones {
  if (!esMontaje) {
    const elegidas = muestraDe(acciones, muestra).sort((a, b) => b.fecha.localeCompare(a.fecha))
    return { total: acciones.length, porTipo: resumenPorTipo(acciones), muestra: elegidas }
  }
  const optim = acciones.filter((_, i) => !esMontaje(i))
  const montaje = acciones.filter((_, i) => esMontaje(i))
  const elegidas = muestraDe(optim, muestra)
  if (elegidas.length < muestra) elegidas.push(...muestraDe(montaje, muestra - elegidas.length))
  elegidas.sort((a, b) => b.fecha.localeCompare(a.fecha))
  return {
    total: acciones.length,
    porTipo: resumenPorTipo(optim),
    montaje: montaje.length ? { total: montaje.length, campanas: campanasNuevas, porTipo: resumenPorTipo(montaje) } : undefined,
    muestra: elegidas,
  }
}

/* ------------------------------------------------------------------ */
/* Grupos de color (Excel e informe web)                               */
/* ------------------------------------------------------------------ */

export type IdGrupoAccion = 'recorte' | 'impulso' | 'captacion' | 'orden' | 'montaje'

export interface GrupoAccion {
  id: IdGrupoAccion
  nombre: string
  explica: string
  /** El color fuerte: la tira de la fila y el texto de la acción */
  color: string
  /** El mismo, muy claro: el fondo de la acción */
  fondo: string
}

/** Los cinco grupos de color de las acciones: los mismos en el Excel y en el informe web. `color` y `fondo` en hexadecimal sin «#» (el Excel los quiere así) */
export const GRUPOS_ACCION: readonly GrupoAccion[] = [
  { id: 'recorte', nombre: 'Recortar gasto', explica: 'Para que el anuncio no gaste donde no vende: búsquedas y fichas excluidas (sin ventas o que no son del producto), pujas y presupuestos bajados y segmentaciones pausadas.', color: 'D9542B', fondo: 'FCEBE4' },
  { id: 'impulso', nombre: 'Impulsar lo que vende', explica: 'Más puja o presupuesto, o una campaña propia, para lo que ya está vendiendo.', color: '3C9A5F', fondo: 'E5F3EA' },
  { id: 'captacion', nombre: 'Captar búsquedas nuevas', explica: 'Palabras clave nuevas y fichas de la competencia donde interesa que salga el anuncio.', color: '2F7BBF', fondo: 'E3EEF8' },
  { id: 'orden', nombre: 'Ordenar las campañas', explica: 'Exclusiones y ajustes para que nuestras campañas no compitan entre sí por la misma búsqueda.', color: 'B8860B', fondo: 'F8F0DA' },
  { id: 'montaje', nombre: 'Montar campañas nuevas', explica: 'Las campañas, grupos y anuncios creados para poner en marcha un producto.', color: '8256B8', fondo: 'EFE8F7' },
]

export const GRUPO_DE_ACCION: Record<TipoAccion, IdGrupoAccion> = {
  negativa: 'recorte',
  'negativa-producto': 'recorte',
  'puja-baja': 'recorte',
  pausa: 'recorte',
  'presupuesto-baja': 'recorte',
  'puja-sube': 'impulso',
  'presupuesto-sube': 'impulso',
  activa: 'impulso',
  promovida: 'impulso',
  'keyword-nueva': 'captacion',
  'producto-nuevo': 'captacion',
  'negativa-orden': 'orden',
  segmentacion: 'orden',
  'campana-nueva': 'montaje',
  estructura: 'montaje',
}
export const grupoDeAccion = (t: TipoAccion): GrupoAccion => GRUPOS_ACCION.find((g) => g.id === GRUPO_DE_ACCION[t]) ?? GRUPOS_ACCION[0]

/**
 * El nombre del producto, corto: los títulos de Amazon son de 200 caracteres («Creative Toys It’s a Dog’s Life Party Game | Autoconocimiento y
 * Eneagrama | Juego Mesa con 126 Cartas…»). Se queda la primera parte, que es el nombre, y como mucho 80 caracteres.
 */
export function productoCorto(t: string): string {
  const limpio = t.replace(/\s+/g, ' ').trim()
  const primera = limpio.split(/\s[|–—]\s|\s-\s/)[0]?.trim() || limpio
  return primera.length > 80 ? `${primera.slice(0, 79).replace(/[\s,.;:]+\S*$/, '')}…` : primera
}
