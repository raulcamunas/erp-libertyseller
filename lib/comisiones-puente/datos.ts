import { createServiceClient } from '@/lib/supabase/service'
import { enlaceDeDescarga, faltaLa200 } from '@/lib/tax-reports/datos'
import { normalizarNombre } from '@/lib/facturacion/tipos'
import { quitadosEn } from '@/lib/types/treasury'
import {
  type CampoDeFichero,
  type CandidatoTesoreria,
  type ClienteDeComisiones,
  type ConflictoDeGuardado,
  type DescargaPlanificada,
  type EstadoDelMes,
  type FicheroDelMes,
  type GuardadoHecho,
  type MesDeTesoreria,
  CLIENTES_FUERA_DEL_PANEL,
  GRUPOS_DE_CLIENTES,
  PAREJAS_CONOCIDAS,
  TESORERIA_FUERA_DEL_PANEL,
  type MiembroDeGrupo,
  type PlanDeCalculo,
  type ResumenDeCliente,
  type ResumenDelMes,
  type SituacionDelCliente,
  importeDeCalculo,
  emparejarConTaxReports,
  mesDelInforme,
  mesEnLetra,
  monedaDe,
  tramoExtraDe,
  perfilDeCalculo,
  periodoDe,
} from '@/lib/comisiones-puente/tipos'

/**
 * EL PUENTE — EL ÚNICO SITIO QUE TOCA LA BASE.
 * ============================================
 * SOLO SERVIDOR. Importar esto desde un componente de navegador arrastraría la
 * clave de servicio al JavaScript que se descarga cualquiera.
 *
 *
 * ============ LO QUE ESTE MÓDULO HACE Y LO QUE NO ============
 *
 * HACE: encontrar el fichero de un cliente para un mes en Tax Reports, decir qué
 * falta, firmar los enlaces con los que la pantalla se lo lleva al cálculo de
 * siempre, y —después, en un paso aparte— escribir el importe validado en
 * Tesorería.
 *
 * NO HACE: calcular. Ni una suma. El cálculo es
 * `app/api/commissions/process/route.ts` y no se toca ni se copia.
 *
 * NO HACE TAMPOCO: abrir el fichero. Dentro de un tax report van, fila a fila,
 * la ciudad, el código postal y el país de entrega de cada pedido, el Order ID y
 * el enlace a la factura del COMPRADOR. Aquí no se parsea ni una línea y no se
 * guarda nada de su contenido en ninguna columna nueva: lo único que acaba en la
 * base es UN NÚMERO, la comisión.
 *
 *
 * ============ POR QUÉ SE USA LA CLAVE DE SERVICIO ============
 *
 * Porque hay que leer tres sitios con tres dueños distintos en una sola
 * pantalla: `tax_report_ficheros` (permiso de app), `treasury_client_months`
 * (RLS de admin/socio, migración 095) e `invoices`. Con la sesión del navegador
 * eso serían tres consultas que pueden devolver CERO FILAS SIN ERROR según quién
 * mire, y una fila que falta aquí no es una fila que falta: es un mes que parece
 * libre y se sobrescribe.
 *
 * El precio de la clave de servicio es que se salta la RLS, así que TODAS las
 * rutas que llaman aquí exigen admin o socio ELLAS MISMAS en su primera línea
 * —middleware.ts declara pública toda /api/—. Si alguien añade una ruta nueva a
 * este módulo y se olvida de esa línea, la está abriendo a internet.
 */

/* ------------------------------------------------------------------ */
/* ¿FALTA LANZAR LA 201?                                               */
/* ------------------------------------------------------------------ */

/**
 * Las migraciones se lanzan a mano, así que el código puede llegar desplegado
 * antes que ellas. Sin esto, la pantalla daría un 500 genérico y nadie
 * relacionaría «no se ha podido completar la operación» con un .sql sin pegar.
 *
 * Mismos códigos que mira `faltaLa200`: 42703 y PGRST204 son «esa columna no
 * existe», que es justo lo que pasa antes de la 201.
 */
export function faltaLa201(error: unknown): boolean {
  const code = (error as { code?: string } | null)?.code
  return code === '42703' || code === 'PGRST204'
}

export const MENSAJE_FALTA_LA_201 =
  'Falta lanzar la migración 201_puente_comision_tesoreria.sql en el editor SQL de Supabase: sin ella ' +
  'no existe la columna que dice en qué cliente de Tesorería se escribe la comisión de cada cliente.'

export const MENSAJE_FALTA_LA_200 =
  'Falta lanzar la migración 200_tax_reports.sql en el editor SQL de Supabase: sin ella no existe la ' +
  'rejilla donde el día 3 se cuelgan los informes, así que aquí no hay ningún fichero que coger.'

/* ------------------------------------------------------------------ */
/* FILAS DE LA BASE                                                    */
/* ------------------------------------------------------------------ */

interface FilaCliente extends ClienteDeComisiones {
  /** Puede no venir: antes de la 201 la columna no existe */
  treasury_client_id?: string | null
}

interface FilaFichero {
  id: string
  anio: number
  mes: number
  nombre_original: string
  subido_at: string
  purgado_at: string | null
  /** El hueco de la celda (migración 300). No viene antes de lanzarla: entonces todo es el de siempre */
  ranura?: string | null
}

/** El segundo hueco de la celda (Shoplamp: el Sellerboard del envío). Todo lo demás es el de siempre */
const esSegundo = (f: { ranura?: string | null }) => f.ranura === 'segundo'

interface FilaMesTesoreria {
  id: string
  client_id: string
  period: string
  fee: number | null
  commission: number | null
}

/** Cuántos meses hacia atrás se traen para enseñar al lado de cada candidato */
const MESES_DE_CONTEXTO = 3

/* ------------------------------------------------------------------ */
/* 1) EL ESTADO DE UN MES                                              */
/* ------------------------------------------------------------------ */

/**
 * TODO lo que la pantalla necesita para pintar un cliente y un mes, en una sola
 * respuesta: si hay fichero, cuál falta, con quién está emparejado en Tesorería,
 * qué candidatos hay y qué tiene ese mes apuntado ya.
 *
 * Se devuelve ENTERO también después de emparejar, y no solo el trozo que
 * cambia: es lo mismo que hacen las rutas de Tax Reports y por el mismo motivo
 * —dos formas de construir el mismo estado es como se llega a que después de
 * guardar, la cabecera diga una cosa y la tarjeta de abajo otra—.
 */
