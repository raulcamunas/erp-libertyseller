import { APPS_DE_VENTAS, requireCasilla } from '@/lib/usuarios/acceso-por-casilla'
import { NextResponse, type NextRequest } from 'next/server'
import { buzonesParaInforme } from '@/lib/ventas/informe-diario-servidor'
import { calcularCostesPorReglas, encenderCostesPorReglas, estadoCostesPorReglas, guardarReglasDeCoste, MIGRACION_COSTES_REGLAS } from '@/lib/ventas/costes-reglas-servidor'
import { reglasDelExcel } from '@/lib/ventas/costes-reglas'
import { calcularCostesErp, encenderCostesErp, estadoCostesErp, MIGRACION_COSTES_ERP } from '@/lib/ventas/costes-erp-servidor'
import { OrigenError } from '@/lib/stock-sync/origenes'
import { datosForecast, guardarObjetivos, MIGRACION_OBJETIVOS } from '@/lib/ventas/forecast-servidor'
import { tiposDeCambio } from '@/lib/divisas/servidor'
import { errorResponse, fail, UUID } from '@/lib/amazon/api'
import { canalesDeVentas, borrarPerfilEnvio, costoDeEnvio, guardarPerfilEnvio, importarEnvioPedidos, anadirCuenta, cambiarIva, cambiarIvaPorPais, guardarAjustes, lotesDeCoste, guardarLotes, borrarLote, historialDeCostes, guardarHistorialDeCostes, borrarCambioDeCoste, cuentasDelPanel, cuentasParaAnadir, filasDelPanel, guardarCoste, guardarCostes, lineasDelPanel, motivosDeReembolso, pedidoDelPanel, productosDelPanel, resumenDeCuentas, sesionesDelPanel } from '@/lib/ventas/panel-servidor'

/**
 * VENTAS (EL «SELLERBOARD» PROPIO) · LO QUE USA EL PANEL. Solo administradores (como Amazon API: son las cifras de negocio de los clientes).
 *
 *   GET ?que=cuentas                                  las cuentas del panel y su estado de lectura (+ las que se pueden añadir)
 *   GET ?que=resumen&desde=&hasta=[&compDesde=&compHasta=]  todas las cuentas con sus cifras del periodo (el panel de todas)
 *   GET ?cuenta=&desde=&hasta=[&lineasDesde=&lineasHasta=]  las filas del resumen diario, títulos, costes y (si se piden) las líneas de pedido
 *   POST { accion: 'coste', cuenta, sku, coste|null }  el coste por unidad de un SKU
 *   POST { accion: 'costes', cuenta, costes: [{ sku, coste }] }  muchos de golpe (importar), hasta 5.000
 *   POST { accion: 'anadir', cuenta }                 da de alta una cuenta en el panel (la lectura empieza sola en la próxima pasada)
 *   POST { accion: 'iva', cuenta, iva }               el IVA que se descuenta en esa cuenta
 *   POST { accion: 'iva-pais', cuenta, porPais }      «IVA de cada país» (OSS): a cada venta el IVA de su mercado (migración 346)
 *   POST { accion: 'ajustes', cuenta, ajustes }       los ajustes de la cuenta de la página «Configuración» (migración 353)
 *   GET ?que=costes-reglas&cuenta=                     el COGS por reglas de la cuenta: sus reglas, si está encendido y la última pasada (migración 372)
 *   POST { accion: 'costes-reglas', cuenta, hojas, fichero }  sube las reglas (las hojas del Excel, leídas en el navegador)
 *   POST { accion: 'costes-reglas-probar', cuenta }    calcula sin escribir y devuelve todas las filas (para el CSV)
 *   POST { accion: 'costes-reglas-aplicar', cuenta }   calcula y escribe los costes que cambian
 *   POST { accion: 'costes-reglas-activo', cuenta, activo }  enciende (y aplica en el acto) o apaga el cálculo cada 6 horas
 *   GET ?que=costes-erp&cuenta=                        el COGS desde el fichero del ERP: el perfil de stock del que sale, si está encendido y la última pasada (382)
 *   POST { accion: 'costes-erp-probar', cuenta }       lee el último fichero y calcula sin escribir; devuelve todas las filas (para el CSV)
 *   POST { accion: 'costes-erp-aplicar', cuenta }      calcula y escribe los costes que cambian
 *   POST { accion: 'costes-erp-activo', cuenta, activo }  enciende (y aplica en el acto) o apaga el cálculo cada 6 horas
 *   GET ?que=forecast&cuenta=                          la pestaña «Forecast»: el pronóstico del mes, los días, los meses de 2 años y los objetivos (383)
 *   POST { accion: 'objetivos', cuenta, objetivos: [{ mes, ventas, neto, unidades, tacosMax, nota }] }  guarda los de uno o varios meses
 * Solo lee de la base, nunca de Amazon (eso lo hace el cron). El COGS por reglas lee además la tienda PrestaShop del cliente (solo lectura).
 */
