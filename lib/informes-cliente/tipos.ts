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

import type { DesgloseAcciones } from './acciones'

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
    /**
     * ¿Pone precios NUESTRO motor? (bb_config en modo «activo», vigilando, con productos en dinámico). Si no —ShoesF el 7 dic 2026: en simulación y con el
     * repricer de Amazon puesto—, la Buy Box que se gana o se pierde no es trabajo nuestro y el informe no la enseña (Raúl: «la 3 no la entiendo»).
     * Los informes de antes no lo traen: se toma por activo si cambió algún precio.
     */
    motorActivo?: boolean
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
  /** Beneficio neto (Sellerboard propio, con costes, tarifas, publicidad e IVA). Null si faltan costes de producto en más del 5 % de las unidades */
  beneficio?: number | null
  /** Beneficio entre ventas */
  margen?: number | null
  /** Beneficio entre el coste del producto; solo con TODOS los costes puestos */
  roi?: number | null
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
  /** Mixto: true = de una marca propia del cliente (PPC, SEO, ranking), false = reventa (Buy Box, stock) */
  propia?: boolean | null
  /** Beneficio del producto en el periodo y por unidad (null sin su coste) */
  beneficio?: number | null
  margenUnidad?: number | null
  margen?: number | null
  roi?: number | null
  /** Buy Box: si la tenemos ahora, nuestro precio y el de la Buy Box (null si no se vigila) */
  buybox?: boolean | null
  precioNuestro?: number | null
  precioBuybox?: number | null
  /** Unidades en Amazon y días que cubren al ritmo de los últimos 30 días */
  stock?: number | null
  diasStock?: number | null
  /** Reseñas (Keepa, una foto al día): nota, cuántas y cuántas nuevas en el periodo */
  valoracion?: number | null
  numResenas?: number | null
  resenasNuevas?: number | null
  /** Precio medio de venta en el periodo */
  precioMedio?: number | null
  /**
   * El tráfico del producto en las búsquedas de Amazon (Brand Analytics del periodo): cuántas veces se enseña, cuántos clics y cuántas compras se lleva, y lo
   * mismo de todo el mercado en esas búsquedas (para comparar su conversión con la media). Null sin Brand Analytics.
   */
  busquedas?: { impresiones: number; clics: number; compras: number; impresionesMercado: number; clicsMercado: number; comprasMercado: number } | null
  /** Su puesto en la categoría con el nombre de la categoría (para compararlo con los rivales de la misma) */
  categoria?: string | null
}

/** Reseñas de los productos (mensual) */
export interface ResenasInforme {
  /** Nota media ponderada por reseñas */
  nota: number | null
  resenas: number
  nuevas: number
  productos: Array<{ nombre: string; asin: string; mercado: string; nota: number | null; resenas: number | null; nuevas: number | null }>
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
  /** Desde el 11 dic 2026: cuántas campañas de ese tipo han gastado en el periodo */
  campanas?: number
  impresiones?: number
}

export interface Busqueda {
  termino: string
  clics: number
  gasto: number
  pedidos: number
  ventas: number
  /** Sin venta y excluida en el periodo (una negativa nuestra): «ya no gasta» (desde el 11 dic 2026) */
  excluida?: boolean
  impresiones?: number
}

/**
 * UNA CAMPAÑA EN EL INFORME (Raúl, 11 dic 2026: «más info de campañas de marketing de la cuenta y más desglose… cómo van las campañas, presupuestos y todo eso»).
 * Products, Brands y Display. El presupuesto es el diario que tenía al acabar el periodo (ads_presupuesto_dia; si no, ads_sbsd_diario o Amazon en vivo).
 */