export async function leerEstadoDelMes(
  clienteId: string,
  anio: number,
  mes: number
): Promise<EstadoDelMes | { noExiste: true }> {
  const service = createServiceClient()

  const { data: clienteRaw, error: errorCliente } = await service
    .from('clients')
    .select('*')
    .eq('id', clienteId)
    .maybeSingle()

  if (errorCliente) throw errorCliente
  if (!clienteRaw) return { noExiste: true }

  const cliente = clienteRaw as FilaCliente

  /**
   * LA COLUMNA PUEDE NO EXISTIR TODAVÍA.
   *
   * Se pide `*` y se mira si la clave está, en vez de nombrarla en el select:
   * nombrándola, PostgREST contesta un 42703 y la pantalla entera se queda en un
   * error en vez de poder decir «falta pegar la 201». Aquí el resto del estado
   * se puede calcular igual y solo el emparejado queda fuera de servicio.
   */
  const hayColumna = Object.prototype.hasOwnProperty.call(cliente, 'treasury_client_id')
  const treasuryClientId = hayColumna ? (cliente.treasury_client_id ?? null) : null

  const perfil = perfilDeCalculo(cliente)
  const period = periodoDe(anio, mes)
  // El informe que alimenta la comisión de este mes es el del mes ANTERIOR (ver mesDelInforme)
  const informe = mesDelInforme(anio, mes)

  /* ---------- Los ficheros de Tax Reports ---------- */

  let ficheroActual: FicheroDelMes | null = null
  let ficheroAnterior: FicheroDelMes | null = null
  let ficheroEnvio: FicheroDelMes | null = null
  let faltaLa200Aqui = false
  let estaEnTaxReports = false

  try {
    // Por la columna `client_id` y, si esa fila se dio de alta a mano, por el nombre (ver emparejarConTaxReports)
    const [{ data: filasTax, error: errorTax }, { data: todosLosClientes, error: errorClientes }] = await Promise.all([
      service.from('tax_report_clientes').select('id, nombre, client_id'),
      service.from('clients').select('id, name'),
    ])

    if (errorTax) throw errorTax
    if (errorClientes) throw errorClientes

    const taxClienteId = emparejarConTaxReports(
      (todosLosClientes ?? []) as { id: string; name: string }[],
      (filasTax ?? []) as { id: string; nombre: string; client_id: string | null }[]
    ).get(clienteId)

    if (taxClienteId) {
      estaEnTaxReports = true

      // Los dos de una vez: el del mes del informe y ese MISMO MES UN AÑO ANTES.
      // `informe.anio - 1` no es un mes anterior: los clientes de dos ficheros
      // comparan el excedente de este año contra el del pasado.
      // `*`: la columna `ranura` no existe hasta la migración 300, y nombrarla daría un 42703
      const { data: ficheros, error: errorFicheros } = await service
        .from('tax_report_ficheros')
        .select('*')
        .eq('cliente_id', taxClienteId)
        .in('anio', [informe.anio, informe.anio - 1])
        .eq('mes', informe.mes)

      if (errorFicheros) throw errorFicheros

      for (const raw of (ficheros ?? []) as FilaFichero[]) {
        const fichero: FicheroDelMes = {
          id: raw.id,
          anio: raw.anio,
          mes: raw.mes,
          nombreOriginal: raw.nombre_original,
          subidoAt: raw.subido_at,
          purgado: raw.purgado_at != null,
        }
        if (esSegundo(raw)) {
          if (raw.anio === informe.anio) ficheroEnvio = fichero
        } else if (raw.anio === informe.anio) ficheroActual = fichero
        else ficheroAnterior = fichero
      }
    }
  } catch (error) {
    if (!faltaLa200(error)) throw error
    faltaLa200Aqui = true
  }

  /* ---------- Tesorería: la pareja, los candidatos y el mes ---------- */

  const { candidatos, nombreEnlazado } = await candidatosDeTesoreria(
    clienteId,
    cliente.name,
    treasuryClientId
  )

  const tesoreria = treasuryClientId
    ? await leerMesDeTesoreria(treasuryClientId, period)
    : null

  /* ---------- Qué falta, dicho en español ---------- */

  const faltan: string[] = []
  const aMano: CampoDeFichero[] = []

  if (faltaLa200Aqui) {
    faltan.push(MENSAJE_FALTA_LA_200)
  } else if (!estaEnTaxReports) {
    faltan.push(
      `«${cliente.name}» no está enlazado con ninguna fila de Tax Reports, así que el ERP no sabe ` +
        'dónde buscar su informe. Se arregla desde Tax Reports, dando de alta el cliente allí.'
    )
  } else if (!ficheroActual) {
    faltan.push(
      `No hay informe de ${mesEnLetra(informe.anio, informe.mes)} en Tax Reports, que es el que sirve para calcular la comisión de ${mesEnLetra(anio, mes)}. ` +
        'El día 3 lo cuelga quien recorre las cuentas; hasta que esté, aquí no se calcula nada.'
    )
  } else if (ficheroActual.purgado) {
    faltan.push(
      `El informe de ${mesEnLetra(informe.anio, informe.mes)} ya se retiró: los ficheros se guardan seis meses ` +
        'porque llevan datos de los compradores. Hay que volver a bajarlo y subirlo a Tax Reports.'
    )
  }

  if (perfil.dosFicheros) {
    const anteriorServible = ficheroAnterior != null && !ficheroAnterior.purgado
    if (!anteriorServible) {
      /**
       * ESTO NO ES UN FALLO: ES ASÍ POR DISEÑO Y NO SE PUEDE ARREGLAR AQUÍ.
       *
       * `tax_report_ficheros` tiene UNIQUE (cliente_id, anio, mes) —una celda por
       * mes— y `purgarInformesCaducados()` retira el fichero del bucket a los 183
       * días. O sea que el informe del MISMO MES DEL AÑO PASADO, que es el que
       * necesitan ShoesF, Farmacia Garrachon y Keslem, estará purgado siempre que
       * se le necesite. Se pide a mano y se dice por qué.
       */
      aMano.push('filePreviousYear')
    }
  }

  /**
   * SHOPLAMP SIN SU SELLERBOARD NO SE CALCULA. Sin él el cálculo no restaría el envío y saldría una comisión más alta de lo pactado,
   * con el botón en verde. Se dice qué falta y dónde se cuelga.
   */
  let faltaEnvio = false
  if (perfil.restaEnvio && estaEnTaxReports && ficheroActual && !ficheroActual.purgado) {
    if (!ficheroEnvio) {
      faltaEnvio = true
      faltan.push(
        `Falta el Sellerboard de ${mesEnLetra(informe.anio, informe.mes)} (el «Tablero de productos», bajado SIN Amazon.es), del que sale el ` +
          'envío de los pedidos de fuera de España que se resta antes de los 3.500 €. Se cuelga en Tax Reports, en la misma casilla del mes, ' +
          'debajo del tax report.'
      )
    } else if (ficheroEnvio.purgado) {
      faltaEnvio = true
      faltan.push(`El Sellerboard de ${mesEnLetra(informe.anio, informe.mes)} ya se retiró. Hay que volver a subirlo a Tax Reports.`)
    }
  }

  /**
   * EL COBRO EXTRA DE ESTE MES (Portico en febrero de 2027: el 35 % de seis meses). Su fichero va en el segundo hueco de la casilla del
   * informe y sin él no se calcula: si no, saldría solo el 15 % del mes y el 35 % se olvidaría con el botón en verde. Es el recordatorio.
   */
  const extra = tramoExtraDe(cliente.name, anio, mes)
  if (extra && estaEnTaxReports && (!ficheroEnvio || ficheroEnvio.purgado)) {
    faltaEnvio = true
    faltan.push(
      `${mesEnLetra(anio, mes)} es el mes 6: además del 15 % del mes se cobra el ${Math.round(extra.tasa * 100)} % del beneficio de ` +
        `${extra.periodo}. Falta ese Sellerboard (el «Tablero de productos» de los seis meses): se cuelga en Tax Reports, en la casilla de ` +
        `${mesEnLetra(informe.anio, informe.mes)}, en el hueco «${extra.hueco}».`
    )
  }

  const puedeCalcular = Boolean(ficheroActual && !ficheroActual.purgado) && !faltaEnvio

  return {
    cliente: {
      id: cliente.id,
      nombre: cliente.name,
      perfil,
      marcaPropia: cliente.marca_propia ?? null,
      moneda: monedaDe(cliente),
    },
    tramoExtra: extra ? { tasa: extra.tasa, periodo: extra.periodo, hueco: extra.hueco } : null,
    enlace: {
      treasuryClientId,
      nombre: nombreEnlazado,
      candidatos,
    },
    anio,
    mes,
    period,
    informe,
    ficheroActual,
    ficheroAnterior,
    ficheroEnvio,
    faltan,
    aMano,
    puedeCalcular,
    tesoreria,
    faltaMigracion: faltaLa200Aqui ? '200' : hayColumna ? false : '201',
  }
}

