import { createServiceClient } from '@/lib/supabase/service'
import { tiposDeCambio } from '@/lib/divisas/servidor'
import { AMAZON_MARKETPLACES } from '@/lib/types/amazon'
import {
  costoDeEnvio,
  cuentasDelPanel,
  filasDelPanel,
  lineasDelPanel,
  lotesDeCoste,
  motivosDeReembolso,
  pedidoDelPanel,
  productosDelPanel,
  resumenDeCuentas,
  type CuentaDelPanel,
} from '@/lib/ventas/panel-servidor'
import { hoyEnMadrid, sumarTotales, totalizar, type FilaPanel, type Iva } from '@/lib/ventas/panel'
import { datosForecast } from '@/lib/ventas/forecast-servidor'
import { planDelMes } from '@/lib/ventas/forecast'
import { flujoDeCuenta } from '@/lib/ventas/flujo-servidor'
import { construirFlujo, NOMBRE_TIPO, TIPOS_FLUJO } from '@/lib/ventas/flujo'
import { detalleResenas } from '@/lib/ventas/resenas-servidor'
import { valoracionesDeClientes } from '@/lib/resenas/valoraciones'
import { estadoCostesPorReglas } from '@/lib/ventas/costes-reglas-servidor'
import { estadoCostesErp } from '@/lib/ventas/costes-erp-servidor'
import { acortar, aTexto, booleano, entero, opcion, texto } from '../argumentos'
import { ajustarAlTamano } from '../comercial/comun'
import type { ContextoMcp } from '../contexto'
import { ErrorDeHerramienta, type Herramienta } from '../protocolo'
import {
  COMPARACIONES,
  ORDENES,
  PERIODOS,
  casaConBusqueda,
  cifrasClave,
  cubetas,
  desglose,
  diasDe,
  diasDeStock,
  elegirCuenta,
  factorDeMoneda,
  ivaContado,
  nombreDePais,
  ordenarProductos,
  porProducto,
  rangoDeComparacion,
  resolverPeriodo,
  tarifasDeLaCuenta,
  variaciones,
  type Comparacion,
  type Cubeta,
  type NombreDePeriodo,
} from './calculos'

/**
 * EL SELLERBOARD DEL ERP («Ventas», /dashboard/ventas) PARA CLAUDE. SOLO LECTURA Y SOLO SERVIDOR, como todo el conector.
 *
 * Cada herramienta llama a lo MISMO que la pantalla (lib/ventas/panel-servidor.ts, forecast-servidor.ts, flujo-servidor.ts, resenas-servidor.ts) y saca el
 * beneficio con `totalizar`, así que las cifras son las del ERP al céntimo. Ninguna lee de Amazon (eso lo hace el cron cada pocos minutos) ni escribe nada:
 * no cambia costes, objetivos, configuración ni campañas.
 *
 * Una cuenta del Sellerboard es una cuenta de Amazon (una conexión) dada de alta en el panel. Todas las herramientas son de UNA cuenta salvo `ventas_cuentas`
 * (la lista) y `ventas_todas_las_cuentas`, que es el panel «Todas las cuentas» del ERP. Sin datos de compradores: ni nombres ni direcciones.
 */

/* ------------------------------------------------------------------ */
/* Lo común                                                            */
/* ------------------------------------------------------------------ */

const ESQUEMA_CUENTA = {
  type: 'string',
  description: 'El cliente o la cuenta («shoesf», «portico») o su id. Ver ventas_cuentas.',
}
const ESQUEMA_PERIODO = {
  type: 'string',
  enum: [...PERIODOS],
  description: 'Periodo con nombre (días de Madrid). O `desde`/`hasta`.',
}
const ESQUEMA_DESDE = { type: 'string', description: 'Primer día AAAA-MM-DD (en vez de periodo).' }
const ESQUEMA_HASTA = { type: 'string', description: 'Último día AAAA-MM-DD. Sin él, hoy.' }
const ESQUEMA_COMPARAR = {
  type: 'string',
  enum: [...COMPARACIONES],
  description: 'Con qué comparar. Por defecto periodo_anterior (como el panel).',
}
const ESQUEMA_PAIS = { type: 'string', description: 'Solo un país: ES, FR, DE, US… Sin él, todos.' }
const ESQUEMA_PRODUCTO = { type: 'string', description: 'Solo los productos cuyo SKU, ASIN o título contenga esto.' }
const ESQUEMA_MONEDA = {
  type: 'string',
  description: 'EUR por defecto. Otra (USD, GBP…) con el cambio de hoy.',
}

const NOTA_EUROS =
  'Cifras en euros salvo que se pida otra moneda: cada venta se pasa a euros con el cambio del día en que se lee de Amazon. Con otra moneda se convierte TODO con el cambio de hoy, ' +
  'así que en una cuenta de fuera de la zona euro no coincide al céntimo con lo que dice Amazon o Sellerboard en su moneda.'

const r2 = (n: number) => Math.round(n * 100) / 100

async function laCuenta(args: Record<string, unknown>): Promise<CuentaDelPanel> {
  const consulta = texto(args, 'cuenta', { requerido: true, max: 120 }) as string
  const cuentas = await cuentasDelPanel()
  if (cuentas.length === 0) throw new ErrorDeHerramienta('El Sellerboard no tiene ninguna cuenta dada de alta.')
  return elegirCuenta(cuentas, consulta)
}

const ivaDe = (cu: CuentaDelPanel): Iva => ({ ...cu.ajustes, pct: cu.iva, porPais: cu.ivaPorPais })

/** El marketplace pedido o undefined */
function mercadoDe(args: Record<string, unknown>): string | undefined {
  const v = texto(args, 'pais', { max: 40 })
  if (!v) return undefined
  const u = v.toUpperCase()
  const m = AMAZON_MARKETPLACES.find((x) => x.countryCode === u || x.id === u || x.label.toUpperCase() === u)
  if (!m) throw new ErrorDeHerramienta(`No conozco el país «${v}». Usa el código de dos letras: ES, FR, IT, DE, GB, US…`)
  return m.id
}

async function laMoneda(args: Record<string, unknown>): Promise<{ moneda: string; f: number }> {
  const moneda = (texto(args, 'moneda', { max: 3 }) ?? 'EUR').toUpperCase()
  if (!/^[A-Z]{3}$/.test(moneda)) throw new ErrorDeHerramienta('«moneda» es un código de tres letras: EUR, USD, GBP, MXN…')
  if (moneda === 'EUR') return { moneda, f: 1 }
  return { moneda, f: factorDeMoneda(moneda, (await tiposDeCambio()).porEuro) }
}

function hoyDe(ctx: ContextoMcp) {
  return hoyEnMadrid(new Date(ctx.ahora ?? Date.now()))
}

const periodoDeArgs = (args: Record<string, unknown>) => ({
  periodo: texto(args, 'periodo', { max: 40 }),
  desde: texto(args, 'desde', { max: 10 }),
  hasta: texto(args, 'hasta', { max: 10 }),
})

/** Hasta dónde están leídos los datos de la cuenta, para no afirmar «hoy» con datos de ayer */
const datosAlDia = (cu: CuentaDelPanel) => ({
  pedidos_leidos_hasta: cu.estado.pedidosHasta,
  tarifas_y_reembolsos_leidos_hasta: cu.estado.dineroHasta,
  publicidad_leida_hasta: cu.estado.publicidadHasta,
  historial_cargado_desde: cu.estado.historicoHasta,
  todavia_en_la_primera_lectura: cu.estado.primeraLectura,
  ultimo_error: acortar(cu.estado.error, 200),
})

/**
 * Las filas que pasan los filtros de país y producto. Con producto, sin las filas de la cuenta (como la pantalla al elegir productos). Con país, también sin
 * ellas: la suscripción, el almacenamiento y los envíos a Amazon no son de ningún país y Amazon los apunta en un mercado cualquiera (los de Portico, que solo
 * vende en EE. UU., llegan con el de México).
 */
function filtrar(filas: readonly FilaPanel[], mercado: string | undefined, skus: Set<string> | null): FilaPanel[] {
  return filas.filter((f) => (!mercado || (f.mkt === mercado && f.sku !== '')) && (!skus || (f.sku !== '' && skus.has(f.sku))))
}