export interface CampanaInforme {
  id: string
  /** El producto en lenguaje de cliente (el de su ficha si lo vende la cuenta, si no el del nombre de la campaña) y su ASIN si lo lleva */
  producto: string
  asin: string | null
  /** El tipo en lenguaje de cliente (TIPOS_CAMPANA) */
  tipo: string
  red: 'sp' | 'sb' | 'sd'
  /** País de la cuenta de anuncios, solo cuando el cliente anuncia en más de uno */
  pais: string | null
  gasto: number
  ventas: number
  pedidos: number
  clics: number
  impresiones: number
  gastoAntes: number
  ventasAntes: number
  pedidosAntes: number
  /** Presupuesto diario (null si no se sabe) */
  presupuesto: number | null
  estado: 'activa' | 'pausada' | 'archivada' | null
  /** Días del periodo en que se quedó sin presupuesto antes de acabar el día. null = no hay lectura de presupuesto de casi todo el periodo */
  diasAgotada: number | null
  /** Creada en el propio periodo */
  nueva: boolean
}

/** El presupuesto de toda la cuenta: lo que suman los presupuestos diarios de las campañas activas y lo que se ha usado */
export interface PresupuestoInforme {
  /** Suma de los presupuestos diarios de las campañas activas al acabar el periodo */
  diario: number
  /** Campañas activas con presupuesto conocido */
  campanas: number
  /** Inversión media al día en el periodo */
  gastoDia: number
  /** Campañas que se quedaron sin presupuesto algún día, y cuántos días en total (null sin lecturas suficientes) */
  agotadas: number | null
  diasAgotada: number | null
}

/** El reparto por emplazamiento (parte alta de la búsqueda, resto de la búsqueda, páginas de producto): Amazon lo da por campaña en un informe de 14 días */
export interface UbicacionInforme {
  clave: 'arriba' | 'resto' | 'producto' | 'otros'
  nombre: string
  gasto: number
  ventas: number
  pedidos: number
  clics: number
}

/** Genérico, de marca o de producto (ASIN): qué tipo de búsqueda paga la cuenta */
export interface ClaseDeBusqueda {
  clase: 'generica' | 'marca' | 'producto'
  busquedas: number
  gasto: number
  ventas: number
  pedidos: number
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
  /** Las cifras de dentro del bloque: «312 búsquedas excluidas», «45 pujas bajadas» */
  desglose?: string[]
  /** El impacto en euros del bloque (lo que se deja de gastar, lo que han vendido las campañas reforzadas o nuevas); null si no se puede medir */
  impacto?: number | null
}

export interface CambioDeFicha {
  asin: string
  producto: string
  fecha: string
  campos: string[]
  /** Mensual: cómo ha ido a las tres semanas, solo si ha mejorado */
  resultado?: string | null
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
  /** Nuestro precio medio de venta del producto al que se enfrenta */
  precioFrente?: number | null
}

export interface MovimientoRival {
  fecha: string
  quien: string
  que: string
}

/**
 * UN PRODUCTO FRENTE A SUS RIVALES DIRECTOS (los que se siguen en SEO para ese producto). Solo lo que suma (Raúl, 10 dic 2026): a cuántos supera en el ranking
 * de su misma categoría y de cuántos es más barato. Los rivales que van por delante o son más baratos no se enseñan uno a uno.
 */
export interface FrenteARivales {
  asin: string
  producto: string
  imagen: string | null
  precio: number | null
  ranking: number | null
  categoria: string | null
  /** Rivales directos que se siguen */
  rivales: number
  /** De los que tienen ranking en la misma categoría, cuántos van por detrás */
  conRanking: number
  porDetras: number
  /** De los que tienen precio a la vista, cuántos son más caros */
  conPrecio: number
  masCaros: number
  /** Algunos rivales a los que supera (por detrás en el ranking o más caros), con su marca */
  supera: Array<{ marca: string; precio: number | null; ranking: number | null }>
}

/**
 * UNA FICHA TRABAJADA EN SEO (seo_ediciones aplicadas): qué se cambió, por qué y, si ya se puede medir, cómo ha ido. El «por qué» sale del razonamiento de la
 * propuesta (seo_propuestas) o, en un cambio a mano, de las búsquedas que el cambio mete en la ficha. Raúl, 10 dic 2026: «que chupe los cambios SEO… con sus explicaciones».
 */