/**
 * LOS CANDIDATOS DE TESORERÍA, CON LO JUSTO PARA RECONOCERLOS.
 *
 * Y «lo justo» son sus últimos meses con importes. No es adorno: de los once
 * clientes de comisiones, SEIS no se parecen en nada a su fila de Tesorería
 * —Lenobotics es «Ocio Global Import S.L», ShoesF es «Zapaterias Basoco S.L»—,
 * así que un desplegable con veinte nombres de sociedad no se puede resolver
 * leyéndolo. Con 175,14 € en septiembre al lado, sí.
 *
 * `ocupadoPor` marca los que ya tiene enlazados otro cliente de comisiones. No
 * se esconden: se enseñan diciendo de quién son, porque el caso de Ham Master
 * —dos cuentas de Amazon, una sola sociedad— hay que poder VERLO desde aquí en
 * vez de descubrir que el desplegable no ofrece la única fila correcta.
 */
async function candidatosDeTesoreria(
  clienteId: string,
  nombreCliente: string,
  enlazadoA: string | null
): Promise<{ candidatos: CandidatoTesoreria[]; nombreEnlazado: string | null }> {
  const service = createServiceClient()

  const { data: filas, error } = await service
    .from('treasury_clients')
    .select('id, name, is_active')
    .order('name', { ascending: true })

  if (error) throw error

  const clientes = (filas ?? []) as { id: string; name: string; is_active: boolean }[]

  // Quién tiene ya enlazado qué. Se lee de `clients`, que es donde vive el
  // enlace; si la columna no existe todavía, no hay nada ocupado.
  const ocupados = new Map<string, string>()
  const { data: enlazados, error: errorEnlazados } = await service
    .from('clients')
    .select('id, name, treasury_client_id')
    .not('treasury_client_id', 'is', null)

  // Antes de la 201 la columna no existe y esto contesta 42703: eso SÍ se pasa
  // por alto, porque el resto del estado se puede pintar igual y la pantalla ya
  // avisa de que falta pegar el .sql. Cualquier otro error se levanta: si se
  // tragara, el desplegable ofrecería como libres filas de Tesorería que ya
  // tiene otro cliente, y quien las eligiera se comería un 409 sin entender por
  // qué la pantalla se las había ofrecido.
  if (errorEnlazados && !faltaLa201(errorEnlazados)) throw errorEnlazados

  for (const fila of (enlazados ?? []) as {
    id: string
    name: string
    treasury_client_id: string
  }[]) {
    if (fila.id !== clienteId) ocupados.set(fila.treasury_client_id, fila.name)
  }

  // Los últimos meses de TODOS los candidatos, en una sola consulta. Con veinte
  // clientes y tres meses cada uno, pedirlos de uno en uno serían veinte viajes
  // para pintar un desplegable.
  const importes = new Map<
    string,
    { period: string; fee: number | null; commission: number | null }[]
  >()

  const { data: meses, error: errorMeses } = await service
    .from('treasury_client_months')
    .select('client_id, period, fee, commission')
    .order('period', { ascending: false })
    .limit(400)

  if (errorMeses) throw errorMeses

  for (const fila of (meses ?? []) as FilaMesTesoreria[]) {
    if (fila.fee == null && fila.commission == null) continue
    const lista = importes.get(fila.client_id) ?? []
    if (lista.length >= MESES_DE_CONTEXTO) continue
    lista.push({ period: fila.period, fee: fila.fee, commission: fila.commission })
    importes.set(fila.client_id, lista)
  }

  const normalizadoCliente = normalizarNombre(nombreCliente)

  const candidatos: CandidatoTesoreria[] = clientes.map((c) => ({
    id: c.id,
    nombre: c.name,
    activo: c.is_active,
    seParece: normalizarNombre(c.name) === normalizadoCliente,
    ocupadoPor: ocupados.get(c.id) ?? null,
    ultimosMeses: importes.get(c.id) ?? [],
  }))

  const nombreEnlazado = enlazadoA
    ? (clientes.find((c) => c.id === enlazadoA)?.name ?? null)
    : null

  return { candidatos, nombreEnlazado }
}

/** Lo que Tesorería tiene apuntado para ese cliente y ese mes, y si ya se facturó */
async function leerMesDeTesoreria(
  treasuryClientId: string,
  period: string
): Promise<MesDeTesoreria> {
  const service = createServiceClient()

  const [mesRes, facturaRes] = await Promise.all([
    service
      .from('treasury_client_months')
      .select('fee, commission')
      .eq('client_id', treasuryClientId)
      .eq('period', period)
      .maybeSingle(),
    /**
     * LA FACTURA MANDA SOBRE EL IMPORTE.
     *
     * `invoices` guarda sus propios subtotal/vat/total (migración 069) y el PDF
     * los lee de ahí, así que cambiar la comisión después de emitir NO cambia la
     * factura: deja el ERP diciendo un número y el papel que tiene el cliente
     * diciendo otro. Por eso se mira aquí y el guardado se niega.
     *
     * Las anuladas no cuentan, igual que en el índice único de la 176.
     */
    service
      .from('invoices')
      .select('invoice_number, status')
      .eq('treasury_client_id', treasuryClientId)
      .eq('period', period)
      .neq('status', 'cancelled')
      .maybeSingle(),
  ])

  /**
   * SI ALGUNA DE LAS DOS CONSULTAS FALLA, SE REVIENTA. NO SE SIGUE.
   *
   * Es la línea más importante de esta función y hay que decir por qué. Lo que
   * sale de aquí son los DOS frenos del guardado: `facturado` impide escribir en
   * un mes que ya tiene factura, y `commission` es contra lo que se compara para
   * preguntar antes de pisar un importe.
   *
   * Si se ignorara el error —que es lo que pasaba antes: se leía `.data` sin
   * mirar `.error`—, cualquier fallo de la consulta devolvería `facturado:false`
   * y `commission:null`, o sea LOS DOS FRENOS SUELTOS A LA VEZ, y el guardado
   * pisaría sin preguntar el importe de un mes ya facturado. Y no daría ningún
   * error: daría una factura y un ERP diciendo cifras distintas.
   *
   * Un freno que falla tiene que fallar cerrado. Si esto revienta, la pantalla
   * enseña el error y no se guarda nada, que es exactamente lo que queremos.
   */
  if (mesRes.error) throw mesRes.error
  if (facturaRes.error) throw facturaRes.error

  const factura = facturaRes.data as { invoice_number: string; status: string | null } | null

  return {
    period,
    fee: mesRes.data?.fee != null ? Number(mesRes.data.fee) : null,
    commission: mesRes.data?.commission != null ? Number(mesRes.data.commission) : null,
    facturado: factura != null,
    numeroFactura: factura?.invoice_number ?? null,
    estadoFactura: factura?.status ?? null,
  }
}