/** Los SKU que casan con la búsqueda de producto (en las filas y en el catálogo). null = no se busca */
function skusQueCasan(busca: string | undefined, filas: readonly FilaPanel[], titulos: Readonly<Record<string, { titulo: string | null; asin: string | null }>>): Set<string> | null {
  if (!busca) return null
  const s = new Set<string>()
  // El ASIN de cada SKU de una pasada (buscarlo fila a fila era SKU × filas: 9.000 × 14.000 en ShoesF)
  const asinDe = new Map<string, string>()
  for (const f of filas) if (f.sku && f.asin && !asinDe.has(f.sku)) asinDe.set(f.sku, f.asin)
  const todos = new Set<string>([...asinDe.keys(), ...filas.map((f) => f.sku).filter(Boolean), ...Object.keys(titulos)])
  for (const sku of todos) {
    const asin = asinDe.get(sku) ?? titulos[sku]?.asin ?? null
    if (casaConBusqueda({ sku, asin, titulo: titulos[sku]?.titulo ?? null }, busca)) s.add(sku)
  }
  if (s.size === 0) throw new ErrorDeHerramienta(`Ningún producto de la cuenta casa con «${busca}» (por SKU, ASIN o título).`)
  return s
}

/* ------------------------------------------------------------------ */
/* 1. Las cuentas                                                      */
/* ------------------------------------------------------------------ */

const ventasCuentas: Herramienta<ContextoMcp> = {
  nombre: 'ventas_cuentas',
  titulo: 'Sellerboard: cuentas y su configuración',
  descripcion:
    'Las cuentas del Sellerboard del ERP (el «Sellerboard propio»: ventas, tarifas, publicidad, COGS y ganancia de cada cuenta de Amazon), con sus países, el IVA que se descuenta ' +
    'y hasta cuándo están leídos sus datos. Con `cuenta`, además su Configuración (cómo se calcula la ganancia), cuántos productos tienen COGS y de dónde sale ' +
    '(a mano, por reglas, del fichero del ERP o por lotes FIFO) y los perfiles de envío FBM. Empieza por aquí para saber qué cuentas hay.',
  esquema: { type: 'object', properties: { cuenta: ESQUEMA_CUENTA }, additionalProperties: false },
  soloLectura: true,
  async ejecutar(args) {
    const cuentas = await cuentasDelPanel()
    if (!texto(args, 'cuenta', { max: 120 })) {
      return {
        texto: aTexto({
          cuentas: cuentas.map((c) => ({
            cuenta: c.nombre,
            cliente: c.cliente,
            id: c.id,
            paises: c.mercados.map(nombreDePais),
            iva: ivaContado(ivaDe(c)),
            pedidos_leidos_hasta: c.estado.pedidosHasta,
            todavia_en_la_primera_lectura: c.estado.primeraLectura,
            ultimo_error: acortar(c.estado.error, 160),
          })),
          nota: 'Pasa `cuenta` (el cliente o el nombre de la cuenta) al resto de herramientas ventas_*. ' + NOTA_EUROS,
        }),
      }
    }
    const cu = await laCuenta(args)
    const [productos, lotes, envio, reglas, erp] = await Promise.all([
      productosDelPanel(cu.id),
      lotesDeCoste(cu.id).catch(() => []),
      costoDeEnvio(cu.id).catch(() => null),
      estadoCostesPorReglas(cu.id).catch(() => null),
      estadoCostesErp(cu.id).catch(() => null),
    ])
    const a = cu.ajustes
    const activos = productos.catalogo.filter((p) => p.activo)
    const conCoste = (sku: string) => (productos.costes[sku] ?? 0) > 0
    return {
      texto: aTexto({
        cuenta: cu.nombre,
        cliente: cu.cliente,
        id: cu.id,
        paises: cu.mercados.map(nombreDePais),
        datos: datosAlDia(cu),
        configuracion: {
          iva_de_las_ventas: ivaContado(ivaDe(cu)),
          iva_desde: a.ivaVentasDesde,
          iva_solo_en_lo_enviado_al_pais_de_la_cuenta: a.ivaSoloPais,
          iva_calculado_por_amazon_vcs: a.vcs,
          tarifas_de_amazon_sin_su_iva: a.tarifasConIva,
          iva_sumado_a_la_publicidad: a.ivaPublicidad,
          ignorar_costes_de_envios_a_amazon: a.ignorarEntrantes,
          almacenamiento_en_el_mes: a.almacenamiento === 'cobro' ? 'en que Amazon lo cobra' : 'al que corresponde',
          amortizar_tarifas_de_la_cuenta_por_dias: a.amortizar,
          devoluciones_pendientes_no_estan_a_la_venta: a.devolucionesPendientes,
          margen_sobre_ventas_sin_iva: a.margenSobreNeto,
          fbm_preparacion: a.pickPaquete || a.pickArticulo ? { por_paquete: a.pickPaquete, por_articulo: a.pickArticulo } : null,
          flujo_de_caja_desde: a.flujoDesde,
          cambio_de_moneda_en_el_panel: a.cambioMoneda,
        },
        cogs: {
          productos_activos: activos.length,
          activos_con_coste: activos.filter((p) => conCoste(p.sku)).length,
          activos_sin_coste: activos.filter((p) => !conCoste(p.sku)).length,
          lotes_fifo: lotes.length,
          skus_con_lotes_fifo: new Set(lotes.map((l) => l.sku)).size,
          por_reglas: reglas?.reglas ? { activo: reglas.activo, cada_horas: reglas.cadaHoras, fichero: reglas.reglas.fichero, ultima_pasada: reglas.ultimaPasada?.at ?? null } : null,
          desde_el_fichero_del_erp: erp?.perfil
            ? { perfil: erp.perfil.nombre, activo: erp.activo, cada_horas: erp.cadaHoras, ultima_pasada: erp.ultimaPasada?.at ?? null, fichero: erp.ultimaPasada?.fichero ?? null }
            : null,
        },
        envio_fbm: envio?.hayTabla ? { perfiles: envio.perfiles.length, pedidos_con_coste_importado: envio.importados, ultimo_importado: envio.ultimoImportado } : null,
        nota: NOTA_EUROS,
      }),
    }
  },
}

/* ------------------------------------------------------------------ */
/* 2. Todas las cuentas                                                */
/* ------------------------------------------------------------------ */

const ventasTodasLasCuentas: Herramienta<ContextoMcp> = {
  nombre: 'ventas_todas_las_cuentas',
  titulo: 'Sellerboard: todas las cuentas de un vistazo',
  descripcion:
    'El panel «Todas las cuentas» del Sellerboard: ventas, unidades, pedidos, publicidad, tarifas, COGS, ganancia neta, margen y TACOS de CADA cuenta en un periodo, ' +
    'su variación contra el periodo de comparación y el total. Para ver el detalle de una, ventas_panel.',
  esquema: {
    type: 'object',
    properties: { periodo: ESQUEMA_PERIODO, desde: ESQUEMA_DESDE, hasta: ESQUEMA_HASTA, comparar: ESQUEMA_COMPARAR, moneda: ESQUEMA_MONEDA },
    additionalProperties: false,
  },
  soloLectura: true,
  async ejecutar(args, ctx) {
    const { hoy, fraccion } = hoyDe(ctx)
    const p = resolverPeriodo(periodoDeArgs(args), hoy, fraccion, 'este_mes')
    if (p.escala) throw new ErrorDeHerramienta('El pronóstico del mes va cuenta a cuenta: usa ventas_panel o ventas_forecast con la cuenta.')
    const comp = rangoDeComparacion(p, opcion(args, 'comparar', COMPARACIONES, 'periodo_anterior'))
    const [{ moneda, f }, cuentas, resumen] = await Promise.all([laMoneda(args), cuentasDelPanel(), resumenDeCuentas(p.desde, p.hasta, comp?.desde ?? null, comp?.hasta ?? null)])
    const porId = new Map(cuentas.map((c) => [c.id, c]))
    const filas = resumen
      .map((r) => ({ r, cu: porId.get(r.id) }))
      .filter((x) => x.cu)
      .sort((a, b) => b.r.t.ventas - a.r.t.ventas)
    const total = sumarTotales(filas.map((x) => x.r.t))
    const totalComp = comp ? sumarTotales(filas.map((x) => x.r.c).filter((c): c is NonNullable<typeof c> => c != null)) : null
    return {
      texto: aTexto(
        {
          periodo: { nombre: p.titulo, desde: p.desde, hasta: p.hasta },
          comparado_con: comp,
          moneda,
          cuentas: filas.map(({ r, cu }) => ({
            cuenta: cu!.nombre,
            cliente: cu!.cliente,
            ...cifrasClave(r.t, f),
            unidades_sin_coste_puesto: r.t.unidadesSinCoste,
            variacion_pct: variaciones(r.t, r.c),
          })),
          total: { ...cifrasClave(total, f), variacion_pct: variaciones(total, totalComp) },
          nota:
            'La ganancia neta descuenta tarifas, reembolsos, publicidad, IVA y COGS. Si una cuenta tiene unidades sin coste puesto, su ganancia sale inflada. ' + NOTA_EUROS,
        },
        30_000,
      ),
    }
  },
}