export interface FichaTrabajada {
  asin: string
  producto: string
  mercado: string
  imagen: string | null
  fecha: string
  /** Los campos cambiados, en lenguaje de cliente: «título», «viñetas»… */
  campos: string[]
  tituloAntes: string | null
  tituloDespues: string | null
  /** El porqué general, en una o dos frases */
  porque: string | null
  /** Campo a campo: qué se hizo y por qué */
  detalle: Array<{ campo: string; que: string; porQue: string | null }>
  /** Búsquedas que el cambio mete enteras en la ficha (o en el título), con las compras semanales que mueven en Amazon */
  entran: Array<{ consulta: string; compras: number | null; donde: 'titulo' | 'ficha' }>
  /** Palabras nuevas que se añaden para que la ficha salga en más búsquedas */
  palabrasNuevas: string[]
  /** A las tres semanas, solo si mejora: «su parte de las compras en sus búsquedas pasa del 4,1 % al 6,3 %» */
  resultado: string | null
}

export interface InformeCliente {
  version: 2
  /** El periodo es un mes natural entero (del 1 al último día): se titula «Noviembre 2026» y se compara con el mes anterior. Si no, con los mismos días de antes */
  mesNatural?: boolean
  /** Marca propia, reventa o mixto (configuración del cliente). Sin él (informes de antes del 7 dic), marca propia */
  enfoque?: Enfoque
  /** Buy Box, precios y stock (reventa y mixto) */
  reventa?: DatosReventa | null
  /** Los módulos que lleva (configuración del cliente al generarlo). Sin él (informes de antes del 7 dic), todos */
  modulos?: Seccion[]
  /** El desglose de las acciones de publicidad: resumen por tipo y una muestra (todas, en el Excel) */
  acciones?: DesgloseAcciones | null
  /** Sin costes de producto (sin beneficio): la facturación por marca, que sale en lugar de la rentabilidad (mensual). null con menos de dos marcas */
  facturacionPorMarca?: Array<{ marca: string; ventas: number; unidades: number; ventasAntes: number }> | null
  /** Reseñas (mensual) */
  resenas?: ResenasInforme | null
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
    /** Lo invertido en el periodo en campañas creadas en el propio periodo (están arrancando: su coste por venta se lee con ese contexto). Desde el 10 dic 2026 */
    gastoCampanasNuevas?: number | null
    /* ---- Desde el 11 dic 2026: el desglose de las campañas (los informes de antes no lo traen y no se pinta) ---- */
    /** Lo mismo por tipo, del periodo anterior (para comparar cada estrategia) */
    porTipoAnterior?: TipoDeCampana[]
    /** Campañas con gasto en el periodo (o en el anterior) */
    campanas?: CampanaInforme[]
    /** Campañas que han gastado algo en el periodo y en el anterior */
    activas?: { actual: number; anterior: number }
    presupuesto?: PresupuestoInforme | null
    /** Emplazamientos: el último informe de 14 días de Amazon que cae dentro del periodo */
    ubicaciones?: { desde: string; hasta: string; filas: UbicacionInforme[] } | null
    /** Lo vendido por las búsquedas con venta (de la misma foto de 30 días que el resto de búsquedas) */
    ventasBusquedas?: number
    porClase?: ClaseDeBusqueda[]
    /** La publicidad por producto, sumando sus campañas (vacío con un solo producto) */
    porProducto?: Array<{ producto: string; asin: string | null; campanas: number; gasto: number; ventas: number; pedidos: number; presupuesto: number }>
    /** Campañas con gasto que no caben en la tabla (la tabla lleva las que más invierten) */
    campanasFuera?: number
  }

  trabajo: {
    total: number
    hecho: TrabajoHecho[]
    fichas: CambioDeFicha[]
    /** Mensual: las fichas cambiadas en las semanas de antes que ya se pueden medir y han mejorado */
    resultadosFichas?: Array<{ producto: string; fecha: string; texto: string }>
    /** Las tareas de Tareas Clientes que el gestor ha añadido al editar (con su texto para el cliente). Nunca salen solas: los títulos son internos */
    tareas?: TareaDelInforme[]
  }

  /** Brand Analytics. Null en el semanal o si no hay datos */
  mercado: {
    periodo: string
    embudo: Embudo
    busquedas: BusquedaMercado[]
    /**
     * El precio como argumento (10 dic 2026): en las búsquedas que ganamos o donde convertimos por encima de la media, nuestro precio medio frente a la mediana
     * del mercado, ponderado por las compras. Solo si somos más baratos (un 3 % o más); si no, null y no se dice nada.
     */
    precio?: {
      busquedas: number
      nuestro: number
      mercado: number
      /** Cuánto más barato de media, búsqueda a búsqueda (0,18 = un 18 %). Los informes de antes no lo traen: 1 − nuestro / mercado */
      ventaja?: number
      /** En cuántas de esas búsquedas el precio es más bajo que la mediana */
      masBaratas?: number
    } | null
  } | null

  /** La competencia que se sigue. Null en el semanal */
  competencia: {
    rivales: Rival[]
    movimientos: MovimientoRival[]
    seguidos: number
    /** Desde el 10 dic 2026: cada producto que vende frente a sus rivales directos (los informes de antes no lo traen) */
    directos?: FrenteARivales[]
  } | null

  /** Las fichas trabajadas en SEO en el periodo, con su porqué (desde el 10 dic 2026). Null sin cambios o sin el módulo */
  seo?: {
    fichas: FichaTrabajada[]
    /** Cambios aplicados en el periodo y productos distintos */
    cambios: number
    productos: number
    /** Mensual: fichas cambiadas en las semanas de antes que ya se pueden medir y han mejorado */
    medidas: Array<{ producto: string; fecha: string; texto: string }>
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

  /** Lo que añade el gestor al editar (ver `aplicarEdiciones`): secciones que se quitan, su orden y su nota. No viene del motor */
  ocultas?: Seccion[]
  /** El orden de las secciones que ha elegido el gestor arrastrándolas (11 dic 2026). Sin él, `ORDEN_SECCIONES` de su enfoque */
  orden?: Seccion[]
  nota?: { titulo: string; texto: string } | null
}