/* ------------------------------------------------------------------ */
/* 2) EL PLAN DE LA LLAMADA AL CÁLCULO                                 */
/* ------------------------------------------------------------------ */

export interface OpcionesDeCalculo {
  /** ShoesF: la tasa forzada, EN PORCENTAJE ('3' = 3 %). Ver route.ts:176 */
  tasaManual?: string | null
  /** SAUSI: '0.15' o '0.35' */
  tramoBeneficio?: string | null
}

export type ResultadoPlan =
  | { ok: true; plan: PlanDeCalculo; estado: EstadoDelMes }
  | { ok: false; estado: number; mensaje: string }

/**
 * PREPARA LA LLAMADA AL CÁLCULO DE SIEMPRE: comprueba que esté todo, firma los
 * enlaces de los ficheros que hacen falta y dice en qué campo del FormData va
 * cada uno.
 *
 * `extras` lleva los campos de texto tal y como los espera el cálculo, sin
 * convertir nada: `manualCommissionRate` va en PORCENTAJE porque route.ts lo
 * divide entre 100 en su línea 176, y `benefitRate` va en tanto por uno
 * ('0.15'). Convertirlos aquí sería cambiarle la comisión a ShoesF por lo bajo.
 */
export async function planDeCalculo(
  clienteId: string,
  anio: number,
  mes: number,
  opciones: OpcionesDeCalculo = {}
): Promise<ResultadoPlan> {
  const estado = await leerEstadoDelMes(clienteId, anio, mes)
  if ('noExiste' in estado) {
    return { ok: false, estado: 404, mensaje: 'Ese cliente no existe' }
  }

  if (!estado.puedeCalcular) {
    return {
      ok: false,
      estado: 409,
      mensaje:
        estado.faltan[0] ??
        `No hay informe de ${mesEnLetra(mesDelInforme(anio, mes).anio, mesDelInforme(anio, mes).mes)} en Tax Reports para este cliente.`,
    }
  }

  const { perfil } = estado.cliente
  const descargas: DescargaPlanificada[] = []

  const campoActual: CampoDeFichero = perfil.dosFicheros ? 'fileCurrentYear' : 'file'
  descargas.push(await firmar(estado.ficheroActual!, campoActual))

  if (perfil.dosFicheros && estado.ficheroAnterior && !estado.ficheroAnterior.purgado) {
    descargas.push(await firmar(estado.ficheroAnterior, 'filePreviousYear'))
  }

  // Shoplamp: el Sellerboard del mismo mes, para restar el envío. `puedeCalcular` ya exige que esté
  if (perfil.restaEnvio && estado.ficheroEnvio) {
    descargas.push(await firmar(estado.ficheroEnvio, 'fileShipping'))
  }

  const extras: Record<string, string> = {}

  // Portico en febrero de 2027: el Sellerboard de los seis meses y su tasa. `puedeCalcular` ya exige que esté
  if (estado.tramoExtra && estado.ficheroEnvio) {
    descargas.push(await firmar(estado.ficheroEnvio, 'fileExtra'))
    extras.extraRate = String(estado.tramoExtra.tasa)
    extras.extraPeriodo = estado.tramoExtra.periodo
  }

  if (perfil.admiteTasaManual && opciones.tasaManual) {
    extras.manualCommissionRate = String(opciones.tasaManual)
  }

  if (perfil.pideTramoBeneficio) {
    // El cálculo lo lee siempre para SAUSI; sin él aplicaría su valor por
    // omisión sin que nadie haya elegido, y la diferencia entre 15 % y 35 % del
    // beneficio no es un matiz.
    const tramo = opciones.tramoBeneficio === '0.35' ? '0.35' : '0.15'
    extras.benefitRate = tramo
  }

  return {
    ok: true,
    estado,
    plan: {
      clientId: clienteId,
      descargas,
      aMano: estado.aMano,
      extras,
      porMarca: perfil.porMarca,
    },
  }
}

/**
 * Firma el enlace de un fichero concreto. Sesenta segundos, uno por fichero, y
 * no se guarda en ningún sitio: es la misma función que usa el botón
 * «Descargar» de Tax Reports (lib/tax-reports/datos.ts).
 */
async function firmar(fichero: FicheroDelMes, campo: CampoDeFichero): Promise<DescargaPlanificada> {
  const enlace = await enlaceDeDescarga(fichero.id)

  if (enlace === null) {
    throw new Error('Ese informe ya no está en Tax Reports. Recarga la pantalla.')
  }
  if (enlace === 'purgado') {
    throw new Error(
      'Ese informe ya se retiró: los ficheros se guardan seis meses porque llevan datos de los ' +
        'compradores. Hay que volver a subirlo a Tax Reports.'
    )
  }

  return { campo, ficheroId: fichero.id, nombre: enlace.nombre, url: enlace.url }
}

/* ------------------------------------------------------------------ */
/* 3) GUARDAR EL IMPORTE VALIDADO                                      */
/* ------------------------------------------------------------------ */

export type ResultadoGuardado =
  | { ok: true; guardado: GuardadoHecho }
  | { ok: false; estado: number; mensaje: string; conflicto?: ConflictoDeGuardado }

/**
 * ESCRIBE `commission` Y SOLO `commission`.
 *
 * TRES COSAS QUE ESTA FUNCIÓN NO HACE, Y CADA UNA ES UNA DECISIÓN:
 *
 *   1. NO TOCA `fee`. Nunca, ni para proponerlo. Ese lo pone Raúl a mano y es
 *      lo pactado con cada cliente; el ERP no tiene de dónde sacarlo. Por eso
 *      aquí se hace UPDATE de un solo campo o INSERT con un solo importe, y no
 *      el upsert de fila entera que usa TreasuryBoard —ese manda `fee` en el
 *      cuerpo, y desde aquí eso significaría escribir `null` encima—.
 *
 *   2. NO PISA UN IMPORTE DISTINTO SIN PREGUNTAR. Si ese mes ya tenía otra
 *      comisión, se devuelve `conflicto` y decide la pantalla. Un recálculo con
 *      el fichero equivocado es la forma más fácil de cambiar una cifra que ya
 *      se había revisado.
 *
 *   3. NO ESCRIBE SI EL MES YA ESTÁ FACTURADO. La factura guarda sus propios
 *      importes, así que cambiar esto después no la cambia: solo consigue que el
 *      ERP y el PDF que tiene el cliente digan cosas distintas.
 *      La única puerta es `corregir` (11 nov 2026, la comisión de Shoplamp de
 *      noviembre salió sin restar el envío): una corrección pedida a propósito,
 *      con la factura aún sin cobrar, que después se arregla en Facturación.
 *
 * Y una que sí hace: exigir que el cliente tenga pareja en Tesorería. Sin ella
 * no hay ninguna fila donde escribir, y adivinarla por parecido de nombre
 * acierta 5 de 11.
 */