export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'
/** El COGS por reglas lee la tienda entera (unos segundos) */
export const maxDuration = 120

const FECHA = /^\d{4}-\d{2}-\d{2}$/

export async function GET(request: NextRequest) {
  try {
    // Leer: cualquiera de las seis pantallas de Contabilidad Amazon lo necesita (la lista de cuentas, el panel). Desde el 16 dic 2026 con la casilla
    const sesion = await requireCasilla(APPS_DE_VENTAS)
    if (sesion instanceof NextResponse) return sesion
    const q = request.nextUrl.searchParams
    if (q.get('que') === 'cuentas') {
      const [cuentas, libres] = await Promise.all([cuentasDelPanel(), cuentasParaAnadir()])
      return NextResponse.json({ cuentas, libres })
    }
    // Los cambios del día (cuántas unidades de cada moneda vale 1 €), para «cambio de moneda en el panel»
    if (q.get('que') === 'cambios') return NextResponse.json({ porEuro: (await tiposDeCambio()).porEuro })
    // Los buzones del ERP desde los que puede salir el informe diario (Configuración)
    if (q.get('que') === 'buzones') return NextResponse.json({ buzones: await buzonesParaInforme() })
    // El COGS por reglas (ShoesF, migración 372)
    if (q.get('que') === 'costes-reglas') {
      const c = q.get('cuenta') ?? ''
      if (!UUID.test(c)) return fail(400, 'Falta la cuenta.')
      return NextResponse.json(await estadoCostesPorReglas(c))
    }
    // El COGS desde el fichero del ERP (Shoplamp, migración 382)
    if (q.get('que') === 'costes-erp') {
      const c = q.get('cuenta') ?? ''
      if (!UUID.test(c)) return fail(400, 'Falta la cuenta.')
      return NextResponse.json(await estadoCostesErp(c))
    }
    // El Forecast: pronóstico del mes, objetivos y lo que hay que hacer cada día (lib/ventas/forecast-servidor.ts)
    if (q.get('que') === 'forecast') {
      const c = q.get('cuenta') ?? ''
      if (!UUID.test(c)) return fail(400, 'Falta la cuenta.')
      return NextResponse.json(await datosForecast(c))
    }
    // Los lotes de COGS (FIFO) de una cuenta
    if (q.get('que') === 'lotes') {
      const c = q.get('cuenta') ?? ''
      if (!UUID.test(c)) return fail(400, 'Falta la cuenta.')
      return NextResponse.json({ lotes: await lotesDeCoste(c) })
    }
    // El historial de costes (por fechas) de una cuenta
    if (q.get('que') === 'historial-costes') {
      const c = q.get('cuenta') ?? ''
      if (!UUID.test(c)) return fail(400, 'Falta la cuenta.')
      return NextResponse.json({ historial: await historialDeCostes(c) })
    }
    // Solo el catálogo (títulos, costes, stock, BSR): Gráfico y P&L lo piden aparte y el navegador lo guarda (components/ventas/catalogo.ts)
    if (q.get('que') === 'productos') {
      const c = q.get('cuenta') ?? ''
      if (!UUID.test(c)) return fail(400, 'Falta la cuenta.')
      return NextResponse.json({ productos: await productosDelPanel(c) })
    }
    // El desglose de un pedido (como el de Sellerboard): sus filas con las mismas cuentas que el tablero
    if (q.get('que') === 'pedido') {
      const c = q.get('cuenta') ?? ''
      const pedido = (q.get('pedido') ?? '').trim()
      if (!UUID.test(c)) return fail(400, 'Falta la cuenta.')
      if (!/^[A-Za-z0-9-]{5,40}$/.test(pedido)) return fail(400, 'Pedido no válido.')
      const p = await pedidoDelPanel(c, pedido)
      if (!p) return fail(404, 'Ese pedido no está en los últimos 62 días de esta cuenta.')
      return NextResponse.json(p)
    }
    // Costo de envío: los perfiles de la cuenta y cuántos pedidos tienen el coste importado
    if (q.get('que') === 'envio') {
      const c = q.get('cuenta') ?? ''
      if (!UUID.test(c)) return fail(400, 'Falta la cuenta.')
      return NextResponse.json(await costoDeEnvio(c))
    }
    // El panel de TODAS las cuentas (vista de pájaro): lo de cada una en el periodo y en el de comparación
    if (q.get('que') === 'resumen') {
      const desde = q.get('desde') ?? ''
      const hasta = q.get('hasta') ?? ''
      const cDesde = q.get('compDesde')
      const cHasta = q.get('compHasta')
      if (!FECHA.test(desde) || !FECHA.test(hasta) || desde > hasta) return fail(400, 'Faltan las fechas.')
      const ok = (x: string | null) => (x && FECHA.test(x) ? x : null)
      return NextResponse.json({ resumen: await resumenDeCuentas(desde, hasta, ok(cDesde), ok(cHasta), ok(q.get('serieDesde'))) })
    }
    const cuenta = q.get('cuenta') ?? ''
    const desde = q.get('desde') ?? ''
    const hasta = q.get('hasta') ?? ''
    if (!UUID.test(cuenta) || !FECHA.test(desde) || !FECHA.test(hasta) || desde > hasta) return fail(400, 'Faltan la cuenta o las fechas.')
    // Los motivos de los reembolsos del periodo (lo que sale al pulsar «Reembolsos»)
    if (q.get('que') === 'motivos') {
      const lista = (k: string) => (q.get(k) ?? '').split(',').map((x) => x.trim()).filter(Boolean).slice(0, 2000)
      return NextResponse.json(await motivosDeReembolso(cuenta, desde, hasta, { skus: lista('skus'), mercados: lista('mercados') }))
    }
    // Las ventas por canal (FBA / FBM) del periodo: la pestaña «FBA / FBM» del reparto
    if (q.get('que') === 'canal') {
      const lista = (k: string) => (q.get(k) ?? '').split(',').map((x) => x.trim()).filter(Boolean).slice(0, 2000)
      return NextResponse.json(await canalesDeVentas(cuenta, desde, hasta, { skus: lista('skus'), mercados: lista('mercados') }))
    }
    const lDesde = q.get('lineasDesde')
    const lHasta = q.get('lineasHasta')
    const [filas, productos, lineas, sesiones] = await Promise.all([
      filasDelPanel(cuenta, desde, hasta),
      q.get('productos') === '0' ? Promise.resolve(null) : productosDelPanel(cuenta),
      lDesde && lHasta && FECHA.test(lDesde) && FECHA.test(lHasta) ? lineasDelPanel(cuenta, lDesde, lHasta) : Promise.resolve(null),
      // `sesiones=0`: la petición de la comparación y la de pedidos no las usan (eran 0,7–1 s tirados en cada una)
      q.get('sesiones') === '0' ? Promise.resolve(null) : sesionesDelPanel(cuenta, desde, hasta).catch(() => null),
    ])
    return NextResponse.json({ filas, productos, lineas, sesiones })
  } catch (error) {
    return errorResponse(error, 'Ventas: leer el panel')
  }
}