/* ------------------------------------------------------------------ */
/* Lo que el gestor cambia antes de publicar                           */
/* ------------------------------------------------------------------ */

/**
 * LOS MÓDULOS DEL INFORME (Raúl, 7 dic 2026: «hazlo como por módulos»). Cada cliente elige los suyos en Configuración (migración 378,
 * `informes_config.modulos`); sin elegir, los de su enfoque. La primera página (las cifras y «Cómo ha ido») y el cierre van siempre.
 * Cada módulo sale solo en los informes que le tocan (`tipos`) y solo si tiene datos: lo que no tiene datos no se enseña.
 * El gestor, además, puede quitar cualquiera en un informe concreto (`Ediciones.ocultas`).
 */
export type Seccion = 'serie' | 'productos' | 'trabajo' | 'seo' | 'acciones' | 'publicidad' | 'mercado' | 'resenas' | 'competencia' | 'buybox' | 'stock' | 'rentabilidad'

/** El orden de las secciones de cada enfoque (el gestor lo puede cambiar en un informe arrastrándolas: `Ediciones.orden`) */
export const ORDEN_SECCIONES: Record<Enfoque, Seccion[]> = {
  marca_propia: ['serie', 'productos', 'trabajo', 'seo', 'publicidad', 'mercado', 'resenas', 'competencia', 'stock', 'buybox', 'rentabilidad', 'acciones'],
  reventa: ['serie', 'productos', 'trabajo', 'seo', 'buybox', 'stock', 'rentabilidad', 'publicidad', 'mercado', 'resenas', 'competencia', 'acciones'],
  mixto: ['serie', 'productos', 'trabajo', 'seo', 'publicidad', 'mercado', 'buybox', 'stock', 'rentabilidad', 'resenas', 'competencia', 'acciones'],
}

/** PURO. El orden en que salen las secciones: el del gestor y, detrás, las que no ha colocado, en el orden de siempre */
/**
 * ¿Lleva el informe la pestaña «Acciones de marketing desglosadas»? Solo si tiene el apartado de acciones (su módulo, sin ocultar) y alguna acción.
 * La usan las pestañas del informe (web, «Mis informes», editor) y el correo (su segundo enlace).
 */