/* ------------------------------------------------------------------ */
/* 3. El panel de una cuenta                                           */
/* ------------------------------------------------------------------ */

const ventasPanel: Herramienta<ContextoMcp> = {
  nombre: 'ventas_panel',
  titulo: 'Sellerboard: el panel de una cuenta (P&L de un periodo)',
  descripcion:
    'El desglose completo de UNA cuenta en un periodo, como la baldosa del Sellerboard al abrirla: ventas, unidades, pedidos, reembolsos, promociones, tarifas de Amazon ' +
    '(comisión, FBA, envíos a Amazon, almacenamiento, suscripción), coste de los reembolsos, publicidad, IVA, COGS, envío FBM, ajustes de Amazon, ganancia neta, pago estimado, ' +
    'margen, ROI, TACOS y tasa de reembolso; con la comparación y el reparto por país. Se puede filtrar por país y por producto.',
  esquema: {
    type: 'object',
    properties: {
      cuenta: ESQUEMA_CUENTA,
      periodo: ESQUEMA_PERIODO,
      desde: ESQUEMA_DESDE,
      hasta: ESQUEMA_HASTA,
      comparar: ESQUEMA_COMPARAR,
      pais: ESQUEMA_PAIS,
      producto: ESQUEMA_PRODUCTO,
      moneda: ESQUEMA_MONEDA,
    },
    required: ['cuenta'],
    additionalProperties: false,
  },
  soloLectura: true,
  async ejecutar(args, ctx) {
    const cu = await laCuenta(args)
    const { hoy, fraccion } = hoyDe(ctx)
    const p = resolverPeriodo(periodoDeArgs(args), hoy, fraccion, 'este_mes')
    const comp = rangoDeComparacion(p, opcion(args, 'comparar', COMPARACIONES, 'periodo_anterior'))
    const mercado = mercadoDe(args)
    const busca = texto(args, 'producto', { max: 120 })
    const [{ moneda, f }, filas, filasComp, productos] = await Promise.all([
      laMoneda(args),
      filasDelPanel(cu.id, p.desde, p.hasta),
      comp ? filasDelPanel(cu.id, comp.desde, comp.hasta) : Promise.resolve(null),
      productosDelPanel(cu.id),
    ])
    const iva = ivaDe(cu)
    const skus = skusQueCasan(busca, [...filas, ...(filasComp ?? [])], productos.titulos)
    const fs = filtrar(filas, mercado, skus)
    const t = totalizar(fs, iva, productos.costes, p.escala ?? 1)
    const c = filasComp ? totalizar(filtrar(filasComp, mercado, skus), iva, productos.costes) : null
    // El reparto por país (si hay más de uno y no se ha filtrado uno): lo de los productos por país y los cargos de la cuenta aparte, sin país
    const deProductos = fs.filter((x) => x.sku !== '')
    const paises = [...new Set(deProductos.map((x) => x.mkt))]
    const sinPais = fs.filter((x) => x.sku === '')
    const porPais =
      !mercado && (paises.length > 1 || (paises.length === 1 && sinPais.length > 0))
        ? [
            ...paises
              .map((m) => ({ m, t: totalizar(deProductos.filter((x) => x.mkt === m), iva, productos.costes, p.escala ?? 1) }))
              .sort((a, b) => b.t.ventas - a.t.ventas)
              .map(({ m, t: tp }) => ({ pais: nombreDePais(m), ...cifrasClave(tp, f) })),
            ...(sinPais.length ? [{ pais: 'cargos de la cuenta, sin país (suscripción, almacenamiento, envíos a Amazon)', ...cifrasClave(totalizar(sinPais, iva, productos.costes, p.escala ?? 1), f) }] : []),
          ]
        : null
    return {
      texto: aTexto(
        {
          cuenta: cu.nombre,
          cliente: cu.cliente,
          periodo: { nombre: p.titulo, desde: p.desde, hasta: p.hasta, ...(p.escala ? { pronostico_hasta: p.hastaPronostico, multiplicado_por: Math.round(p.escala * 1000) / 1000 } : {}) },
          filtros: { pais: mercado ? nombreDePais(mercado) : 'todos', productos: skus ? [...skus].slice(0, 30) : 'todos', ...(skus && skus.size > 30 ? { productos_no_listados: skus.size - 30 } : {}) },
          moneda,
          resultado: desglose(t, f, tarifasDeLaCuenta(fs, iva)),
          comparacion: c && comp ? { desde: comp.desde, hasta: comp.hasta, ...cifrasClave(c, f), variacion_pct: variaciones(t, c) } : null,
          por_pais: porPais,
          datos: datosAlDia(cu),
          notas: [
            'Cada partida va con el signo con que suma a la ganancia: ventas + promociones + tarifas + coste de los reembolsos + publicidad + IVA + coste de los productos + pérdidas + envío y preparación FBM + ajustes = ganancia neta.',
            `IVA de la cuenta: ${ivaContado(iva)}.`,
            ...(t.unidadesSinCoste ? [`${t.unidadesSinCoste} unidades vendidas no tienen COGS puesto: la ganancia está inflada por ellas.`] : []),
            ...(t.estimadas ? ['Parte de las tarifas son estimadas (Amazon aún no las ha cobrado): cuando lleguen las reales la ganancia se mueve un poco.'] : []),
            ...(p.escala ? ['Pronóstico: lo que va de mes multiplicado por el ritmo; la suscripción, el almacenamiento y los ajustes de Amazon no se multiplican (se cobran una vez).'] : []),
            ...(skus || mercado ? [`Con ${skus ? 'producto' : 'país'}, sin los cargos de la cuenta que no son de ningún ${skus ? 'producto' : 'país'} (suscripción, almacenamiento, envíos a Amazon).`] : []),
            ...(t.unidadesPerdidasEntrada < 0 ? ['«inventario_perdido_o_recuperado» en negativo: unidades que Amazon dio por perdidas y luego aparecieron (se recupera su coste).'] : []),
            NOTA_EUROS,
          ],
        },
        30_000,
      ),
    }
  },
}

/* ------------------------------------------------------------------ */
/* 4. Los productos                                                    */
/* ------------------------------------------------------------------ */