/** Qué casillas dejan hacer cada cambio: las de las pantallas que lo usan (components/ventas/*) */
function appsDeLaAccion(accion: unknown): readonly string[] {
  if (typeof accion !== 'string') return []
  if (accion === 'objetivos') return ['ventas']
  if (accion === 'coste') return ['ventas', 'ventas-productos']
  if (accion === 'anadir') return ['ventas', 'ventas-configuracion']
  if (accion === 'costes') return ['ventas-productos']
  if (accion === 'iva' || accion === 'iva-pais') return ['ventas-productos', 'ventas-configuracion']
  if (accion.startsWith('envio-')) return ['ventas-envio']
  if (accion === 'ajustes' || accion.startsWith('costes-reglas') || accion.startsWith('costes-erp') || accion === 'lotes' || accion === 'lote-borrar' || accion.startsWith('historial-costes')) return ['ventas-configuracion']
  return []
}

export async function POST(request: NextRequest) {
  try {
    const b = (await request.json().catch(() => ({}))) as { accion?: string; cuenta?: string; sku?: string; coste?: unknown; iva?: unknown }
    // Cambiar: solo quien tiene la casilla de la pantalla que hace ese cambio (una acción que no esté en la lista, solo un administrador)
    const sesion = await requireCasilla(appsDeLaAccion(b.accion))
    if (sesion instanceof NextResponse) return sesion
    if (typeof b.cuenta !== 'string' || !UUID.test(b.cuenta)) return fail(400, 'Falta la cuenta.')
    if (b.accion === 'coste') {
      const sku = typeof b.sku === 'string' ? b.sku.trim() : ''
      if (!sku || sku.length > 200) return fail(400, 'Falta el SKU.')
      const coste = b.coste === null || b.coste === '' ? null : Number(b.coste)
      if (coste !== null && (!Number.isFinite(coste) || coste < 0 || coste > 100_000)) return fail(400, 'El coste no es válido.')
      await guardarCoste(b.cuenta, sku, coste === null ? null : Math.round(coste * 100) / 100, sesion.userId)
      return NextResponse.json({ ok: true })
    }
    if (b.accion === 'costes') {
      const lista = Array.isArray((b as { costes?: unknown }).costes) ? ((b as { costes: unknown[] }).costes as Array<{ sku?: unknown; coste?: unknown }>) : []
      const limpios = lista
        .map((x) => ({ sku: typeof x.sku === 'string' ? x.sku.trim() : '', coste: Number(x.coste) }))
        .filter((x) => x.sku && x.sku.length <= 200 && Number.isFinite(x.coste) && x.coste >= 0 && x.coste <= 100_000)
        .slice(0, 5000)
        .map((x) => ({ sku: x.sku, coste: Math.round(x.coste * 100) / 100 }))
      if (limpios.length === 0) return fail(400, 'No hay ningún coste válido.')
      return NextResponse.json({ ok: true, guardados: await guardarCostes(b.cuenta, limpios, sesion.userId) })
    }
    if (b.accion === 'envio-perfil') {
      const perfil = (b as { perfil?: Record<string, unknown> }).perfil
      if (!perfil || typeof perfil !== 'object') return fail(400, 'Falta el perfil.')
      if (perfil.id != null && (typeof perfil.id !== 'string' || !UUID.test(perfil.id))) return fail(400, 'Perfil no válido.')
      return NextResponse.json({ ok: true, id: await guardarPerfilEnvio(b.cuenta, perfil) })
    }
    if (b.accion === 'envio-borrar') {
      const id = (b as { id?: unknown }).id
      if (typeof id !== 'string' || !UUID.test(id)) return fail(400, 'Perfil no válido.')
      await borrarPerfilEnvio(b.cuenta, id)
      return NextResponse.json({ ok: true })
    }
    if (b.accion === 'envio-csv') {
      const lista = Array.isArray((b as { filas?: unknown }).filas) ? ((b as { filas: Array<{ pedido?: unknown; coste?: unknown }> }).filas) : []
      const limpias = lista
        .map((x) => ({ pedido: typeof x.pedido === 'string' ? x.pedido.trim() : '', coste: Number(x.coste) }))
        .filter((x) => /^[0-9A-Za-z-]{5,40}$/.test(x.pedido) && Number.isFinite(x.coste) && x.coste >= 0 && x.coste <= 10_000)
        .slice(0, 20_000)
      if (!limpias.length) return fail(400, 'No hay ninguna fila válida (pedido;coste).')
      return NextResponse.json({ ok: true, ...(await importarEnvioPedidos(b.cuenta, limpias)) })
    }
    if (b.accion === 'anadir') {
      await anadirCuenta(b.cuenta)
      return NextResponse.json({ ok: true })
    }
    if (b.accion === 'iva') {
      const iva = Number(b.iva)
      if (!Number.isFinite(iva) || iva < 0 || iva > 30) return fail(400, 'El IVA no es válido.')
      await cambiarIva(b.cuenta, iva)
      return NextResponse.json({ ok: true })
    }
    // El COGS por reglas (ShoesF, migración 372): subir las reglas, probarlas, aplicarlas y encender el cálculo cada 6 horas
    if (typeof b.accion === 'string' && b.accion.startsWith('costes-reglas')) {
      try {
        if (b.accion === 'costes-reglas') {
          const hojas = (b as { hojas?: unknown }).hojas
          if (!hojas || typeof hojas !== 'object' || Array.isArray(hojas)) return fail(400, 'Falta el Excel de las reglas.')
          const limpias = Object.fromEntries(
            Object.entries(hojas as Record<string, unknown>)
              .filter(([, v]) => Array.isArray(v))
              .slice(0, 20)
              .map(([k, v]) => [k.slice(0, 60), (v as unknown[]).slice(0, 5000).map((f) => (Array.isArray(f) ? f.slice(0, 12) : []))])
          )
          const lectura = reglasDelExcel(limpias)
          if (!lectura.ok) return fail(400, lectura.error)
          const fichero = typeof (b as { fichero?: unknown }).fichero === 'string' ? String((b as { fichero: string }).fichero).slice(0, 200) : null
          await guardarReglasDeCoste(b.cuenta, lectura.reglas, fichero, sesion.userId)
          return NextResponse.json({ ok: true, avisos: lectura.avisos, estado: await estadoCostesPorReglas(b.cuenta) })
        }
        if (b.accion === 'costes-reglas-probar') return NextResponse.json({ ok: true, ...(await calcularCostesPorReglas(b.cuenta, { aplicar: false, filas: true })) })
        if (b.accion === 'costes-reglas-aplicar') return NextResponse.json({ ok: true, ...(await calcularCostesPorReglas(b.cuenta, { aplicar: true })) })
        if (b.accion === 'costes-reglas-activo') {
          const activo = (b as { activo?: unknown }).activo === true
          await encenderCostesPorReglas(b.cuenta, activo)
          const pasada = activo ? (await calcularCostesPorReglas(b.cuenta, { aplicar: true })).pasada : null
          return NextResponse.json({ ok: true, pasada, estado: await estadoCostesPorReglas(b.cuenta) })
        }
      } catch (e) {
        const m = e instanceof Error ? e.message : String(e)
        if (m === MIGRACION_COSTES_REGLAS || /^Esta cuenta no tiene reglas|^Este cliente no tiene su tienda|^La tienda no ha devuelto/.test(m)) return fail(409, m)
        if (/^(products|combinations|manufacturers|tax_rules|taxes):/.test(m)) return fail(502, `La tienda no deja leer los precios: ${m}`)
        throw e
      }
    }
    // El COGS desde el fichero del ERP (migración 382): probar, aplicar y encender el cálculo cada 6 horas
    if (typeof b.accion === 'string' && b.accion.startsWith('costes-erp')) {
      try {
        if (b.accion === 'costes-erp-probar') return NextResponse.json({ ok: true, ...(await calcularCostesErp(b.cuenta, { aplicar: false, filas: true })) })
        if (b.accion === 'costes-erp-aplicar') return NextResponse.json({ ok: true, ...(await calcularCostesErp(b.cuenta, { aplicar: true })) })
        if (b.accion === 'costes-erp-activo') {
          const activo = (b as { activo?: unknown }).activo === true
          await encenderCostesErp(b.cuenta, activo, sesion.userId)
          const pasada = activo ? (await calcularCostesErp(b.cuenta, { aplicar: true })).pasada : null
          return NextResponse.json({ ok: true, pasada, estado: await estadoCostesErp(b.cuenta) })
        }
      } catch (e) {
        const m = e instanceof Error ? e.message : String(e)
        if (m === MIGRACION_COSTES_ERP || /^Esta cuenta no tiene ningún perfil|^El perfil de stock|^El fichero «/.test(m)) return fail(409, m)
        if (e instanceof OrigenError) return fail(502, `No se ha podido traer el fichero del ERP: ${m}`)
        throw e
      }
    }
    // Los objetivos del Forecast (migración 383)
    if (b.accion === 'objetivos') {
      try {
        return NextResponse.json({ ok: true, objetivos: await guardarObjetivos(b.cuenta, (b as { objetivos?: unknown }).objetivos, sesion.userId) })
      } catch (e) {
        const m = e instanceof Error ? e.message : String(e)
        if (m === MIGRACION_OBJETIVOS) return fail(409, m)
        if (/^(Faltan los objetivos|Mes no válido|Una cifra del objetivo)/.test(m)) return fail(400, m)
        throw e
      }
    }
    // Lotes de COGS (FIFO, migración 354): añadir uno o importar muchos, y borrar
    if (b.accion === 'lotes') {
      const lista = Array.isArray((b as { lotes?: unknown }).lotes) ? ((b as { lotes: unknown[] }).lotes as Array<Record<string, unknown>>) : []
      const limpios = lista
        .map((x) => ({ sku: typeof x.sku === 'string' ? x.sku.trim() : '', fecha: String(x.fecha ?? ''), unidades: Math.round(Number(x.unidades)), coste: Number(x.coste), nota: typeof x.nota === 'string' ? x.nota.slice(0, 200) : null }))
        .filter((x) => x.sku && x.sku.length <= 200 && FECHA.test(x.fecha) && Number.isFinite(x.unidades) && x.unidades > 0 && x.unidades <= 1_000_000 && Number.isFinite(x.coste) && x.coste >= 0 && x.coste <= 100_000)
        .slice(0, 5000)
        .map((x) => ({ ...x, coste: Math.round(x.coste * 100) / 100 }))
      if (limpios.length === 0) return fail(400, 'No hay ningún lote válido (SKU, fecha, unidades y coste).')
      try {
        return NextResponse.json({ ok: true, guardados: await guardarLotes(b.cuenta, limpios, sesion.userId) })
      } catch (e) {
        if (/ventas_costes_lotes/.test(String((e as { message?: string })?.message ?? ''))) return fail(409, 'Falta lanzar la migración 354 en Supabase.')
        throw e
      }
    }
    if (b.accion === 'lote-borrar') {
      const id = (b as { id?: unknown }).id
      if (typeof id !== 'string' || !UUID.test(id)) return fail(400, 'Falta el lote.')
      await borrarLote(b.cuenta, id)
      return NextResponse.json({ ok: true })
    }
    // Historial de costes (por fechas, migración 392): añadir uno o importar muchos (sin fecha = desde siempre), y borrar
    if (b.accion === 'historial-costes') {
      const lista = Array.isArray((b as { cambios?: unknown }).cambios) ? ((b as { cambios: unknown[] }).cambios as Array<Record<string, unknown>>) : []
      const limpios = lista
        .map((x) => ({ sku: typeof x.sku === 'string' ? x.sku.trim() : '', desde: x.desde == null || x.desde === '' ? null : String(x.desde), coste: Number(x.coste), nota: typeof x.nota === 'string' ? x.nota.slice(0, 200) : null }))
        .filter((x) => x.sku && x.sku.length <= 200 && (x.desde == null || FECHA.test(x.desde)) && Number.isFinite(x.coste) && x.coste >= 0 && x.coste <= 100_000)
        .slice(0, 5000)
        .map((x) => ({ ...x, coste: Math.round(x.coste * 100) / 100 }))
      if (limpios.length === 0) return fail(400, 'No hay ningún coste válido (SKU, fecha o vacío, y coste).')
      try {
        return NextResponse.json({ ok: true, guardados: await guardarHistorialDeCostes(b.cuenta, limpios, sesion.userId) })
      } catch (e) {
        if (/ventas_costes_historial/.test(String((e as { message?: string })?.message ?? ''))) return fail(409, 'Falta lanzar la migración 392 en Supabase.')
        throw e
      }
    }
    if (b.accion === 'historial-costes-borrar') {
      const id = (b as { id?: unknown }).id
      if (typeof id !== 'string' || !UUID.test(id)) return fail(400, 'Falta el coste.')
      await borrarCambioDeCoste(b.cuenta, id)
      return NextResponse.json({ ok: true })
    }
    // Los ajustes de la cuenta (página «Configuración», migración 353)
    if (b.accion === 'ajustes') {
      try {
        return NextResponse.json({ ok: true, ajustes: await guardarAjustes(b.cuenta, (b as { ajustes?: unknown }).ajustes) })
      } catch (e) {
        if (/353/.test(String((e as { message?: string })?.message ?? ''))) return fail(409, 'Falta lanzar la migración 353 (ajustes de la cuenta) en Supabase.')
        throw e
      }
    }
    if (b.accion === 'iva-pais') {
      try {
        await cambiarIvaPorPais(b.cuenta, (b as { porPais?: unknown }).porPais === true)
      } catch (e) {
        if (/iva_por_pais/.test(String((e as { message?: string })?.message ?? ''))) return fail(409, 'Falta lanzar la migración 346 (IVA de cada país) en Supabase.')
        throw e
      }
      return NextResponse.json({ ok: true })
    }
    return fail(400, 'Acción desconocida.')
  } catch (error) {
    return errorResponse(error, 'Ventas: guardar')
  }
}