export const conAccionesDeMarketing = (d: Pick<InformeCliente, 'acciones' | 'modulos' | 'ocultas'>): boolean =>
  (d.acciones?.total ?? 0) > 0 && (!d.modulos || d.modulos.includes('acciones')) && !d.ocultas?.includes('acciones')

export function ordenDeSecciones(enfoque: Enfoque, orden?: readonly Seccion[] | null): Seccion[] {
  const base = ORDEN_SECCIONES[enfoque]
  if (!orden?.length) return base
  const elegidas = orden.filter((s, i) => base.includes(s) && orden.indexOf(s) === i)
  return [...elegidas, ...base.filter((s) => !elegidas.includes(s))]
}

const TODOS_LOS_TIPOS: readonly TipoInforme[] = ['semanal', 'quincenal', 'mensual']
const TODOS_LOS_ENFOQUES: readonly Enfoque[] = ['marca_propia', 'reventa', 'mixto']

export interface DefSeccion {
  id: Seccion
  nombre: string
  explica: string
  /** En qué informes sale */
  tipos: readonly TipoInforme[]
  /** En qué enfoques va puesto por defecto */
  porDefecto: readonly Enfoque[]
  /** Enfoques en los que solo va en el mensual (el stock de una marca propia) */
  soloMensualEn?: readonly Enfoque[]
}

export const SECCIONES: ReadonlyArray<DefSeccion> = [
  { id: 'serie', nombre: 'Los últimos 12 meses', explica: 'Ventas e inversión mes a mes y el día a día del mes', tipos: ['mensual'], porDefecto: TODOS_LOS_ENFOQUES },
  { id: 'productos', nombre: 'Producto a producto', explica: 'Las referencias que más venden: 3 en el semanal, 5 en el quincenal y 10 en el mensual', tipos: TODOS_LOS_TIPOS, porDefecto: TODOS_LOS_ENFOQUES },
  { id: 'trabajo', nombre: 'Lo que hemos hecho', explica: 'El trabajo agrupado en bloques, con su impacto en euros', tipos: TODOS_LOS_TIPOS, porDefecto: TODOS_LOS_ENFOQUES },
  { id: 'seo', nombre: 'Fichas trabajadas (SEO)', explica: 'Cada ficha cambiada en el periodo: qué se cambió, por qué y, a las tres semanas, cómo ha ido', tipos: ['quincenal', 'mensual'], porDefecto: ['marca_propia', 'mixto'] },
  { id: 'acciones', nombre: 'Desglose de acciones de PPC', explica: 'Negativas, pujas y presupuestos uno a uno, con el Excel de todas', tipos: TODOS_LOS_TIPOS, porDefecto: ['marca_propia', 'mixto'] },
  { id: 'publicidad', nombre: 'Publicidad', explica: 'Inversión frente a ventas, las búsquedas que más venden y el reparto por tipo de campaña', tipos: ['quincenal', 'mensual'], porDefecto: TODOS_LOS_ENFOQUES },
  { id: 'mercado', nombre: 'Visibilidad en las búsquedas', explica: 'Brand Analytics: el embudo, las búsquedas ganadas y las que tienen recorrido', tipos: ['quincenal', 'mensual'], porDefecto: ['marca_propia', 'mixto'] },
  { id: 'resenas', nombre: 'Reseñas', explica: 'La nota y las reseñas nuevas de cada producto', tipos: ['mensual'], porDefecto: ['marca_propia', 'mixto'] },
  { id: 'competencia', nombre: 'Competencia', explica: 'Los rivales que se siguen: su precio frente al nuestro', tipos: ['mensual'], porDefecto: ['marca_propia', 'mixto'] },
  { id: 'buybox', nombre: 'Buy Box y precios', explica: 'Cuánta Buy Box es nuestra, ganadas y perdidas, nuestro precio frente al de la Buy Box', tipos: TODOS_LOS_TIPOS, porDefecto: ['reventa', 'mixto'] },
  { id: 'stock', nombre: 'Stock y reposición', explica: 'Cobertura, lo que va de camino y lo que conviene enviar', tipos: ['quincenal', 'mensual'], porDefecto: TODOS_LOS_ENFOQUES, soloMensualEn: ['marca_propia'] },
  { id: 'rentabilidad', nombre: 'Rentabilidad', explica: 'Beneficio, margen y ROI por producto (con los costes de producto puestos); sin ellos, la facturación y por marca', tipos: ['mensual'], porDefecto: ['reventa', 'mixto'] },
]

