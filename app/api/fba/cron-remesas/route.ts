import { NextResponse, type NextRequest } from 'next/server'
import { connectionCredentials } from '@/lib/amazon/data'
import { hasTokenKey } from '@/lib/amazon/crypto'
import { isAmazonConfigured } from '@/lib/amazon/lwa'
import { fetchFbaInventory } from '@/lib/amazon/sp-api'
import { fnskusDe, guardarDesgloseFba, guardarFnskus } from '@/lib/amazon/fba-desglose'
import { estadoDeEnvios, lineasDeEnvio, sigueVivo } from '@/lib/fba/inbound'
import { anotarSeguimiento } from '@/lib/fba/seguimiento'
import { leerLedger } from '@/lib/fba/ledger'
import { desdeParaLeerAhora, fechasPorCubrir } from '@/lib/fba/ventana-lectura'
import { claveDeCuenta, haceCuanto, pedirTurnoDeLectura } from '@/lib/fba/lectura-en-curso'
import { anotarFaltaDeTiempo, claveDeLectura, planDeLectura, type ConexionParaLeer } from '@/lib/fba/lectura-plan'
import { esperarPlanificacion, leerYGuardarPlanificacion } from '@/lib/fba/planificacion-amazon'
import { diaEnEspana } from '@/lib/fba/fechas'
import { fechaCorta } from '@/lib/fba/lectura-elegida'
import { conRegistro, lanzadoPorDe, tocaAhora } from '@/lib/sistema/cron'
import { createServiceClient } from '@/lib/supabase/service'

/**
 * LA PASADA DE REMESAS: LIBRO MAYOR + STOCK EN LOS ALMACENES DE AMAZON.
 *
 * Una vez al día. Las dos cosas van juntas porque el panel de remesas las
 * necesita a la vez: el libro mayor dice qué se ha consumido y el stock dice si
 * el reparto cuadra con la realidad.
 *
 *
 * ============ POR QUÉ NO VIVE DENTRO DEL CICLO DE CATÁLOGO ============
 *
 * Porque ahí el stock de FBA solo se pedía si el tramo de catálogo que tocaba en
 * esa pasada contenía alguna referencia de FBA:
 *
 *     const fba = catalogo.items.some((i) => i.isFba) ? await fetchFbaInventory(…)
 *
 * Con ShoesF eso es un problema de verdad: 42.737 listings, de los que 1.756 son
 * de FBA —un 4 %—. La lectura depende de por dónde vaya el barrido, puede tardar
 * horas en caer en un tramo con FBA, y mientras tanto el panel de remesas no
 * tiene contra qué cuadrar. Es exactamente lo que pasó el primer día.
 *
 * Aquí se le pide a Amazon el inventario de FBA DIRECTAMENTE. getInventorySummaries
 * devuelve solo lo que está en sus almacenes, así que para ShoesF son 1.756
 * referencias en vez de recorrer 42.737 esperando a tener suerte.
 *
 *
 * ============ QUÉ CUENTAS SE LEEN ============
 *
 * Las que tienen remesas, como siempre, Y TAMBIÉN las que tienen stock en FBA
 * o ya se habían leído (lib/fba/lectura-plan.ts). Antes eran SOLO las que
 * tenían remesas —un cliente sin remesas no tiene nada que consumir, y pedirle
 * el libro mayor gasta una ficha de createReport, que se repone UNA VEZ POR
 * MINUTO—, pero el panel del cliente y la propuesta con IA se calculan del
 * libro mayor para cualquier cliente con stock. El 15 de octubre la pasada pasó
 * de cuatro cuentas a una (se habían borrado remesas) y ShoesF se quedó cinco
 * días sin leerse.
 *
 * Primero las que tienen remesas y después las demás, de la más atrasada a la
 * más al día: si una noche no da tiempo para todas, la que se queda fuera es
 * la que menos lo necesita y a la siguiente le toca antes.
 *
 *
 * ============ CAMBIO DE COMPORTAMIENTO (remesas-pro, 15 nov 2026) ============
 *
 * La pasada se quedaba sin tiempo (568-657 s con un presupuesto de 540) y las cuentas que se saltaban no dejaban rastro:
 * ninguna pantalla decía por qué iban atrasadas. Ahora una cuenta saltada «sin tiempo» escribe en su fila de `fba_lecturas`
 * `ultimo_error = 'No dio tiempo en la pasada del 15 nov; se lee la próxima'`, con un UPDATE sobre la fila que ya existe
 * (nunca upsert: no se crea una lectura que no ha existido). Desde el 21 dic 2026, solo si la cuenta lleva dos días o más sin leerse. La próxima lectura buena lo borra (su upsert pone
 * `ultimo_error: null`, como siempre). Leer el libro una vez por conexión y no por mercado NO entra aquí (siguiente paso).
 */