const ventasProductos: Herramienta<ContextoMcp> = {
  nombre: 'ventas_productos',
  titulo: 'Sellerboard: rentabilidad por producto',
  descripcion:
    'La tabla de productos del Sellerboard de UNA cuenta en un periodo: por SKU (o por ASIN), ventas, unidades, reembolsos, publicidad y TACOS, tarifas, COGS, ganancia neta, margen, ' +
    'ROI y ganancia por unidad, con el stock FBA, lo que vende al día, los días de stock y el BSR. Ordena por ventas, ganancia, peor ganancia, unidades, margen, publicidad o reembolsos. ' +
    'Paginado. Dice también cuánto suman los cargos de la cuenta que no son de ningún producto, para cuadrar con ventas_panel.',
  esquema: {
    type: 'object',
    properties: {
      cuenta: ESQUEMA_CUENTA,
      periodo: ESQUEMA_PERIODO,
      desde: ESQUEMA_DESDE,
      hasta: ESQUEMA_HASTA,
      pais: ESQUEMA_PAIS,
      texto: { type: 'string', description: 'Solo los productos cuyo SKU, ASIN o título contenga esto.' },
      agrupar: { type: 'string', enum: ['sku', 'asin'], description: 'Una fila por SKU (por defecto, con todos sus países) o por ASIN.' },
      orden: { type: 'string', enum: [...ORDENES], description: 'Por defecto, ventas (de más a menos). peor_ganancia_neta = los que más pierden primero.' },
      pagina: { type: 'integer', minimum: 0, description: 'Página, empezando en 0.' },
      limite: { type: 'integer', minimum: 1, maximum: 60, description: 'Productos por página (1-60). Por defecto 20.' },
      moneda: ESQUEMA_MONEDA,
    },
    required: ['cuenta'],
    additionalProperties: false,
  },
  soloLectura: true,
  async ejecutar(args, ctx) {
    const cu = await laCuenta(args)
    const { hoy, fraccion } = hoyDe(ctx)
    const p = resolverPeriodo(periodoDeArgs(args), hoy, fraccion, 'ultimos_30_dias')
    if (p.escala) throw new ErrorDeHerramienta('El pronóstico del mes no va por producto: usa este_mes o ultimos_30_dias.')
    const mercado = mercadoDe(args)
    const busca = texto(args, 'texto', { max: 120 }) ?? ''
    const agrupar = opcion(args, 'agrupar', ['sku', 'asin'] as const, 'sku')
    const orden = opcion(args, 'orden', ORDENES, 'ventas')
    const pagina = entero(args, 'pagina', { min: 0, max: 10_000, defecto: 0 })
    const limite = entero(args, 'limite', { min: 1, max: 60, defecto: 20 })
    const [{ moneda, f }, filas, productos] = await Promise.all([laMoneda(args), filasDelPanel(cu.id, p.desde, p.hasta), productosDelPanel(cu.id)])
    const iva = ivaDe(cu)
    const fs = filtrar(filas, mercado, null)
    const todos = porProducto(fs, iva, productos.costes, productos.titulos, agrupar)
    // Los cargos de la cuenta, siempre de la cuenta entera (con país no se reparten)
    const filasDeLaCuenta = filas.filter((x) => !x.sku)
    const lista = ordenarProductos(todos.filter((g) => casaConBusqueda(g, busca)), orden)
    const trozo = lista.slice(pagina * limite, pagina * limite + limite)
    const m = (x: number) => r2(x * f)
    const pctr = (x: number | null) => (x == null ? null : Math.round(x * 1000) / 10)
    const deLaCuenta = totalizar(mercado ? [] : filasDeLaCuenta, iva, productos.costes)
    const salida = {
      cuenta: cu.nombre,
      periodo: { nombre: p.titulo, desde: p.desde, hasta: p.hasta },
      pais: mercado ? nombreDePais(mercado) : 'todos',
      moneda,
      total_productos_con_movimiento: lista.length,
      pagina,
      hay_mas: (pagina + 1) * limite < lista.length,
      productos: trozo.map((g) => {
        const stockSkus = g.skus.filter((s) => productos.stock[s] != null)
        const stock = stockSkus.length ? stockSkus.reduce((a, s) => a + (productos.stock[s] ?? 0), 0) : null
        const ritmo = g.skus.reduce((a, s) => a + (productos.inventario[s]?.ritmo ?? 0), 0)
        const inv = g.skus.map((s) => productos.inventario[s]).filter(Boolean)
        const coste = productos.costes[g.sku]
        return {
          sku: g.sku,
          ...(g.skus.length > 1 ? { skus: g.skus } : {}),
          asin: g.asin,
          titulo: acortar(g.titulo, 90),
          paises: g.paises.map(nombreDePais),
          ventas: m(g.t.ventas),
          unidades: g.t.unidades,
          pedidos: g.t.pedidos,
          unidades_reembolsadas: g.t.reembolsos,
          tasa_de_reembolso_pct: pctr(g.t.tasaReembolso),
          coste_de_los_reembolsos: m(g.t.costeReembolso),
          publicidad: m(g.t.publicidad),
          tacos_pct: pctr(g.t.tacos),
          tarifas_de_amazon: m(g.t.tarifas),
          coste_de_los_productos: m(g.t.cogs),
          cogs_por_unidad: coste != null && coste > 0 ? m(coste) : null,
          ganancia_neta: m(g.t.neto),
          ganancia_por_unidad: g.t.unidades > 0 ? m(g.t.neto / g.t.unidades) : null,
          margen_pct: pctr(g.t.margen),
          roi_pct: pctr(g.t.roi),
          unidades_sin_coste_puesto: g.t.unidadesSinCoste || undefined,
          stock_fba_disponible: stock,
          en_camino_a_amazon: inv.length ? inv.reduce((a, x) => a + (x.enviado ?? 0), 0) : null,
          vende_al_dia_30_dias: r2(ritmo),
          dias_de_stock: diasDeStock(stock, ritmo),
          bsr: productos.bsr[g.sku] ? { ahora: productos.bsr[g.sku].rank, hace_unos_dias: productos.bsr[g.sku].antes } : null,
        }
      }),
      suma_de_todos_los_productos: cifrasClave(sumarTotales(lista.map((g) => g.t)), f),
      cargos_de_la_cuenta_sin_producto: mercado
        ? 'con país no se cuentan: no son de ningún país'
        : { ganancia_neta: m(deLaCuenta.neto), que_son: 'suscripción, almacenamiento, envíos a Amazon y ajustes de Amazon que no van a ningún SKU' },
      nota:
        'La ganancia de la cuenta (ventas_panel) = la suma de todos los productos + los cargos sin producto. Stock, ritmo y días de stock son de AHORA, no del periodo. ' + NOTA_EUROS,
    }
    return { texto: aTexto(ajustarAlTamano(salida, 'productos', 30_000), 32_000) }
  },
}

/* ------------------------------------------------------------------ */
/* 5. La evolución (gráfico y P&L)                                     */
/* ------------------------------------------------------------------ */

const TOPE_CUBETAS: Record<Cubeta, number> = { dia: 93, semana: 106, mes: 25 }

const ventasEvolucion: Herramienta<ContextoMcp> = {
  nombre: 'ventas_evolucion',
  titulo: 'Sellerboard: evolución por día, semana o mes',
  descripcion:
    'Las cifras de UNA cuenta día a día, semana a semana o mes a mes (el gráfico y el P&L del Sellerboard): ventas, unidades, pedidos, reembolsos, publicidad, tarifas, COGS, ' +
    'ganancia neta, margen y TACOS de cada tramo. Por defecto, los últimos 13 meses por meses. Se puede filtrar por país y por producto. Hasta 93 días, 106 semanas o 25 meses.',
  esquema: {
    type: 'object',
    properties: {
      cuenta: ESQUEMA_CUENTA,
      por: { type: 'string', enum: ['dia', 'semana', 'mes'], description: 'Tramo: dia, semana (de lunes a domingo) o mes (por defecto).' },
      periodo: ESQUEMA_PERIODO,
      desde: ESQUEMA_DESDE,
      hasta: ESQUEMA_HASTA,
      pais: ESQUEMA_PAIS,
      producto: ESQUEMA_PRODUCTO,
      moneda: ESQUEMA_MONEDA,
    },
    required: ['cuenta'],
    additionalProperties: false,
  },
  soloLectura: true,
  async ejecutar(args, ctx) {
    const cu = await laCuenta(args)
    const { hoy, fraccion } = hoyDe(ctx)
    const por = opcion(args, 'por', ['dia', 'semana', 'mes'] as const, 'mes')
    const pedido = periodoDeArgs(args)
    // Sin periodo: 13 meses (el mismo mes del año pasado incluido), 12 semanas o 30 días
    const porDefecto: { desde: string; hasta: string } =
      por === 'mes'
        ? { desde: `${Number(hoy.slice(0, 4)) - 1}-${hoy.slice(5, 7)}-01`, hasta: hoy }
        : por === 'semana'
          ? (() => {
              const dow = (new Date(`${hoy}T00:00:00Z`).getUTCDay() + 6) % 7
              const lunes = new Date(Date.parse(`${hoy}T00:00:00Z`) - (dow + 7 * 11) * 86_400_000).toISOString().slice(0, 10)
              return { desde: lunes, hasta: hoy }
            })()
          : { desde: new Date(Date.parse(`${hoy}T00:00:00Z`) - 29 * 86_400_000).toISOString().slice(0, 10), hasta: hoy }
    const p = pedido.periodo || pedido.desde || pedido.hasta ? resolverPeriodo(pedido, hoy, fraccion, 'este_mes') : { id: 'rango', titulo: 'Por defecto', ...porDefecto }
    if ('escala' in p && p.escala) throw new ErrorDeHerramienta('El pronóstico no va por tramos: usa ventas_forecast.')
    const tramos = cubetas(p, por)
    if (tramos.length > TOPE_CUBETAS[por]) {
      throw new ErrorDeHerramienta(`Son ${tramos.length} tramos de «${por}» y el máximo es ${TOPE_CUBETAS[por]}. Acorta el periodo o usa un tramo más largo.`)
    }
    const mercado = mercadoDe(args)
    const busca = texto(args, 'producto', { max: 120 })
    const [{ moneda, f }, filas, productos] = await Promise.all([laMoneda(args), filasDelPanel(cu.id, p.desde, p.hasta), productosDelPanel(cu.id)])
    const iva = ivaDe(cu)
    const fs = filtrar(filas, mercado, skusQueCasan(busca, filas, productos.titulos))
    const porDia = new Map<string, FilaPanel[]>()
    for (const x of fs) {
      const l = porDia.get(x.dia)
      if (l) l.push(x)
      else porDia.set(x.dia, [x])
    }
    const filasDe = (r: { desde: string; hasta: string }) => {
      const out: FilaPanel[] = []
      for (const [d, l] of porDia) if (d >= r.desde && d <= r.hasta) out.push(...l)
      return out
    }
    return {
      texto: aTexto(
        {
          cuenta: cu.nombre,
          por,
          desde: p.desde,
          hasta: p.hasta,
          pais: mercado ? nombreDePais(mercado) : 'todos',
          producto: busca ?? 'todos',
          moneda,
          tramos: tramos.map((r) => ({ desde: r.desde, hasta: r.hasta, ...(diasDe(r) < (por === 'mes' ? 28 : por === 'semana' ? 7 : 1) ? { incompleto: true } : {}), ...cifrasClave(totalizar(filasDe(r), iva, productos.costes), f) })),
          total: cifrasClave(totalizar(fs, iva, productos.costes), f),
          nota: `«incompleto» = el tramo no está entero (empieza o acaba a medias). ${NOTA_EUROS}`,
        },
        30_000,
      ),
    }
  },
}