export async function guardarComision(
  clienteId: string,
  anio: number,
  mes: number,
  importe: number,
  confirmar: boolean,
  /** «Corregir la comisión facturada»: se escribe aunque el mes tenga factura, si aún no está cobrada */
  corregir = false
): Promise<ResultadoGuardado> {
  const service = createServiceClient()
  const period = periodoDe(anio, mes)

  const { data: clienteRaw, error: errorCliente } = await service
    .from('clients')
    .select('*')
    .eq('id', clienteId)
    .maybeSingle()

  if (errorCliente) throw errorCliente
  if (!clienteRaw) return { ok: false, estado: 404, mensaje: 'Ese cliente no existe' }

  const cliente = clienteRaw as FilaCliente

  if (!Object.prototype.hasOwnProperty.call(cliente, 'treasury_client_id')) {
    return { ok: false, estado: 503, mensaje: MENSAJE_FALTA_LA_201 }
  }

  const treasuryClientId = cliente.treasury_client_id ?? null
  if (!treasuryClientId) {
    return {
      ok: false,
      estado: 409,
      mensaje:
        `«${cliente.name}» todavía no está emparejado con ningún cliente de Tesorería, así que no ` +
        'hay dónde escribir la comisión. Elígelo en el desplegable de arriba.',
    }
  }

  // `*`: `currency` no existe hasta la 374
  const { data: destinoRaw, error: errorDestino } = await service
    .from('treasury_clients')
    .select('*')
    .eq('id', treasuryClientId)
    .maybeSingle()

  if (errorDestino) throw errorDestino
  if (!destinoRaw) {
    return {
      ok: false,
      estado: 409,
      mensaje:
        'El cliente de Tesorería con el que estaba emparejado ya no existe. Vuelve a elegirlo.',
    }
  }
  const destino = destinoRaw as { id: string; name: string; currency?: string | null }

  // Tesorería no convierte: una comisión en dólares escrita en una fila que se factura en euros saldría en la factura como euros
  const monedaFactura = destino.currency === 'USD' ? 'USD' : 'EUR'
  if (monedaDe(cliente) !== monedaFactura) {
    return {
      ok: false,
      estado: 409,
      mensaje:
        `La comisión de «${cliente.name}» sale en ${monedaDe(cliente)} y «${destino.name}» se factura en ${monedaFactura}. ` +
        'Así no se guarda: cambia la moneda de uno de los dos.',
    }
  }

  const mesActual = await leerMesDeTesoreria(treasuryClientId, period)
  const simbolo = monedaFactura === 'USD' ? '$' : '€'

  if (mesActual.facturado && corregir && mesActual.estadoFactura === 'paid') {
    return {
      ok: false,
      estado: 409,
      mensaje:
        `${mesEnLetra(anio, mes)} de «${destino.name}» ya está facturado y COBRADO` +
        (mesActual.numeroFactura ? ` (${mesActual.numeroFactura})` : '') +
        '. Cambiar la comisión de una factura cobrada es un abono: se hace en Zoho.',
    }
  }

  if (mesActual.facturado && !corregir) {
    return {
      ok: false,
      estado: 409,
      mensaje:
        `${mesEnLetra(anio, mes)} de «${destino.name}» ya está facturado` +
        (mesActual.numeroFactura ? ` (${mesActual.numeroFactura})` : '') +
        '. La factura guarda sus propios importes, así que cambiar esto ahora no la cambiaría: solo ' +
        'dejaría el ERP diciendo una cifra y el PDF del cliente otra. Si la comisión estaba mal, ' +
        'usa «Corregir la comisión facturada» y después corrige la factura en Facturación.',
    }
  }

  // Céntimo: por debajo de medio céntimo no es un cambio, es el redondeo.
  const hayOtro =
    mesActual.commission != null && Math.abs(mesActual.commission - importe) >= 0.005

  if (hayOtro && !confirmar) {
    return {
      ok: false,
      estado: 409,
      mensaje:
        `${mesEnLetra(anio, mes)} de «${destino.name}» ya tenía ${mesActual.commission} ${simbolo} de ` +
        `comisión apuntados y el cálculo dice ${importe} ${simbolo}.`,
      conflicto: { actual: mesActual.commission as number, nuevo: importe },
    }
  }

  /**
   * SELECT y después UPDATE o INSERT, en vez de un upsert.
   *
   * Un upsert obliga a mandar la fila y arrastra `fee` en el cuerpo. Aquí se
   * escribe UNA columna: si la fila existe, `update({ commission })` deja el
   * resto exactamente como estaba.
   */
  const { data: existente, error: errorLectura } = await service
    .from('treasury_client_months')
    .select('id')
    .eq('client_id', treasuryClientId)
    .eq('period', period)
    .maybeSingle()

  if (errorLectura) throw errorLectura

  if (existente) {
    const { error } = await service
      .from('treasury_client_months')
      .update({ commission: importe })
      .eq('id', (existente as { id: string }).id)

    if (error) throw error
  } else {
    const { error } = await service
      .from('treasury_client_months')
      .insert({ client_id: treasuryClientId, period, commission: importe })

    // 23505 = otro lo ha creado entre el select y el insert. Se reintenta como
    // actualización en vez de contestar un error que no le dice nada a nadie.
    if (error?.code === '23505') {
      const { error: errorReintento } = await service
        .from('treasury_client_months')
        .update({ commission: importe })
        .eq('client_id', treasuryClientId)
        .eq('period', period)
      if (errorReintento) throw errorReintento
    } else if (error) {
      throw error
    }
  }

  return {
    ok: true,
    guardado: {
      ok: true,
      clienteTesoreria: destino.name,
      period,
      commission: importe,
      fee: mesActual.fee,
      creada: !existente,
    },
  }
}

/* ------------------------------------------------------------------ */
/* 4) LA PAREJA                                                        */
/* ------------------------------------------------------------------ */

export type ResultadoEnlace =
  | { ok: true }
  | { ok: false; estado: number; mensaje: string }

/**
 * Lo que se contesta cuando esa fila de Tesorería ya la tiene otro. Está en una
 * función porque hay DOS sitios que lo detectan —la comprobación previa y el
 * 23505 del índice— y tienen que decir exactamente lo mismo: si uno de los dos
 * contestara «no se ha podido guardar» a secas, lo siguiente que hace alguien es
 * enlazarlo escribiendo en la tabla y pisar el mes del otro.
 */
function mensajeYaOcupado(nombreOtro: string | null | undefined): string {
  return (
    `Ese cliente de Tesorería ya está emparejado con «${nombreOtro ?? 'otro cliente'}», y una ` +
    'misma fila de Tesorería no puede recibir dos comisiones: solo hay una celda por mes y la ' +
    'segunda borraría a la primera. Es el caso de Ham Master y su cuenta secundaria, que hoy ' +
    'se apañan metiendo una comisión en la columna del fee. Mientras eso no se decida, esa ' +
    'segunda cuenta se sigue apuntando a mano en Tesorería.'
  )
}