/** PURO. Los módulos de un enfoque cuando el cliente no ha elegido */
export const modulosPorDefecto = (enfoque: Enfoque): Seccion[] => SECCIONES.filter((s) => s.porDefecto.includes(enfoque)).map((s) => s.id)

/** PURO. ¿Sale este módulo en este tipo de informe con este enfoque? (lo de tener datos lo decide cada sección) */
export function seccionAplica(id: Seccion, tipo: TipoInforme, enfoque: Enfoque): boolean {
  const def = SECCIONES.find((s) => s.id === id)
  if (!def || !def.tipos.includes(tipo)) return false
  if (def.soloMensualEn?.includes(enfoque) && tipo !== 'mensual') return false
  return true
}

/** PURO. Lo que llega del navegador o de la base, limpio (null = los del enfoque) */
export function limpiarModulos(x: unknown): Seccion[] | null {
  if (!Array.isArray(x)) return null
  const ids = new Set(SECCIONES.map((s) => s.id))
  return [...new Set(x.filter((v): v is Seccion => typeof v === 'string' && ids.has(v as Seccion)))]
}

/** Lo hecho fuera del ERP que añade el gestor (lo mismo que `extra` de los informes de antes) */
/** Una tarea del equipo que sale en el informe, con el texto que ha escrito el gestor */
export interface TareaDelInforme {
  /** El id en Tareas Clientes (para no añadirla dos veces) */
  id: string
  texto: string
  /** Su departamento (OPERATIVA, STOCK…), como etiqueta. Opcional */
  area?: string | null
}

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
  /** El orden de las secciones (arrastrándolas en el editor). null = el de siempre */
  orden?: Seccion[] | null
  /** Por clave de cada tarjeta de «El trabajo del periodo» */
  trabajo?: Record<string, { titulo?: string; porque?: string; resultado?: string | null; oculto?: boolean }>
  extra?: TrabajoExtra[]
  /** Tareas de Tareas Clientes que el gestor ha añadido (las elige él: los títulos de las tareas son internos) */
  tareas?: TareaDelInforme[]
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
  if (Array.isArray(x.orden)) {
    const orden = x.orden.filter((s, i, xs): s is Seccion => SECCIONES.some((k) => k.id === s) && xs.indexOf(s) === i)
    if (orden.length) out.orden = orden
  }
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
  if (Array.isArray(x.tareas)) {
    const vistas = new Set<string>()
    out.tareas = (x.tareas as Array<Record<string, unknown>>)
      .map((t) => ({ id: recorta(t?.id, 60).trim(), texto: recorta(t?.texto, 200).trim(), area: typeof t?.area === 'string' && t.area.trim() ? recorta(t.area, 40).trim() : null }))
      // Se guardan también las de texto vacío (el gestor puede estar reescribiéndolo): no salen en el informe (aplicarEdiciones las quita)
      .filter((t) => t.id && !vistas.has(t.id) && Boolean(vistas.add(t.id)))
      .slice(0, 30)
  }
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
  const tareas = (e.tareas ?? []).filter((t) => t.texto.trim())
  // Con tareas añadidas y «Cómo ha ido» sin tocar, se cuenta en una línea, después de lo del trabajo (lo primero si no hay)
  let puntos = e.puntos ?? d.lectura.puntos
  if (!e.puntos && tareas.length) {
    const linea = `Hemos completado ${tareas.length === 1 ? '1 tarea' : `${tareas.length} tareas`} en la cuenta en el periodo${tareas.length <= 2 ? `: ${tareas.map((t) => primeraEnMinuscula(t.texto.replace(/\.$/, ''))).join(' y ')}` : ''}.`
    const tras = puntos.findIndex((p) => /^(Hemos |Liberty Seller ha|Ha salido|Han salido)/.test(p))
    puntos = tras < 0 ? [linea, ...puntos] : [...puntos.slice(0, tras + 1), linea, ...puntos.slice(tras + 1)]
  }
  return {
    ...d,
    lectura: { ...d.lectura, titular: e.titular?.trim() || d.lectura.titular, puntos },
    trabajo: { ...d.trabajo, hecho: todo, total: todo.reduce((a, h) => a + h.cantidad, 0), tareas },
    ocultas: e.ocultas ?? [],
    ...(e.orden?.length ? { orden: e.orden } : {}),
    nota: e.nota ?? null,
  }
}