/* ------------------------------------------------------------------ */
/* 6. Los pedidos                                                      */
/* ------------------------------------------------------------------ */

const ventasPedidos: Herramienta<ContextoMcp> = {
  nombre: 'ventas_pedidos',
  titulo: 'Sellerboard: pedidos de una cuenta',
  descripcion:
    'Los pedidos de UNA cuenta en un periodo (la pestaña «Pedidos» del Sellerboard), del más reciente al más antiguo: fecha, estado, país, a qué país se envió, y por línea el SKU, ' +
    'las unidades, el importe, la promoción y las tarifas (reales o estimadas si Amazon aún no las ha cobrado). Solo los de los últimos ~60 días. Sin datos del comprador. ' +
    'Para el cálculo completo de uno, ventas_pedido.',
  esquema: {
    type: 'object',
    properties: {
      cuenta: ESQUEMA_CUENTA,
      periodo: ESQUEMA_PERIODO,
      desde: ESQUEMA_DESDE,
      hasta: ESQUEMA_HASTA,
      pais: ESQUEMA_PAIS,
      texto: { type: 'string', description: 'Solo los pedidos con un SKU o ASIN que contenga esto, o ese número de pedido.' },
      estado: { type: 'string', enum: ['todos', 'enviados', 'pendientes', 'cancelados'], description: 'Por defecto, todos.' },
      pagina: { type: 'integer', minimum: 0, description: 'Página, empezando en 0.' },
      limite: { type: 'integer', minimum: 1, maximum: 50, description: 'Pedidos por página (1-50). Por defecto 25.' },
      moneda: ESQUEMA_MONEDA,
    },
    required: ['cuenta'],
    additionalProperties: false,
  },
  soloLectura: true,
  async ejecutar(args, ctx) {
    const cu = await laCuenta(args)
    const { hoy, fraccion } = hoyDe(ctx)
    const p = resolverPeriodo(periodoDeArgs(args), hoy, fraccion, 'ultimos_7_dias')
    if (diasDe(p) > 62) throw new ErrorDeHerramienta('Los pedidos se guardan unos 60 días: pide un periodo de como mucho 62 días.')
    const mercado = mercadoDe(args)
    const busca = (texto(args, 'texto', { max: 80 }) ?? '').toLowerCase()
    const estado = opcion(args, 'estado', ['todos', 'enviados', 'pendientes', 'cancelados'] as const, 'todos')
    const pagina = entero(args, 'pagina', { min: 0, max: 10_000, defecto: 0 })
    const limite = entero(args, 'limite', { min: 1, max: 50, defecto: 25 })
    const [{ moneda, f }, lineas] = await Promise.all([laMoneda(args), lineasDelPanel(cu.id, p.desde, p.hasta)])
    const m = (x: number | null | undefined) => (x == null ? null : r2(x * f))
    const porPedido = new Map<string, typeof lineas>()
    for (const l of lineas) {
      const g = porPedido.get(l.pedido)
      if (g) g.push(l)
      else porPedido.set(l.pedido, [l])
    }
    const casaEstado = (e: string | null) => {
      const x = (e ?? '').toLowerCase()
      if (estado === 'todos') return true
      if (estado === 'cancelados') return x === 'cancelled' || x === 'canceled'
      if (estado === 'enviados') return x === 'shipped'
      return x !== 'shipped' && x !== 'cancelled' && x !== 'canceled'
    }
    const pedidos = [...porPedido.entries()]
      .filter(([id, ls]) => (!mercado || ls[0].mkt === mercado) && casaEstado(ls[0].estado) && (!busca || id.toLowerCase().includes(busca) || ls.some((l) => l.sku.toLowerCase().includes(busca) || (l.asin ?? '').toLowerCase().includes(busca))))
      .sort((a, b) => (a[1][0].fecha < b[1][0].fecha ? 1 : -1))
    const trozo = pedidos.slice(pagina * limite, pagina * limite + limite)
    const salida = {
      cuenta: cu.nombre,
      periodo: { nombre: p.titulo, desde: p.desde, hasta: p.hasta },
      moneda,
      total_pedidos: pedidos.length,
      unidades: pedidos.reduce((a, [, ls]) => a + ls.reduce((s, l) => s + (String(l.estado).toLowerCase() === 'cancelled' ? 0 : l.unidades), 0), 0),
      pagina,
      hay_mas: (pagina + 1) * limite < pedidos.length,
      pedidos: trozo.map(([id, ls]) => ({
        pedido: id,
        fecha: ls[0].fecha,
        estado: ls[0].estado,
        pais: nombreDePais(ls[0].mkt),
        enviado_a: ls[0].pais ?? null,
        lineas: ls.map((l) => ({
          sku: l.sku,
          asin: l.asin,
          unidades: l.unidades,
          importe: m(l.ventas),
          promocion: l.promo ? m(-l.promo) : 0,
          tarifas: l.reales ? m(l.tarifas) : m(l.tarifasEstimadas),
          tarifas_reales: l.reales,
          ...(l.envioCoste ? { envio_fbm: m(-l.envioCoste) } : {}),
        })),
      })),
      nota: 'El importe es el precio cobrado (con IVA si la cuenta lo lleva). Las tarifas estimadas se sustituyen por las reales cuando Amazon las cobra. ' + NOTA_EUROS,
    }
    return { texto: aTexto(ajustarAlTamano(salida, 'pedidos', 30_000), 32_000) }
  },
}

const ventasPedido: Herramienta<ContextoMcp> = {
  nombre: 'ventas_pedido',
  titulo: 'Sellerboard: el cálculo de un pedido',
  descripcion:
    'El desglose de UN pedido de una cuenta, como el de Sellerboard al buscarlo: sus líneas, sus reembolsos y la cuenta completa (importe, promoción, tarifas, IVA, COGS, envío FBM, ' +
    'ganancia neta y margen). Solo pedidos de los últimos ~60 días. Sin datos del comprador.',
  esquema: {
    type: 'object',
    properties: { cuenta: ESQUEMA_CUENTA, pedido: { type: 'string', description: 'El número de pedido de Amazon (123-1234567-1234567).' }, moneda: ESQUEMA_MONEDA },
    required: ['cuenta', 'pedido'],
    additionalProperties: false,
  },
  soloLectura: true,
  async ejecutar(args) {
    const cu = await laCuenta(args)
    const id = texto(args, 'pedido', { requerido: true, max: 40 }) as string
    if (!/^[A-Za-z0-9-]{5,40}$/.test(id)) throw new ErrorDeHerramienta('El número de pedido no es válido (se espera algo como 123-1234567-1234567).')
    const [{ moneda, f }, pedido, productos] = await Promise.all([laMoneda(args), pedidoDelPanel(cu.id, id), productosDelPanel(cu.id)])
    if (!pedido) throw new ErrorDeHerramienta(`El pedido ${id} no está en los últimos ~60 días de ${cu.nombre}.`)
    const iva = ivaDe(cu)
    const t = totalizar(pedido.filas, iva, productos.costes)
    return {
      texto: aTexto({
        cuenta: cu.nombre,
        pedido: id,
        moneda,
        lineas: pedido.lineas.map((l) => ({
          sku: l.sku,
          asin: l.asin,
          titulo: acortar(productos.titulos[l.sku]?.titulo, 90),
          pais: nombreDePais(l.mkt),
          enviado_a: l.paisEnvio,
          fecha: l.fecha,
          estado: l.estado,
          canal: l.fbm ? 'FBM' : 'FBA',
          unidades: l.unidades,
          importe: l.ventas == null ? null : r2(l.ventas * f),
          tarifas_reales: l.reales,
          cogs_por_unidad: (productos.costes[l.sku] ?? 0) > 0 ? r2(productos.costes[l.sku] * f) : null,
        })),
        reembolsos: pedido.reembolsos.map((r) => ({ dia: r.dia, sku: r.sku, unidades: r.unidades, importe: r2(r.importe * f) })),
        resultado: desglose(t, f),
        nota: NOTA_EUROS,
      }),
    }
  },
}

/* ------------------------------------------------------------------ */
/* 7. Los reembolsos                                                   */
/* ------------------------------------------------------------------ */