/**
 * GUARDA —O QUITA— LA PAREJA cliente de comisiones <-> cliente de Tesorería.
 *
 * `treasuryClientId` a null la deshace, y eso tiene que poder hacerse: una
 * pareja equivocada descubierta a tiempo se quita; una que no se puede quitar
 * acaba corrigiéndose escribiendo a mano en la tabla.
 *
 * EL 23505 NO ES UN ERROR RARO: es el índice único de la 201 diciendo que esa
 * fila de Tesorería ya la tiene otro cliente de comisiones. Pasa de verdad —Ham
 * Master y HamMaster Cuenta secundaria facturan los dos a GFY Logis tic— y hay
 * que contarlo con los dos nombres, porque si se contesta «no se ha podido
 * guardar» a secas, lo siguiente que hace alguien es enlazarlo por la base y
 * pisar el mes del otro.
 */
export async function enlazarConTesoreria(
  clienteId: string,
  treasuryClientId: string | null
): Promise<ResultadoEnlace> {
  const service = createServiceClient()

  if (treasuryClientId) {
    const { data: destino, error } = await service
      .from('treasury_clients')
      .select('id')
      .eq('id', treasuryClientId)
      .maybeSingle()

    if (error) throw error
    if (!destino) return { ok: false, estado: 404, mensaje: 'Ese cliente de Tesorería no existe' }

    /**
     * SE COMPRUEBA AQUÍ ADEMÁS DE EN EL ÍNDICE, Y NO ES UN CINTURÓN DE SOBRA.
     *
     * Lo natural sería fiarlo todo al índice único de la 201 y limitarse a
     * traducir el 23505, que es lo que hace el `catch` de abajo. El problema es
     * que ESE ÍNDICE PUEDE NO EXISTIR, y no por descuido: la propia migración lo
     * crea dentro de un bloque que captura `unique_violation` y sigue adelante
     * con un aviso, para no reventar entera si alguien ya había duplicado un
     * destino a mano. O sea que hay un estado previsto, y documentado allí, en
     * el que la base NO defiende nada.
     *
     * En ese estado, sin esta comprobación, se podrían enlazar Ham Master y su
     * cuenta secundaria a GFY Logis tic, y a partir de ahí el segundo cálculo
     * que se guardara cada mes BORRARÍA la comisión del primero —una sola celda
     * por mes, UNIQUE (client_id, period)—, sin error y sin rastro, hasta que
     * saliera la factura con un número de menos.
     *
     * Así que se pregunta antes. Con índice, esto contesta lo mismo que él y con
     * mejor mensaje; sin índice, es lo único que hay. Dos peticiones a la vez se
     * le siguen escapando —para eso está el índice—, pero eso requiere dos
     * personas emparejando el mismo segundo, y aquí solo hay una.
     */
    const { data: yaLoTiene, error: errorOcupado } = await service
      .from('clients')
      .select('id, name')
      .eq('treasury_client_id', treasuryClientId)
      .neq('id', clienteId)
      .limit(1)

    if (errorOcupado && !faltaLa201(errorOcupado)) throw errorOcupado

    const ocupante = ((yaLoTiene ?? []) as { id: string; name: string }[])[0]
    if (ocupante) {
      return { ok: false, estado: 409, mensaje: mensajeYaOcupado(ocupante.name) }
    }
  }

  const { data, error } = await service
    .from('clients')
    .update({ treasury_client_id: treasuryClientId })
    .eq('id', clienteId)
    .select('id')
    .maybeSingle()

  if (error) {
    if (faltaLa201(error)) return { ok: false, estado: 503, mensaje: MENSAJE_FALTA_LA_201 }

    if (error.code === '23505' && treasuryClientId) {
      const { data: otro } = await service
        .from('clients')
        .select('name')
        .eq('treasury_client_id', treasuryClientId)
        .maybeSingle()

      const nombreOtro = (otro as { name: string } | null)?.name

      return { ok: false, estado: 409, mensaje: mensajeYaOcupado(nombreOtro) }
    }

    throw error
  }

  if (!data) return { ok: false, estado: 404, mensaje: 'Ese cliente no existe' }

  return { ok: true }
}

/* ------------------------------------------------------------------ */
/* 5) EL RESUMEN DE UN MES, PARA LA BARRA DE CLIENTES                  */
/* ------------------------------------------------------------------ */

/**
 * Una sola pasada por todos los clientes para pintar la barra izquierda del panel: qué situación tiene cada uno y cuánta comisión
 * hay ese mes. NO calcula (el cálculo sigue siendo `/api/commissions/process`): enseña lo ya apuntado, que es lo que Raúl validó.
 *
 * De dónde sale la cifra, por orden: la fila de Tesorería si el cliente está emparejado y tiene comisión ese mes (es lo que se va a
 * facturar); si no, el último informe guardado desde la calculadora (`commission_reports`, cuyo `period` es texto: «Octubre 2026»).
 */