export const dynamic = 'force-dynamic'
export const maxDuration = 600

/** Se deja margen dentro de los 600 s para que la última cuenta termine entera */
const PRESUPUESTO_MS = 540_000

export async function POST(request: NextRequest) {
  const secret = process.env.CRON_SECRET
  if (!secret || request.headers.get('x-cron-secret') !== secret) {
    return NextResponse.json({ error: 'No autorizado' }, { status: 401 })
  }

  if (request.nextUrl.searchParams.get('forzar') !== '1') {
    const veredicto = await tocaAhora('fba-remesas')
    if (!veredicto.toca) return NextResponse.json({ ok: true, saltado: veredicto.motivo })
  }

  if (!isAmazonConfigured() || !hasTokenKey()) {
    return NextResponse.json({ ok: true, saltado: 'Amazon no configurado' })
  }

  const salida = await conRegistro('fba-remesas', lanzadoPorDe(request.headers), async () => {
    const arranque = Date.now()
    const service = createServiceClient()

    const { data: conRemesas, error } = await service
      .from('fba_remesas')
      .select('connection_id, marketplace_id, fecha_envio')
      .not('connection_id', 'is', null)
      .order('fecha_envio', { ascending: true })
    if (error) throw error

    // La más antigua de cada (conexión, mercado) con remesas: es desde donde hay que leer
    // la primera vez. Ver desdeCuandoLeer() en lib/fba/ledger.ts.
    const remesasParaLeer = ((conRemesas ?? []) as Array<{
      connection_id: string
      marketplace_id: string
      fecha_envio: string
    }>).map((r) => ({ conexion: r.connection_id, mercado: r.marketplace_id, fechaEnvio: r.fecha_envio }))

    // Las demás cuentas activas, por si tienen stock en FBA o ya se leían. Se mira solo en
    // las que no tienen remesas: las otras se leen de todas formas.
    const yaConRemesas = new Set(remesasParaLeer.map((r) => r.conexion))
    const { data: activas, error: errorActivas } = await service
      .from('amazon_connections')
      .select('id, default_marketplace_id, marketplaces_activos, marketplace_ids')
      .eq('is_active', true)
      .eq('status', 'activa')
    if (errorActivas) throw errorActivas

    const { data: lecturas } = await service.from('fba_lecturas').select('connection_id, marketplace_id, leido_hasta')
    const leidoHasta = new Map<string, string | null>(
      ((lecturas ?? []) as Array<{ connection_id: string; marketplace_id: string; leido_hasta: string | null }>).map((l) => [
        claveDeLectura(l.connection_id, l.marketplace_id),
        l.leido_hasta,
      ])
    )

    const candidatas: ConexionParaLeer[] = []
    for (const c of (activas ?? []) as Array<{
      id: string
      default_marketplace_id: string | null
      marketplaces_activos: string[] | null
      marketplace_ids: string[] | null
    }>) {
      const mercado = c.default_marketplace_id ?? c.marketplaces_activos?.[0] ?? c.marketplace_ids?.[0] ?? null
      let conStockFba = false
      if (mercado && !yaConRemesas.has(c.id)) {
        const { data: conStock } = await service
          .from('amazon_listings')
          .select('id')
          .eq('connection_id', c.id)
          .gt('fba_quantity', 0)
          .limit(1)
        conStockFba = (conStock ?? []).length > 0
      }
      candidatas.push({ id: c.id, mercado, conStockFba })
    }

    const unidades = planDeLectura({ remesas: remesasParaLeer, conexiones: candidatas, leidoHasta, hoy: diaEnEspana() })

    const resultados: Array<Record<string, unknown>> = []

    for (const u of unidades) {
      if (Date.now() - arranque > PRESUPUESTO_MS) {
        // Que quede rastro (spec §0.3 y D35): UPDATE sobre la fila que ya existe, NUNCA upsert. Una cuenta que no se ha leído
        // nunca no tiene fila y no se le inventa una. No se toca `updated_at` ni `ultimo_intento_at`: no ha habido intento, y el
        // planificador mira `updated_at` para saber si hay algo nuevo. La lectura buena de la próxima pasada lo borra.
        // Si la cuenta va al día no se anota: le toca en la siguiente pasada de hoy y no hay nada que avisar (anotarFaltaDeTiempo).
        if (!anotarFaltaDeTiempo(leidoHasta.get(claveDeLectura(u.conexion, u.mercado)) ?? null, diaEnEspana())) {
          resultados.push({ conexion: u.conexion, saltado: 'sin tiempo en esta pasada', rastro: 'va al día: se lee en la siguiente' })
          continue
        }
        const { error: errRastro } = await service
          .from('fba_lecturas')
          .update({ ultimo_error: `No dio tiempo en la pasada del ${fechaCorta(diaEnEspana())}; se lee la próxima` })
          .eq('connection_id', u.conexion)
          .eq('marketplace_id', u.mercado)
        resultados.push({ conexion: u.conexion, saltado: 'sin tiempo en esta pasada', rastro: errRastro ? `sin guardar: ${errRastro.message.slice(0, 120)}` : 'anotado' })
        continue
      }

      // Si alguien la está leyendo a mano ahora mismo, no se pisa: dos lecturas cruzadas de la misma cuenta
      // duplican los movimientos sin dar error (lib/fba/lectura-en-curso.ts). Le toca mañana, o ya la ha leído la otra.
      const turno = pedirTurnoDeLectura(claveDeCuenta(u.conexion, u.mercado))
      if (!turno.ok) {
        resultados.push({ conexion: u.conexion, saltado: `ya se estaba leyendo a mano (empezó ${haceCuanto(turno.desdeHaceMs)})` })
        continue
      }

      try {
        const resuelta = await connectionCredentials(u.conexion)
        if (!resuelta) {
          resultados.push({ conexion: u.conexion, saltado: 'la conexión ya no existe' })
          continue
        }
        const { connection, credentials } = resuelta

        /* ---------- 1) El stock, que es rápido y no depende de nada ---------- */
        let conStock = 0
        try {
          const fba = await fetchFbaInventory(credentials, u.mercado)
          for (const [sku, cantidades] of fba) {
            const { error: errStock } = await service
              .from('amazon_listings')
              .update({
                fba_quantity: cantidades.total,
                fba_fulfillable_quantity: cantidades.fulfillable,
                updated_at: new Date().toISOString(),
              })
              .eq('connection_id', u.conexion)
              .eq('marketplace_id', u.mercado)
              .eq('sku', sku)
            if (!errStock) conStock++
          }
          // El desglose (de camino, reservado, no apto) y el FNSKU de Amazon. Aparte y sin lanzar: ver lib/amazon/fba-desglose.ts
          await guardarDesgloseFba(service, u.conexion, u.mercado, fba).catch(() => false)
          await guardarFnskus(service, u.conexion, u.mercado, fnskusDe([], fba)).catch(() => 0)
        } catch (e) {
          // Que falle el stock NO impide leer el libro mayor: son dos datos
          // independientes y el reparto es el que de verdad hace falta.
          resultados.push({
            conexion: connection.name,
            avisoStock: e instanceof Error ? e.message.slice(0, 200) : 'error leyendo el stock',
          })
        }

        /* ---------- 1bis) El seguimiento de los envíos ---------- */
        //
        // Solo los que TIENEN número —sin él Amazon no sabe de cuál le hablamos—
        // y solo los que siguen vivos: un envío CERRADO ya no cambia, y volver a
        // preguntar cada noche es gastar cupo para recibir lo mismo.
        let seguidos = 0
        let faltantes = 0
        try {
          const { data: aSeguir } = await service
            .from('fba_remesas')
            .select('id, referencia_envio, estado_amazon')
            .eq('connection_id', u.conexion)
            .not('referencia_envio', 'is', null)

          const vivas = ((aSeguir ?? []) as Array<{
            id: string
            referencia_envio: string
            estado_amazon: string | null
          }>).filter((r) => sigueVivo(r.estado_amazon))

          if (vivas.length > 0) {
            const estados = await estadoDeEnvios(
              credentials,
              u.mercado,
              vivas.map((r) => r.referencia_envio)
            )

            for (const remesa of vivas) {
              const info = estados.get(remesa.referencia_envio)
              if (!info) {
                // Amazon no lo conoce: casi siempre un número mal escrito. Se
                // deja dicho en la propia remesa en vez de callarlo.
                await service
                  .from('fba_remesas')
                  .update({
                    seguimiento_at: new Date().toISOString(),
                    seguimiento_error: 'Amazon no reconoce este número de envío',
                  })
                  .eq('id', remesa.id)
                continue
              }

              // Las unidades recibidas, por referencia. Es lo que convierte un
              // descuadre en una reclamación con envío y SKU.
              const lineas = await lineasDeEnvio(credentials, u.mercado, remesa.referencia_envio)
              for (const l of lineas) {
                const { error: errLinea } = await service
                  .from('fba_remesa_lineas')
                  .update({ unidades_recibidas: l.recibidas, updated_at: new Date().toISOString() })
                  .eq('remesa_id', remesa.id)
                  .eq('sku', l.sku)
                if (!errLinea && l.recibidas < l.enviadas) faltantes += l.enviadas - l.recibidas
              }

              await service
                .from('fba_remesas')
                .update({
                  estado_amazon: info.estado,
                  seguimiento_at: new Date().toISOString(),
                  seguimiento_error: null,
                  updated_at: new Date().toISOString(),
                })
                .eq('id', remesa.id)
              await anotarSeguimiento(service, remesa.id, {
                estado: info.estado,
                enviadas: lineas.reduce((s, l) => s + l.enviadas, 0),
                recibidas: lineas.reduce((s, l) => s + l.recibidas, 0),
              }).catch(() => undefined)
              seguidos++
            }
          }
        } catch (e) {
          // Que falle el seguimiento NO impide leer el libro mayor: el reparto
          // es lo que de verdad hace falta y no depende de esto.
          resultados.push({
            conexion: connection.name,
            avisoSeguimiento: e instanceof Error ? e.message.slice(0, 200) : 'error en el seguimiento',
          })
        }

        /* ---------- 2) El libro mayor ---------- */
        const { data: lecturaPrevia } = await service
          .from('fba_lecturas')
          .select('leido_hasta')
          .eq('connection_id', u.conexion)
          .eq('marketplace_id', u.mercado)
          .maybeSingle()
        const leidoHasta =
          (lecturaPrevia as { leido_hasta: string | null } | null)?.leido_hasta ?? null

        const hoy = new Date()
        // SI HAY ENVÍOS IMPORTADOS DE ANTES DE DONDE EMPIEZA EL LIBRO, SE VA A POR ELLOS: la noche releía solo 14 días y un envío antiguo traído después
        // (ocho remesas de Cobo desde noviembre de 2025, libro desde el 2 de julio) se quedaba con todas sus unidades «vivas» en el FIFO. Ver fechasPorCubrir().
        // Lo que se lee aquí es el libro de TODA la cuenta, con todos sus países (la columna `pais`): no hace falta una lectura por país.
        let fechasAtrasadas: string[] = []
        try {
          const { data: sinLlegada } = await service
            .from('fba_remesas')
            .select('fecha_envio')
            .eq('connection_id', u.conexion)
            .eq('marketplace_id', u.mercado)
            .in('estado', ['enviada', 'cerrada'])
            .not('referencia_envio', 'is', null)
            .is('llegada_at', null)
          const candidatas = ((sinLlegada ?? []) as Array<{ fecha_envio: string }>).map((r) => r.fecha_envio)
          if (candidatas.length > 0) {
            const { data: primero } = await service
              .from('fba_movimientos')
              .select('fecha')
              .eq('connection_id', u.conexion)
              .eq('marketplace_id', u.mercado)
              .order('fecha', { ascending: true })
              .limit(1)
              .maybeSingle()
            fechasAtrasadas = fechasPorCubrir(candidatas, (primero as { fecha: string } | null)?.fecha ?? null)
          }
        } catch {
          // Si no se puede mirar, se lee lo de siempre: es una mejora, no puede tumbar la pasada
        }
        const desde = desdeParaLeerAhora(leidoHasta, hoy, u.primera, fechasAtrasadas)
        const hasta = new Date(hoy.getTime() - 60 * 60_000)

        // La antigüedad del stock que cuenta Amazon se pide A LA VEZ: los dos informes tardan minutos y lo
        // que se espera es lo mismo, así que cuesta lo que el más lento y no la suma. Esa lectura no
        // lanza nunca: que falle no puede llevarse por delante la de las ventas.
        const planificacionPendiente = leerYGuardarPlanificacion(service, credentials, { conexion: u.conexion, mercado: u.mercado })
        let lectura: Awaited<ReturnType<typeof leerLedger>> = null
        let errorLedger: unknown = null
        try {
          lectura = await leerLedger(credentials, u.mercado, desde, hasta)
        } catch (e) {
          errorLedger = e
        }
        // Con un plazo: una cuenta lenta no puede dejar sin leer a las demás, y lo que tarde se guarda solo
        const planificacion = await esperarPlanificacion(planificacionPendiente)
        resultados.push({
          conexion: connection.name,
          planificacion: planificacion.error
            ? `error: ${planificacion.error.slice(0, 160)}`
            : planificacion.guardado
              ? `${planificacion.guardadas} referencias`
              : (planificacion.aviso ?? 'sin guardar'),
        })
        // Lo del libro mayor sigue su camino de siempre: el catch de abajo guarda el error
        if (errorLedger) throw errorLedger
        if (!lectura) {
          // Se guarda, no solo se cuenta en el resultado: sin esto la cuenta se queda atrasada
          // día tras día y ninguna pantalla dice por qué
          await service.from('fba_lecturas').upsert(
            {
              connection_id: u.conexion,
              marketplace_id: u.mercado,
              ultimo_intento_at: new Date().toISOString(),
              ultimo_error: 'Amazon aceptó la petición del informe pero no devolvió su identificador',
              updated_at: new Date().toISOString(),
            },
            { onConflict: 'connection_id,marketplace_id' }
          )
          resultados.push({ conexion: connection.name, error: 'Amazon no devolvió el informe' })
          continue
        }

        // Borrar la ventana ANTES de escribirla. Al revés, una pasada cortada a
        // mitad deja los movimientos duplicados y cada venta contaría doble.
        await service
          .from('fba_movimientos')
          .delete()
          .eq('connection_id', u.conexion)
          .eq('marketplace_id', u.mercado)
          .gte('fecha', lectura.desde)
          .lte('fecha', lectura.hasta)

        const filas = lectura.movimientos.map((m) => ({
          connection_id: u.conexion,
          marketplace_id: u.mercado,
          sku: m.sku,
          asin: m.asin,
          fecha: m.fecha,
          ocurrido_at: m.ocurridoAt,
          tipo: m.tipo,
          referencia: m.referencia,
          cantidad: m.cantidad,
          disposicion: m.disposicion,
          motivo: m.motivo,
          centro: m.centro,
          pais: m.pais,
        }))
        for (let i = 0; i < filas.length; i += 500) {
          const { error: errIns } = await service
            .from('fba_movimientos')
            .insert(filas.slice(i, i + 500))
          if (errIns) throw errIns
        }

        /* ---------- 2bis) El FNSKU al espejo del catálogo ---------- */
        //
        // Sin FNSKU no hay etiqueta de producto, y el libro mayor lo trae en una
        // columna que ya estamos leyendo. Se guarda en el espejo para que lo
        // tenga TODA referencia de FBA, no solo las que alguien tecleó.
        //
        // Solo se escribe lo que cambia: son miles de referencias y volver a
        // escribir el mismo valor cada noche es trabajo que no cambia nada.
        const fnskuPorSku = new Map<string, string>()
        for (const m of lectura.movimientos) {
          if (m.fnsku && !fnskuPorSku.has(m.sku)) fnskuPorSku.set(m.sku, m.fnsku)
        }
        let fnskusPuestos = 0
        if (fnskuPorSku.size > 0) {
          const { data: yaTienen } = await service
            .from('amazon_listings')
            .select('sku, fnsku')
            .eq('connection_id', u.conexion)
            .eq('marketplace_id', u.mercado)
            .in('sku', [...fnskuPorSku.keys()])

          const actual = new Map(
            ((yaTienen ?? []) as Array<{ sku: string; fnsku: string | null }>).map((l) => [l.sku, l.fnsku])
          )
          for (const [sku, fnsku] of fnskuPorSku) {
            if (actual.get(sku) === fnsku) continue
            const { error: errFnsku } = await service
              .from('amazon_listings')
              .update({ fnsku })
              .eq('connection_id', u.conexion)
              .eq('marketplace_id', u.mercado)
              .eq('sku', sku)
            if (!errFnsku) fnskusPuestos++
          }
        }

        /* ---------- 3) Las entradas reconocen su remesa ---------- */
        const llegadas = new Map<string, string>()
        for (const m of lectura.movimientos) {
          if (m.tipo !== 'Receipts' || !m.referencia) continue
          const previa = llegadas.get(m.referencia)
          if (!previa || m.fecha < previa) llegadas.set(m.referencia, m.fecha)
        }
        let reconocidas = 0
        for (const [referencia, fecha] of llegadas) {
          const { data } = await service
            .from('fba_remesas')
            .update({ llegada_at: `${fecha}T00:00:00Z`, updated_at: new Date().toISOString() })
            .eq('connection_id', u.conexion)
            .eq('referencia_envio', referencia)
            .is('llegada_at', null)
            .select('id')
          reconocidas += (data ?? []).length
        }

        await service.from('fba_lecturas').upsert(
          {
            connection_id: u.conexion,
            marketplace_id: u.mercado,
            leido_hasta: lectura.hasta,
            ultimo_informe: lectura.reportId,
            ultimo_intento_at: new Date().toISOString(),
            ultimo_error: null,
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'connection_id,marketplace_id' }
        )

        resultados.push({
          conexion: connection.name,
          desde: lectura.desde,
          hasta: lectura.hasta,
          recuperandoHistorico: fechasAtrasadas.length > 0 ? `${fechasAtrasadas.length} envíos anteriores al libro` : undefined,
          movimientos: filas.length,
          descartadas: lectura.descartadas,
          stockRefrescado: conStock,
          fnskusPuestos,
          remesasReconocidas: reconocidas,
          enviosSeguidos: seguidos,
          unidadesQueNoLlegaron: faltantes,
        })
      } catch (e) {
        const mensaje = e instanceof Error ? e.message.slice(0, 500) : 'Error desconocido'
        await service.from('fba_lecturas').upsert(
          {
            connection_id: u.conexion,
            marketplace_id: u.mercado,
            ultimo_intento_at: new Date().toISOString(),
            ultimo_error: mensaje,
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'connection_id,marketplace_id' }
        )
        // Una cuenta que falla NO se lleva por delante a las demás.
        resultados.push({ conexion: u.conexion, error: mensaje })
      } finally {
        turno.soltar()
      }
    }

    const movimientos = resultados.reduce((s, r) => s + ((r.movimientos as number) ?? 0), 0)
    return {
      ok: true,
      cuentas: unidades.length,
      movimientos,
      resumen: `${unidades.length} cuentas, ${movimientos} movimientos`,
      resultados,
    }
  })

  return NextResponse.json(salida)
}