const ventasReembolsos: Herramienta<ContextoMcp> = {
  nombre: 'ventas_reembolsos',
  titulo: 'Sellerboard: reembolsos y sus motivos',
  descripcion:
    'Los reembolsos de UNA cuenta en un periodo: cuántas unidades, por qué motivo (el que da Amazon en la devolución, con lo que escribió el comprador) y qué productos se ' +
    'reembolsan más, con su tasa de reembolso y lo que cuestan. Se puede filtrar por país y producto.',
  esquema: {
    type: 'object',
    properties: { cuenta: ESQUEMA_CUENTA, periodo: ESQUEMA_PERIODO, desde: ESQUEMA_DESDE, hasta: ESQUEMA_HASTA, pais: ESQUEMA_PAIS, producto: ESQUEMA_PRODUCTO, moneda: ESQUEMA_MONEDA },
    required: ['cuenta'],
    additionalProperties: false,
  },
  soloLectura: true,
  async ejecutar(args, ctx) {
    const cu = await laCuenta(args)
    const { hoy, fraccion } = hoyDe(ctx)
    const p = resolverPeriodo(periodoDeArgs(args), hoy, fraccion, 'ultimos_30_dias')
    if (p.escala) throw new ErrorDeHerramienta('Los reembolsos no se pronostican: usa este_mes.')
    const mercado = mercadoDe(args)
    const busca = texto(args, 'producto', { max: 120 })
    const [{ moneda, f }, filas, productos] = await Promise.all([laMoneda(args), filasDelPanel(cu.id, p.desde, p.hasta), productosDelPanel(cu.id)])
    const skus = skusQueCasan(busca, filas, productos.titulos)
    const motivos = await motivosDeReembolso(cu.id, p.desde, p.hasta, { skus: skus ? [...skus] : null, mercados: mercado ? [mercado] : null })
    const iva = ivaDe(cu)
    const fs = filtrar(filas, mercado, skus)
    const t = totalizar(fs, iva, productos.costes)
    const peores = porProducto(fs, iva, productos.costes, productos.titulos)
      .filter((g) => g.t.reembolsos > 0)
      .sort((a, b) => b.t.reembolsos - a.t.reembolsos || a.t.costeReembolso - b.t.costeReembolso)
      .slice(0, 15)
    return {
      texto: aTexto(
        {
          cuenta: cu.nombre,
          periodo: { nombre: p.titulo, desde: p.desde, hasta: p.hasta },
          moneda,
          unidades_reembolsadas: t.reembolsos,
          tasa_de_reembolso_pct: t.tasaReembolso == null ? null : Math.round(t.tasaReembolso * 1000) / 10,
          coste_de_los_reembolsos: { total: r2(t.costeReembolso * f), devuelto_al_comprador: r2(-t.reembolsado * f), valor_de_lo_que_vuelve_al_stock: r2(t.valorDevuelto * f) },
          motivos: motivos.grupos.map((g) => ({ motivo: g.motivo, unidades: g.unidades, comentarios_del_comprador: g.comentarios.slice(0, 5).map((c) => acortar(c, 200)) })),
          motivos_leidos: motivos.conDevoluciones,
          productos_con_mas_reembolsos: peores.map((g) => ({
            sku: g.sku,
            asin: g.asin,
            titulo: acortar(g.titulo, 80),
            vendidas: g.t.unidades,
            reembolsadas: g.t.reembolsos,
            tasa_pct: g.t.tasaReembolso == null ? null : Math.round(g.t.tasaReembolso * 1000) / 10,
            coste_de_los_reembolsos: r2(g.t.costeReembolso * f),
          })),
          nota:
            'Un reembolso cae el día en que Amazon lo devuelve, no el de la venta: la tasa del periodo compara reembolsos y ventas de esos mismos días. «Pendiente» = Amazon aún no ha dado la devolución (o se reembolsó sin devolver). ' +
            NOTA_EUROS,
        },
        30_000,
      ),
    }
  },
}

/* ------------------------------------------------------------------ */
/* 8. El forecast                                                      */
/* ------------------------------------------------------------------ */

const ventasForecast: Herramienta<ContextoMcp> = {
  nombre: 'ventas_forecast',
  titulo: 'Sellerboard: pronóstico del mes y objetivos',
  descripcion:
    'La pestaña «Forecast» de UNA cuenta: cómo cerrará el mes en ventas, ganancia neta, unidades, pedidos y publicidad (lo que se lleva, el pronóstico, la horquilla, el ritmo lineal ' +
    'y el estacional del año pasado), los objetivos mensuales puestos en el ERP y, para el mes en curso, si se llega, cuánto falta y cuánto hay que hacer cada día que queda. ' +
    'Con los meses de los dos últimos años y el crecimiento contra el año pasado.',
  esquema: { type: 'object', properties: { cuenta: ESQUEMA_CUENTA, moneda: ESQUEMA_MONEDA }, required: ['cuenta'], additionalProperties: false },
  soloLectura: true,
  async ejecutar(args) {
    const cu = await laCuenta(args)
    const [{ moneda, f }, d] = await Promise.all([laMoneda(args), datosForecast(cu.id)])
    const m = (x: number | null | undefined) => (x == null ? null : r2(x * f))
    const mes = `${d.hoy.slice(0, 7)}-01`
    const obj = d.objetivos.find((o) => o.mes === mes) ?? null
    const pron = (k: 'ventas' | 'neto' | 'unidades' | 'pedidos' | 'publicidad', dinero: boolean) => {
      const x = d.pronostico[k]
      const v = (n: number | null) => (n == null ? null : dinero ? m(n) : Math.round(n))
      return { llevas: v(x.llevas), hoy: v(x.hoy), pronostico: v(x.pronostico), horquilla: [v(x.bajo), v(x.alto)], al_ritmo_lineal: v(x.lineal), con_la_estacionalidad_del_anio_pasado: v(x.estacional) }
    }
    const plan = (k: 'ventas' | 'neto' | 'unidades') => {
      const objetivo = obj?.[k]
      if (objetivo == null || objetivo <= 0) return null
      const pl = planDelMes(d.dias, d.hoy, d.fraccion, d.factores.ventas, k, objetivo, d.pronostico[k])
      const v = (n: number | null) => (n == null ? null : k === 'unidades' ? Math.round(n) : m(n))
      return {
        objetivo: v(pl.objetivo),
        cumplimiento_previsto_pct: Math.round(pl.cumplimiento * 1000) / 10,
        estado: pl.estado,
        tocaba_llevar_a_esta_hora: v(pl.tocaba),
        diferencia: v(pl.diferencia),
        falta: v(pl.falta),
        necesario_un_dia_medio: v(pl.necesarioPorDia),
        meta_de_hoy: v(pl.metaHoy),
        sobre_el_ritmo_actual_pct: pl.sobreRitmo == null ? null : Math.round(pl.sobreRitmo * 1000) / 10,
      }
    }
    const tacosPrevisto = d.pronostico.ventas.pronostico > 0 ? d.pronostico.publicidad.pronostico / d.pronostico.ventas.pronostico : null
    return {
      texto: aTexto(
        {
          cuenta: cu.nombre,
          hoy: d.hoy,
          moneda,
          pedidos_leidos_hasta: d.pedidosHasta,
          mes_en_curso: {
            ventas: pron('ventas', true),
            ganancia_neta: pron('neto', true),
            unidades: pron('unidades', false),
            pedidos: pron('pedidos', false),
            publicidad: pron('publicidad', true),
            tacos_previsto_pct: tacosPrevisto == null ? null : Math.round(tacosPrevisto * 1000) / 10,
          },
          objetivo_del_mes: obj
            ? {
                ventas: plan('ventas'),
                ganancia_neta: plan('neto'),
                unidades: plan('unidades'),
                tacos_maximo_pct: obj.tacosMax == null ? null : Math.round(obj.tacosMax * 1000) / 10,
                nota: obj.nota,
              }
            : null,
          objetivos_de_otros_meses: d.objetivos
            .filter((o) => o.mes !== mes)
            .map((o) => ({ mes: o.mes.slice(0, 7), ventas: m(o.ventas), ganancia_neta: m(o.neto), unidades: o.unidades, tacos_maximo_pct: o.tacosMax == null ? null : Math.round(o.tacosMax * 1000) / 10, nota: o.nota })),
          sin_tabla_de_objetivos: d.sinTabla || undefined,
          crecimiento_contra_el_anio_pasado_3_meses_pct: {
            ventas: d.crecimiento.ventas == null ? null : Math.round(d.crecimiento.ventas * 1000) / 10,
            ganancia_neta: d.crecimiento.neto == null ? null : Math.round(d.crecimiento.neto * 1000) / 10,
            unidades: d.crecimiento.unidades == null ? null : Math.round(d.crecimiento.unidades * 1000) / 10,
          },
          meses: d.meses.map((x) => ({ mes: x.mes.slice(0, 7), ventas: m(x.ventas), ganancia_neta: m(x.neto), unidades: x.unidades, pedidos: x.pedidos, publicidad: m(x.publicidad), ...(x.parcial ? { incompleto: true } : {}) })),
          nota:
            'El pronóstico pesa cada día de la semana por lo que se suele vender ese día y la horquilla va del más bajo al más alto de sus métodos. estado: cumplido · bien · justo · mal. ' +
            'Los objetivos se ponen en la pantalla (este conector no los cambia). ' +
            NOTA_EUROS,
        },
        30_000,
      ),
    }
  },
}