export async function leerResumenDelMes(anio: number, mes: number): Promise<ResumenDelMes> {
  const service = createServiceClient()
  const period = periodoDe(anio, mes)

  const { data: filasClientes, error: errorClientes } = await service.from('clients').select('*').order('name', { ascending: true })
  if (errorClientes) throw errorClientes
  const clientes = ((filasClientes ?? []) as (FilaCliente & { base_commission_rate?: number | null })[]).filter(
    (c) => !CLIENTES_FUERA_DEL_PANEL.includes(c.name)
  )
  // El informe de Tax Reports que alimenta la comisión de este mes es el del mes anterior (ver mesDelInforme)
  const informe = mesDelInforme(anio, mes)

  const hayColumna = clientes.some((c) => Object.prototype.hasOwnProperty.call(c, 'treasury_client_id'))

  /* Tax Reports: quién tiene el fichero del mes del informe (el anterior al de cobro) y ese mismo mes del año pasado */
  const taxDe = new Map<string, string>()
  const ficherosPorTax = new Map<string, { actual?: FilaFichero; anterior?: FilaFichero; envio?: FilaFichero }>()
  let faltaLa200Aqui = false
  try {
    const { data: tax, error: errorTax } = await service.from('tax_report_clientes').select('id, nombre, client_id')
    if (errorTax) throw errorTax
    for (const [clienteId, taxId] of emparejarConTaxReports(clientes, (tax ?? []) as { id: string; nombre: string; client_id: string | null }[])) taxDe.set(clienteId, taxId)

    const { data: ficheros, error: errorFicheros } = await service
      .from('tax_report_ficheros')
      .select('*')
      .in('anio', [informe.anio, informe.anio - 1])
      .eq('mes', informe.mes)
    if (errorFicheros) throw errorFicheros
    for (const f of (ficheros ?? []) as (FilaFichero & { cliente_id: string })[]) {
      const celda = ficherosPorTax.get(f.cliente_id) ?? {}
      if (esSegundo(f)) {
        if (f.anio === informe.anio) celda.envio = f
      } else if (f.anio === informe.anio) celda.actual = f
      else celda.anterior = f
      ficherosPorTax.set(f.cliente_id, celda)
    }
  } catch (error) {
    if (!faltaLa200(error)) throw error
    faltaLa200Aqui = true
  }

  /* Tesorería: lo apuntado ese mes y si ya hay factura */
  const mesTesoreria = new Map<string, { fee: number | null; commission: number | null }>()
  const facturados = new Set<string>()
  if (hayColumna) {
    const [meses, facturas] = await Promise.all([
      service.from('treasury_client_months').select('client_id, fee, commission').eq('period', period),
      service.from('invoices').select('treasury_client_id').eq('period', period).neq('status', 'cancelled'),
    ])
    if (meses.error) throw meses.error
    if (facturas.error) throw facturas.error
    for (const m of (meses.data ?? []) as { client_id: string; fee: number | null; commission: number | null }[]) {
      mesTesoreria.set(m.client_id, {
        fee: m.fee != null ? Number(m.fee) : null,
        commission: m.commission != null ? Number(m.commission) : null,
      })
    }
    for (const f of (facturas.data ?? []) as { treasury_client_id: string }[]) facturados.add(f.treasury_client_id)
  }

  /* El último informe guardado de cada cliente para ese mes (texto: «Octubre 2026») */
  const guardados = new Map<string, number>()
  const { data: informes, error: errorInformes } = await service
    .from('commission_reports')
    .select('client_id, data, created_at')
    .eq('period', mesEnLetra(anio, mes))
    .order('created_at', { ascending: false })
  if (errorInformes) throw errorInformes
  for (const r of (informes ?? []) as { client_id: string; data: unknown }[]) {
    if (guardados.has(r.client_id)) continue
    const importe = importeDeCalculo(r.data)
    if (importe != null) guardados.set(r.client_id, importe)
  }

  const resumen: ResumenDeCliente[] = clientes.map((c) => {
    const perfil = perfilDeCalculo(c)
    const taxId = taxDe.get(c.id)
    const celda = taxId ? ficherosPorTax.get(taxId) : undefined
    const treasuryId = hayColumna ? (c.treasury_client_id ?? null) : null

    let situacion: SituacionDelCliente
    if (!taxId) situacion = 'sin_tax_reports'
    else if (!celda?.actual) situacion = 'sin_informe'
    else if (celda.actual.purgado_at) situacion = 'purgado'
    else if (perfil.dosFicheros && (!celda.anterior || celda.anterior.purgado_at)) situacion = 'falta_anterior'
    // Shoplamp sin su Sellerboard no se puede calcular: cuenta como que le falta el informe. Y lo mismo el fichero de un cobro extra
    else if (perfil.restaEnvio && (!celda.envio || celda.envio.purgado_at)) situacion = 'sin_informe'
    else if (tramoExtraDe(c.name, anio, mes) && (!celda.envio || celda.envio.purgado_at)) situacion = 'sin_informe'
    else situacion = 'listo'

    const tes = treasuryId ? mesTesoreria.get(treasuryId) : undefined
    const guardada = guardados.get(c.id)
    const comision = tes?.commission != null ? tes.commission : (guardada ?? null)
    const origenComision = tes?.commission != null ? 'tesoreria' : guardada != null ? 'informe_guardado' : null

    return {
      id: c.id,
      nombre: c.name,
      tasaBase: c.base_commission_rate != null ? Number(c.base_commission_rate) : null,
      perfil,
      situacion,
      comision,
      origenComision,
      fee: tes?.fee ?? null,
      facturado: treasuryId ? facturados.has(treasuryId) : false,
      enlazado: Boolean(treasuryId),
      moneda: monedaDe(c),
    }
  })

  /* Los clientes agrupados salen como UNO solo: el principal, con la suma de sus cuentas */
  const peso: Record<SituacionDelCliente, number> = { sin_regla: 4, listo: 1, falta_anterior: 2, purgado: 3, sin_informe: 3, sin_tax_reports: 4 }
  let lista = resumen
  for (const grupo of GRUPOS_DE_CLIENTES) {
    const principal = lista.find((c) => c.nombre === grupo.principal.nombre)
    if (!principal) continue
    const otros = grupo.otros.map((o) => ({ def: o, fila: lista.find((c) => c.nombre === o.nombre) })).filter((x) => x.fila)
    if (otros.length === 0) continue

    const miembros: MiembroDeGrupo[] = [
      { id: principal.id, nombre: principal.nombre, etiqueta: grupo.principal.etiqueta, situacion: principal.situacion, comision: principal.comision },
      ...otros.map((x) => ({ id: x.fila!.id, nombre: x.fila!.nombre, etiqueta: x.def.etiqueta, situacion: x.fila!.situacion, comision: x.fila!.comision })),
    ]
    // Lo apuntado en Tesorería es la suma ya validada; si no hay, se suman los informes guardados de cada cuenta
    const sumaGuardada = miembros.filter((m) => m.comision != null).reduce((s, m) => s + (m.comision ?? 0), 0)
    const hayAlguna = miembros.some((m) => m.comision != null)
    const deTesoreria = principal.origenComision === 'tesoreria'
    const fusionado: ResumenDeCliente = {
      ...principal,
      nombre: grupo.nombre,
      situacion: miembros.reduce((peor, m) => (peso[m.situacion] > peso[peor] ? m.situacion : peor), principal.situacion),
      comision: deTesoreria ? principal.comision : hayAlguna ? Math.round(sumaGuardada * 100) / 100 : null,
      origenComision: deTesoreria ? 'tesoreria' : hayAlguna ? 'informe_guardado' : null,
      miembros,
    }
    const quitar = new Set(otros.map((x) => x.fila!.id))
    lista = lista.filter((c) => !quitar.has(c.id)).map((c) => (c.id === principal.id ? fusionado : c))
  }

  /* Los clientes que solo están en Tesorería, detrás de los de comisiones: sin regla de cálculo todavía, pero a la vista con lo que tienen apuntado */
  const tesoreria = await loQueSeVeEnTesoreria(period)
  lista = [...lista, ...(await clientesSoloDeTesoreria(lista, clientes, anio, mes, period, tesoreria.quitados))]

  /*
   * LOS CLIENTES DEL MES SON LOS DE TESORERÍA (Raúl, 3 dic 2026: «que coja los clientes activos en Tesorería de ese mes»). Un cliente de
   * comisiones cuya fila de Tesorería no sale ese mes —de baja y sin nada apuntado, o quitado con la papelera— tampoco sale aquí. Su fila
   * es la enlazada; si no hay enlace, la que se llama igual o la pareja conocida. Sin ninguna fila en Tesorería se queda a la vista: hay
   * que poder enlazarlo.
   */
  const treasuryDe = new Map(clientes.map((c) => [c.id, hayColumna ? (c.treasury_client_id ?? null) : null]))
  const filaDeTesoreria = (c: ResumenDeCliente): string | null => {
    const enlazada = treasuryDe.get(c.id)
    if (enlazada) return enlazada
    const nombres = [c.nombre, ...(c.miembros ?? []).map((m) => m.nombre)].map(normalizarNombre)
    const igual = tesoreria.clientes.find((t) => nombres.includes(normalizarNombre(t.name)))
    if (igual) return igual.id
    const pareja = PAREJAS_CONOCIDAS.find((p) => nombres.includes(normalizarNombre(p.comisiones)))
    return pareja ? (tesoreria.clientes.find((t) => normalizarNombre(t.name).startsWith(pareja.tesoreria))?.id ?? null) : null
  }
  lista = lista.filter((c) => {
    if (c.soloTesoreria) return true
    const t = filaDeTesoreria(c)
    return !t || tesoreria.visibles.has(t)
  })

  return {
    anio,
    mes,
    period,
    clientes: lista,
    // Los euros con los euros: los dólares de Portico van aparte y sin convertir
    totalComision: lista.filter((c) => c.moneda === 'EUR').reduce((s, c) => s + (c.comision ?? 0), 0),
    otrasMonedas: lista
      .filter((c) => c.moneda !== 'EUR' && c.comision != null)
      .reduce<Record<string, number>>((t, c) => ({ ...t, [c.moneda]: Math.round(((t[c.moneda] ?? 0) + (c.comision ?? 0)) * 100) / 100 }), {}),
    faltaMigracion: faltaLa200Aqui ? '200' : hayColumna ? false : '201',
  }
}