/** «Revisar el catálogo» → «revisar el catálogo», sin tocar siglas ni nombres («FBA», «Amazon») */
const primeraEnMinuscula = (t: string) => (/^[A-ZÁÉÍÓÚÑ][a-záéíóúñü]/.test(t) ? t.charAt(0).toLowerCase() + t.slice(1) : t)

/** PURO. ¿Del 1 al último día de un mismo mes? */
export function esMesNatural(desde: string, hasta: string): boolean {
  if (desde.slice(0, 7) !== hasta.slice(0, 7) || desde.slice(8) !== '01') return false
  const siguiente = new Date(Date.parse(`${hasta}T12:00:00Z`) + 86_400_000).toISOString()
  return siguiente.slice(8, 10) === '01'
}

/* ------------------------------------------------------------------ */
/* Cálculos pequeños, iguales en la web, el PDF y el correo            */
/* ------------------------------------------------------------------ */

/**
 * PURO. Los días especiales de Amazon que caen en el periodo, para marcarlos en la gráfica del día a día y contarlos en la lectura: Black Friday (el día después del
 * cuarto jueves de noviembre) y Cyber Monday (el lunes siguiente). Prime Day no: su fecha cambia cada año y Amazon la anuncia tarde.
 */
export function diasEspeciales(desde: string, hasta: string): Array<{ dia: string; nombre: string }> {
  const salida: Array<{ dia: string; nombre: string }> = []
  for (let anio = Number(desde.slice(0, 4)); anio <= Number(hasta.slice(0, 4)); anio++) {
    const primero = new Date(Date.UTC(anio, 10, 1)).getUTCDay()
    const jueves = 1 + ((4 - primero + 7) % 7) + 21
    const dia = (n: number) => `${anio}-11-${String(n).padStart(2, '0')}`
    for (const x of [{ dia: dia(jueves + 1), nombre: 'Black Friday' }, { dia: jueves + 4 <= 30 ? dia(jueves + 4) : `${anio}-12-0${jueves + 4 - 30}`, nombre: 'Cyber Monday' }])
      if (x.dia >= desde && x.dia <= hasta) salida.push(x)
  }
  return salida
}

/** ¿La Buy Box de esta cuenta la mueve nuestro motor de precios? Los informes de antes no traen `motorActivo`: activo si cambió algún precio */
export const motorDePrecios = (bb: DatosReventa['buybox'] | null | undefined): boolean => Boolean(bb && (bb.motorActivo ?? bb.cambiosPrecio > 0))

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

/**
 * PURO. La parte de la venta que llega sin anuncio. Con la MISMA cifra de publicidad que «Vendido con anuncio» y «La publicidad ha traído…» (la de las
 * campañas); sin campañas leídas, la de las ventas de cada SKU. null si no hay o si la publicidad se atribuye más que lo vendido (ventanas de Amazon).
 * Antes salían dos cifras distintas en la misma página (Abril, diciembre: «71 % sin anuncio» junto a 11.396 € de 33.186 € con anuncio; 30 dic 2026).
 */
export function ventaSinAnuncio(ventas: number, publicidadCampanas: number, publicidadSkus: number): number | null {
  const conAnuncio = publicidadCampanas > 0 ? publicidadCampanas : publicidadSkus
  if (!(ventas > 0) || !(conAnuncio > 0) || conAnuncio >= ventas) return null
  return 1 - conAnuncio / ventas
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