/* ------------------------------------------------------------------ */
/* 9. El flujo de caja                                                 */
/* ------------------------------------------------------------------ */

const ventasFlujoDeCaja: Herramienta<ContextoMcp> = {
  nombre: 'ventas_flujo_de_caja',
  titulo: 'Sellerboard: flujo de caja',
  descripcion:
    'El flujo de caja de UNA cuenta por tramos de 14 días (como Sellerboard): los pagos de Amazon (liquidaciones cobradas y la abierta), los apuntes puestos a mano (inversiones, ' +
    'gastos, compras, dividendos, IVA), la diferencia de cada tramo, el efectivo acumulado y el pronóstico de los dos siguientes.',
  esquema: {
    type: 'object',
    properties: {
      cuenta: ESQUEMA_CUENTA,
      tramos: { type: 'integer', minimum: 1, maximum: 26, description: 'Cuántos tramos de 14 días enseñar, contando desde el último (pronóstico incluido). Por defecto 8.' },
      moneda: ESQUEMA_MONEDA,
    },
    required: ['cuenta'],
    additionalProperties: false,
  },
  soloLectura: true,
  async ejecutar(args, ctx) {
    const cu = await laCuenta(args)
    const n = entero(args, 'tramos', { min: 1, max: 26, defecto: 8 })
    const [{ moneda, f }, d] = await Promise.all([laMoneda(args), flujoDeCuenta(cu.id)])
    if (!d.hayTabla) throw new ErrorDeHerramienta('El flujo de caja aún no está activado en la base de datos (falta su migración).')
    const { hoy } = hoyDe(ctx)
    const desde = cu.ajustes.flujoDesde
    const periodos = construirFlujo(desde ? d.pagos.filter((p) => (p.fin ?? p.inicio ?? '9999') >= desde) : d.pagos, d.apuntes, hoy, 2)
    const m = (x: number) => r2(x * f)
    // Las abiertas con algo (Amazon abre una por cada moneda de la región aunque no se venda allí: CAD, MXN, BRL a 0)
    const abiertos = d.pagos.filter((p) => !p.oculto && p.abierto && Math.abs(p.importeOriginal) >= 0.01)
    return {
      texto: aTexto(
        {
          cuenta: cu.nombre,
          moneda,
          pagos_leidos_de_amazon: d.leidoAt,
          considera_pagos_desde: desde,
          liquidaciones_abiertas: abiertos.map((p) => ({ desde: p.inicio, hasta: p.fin, acumulado: m(p.importe), en_su_moneda: { importe: p.importeOriginal, moneda: p.moneda } })),
          tramos: periodos.slice(-n).map((p) => ({
            desde: p.desde,
            hasta: p.hasta,
            previsto: p.previsto,
            ...Object.fromEntries(TIPOS_FLUJO.map((t) => [NOMBRE_TIPO[t].toLowerCase().replace(/ /g, '_'), m(p.porTipo[t])])),
            diferencia: m(p.diferencia),
            efectivo_al_final: m(p.efectivo),
            entradas: p.entradas.slice(0, 12).map((e) => ({ fecha: e.fecha, que: acortar(e.descripcion, 80), tipo: NOMBRE_TIPO[e.tipo], importe: m(e.importe), origen: e.origen })),
            ...(p.entradas.length > 12 ? { entradas_no_mostradas: p.entradas.length - 12 } : {}),
          })),
          nota: 'Los «previsto» son pronóstico (lo que Amazon lleva acumulado y lo que se espera). Los apuntes a mano se ponen en la pantalla; este conector no los cambia. ' + NOTA_EUROS,
        },
        30_000,
      ),
    }
  },
}

/* ------------------------------------------------------------------ */
/* 10. El catálogo y los costes (la página «Productos»)                */
/* ------------------------------------------------------------------ */

const ventasCatalogo: Herramienta<ContextoMcp> = {
  nombre: 'ventas_catalogo',
  titulo: 'Sellerboard: productos y su COGS',
  descripcion:
    'La página «Productos» del Sellerboard de UNA cuenta: cada SKU del catálogo con su canal (FBA/FBM), si está activo, su precio, su COGS (coste por unidad puesto en Amazon), ' +
    'la ganancia por unidad de los últimos 30 días, lo que vende al día, el stock FBA (disponible, en camino, reservado, no apto), los días de stock y el BSR. ' +
    'Sirve para encontrar productos sin COGS (`coste`: sin) o con poco stock. Paginado, los que más venden primero. No cambia ningún coste.',
  esquema: {
    type: 'object',
    properties: {
      cuenta: ESQUEMA_CUENTA,
      texto: { type: 'string', description: 'Solo los SKU, ASIN o títulos que contengan esto.' },
      coste: { type: 'string', enum: ['todos', 'con', 'sin'], description: 'con = con COGS puesto; sin = sin COGS. Por defecto todos.' },
      canal: { type: 'string', enum: ['todos', 'fba', 'fbm'], description: 'Por defecto todos.' },
      incluir_inactivos: { type: 'boolean', description: 'También los inactivos que no han vendido en 30 días. Por defecto no.' },
      pagina: { type: 'integer', minimum: 0, description: 'Página, empezando en 0.' },
      limite: { type: 'integer', minimum: 1, maximum: 80, description: 'Productos por página (1-80). Por defecto 30.' },
      moneda: ESQUEMA_MONEDA,
    },
    required: ['cuenta'],
    additionalProperties: false,
  },
  soloLectura: true,
  async ejecutar(args, ctx) {
    const cu = await laCuenta(args)
    const { hoy } = hoyDe(ctx)
    const desde = new Date(Date.parse(`${hoy}T00:00:00Z`) - 29 * 86_400_000).toISOString().slice(0, 10)
    const busca = texto(args, 'texto', { max: 120 }) ?? ''
    const fCoste = opcion(args, 'coste', ['todos', 'con', 'sin'] as const, 'todos')
    const fCanal = opcion(args, 'canal', ['todos', 'fba', 'fbm'] as const, 'todos')
    const inactivos = booleano(args, 'incluir_inactivos')
    const pagina = entero(args, 'pagina', { min: 0, max: 10_000, defecto: 0 })
    const limite = entero(args, 'limite', { min: 1, max: 80, defecto: 30 })
    const [{ moneda, f }, filas, productos] = await Promise.all([laMoneda(args), filasDelPanel(cu.id, desde, hoy), productosDelPanel(cu.id)])
    // Como la página: lo vendido en 30 días SIN COGS (totalizar con costes vacíos) y luego se resta el COGS por unidad
    const ventasPorSku = new Map<string, FilaPanel[]>()
    for (const x of filas) {
      if (!x.sku) continue
      const l = ventasPorSku.get(x.sku)
      if (l) l.push(x)
      else ventasPorSku.set(x.sku, [x])
    }
    const catalogo = new Map(productos.catalogo.map((c) => [c.sku, c]))
    for (const [sku, fs] of ventasPorSku) {
      if (!catalogo.has(sku)) catalogo.set(sku, { sku, mkt: fs[0].mkt, mkts: [...new Set(fs.map((x) => x.mkt))], asin: fs.find((x) => x.asin)?.asin ?? null, titulo: productos.titulos[sku]?.titulo ?? null, precio: null, moneda: null, fba: false, activo: true })
    }
    const ivaBasico = { pct: cu.iva, porPais: cu.ivaPorPais }
    const tieneCoste = (sku: string) => (productos.costes[sku] ?? 0) > 0
    const lista = [...catalogo.values()]
      .map((c) => ({ c, t: totalizar(ventasPorSku.get(c.sku) ?? [], ivaBasico, {}) }))
      .filter(({ c, t }) => (inactivos || c.activo || t.unidades > 0) && casaConBusqueda({ sku: c.sku, asin: c.asin, titulo: c.titulo }, busca))
      .filter(({ c }) => (fCanal === 'todos' ? true : fCanal === 'fba' ? c.fba : !c.fba))
      .filter(({ c }) => (fCoste === 'todos' ? true : fCoste === 'con' ? tieneCoste(c.sku) : !tieneCoste(c.sku)))
      .sort((a, b) => b.t.unidades - a.t.unidades || a.c.sku.localeCompare(b.c.sku))
    const activos = [...catalogo.values()].filter((c) => c.activo)
    const trozo = lista.slice(pagina * limite, pagina * limite + limite)
    const salida = {
      cuenta: cu.nombre,
      moneda,
      resumen: {
        productos_activos: activos.length,
        activos_sin_cogs: activos.filter((c) => !tieneCoste(c.sku)).length,
        sin_cogs_y_con_ventas_en_30_dias: [...ventasPorSku.keys()].filter((s) => !tieneCoste(s)).length,
      },
      total_que_casan: lista.length,
      pagina,
      hay_mas: (pagina + 1) * limite < lista.length,
      productos: trozo.map(({ c, t }) => {
        const coste = productos.costes[c.sku]
        const inv = productos.inventario[c.sku]
        const stock = productos.stock[c.sku] ?? null
        return {
          sku: c.sku,
          asin: c.asin,
          titulo: acortar(c.titulo, 90),
          canal: c.fba ? 'FBA' : 'FBM',
          activo: c.activo,
          paises: (c.mkts ?? [c.mkt]).map(nombreDePais),
          precio: c.precio == null ? null : { importe: c.precio, moneda: c.moneda },
          cogs_por_unidad: coste != null && coste > 0 ? r2(coste * f) : null,
          unidades_30_dias: t.unidades,
          ganancia_por_unidad_30_dias: t.unidades > 0 ? r2((t.neto / t.unidades - (coste ?? 0)) * f) : null,
          vende_al_dia: inv?.ritmo ?? 0,
          stock_fba: c.fba ? { disponible: stock, en_camino: inv?.enviado ?? null, reservado: inv?.reservado ?? null, no_apto: inv?.noApto ?? null } : null,
          dias_de_stock: diasDeStock(stock, inv?.ritmo),
          bsr: productos.bsr[c.sku] ? { ahora: productos.bsr[c.sku].rank, hace_unos_dias: productos.bsr[c.sku].antes } : null,
        }
      }),
      nota:
        'El precio va en la moneda del país de la ficha; el COGS y la ganancia, en la moneda pedida. La ganancia por unidad es la de los últimos 30 días con el COGS de ahora (sin ventas, null). ' +
        'Los costes se cambian en la página «Productos» del ERP (este conector no los toca). ' +
        NOTA_EUROS,
    }
    return { texto: aTexto(ajustarAlTamano(salida, 'productos', 30_000), 32_000) }
  },
}