/**
 * LOS CLIENTES DE TESORERÍA QUE NO TIENEN CLIENTE DE COMISIONES.
 * Raúl (2 nov 2026): «ponme todos los clientes que tengo en Tesorería ahí en Comisiones, y ahora te digo cómo calcula cada uno». Salen
 * al final de la barra, sin regla de cálculo, con el fee y la comisión que Tesorería tiene apuntados. Se saltan los que ya tienen pareja
 * (enlazados o con el mismo nombre que un cliente que SÍ se ve arriba) para no enseñar a nadie dos veces; los que no se parecen en nada
 * (Lenobotics = «Ocio Global Import S.L») aparecen aquí hasta que se emparejen en el panel. Activos siempre; los de baja solo si tienen
 * algo apuntado ese mes.
 */
async function clientesSoloDeTesoreria(
  visibles: ResumenDeCliente[],
  clientesDeComisiones: (ClienteDeComisiones & { treasury_client_id?: string | null })[],
  anio: number,
  mes: number,
  period: string,
  quitados: Set<string>
): Promise<ResumenDeCliente[]> {
  const service = createServiceClient()

  // Los cuatro meses que acaban en el pedido: el mes y tres de contexto
  const desde = new Date(Date.UTC(anio, mes - 1 - 3, 1)).toISOString().slice(0, 10)

  const [clientesRes, mesesRes, facturasRes] = await Promise.all([
    // `*`: `currency` no existe hasta la 374
    service.from('treasury_clients').select('*').order('name', { ascending: true }),
    service.from('treasury_client_months').select('client_id, period, fee, commission').gte('period', desde).lte('period', period),
    service.from('invoices').select('treasury_client_id').eq('period', period).neq('status', 'cancelled'),
  ])
  if (clientesRes.error) throw clientesRes.error
  if (mesesRes.error) throw mesesRes.error
  if (facturasRes.error) throw facturasRes.error

  // Quién tiene ya pareja: por columna (201) o por llamarse igual que un cliente que se ve arriba
  const enlazados = new Set(
    clientesDeComisiones.map((c) => c.treasury_client_id).filter((id): id is string => typeof id === 'string' && id.length > 0)
  )
  const nombresVisibles = new Set(visibles.map((c) => normalizarNombre(c.nombre)))
  for (const c of visibles) for (const m of c.miembros ?? []) nombresVisibles.add(normalizarNombre(m.nombre))

  const mesesPorCliente = new Map<string, { period: string; fee: number | null; commission: number | null }[]>()
  for (const m of (mesesRes.data ?? []) as { client_id: string; period: string; fee: number | null; commission: number | null }[]) {
    const lista = mesesPorCliente.get(m.client_id) ?? []
    lista.push({ period: m.period, fee: m.fee != null ? Number(m.fee) : null, commission: m.commission != null ? Number(m.commission) : null })
    mesesPorCliente.set(m.client_id, lista)
  }
  const facturados = new Set(((facturasRes.data ?? []) as { treasury_client_id: string }[]).map((f) => f.treasury_client_id))

  const sinPerfil = { dosFicheros: false, porMarca: false, admiteTasaManual: false, pideTramoBeneficio: false, restaEnvio: false }
  const salida: ResumenDeCliente[] = []

  for (const t of (clientesRes.data ?? []) as { id: string; name: string; is_active: boolean; currency?: string | null }[]) {
    if (enlazados.has(t.id)) continue
    // Quitado de este mes en Tesorería (la papelera de su tabla, migración 373)
    if (quitados.has(t.id)) continue
    if (TESORERIA_FUERA_DEL_PANEL.includes(normalizarNombre(t.name))) continue
    if (nombresVisibles.has(normalizarNombre(t.name))) continue
    // Pareja ya conocida de un cliente que se ve arriba, aunque no esté emparejada: no se repite ni se suma dos veces
    const normalizado = normalizarNombre(t.name)
    if (PAREJAS_CONOCIDAS.some((p) => nombresVisibles.has(normalizarNombre(p.comisiones)) && normalizado.startsWith(p.tesoreria))) continue

    const historial = (mesesPorCliente.get(t.id) ?? []).sort((a, b) => b.period.localeCompare(a.period))
    const delMes = historial.find((m) => m.period === period)
    if (!t.is_active && delMes?.fee == null && delMes?.commission == null) continue

    salida.push({
      id: t.id,
      nombre: t.name,
      tasaBase: null,
      perfil: sinPerfil,
      situacion: 'sin_regla',
      comision: delMes?.commission ?? null,
      origenComision: delMes?.commission != null ? 'tesoreria' : null,
      fee: delMes?.fee ?? null,
      facturado: facturados.has(t.id),
      enlazado: true,
      moneda: t.currency === 'USD' ? 'USD' : 'EUR',
      soloTesoreria: { ultimosMeses: historial.filter((m) => m.period !== period), activo: t.is_active },
    })
  }
  return salida
}

/**
 * QUÉ CLIENTES SALEN EN LA TABLA DE TESORERÍA ESE MES, con su misma regla (components/treasury/TreasuryBoard.tsx): activos o con fila del mes,
 * menos los quitados. Los quitados se miran con todo el historial hasta ese mes porque se arrastran (ver quitadosEn). `*` para no romper
 * antes de lanzar la 373: sin la columna no hay quitados.
 */
async function loQueSeVeEnTesoreria(
  period: string
): Promise<{ clientes: { id: string; name: string; is_active: boolean }[]; visibles: Set<string>; quitados: Set<string> }> {
  const service = createServiceClient()
  const [clientesRes, mesesRes] = await Promise.all([
    service.from('treasury_clients').select('id, name, is_active'),
    service.from('treasury_client_months').select('*').lte('period', period),
  ])
  if (clientesRes.error) throw clientesRes.error
  if (mesesRes.error) throw mesesRes.error
  const clientes = (clientesRes.data ?? []) as { id: string; name: string; is_active: boolean }[]
  const meses = (mesesRes.data ?? []) as { client_id: string; period: string; fee: number | null; commission: number | null; quitado?: boolean }[]
  const quitados = quitadosEn(meses, period)
  const conFila = new Set(meses.filter((m) => m.period === period).map((m) => m.client_id))
  const visibles = new Set(clientes.filter((t) => !quitados.has(t.id) && (t.is_active || conFila.has(t.id))).map((t) => t.id))
  return { clientes, visibles, quitados }
}