/* ------------------------------------------------------------------ */
/* 11. Las reseñas                                                     */
/* ------------------------------------------------------------------ */

const ventasResenas: Herramienta<ContextoMcp> = {
  nombre: 'ventas_resenas',
  titulo: 'Sellerboard: solicitudes de reseña y valoraciones',
  descripcion:
    'Las reseñas de UNA cuenta: las campañas que piden reseña a Amazon tras cada pedido (activas, cuándo piden, cuántas enviadas en 30 días y en cola), las solicitudes por estado y por ' +
    'día, y la nota media y el número de reseñas de sus productos (foto diaria de Keepa) con el cambio en 7 días y los que empeoran.',
  esquema: { type: 'object', properties: { cuenta: ESQUEMA_CUENTA }, required: ['cuenta'], additionalProperties: false },
  soloLectura: true,
  async ejecutar(args, ctx) {
    const cu = await laCuenta(args)
    const s = ctx.servicio ?? createServiceClient()
    const [detalle, con, valoraciones] = await Promise.all([
      detalleResenas(cu.id).catch(() => null),
      s.from('amazon_connections').select('client_id').eq('id', cu.id).maybeSingle(),
      valoracionesDeClientes().catch(() => []),
    ])
    const clientId = (con.data as { client_id?: string } | null)?.client_id ?? null
    const suyas = valoraciones.filter((v) => v.amazonClientId === clientId).sort((a, b) => (a.aviso ? 0 : 1) - (b.aviso ? 0 : 1) || (b.num ?? 0) - (a.num ?? 0))
    const { hoy } = hoyDe(ctx)
    const hace14 = new Date(Date.parse(`${hoy}T00:00:00Z`) - 13 * 86_400_000).toISOString().slice(0, 10)
    return {
      texto: aTexto(
        {
          cuenta: cu.nombre,
          solicitudes_de_resena: detalle
            ? {
                campanas: detalle.campanas.map((c) => ({
                  nombre: c.nombre,
                  activa: c.activa,
                  dias_tras_la_entrega: c.dias_tras_entrega,
                  hora: c.hora,
                  desde: c.desde,
                  hasta: c.hasta,
                  excluye_fbm: c.excluir_fbm,
                  excluye_pedidos_con_promocion: c.excluir_promo,
                  paises: c.mercados?.length ? c.mercados.map(nombreDePais) : 'todos',
                  productos: c.productos_modo === 'todos' ? 'todos' : `${c.productos_modo === 'solo' ? 'solo' : 'todos menos'} ${c.skus.length} SKU`,
                  enviadas_30_dias: c.enviadas30,
                  en_cola: c.enCola,
                })),
                por_estado: detalle.porEstado,
                ultimos_14_dias_con_algo: detalle.porDia.filter((x) => x.dia >= hace14 && x.dia <= hoy && x.enviadas + x.programadas + x.otras > 0),
                proximos_dias: detalle.porDia.filter((x) => x.dia > hoy && x.enviadas + x.programadas + x.otras > 0).slice(0, 7),
              }
            : null,
          valoraciones_de_los_productos: suyas.slice(0, 40).map((v) => ({
            asin: v.asin,
            pais: v.pais,
            titulo: acortar(v.titulo, 70),
            nota: v.valoracion,
            resenas: v.num,
            hace_7_dias: { nota: v.valoracion7, resenas: v.num7 },
            aviso: v.aviso,
            foto_del: v.dia,
          })),
          ...(suyas.length > 40 ? { valoraciones_no_mostradas: suyas.length - 40 } : {}),
          nota: 'Las valoraciones son de los productos anunciados o seguidos en SEO (Keepa, una foto al día); un producto sin seguir no sale. Las campañas se cambian en la pantalla «Reseñas»; este conector no las toca.',
        },
        30_000,
      ),
    }
  },
}

/* ------------------------------------------------------------------ */

export const HERRAMIENTAS_DE_VENTAS: readonly Herramienta<ContextoMcp>[] = [
  ventasCuentas,
  ventasTodasLasCuentas,
  ventasPanel,
  ventasProductos,
  ventasEvolucion,
  ventasPedidos,
  ventasPedido,
  ventasReembolsos,
  ventasForecast,
  ventasFlujoDeCaja,
  ventasCatalogo,
  ventasResenas,
]

export const INSTRUCCIONES_DE_VENTAS = [
  'SELLERBOARD DEL ERP (`ventas_*`): las ventas, tarifas de Amazon, publicidad, COGS y ganancia neta de las cuentas de Amazon de los clientes, calculadas igual que la pantalla «Ventas» del ERP. ' +
    '`ventas_cuentas` da las cuentas; todas las demás piden `cuenta` (el cliente o el nombre de la cuenta) salvo `ventas_todas_las_cuentas`, que es el panel «Todas las cuentas» del ERP. ' +
    'Para una pregunta de un cliente usa sus herramientas de una cuenta: no saques las cifras de un cliente en la conversación de otro ni las compartas fuera del equipo.',
  'Periodos: este_mes va hasta hoy; pronostico_del_mes es lo que va de mes llevado a fin de mes al ritmo de los días transcurridos (la baldosa de Sellerboard); ' +
    'periodo_anterior compara «este mes» con los mismos días del mes anterior y un mes entero con el mes anterior entero, como el panel.',
  'Para «¿cuánto ha ganado?» usa ventas_panel; para «¿qué productos pierden dinero?», ventas_productos con orden peor_ganancia_neta; para «¿cómo cerrará el mes?» o los objetivos, ventas_forecast; ' +
    'para tendencias, ventas_evolucion; para productos sin COGS o con poco stock, ventas_catalogo.',
  'Las cifras van en EUROS (cada venta se pasa a euros el día que se lee). Con `moneda` se convierten con el cambio de hoy: dilo al dar cifras de una cuenta de fuera de la zona euro. ' +
    'Si hay `unidades_sin_coste_puesto`, la ganancia está inflada: avísalo. Mira `datos` (hasta cuándo está leído) antes de hablar de hoy o de ayer.',
  'Todo es de SOLO LECTURA: costes, objetivos, configuración, apuntes del flujo y campañas de reseñas se cambian en la pantalla del ERP.',
].join('\n')
