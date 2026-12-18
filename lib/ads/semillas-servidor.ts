/**
 * LAS PALABRAS, ASIN Y NEGATIVAS DE UN PRODUCTO: PROPONER Y APLICAR. SOLO SERVIDOR.
 *
 * Proponer solo LEE (términos de la cuenta, Brand Analytics y, si se suben, los CSV de Helium 10, que clasifica la IA). Aplicar ESCRIBE en la cuenta de
 * publicidad del cliente: crea keywords, segmentaciones y negativas en las campañas de la estructura del producto, una a una, dejando cada cambio en el log.
 * Las campañas de la estructura nacen PAUSADAS, así que lo aplicado no gasta hasta que alguien las activa.
 */
import { anotarCambio, estructurasDeCuenta, marketplaceDePais, productosDeCuenta, type CuentaDeAnunciante, type ProductoDeAds } from './cuenta'
import { leerTerminos } from './terminos'
import { asinDeCampana, resumenDeCampana } from './productos-agrupar'
import { campanasDe } from './campanas'
import { contenidoDeCampanas, crearKeyword, crearNegativaDeCampana, crearNegativaDeProducto, crearSegmentacionDeProducto, gruposActivosDe, textoComparable } from './escritura'
import { campanaDeExacta, describeElProducto, juntar, semillasDeCerebro, semillasDeLaCuenta, semillasDelGrabber, yaEstaEnLasCampanas, type BusquedaDelProducto, type ContenidoDelProducto, type Semilla } from './semillas'
import { clasificarCerebro } from './semillas-ia'
import type { FilaCerebro, FilaGrabber } from './helium10'
import { ROLES, type Rol } from './estructura'
import { competenciaDe, consultasGuardadas, cuentasSeoDeClientes, fichasGuardadas, preciosDeListings } from '@/lib/seo/datos'
import { guardarImportacion, ultimoCerebro } from '@/lib/seo/helium-servidor'
import { diagnosticarTodas, esRelevante } from '@/lib/seo/embudo'
import { asinsPropios } from './variantes'

export interface Propuesta {
  semillas: Semilla[]
  /** Qué se ha podido mirar y qué no, para decirlo en pantalla */
  fuentes: Array<{ fuente: string; estado: 'ok' | 'sin-datos' | 'error'; detalle: string }>
}

export async function proponerSemillas(
  cuenta: CuentaDeAnunciante & { clienteAmazonId: string | null },
  producto: ProductoDeAds,
  opciones: { pujaBase: number; cerebro?: readonly FilaCerebro[]; grabber?: readonly FilaGrabber[]; marca?: string | null; userId?: string | null; ficheroCerebro?: string | null }
): Promise<Propuesta> {
  const fuentes: Propuesta['fuentes'] = []
  const asin = producto.asin.toUpperCase()
  // Los productos de la cuenta Y sus variantes: nunca se atacan ni se usan de semilla
  const propios = asinsPropios(await productosDeCuenta(cuenta.id).catch(() => []))
  propios.add(asin)

  // Términos de la cuenta: los de las campañas de este producto, y la conversión de toda la cuenta
  let terminos: Awaited<ReturnType<typeof leerTerminos>> = []
  let cvr: number | null = null
  try {
    const todos = await leerTerminos(cuenta.id)
    const clics = todos.reduce((a, t) => a + t.clics, 0)
    cvr = clics > 200 ? todos.reduce((a, t) => a + t.compras, 0) / clics : null
    terminos = todos.filter((t) => asinDeCampana(t.campaignName) === asin)
    fuentes.push({ fuente: 'Términos de búsqueda', estado: terminos.length ? 'ok' : 'sin-datos', detalle: terminos.length ? `${terminos.length} términos de las campañas de este producto (30 días)` : 'Este producto aún no tiene campañas con datos.' })
  } catch (e) {
    fuentes.push({ fuente: 'Términos de búsqueda', estado: 'error', detalle: e instanceof Error ? e.message : 'No se han podido leer.' })
  }

  // Brand Analytics del producto (SEO de fichas) y su competencia
  let busquedas: BusquedaDelProducto[] = []
  let competencia: Array<{ asin: string; consulta: string; cuotaClics: number | null }> = []
  let titulo = producto.titulo ?? producto.resumen
  let detalles: string | null = null
  try {
    const mkt = marketplaceDePais(cuenta.pais)
    const seo = cuenta.clienteAmazonId && mkt ? ((await cuentasSeoDeClientes([cuenta.clienteAmazonId])).get(cuenta.clienteAmazonId) ?? []).find((c) => c.marketplaceId === mkt) : undefined
    if (!seo) fuentes.push({ fuente: 'Brand Analytics', estado: 'sin-datos', detalle: 'Sin cuenta de vendedor conectada en este país.' })
    else {
      const [filas, precios, fichas] = await Promise.all([
        consultasGuardadas(seo.connectionId, seo.marketplaceId, 'MONTH'),
        preciosDeListings(seo.connectionId, seo.marketplaceId, [asin]).catch(() => ({}) as Record<string, number | null>),
        fichasGuardadas(seo.connectionId, seo.marketplaceId).catch(() => []),
      ])
      const ficha = fichas.find((f) => f.asin.toUpperCase() === asin)
      if (ficha) {
        titulo = ficha.titulo ?? titulo
        detalles = [ficha.bullets?.join(' · '), ficha.descripcion].filter(Boolean).join(' · ') || null
      }
      const propias = filas.filter((f) => f.asin.toUpperCase() === asin)
      if (propias.length === 0) fuentes.push({ fuente: 'Brand Analytics', estado: 'sin-datos', detalle: 'Este producto no se sigue en SEO de fichas (o la cuenta no tiene Brand Analytics): añádelo allí para tener sus búsquedas.' })
      else {
        const { busquedas: diag } = diagnosticarTodas(propias, (precios as Record<string, number | null>)[asin] ?? null)
        busquedas = diag.map((b) => ({ consulta: b.fila.consulta, volumen: b.fila.volumen, cuotaCompras: b.fila.cuotaCompras, comprasAsin: b.fila.comprasAsin, relevante: esRelevante(b.veredicto) }))
        const top = busquedas.filter((b) => b.relevante).sort((a, b) => (b.volumen ?? 0) - (a.volumen ?? 0)).slice(0, 15).map((b) => b.consulta)
        const comp = top.length ? await competenciaDe(seo.connectionId, seo.marketplaceId, top).catch(() => null) : null
        competencia = (comp?.filas ?? []).map((f) => ({ asin: f.asin, consulta: f.consulta, cuotaClics: f.cuotaClics }))
        fuentes.push({ fuente: 'Brand Analytics', estado: 'ok', detalle: `${busquedas.filter((b) => b.relevante).length} búsquedas del producto${competencia.length ? ` y ${new Set(competencia.map((c) => c.asin)).size} productos de la competencia` : ''}` })
      }
    }
  } catch (e) {
    fuentes.push({ fuente: 'Brand Analytics', estado: 'error', detalle: e instanceof Error ? e.message : 'No se ha podido leer.' })
  }

  // Lo que describe el producto: su título, su resumen y el RESUMEN de los nombres de sus campañas (muchos productos no tienen título guardado)
  const deCampanas = [...new Set(terminos.map((t) => resumenDeCampana(t.campaignName)).filter(Boolean))]
  const descripcion = [titulo, producto.titulo, producto.resumen, ...deCampanas].filter(Boolean).join(' ')
  const listas: Semilla[][] = [semillasDeLaCuenta({ asin, propios, terminos, busquedas, competencia, pujaBase: opciones.pujaBase, cvr, descripcion })]

  // UN SOLO CEREBRO POR PRODUCTO, para SEO y PPC: si se sube aquí, se guarda en SEO (pestaña Helium 10); si no se sube, se usa el que ya está guardado
  let cerebro = opciones.cerebro
  let cerebroGuardado: string | null = null
  try {
    const mkt = marketplaceDePais(cuenta.pais)
    const seo = cuenta.clienteAmazonId && mkt ? ((await cuentasSeoDeClientes([cuenta.clienteAmazonId])).get(cuenta.clienteAmazonId) ?? []).find((c) => c.marketplaceId === mkt) : undefined
    if (seo && cerebro?.length && opciones.userId) {
      await guardarImportacion(seo, { asin, tipo: 'cerebro', fichero: opciones.ficheroCerebro ?? 'Subido desde Marketing Test', filas: cerebro.map((f) => ({ keyword: f.keyword, volumen: f.volumen, cerebroIq: f.cerebroIq ?? null, tendencia: f.tendencia ?? null, competidores: f.competidores, densidad: f.densidad, pujaSugerida: f.pujaSugerida, rangoOrganico: f.rankingOrganico, rangoPatrocinado: f.rangoPatrocinado ?? null, rangosRivales: f.rangosRivales ?? {} })), asinsRivales: [], userId: opciones.userId })
    } else if (seo && !cerebro?.length) {
      const g = await ultimoCerebro(seo, asin)
      if (g && g.filas.length) {
        cerebro = g.filas
        cerebroGuardado = new Date(g.subidoAt).toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' })
      }
    }
  } catch (e) {
    console.error('Semillas: el Cerebro guardado en SEO:', e instanceof Error ? e.message : e)
  }

  if (cerebro?.length) {
    const r = await clasificarCerebro({ titulo, detalles }, cerebro)
    if (r.ok) {
      listas.push(semillasDeCerebro({ ...r.resultado, negativas: r.resultado.negativas.filter((n) => !describeElProducto(n.texto, descripcion)) }, opciones.pujaBase))
      fuentes.push({ fuente: 'Cerebro (Helium 10)', estado: 'ok', detalle: `${cerebroGuardado ? `El Cerebro guardado en SEO (subido el ${cerebroGuardado}): ` : ''}${cerebro.length} keywords leídas: ${r.resultado.frase.length} a frase, ${r.resultado.exacta.length} a exacta y ${r.resultado.negativas.length} negativas (las ha clasificado la IA leyendo la ficha: revísalas)` })
    } else fuentes.push({ fuente: 'Cerebro (Helium 10)', estado: 'error', detalle: r.error })
  }
  if (opciones.grabber?.length) {
    const s = semillasDelGrabber(opciones.grabber, { asin, marca: opciones.marca ?? null, precio: producto.precio, propios }, opciones.pujaBase)
    listas.push(s)
    fuentes.push({ fuente: 'ASIN Grabber (Helium 10)', estado: 'ok', detalle: `${opciones.grabber.length} productos leídos: ${s.length} para atacar (más caros o peor valorados, sin los de miles de reseñas)` })
  }

  // CAMPAÑAS QUE YA EXISTEN (18 dic 2026): lo que ya tienen no se vuelve a proponer, y se dice cuántas palabras lleva cada una (las manuales vacías son el aviso)
  let semillas = juntar(...listas)
  try {
    const grupos = await gruposDelProducto(cuenta, producto)
    if (Object.keys(grupos).length > 0) {
      const { contenido, cuantas } = await contenidoDelProducto(cuenta, grupos)
      const antes = semillas.length
      semillas = semillas.filter((x) => !yaEstaEnLasCampanas(x, contenido, textoComparable))
      const quitadas = antes - semillas.length
      const partes = (['MANUAL AMPLIA', 'MANUAL EXACTA / ESTABILIDAD', 'MANUAL EXACTA / DOMINIO', 'ATAQUE ASIN'] as Rol[]).filter((r) => grupos[r]).map((r) => `${NOMBRE_CORTO[r]} ${cuantas[r] ?? 0}`)
      const vacias = (['MANUAL AMPLIA', 'MANUAL EXACTA / ESTABILIDAD', 'MANUAL EXACTA / DOMINIO', 'ATAQUE ASIN'] as Rol[]).filter((r) => grupos[r] && !(cuantas[r] ?? 0))
      fuentes.push({
        fuente: 'Campañas del producto',
        estado: vacias.length ? 'sin-datos' : 'ok',
        detalle: `Ya tienen: ${partes.join(' · ')} (y ${contenido.negativasAuto.size} negativas en la automática).${vacias.length ? ` Vacías: ${vacias.map((r) => NOMBRE_CORTO[r]).join(', ')}.` : ''}${quitadas ? ` ${quitadas} propuestas ya estaban y no se repiten.` : ''}`,
      })
    }
  } catch (e) {
    fuentes.push({ fuente: 'Campañas del producto', estado: 'error', detalle: `No se ha podido leer lo que ya tienen (${e instanceof Error ? e.message : 'error'}): al aplicar se vuelve a mirar.` })
  }

  return { semillas, fuentes }
}

const NOMBRE_CORTO: Record<Rol, string> = {
  'AUTO RADAR': 'automática',
  'MANUAL AMPLIA': 'amplia',
  'MANUAL EXACTA / DOMINIO': 'exacta · dominio',
  'MANUAL EXACTA / ESTABILIDAD': 'exacta · estabilidad',
  'ATAQUE ASIN': 'ataque a ASIN',
}

/* ------------------------------------------------------------------ */
/* Aplicar                                                             */
/* ------------------------------------------------------------------ */

interface Grupo {
  campaignId: string
  adGroupId: string
  nombre: string
}

/** Las campañas de la estructura del producto (las creadas desde el ERP o, si no, las que siguen la nomenclatura «ASIN | SKU | RESUMEN | ROL») */
async function gruposDelProducto(cuenta: CuentaDeAnunciante & { id: string }, producto: ProductoDeAds): Promise<Partial<Record<Rol, Grupo>>> {
  const salida: Partial<Record<Rol, Grupo>> = {}
  for (const e of (await estructurasDeCuenta(cuenta.id)).filter((x) => x.productoId === producto.id)) {
    if (e.adGroupId) salida[e.rol] = { campaignId: e.campaignId, adGroupId: e.adGroupId, nombre: e.nombre }
  }
  const roles: readonly Rol[] = ROLES
  if (roles.every((r) => salida[r])) return salida
  const { campanas } = await campanasDe(cuenta.conexionId, cuenta.profileId)
  for (const rol of roles) {
    if (salida[rol]) continue
    const c = campanas.find((x) => x.estado !== 'ARCHIVED' && x.nombre.toUpperCase().includes(producto.asin.toUpperCase()) && x.nombre.toUpperCase().trim().endsWith(rol))
    if (!c) continue
    const g = (await gruposActivosDe(cuenta.conexionId, cuenta.profileId, c.campaignId))[0]
    if (g) salida[rol] = { campaignId: c.campaignId, adGroupId: g.adGroupId, nombre: c.nombre }
  }
  return salida
}

/** Lo que ya tienen las campañas de la estructura del producto (lib/ads/escritura.ts · contenidoDeCampanas), por papel, y cuántas segmentaciones lleva cada una */
async function contenidoDelProducto(cuenta: CuentaDeAnunciante, grupos: Partial<Record<Rol, Grupo>>): Promise<{ contenido: ContenidoDelProducto; cuantas: Partial<Record<Rol, number>> }> {
  const rolDe = new Map<string, Rol>()
  for (const r of ROLES) if (grupos[r]) rolDe.set(grupos[r]!.campaignId, r)
  const c = await contenidoDeCampanas(cuenta.conexionId, cuenta.profileId, [...rolDe.keys()])
  const de = (rs: readonly Rol[]) => (x: { campaignId: string }) => rs.includes(rolDe.get(x.campaignId) as Rol)
  const cuantas: Partial<Record<Rol, number>> = {}
  for (const x of [...c.keywords, ...c.asins]) {
    const r = rolDe.get(x.campaignId)
    if (r) cuantas[r] = (cuantas[r] ?? 0) + 1
  }
  const exactas: Rol[] = ['MANUAL EXACTA / DOMINIO', 'MANUAL EXACTA / ESTABILIDAD']
  return {
    cuantas,
    contenido: {
      amplia: new Set(c.keywords.filter(de(['MANUAL AMPLIA'])).map((k) => k.texto)),
      exacta: new Set(c.keywords.filter(de(exactas)).filter((k) => k.coincidencia === 'EXACT').map((k) => k.texto)),
      ataque: new Set(c.asins.filter(de(['ATAQUE ASIN'])).map((a) => a.asin)),
      negativasAuto: new Set(c.negativas.filter(de(['AUTO RADAR'])).map((n) => n.texto)),
      negativasAmplia: new Set(c.negativas.filter(de(['MANUAL AMPLIA'])).map((n) => n.texto)),
      asinExcluidosAuto: new Set(c.asinExcluidos.filter(de(['AUTO RADAR'])).map((a) => a.asin)),
    },
  }
}

export interface ResultadoDeAplicar {
  hechas: number
  fallos: Array<{ texto: string; destino: string; error: string }>
  faltan: string[]
  /** Propuestas que ya estaban en las campañas y no se han vuelto a crear */
  yaEstaban: number
  /** Cambios que no han cabido en esta pasada (tope de escrituras): volver a aplicar los hace, sin repetir lo ya hecho */
  pendientes: number
}

export const MAX_ESCRITURAS = 250

export async function aplicarSemillas(cuenta: CuentaDeAnunciante & { id: string }, producto: ProductoDeAds, semillas: readonly Semilla[], userId: string): Promise<ResultadoDeAplicar> {
  const grupos = await gruposDelProducto(cuenta, producto)
  // Sin ESTABILIDAD o sin DOMINIO no falta nada mientras exista la otra: las exactas van a la que haya (campanaDeExacta)
  const faltan: string[] = (['AUTO RADAR', 'MANUAL AMPLIA', 'ATAQUE ASIN'] as Rol[]).filter((x) => !grupos[x])
  if (!grupos['MANUAL EXACTA / DOMINIO'] && !grupos['MANUAL EXACTA / ESTABILIDAD']) faltan.push('MANUAL EXACTA')
  // Lo que ya tienen: si no se puede leer, no se aplica nada (crearía duplicados en campañas que ya funcionan)
  const { contenido } = await contenidoDelProducto(cuenta, grupos)
  const r: ResultadoDeAplicar = { hechas: 0, fallos: [], faltan, yaEstaban: 0, pendientes: 0 }
  const comun = { perfilId: cuenta.id, productoId: producto.id, origen: 'manual' as const, userId, motivo: '' }
  // Lo que se va poniendo en esta pasada, para no repetirlo (una negativa en AUTO que piden dos palabras)
  const negAuto = new Set(contenido.negativasAuto)
  const negAmplia = new Set(contenido.negativasAmplia)
  const negativas: Partial<Record<Rol, Set<string>>> = { 'AUTO RADAR': negAuto, 'MANUAL AMPLIA': negAmplia }
  let escrituras = 0
  const paso = async (g: Grupo | undefined, s: Semilla, f: (g: Grupo) => Promise<unknown>, log: Omit<Parameters<typeof anotarCambio>[0], 'perfilId' | 'origen'>) => {
    if (!g) return
    if (escrituras >= MAX_ESCRITURAS) {
      r.pendientes++
      return
    }
    escrituras++
    try {
      await f(g)
      r.hechas++
      await anotarCambio({ ...comun, campaignId: g.campaignId, nombreCampana: g.nombre, ...log, motivo: s.motivo })
    } catch (e) {
      const error = e instanceof Error ? e.message : String(e)
      r.fallos.push({ texto: s.texto, destino: s.destino, error })
      await anotarCambio({ ...comun, campaignId: g.campaignId, nombreCampana: g.nombre, ...log, ok: false, error, motivo: s.motivo })
    }
  }

  /** Negativa exacta en una campaña, si no la tiene ya */
  const negativizar = async (rol: Rol, s: Semilla) => {
    const t = textoComparable(s.texto)
    const ya = negativas[rol]
    if (!t || ya?.has(t)) return
    ya?.add(t)
    await paso(grupos[rol], s, (g) => crearNegativaDeCampana(cuenta.conexionId, cuenta.profileId, g.campaignId, s.texto), { entidad: 'negativa', accion: 'negativizar', campo: 'palabra clave negativa exacta', valorNuevo: s.texto })
  }

  for (const s of semillas) {
    if (yaEstaEnLasCampanas(s, contenido, textoComparable)) {
      r.yaEstaban++
      continue
    }
    const puja = s.puja ?? 0.5
    if (s.destino === 'frase') {
      await paso(grupos['MANUAL AMPLIA'], s, (g) => crearKeyword(cuenta.conexionId, cuenta.profileId, { campaignId: g.campaignId, adGroupId: g.adGroupId, texto: s.texto, coincidencia: 'PHRASE', puja }), { entidad: 'keyword', accion: 'crear', campo: 'keyword de frase', valorNuevo: `${s.texto} · ${puja.toFixed(2).replace('.', ',')}` })
      // Que la AUTO no compita con la AMPLIA por la misma búsqueda (Raúl, 18 dic 2026: «obviamente negativizarlas de auto»)
      if (grupos['MANUAL AMPLIA']) await negativizar('AUTO RADAR', { ...s, motivo: `Para que la automática no compita con la amplia: ${s.motivo}` })
    } else if (s.destino === 'exacta') {
      const rol = campanaDeExacta(s, (x) => Boolean(grupos[x]))
      if (!rol) continue
      await paso(grupos[rol], s, (g) => crearKeyword(cuenta.conexionId, cuenta.profileId, { campaignId: g.campaignId, adGroupId: g.adGroupId, texto: s.texto, coincidencia: 'EXACT', puja }), { entidad: 'keyword', accion: 'crear', campo: 'keyword exacta', valorNuevo: `${s.texto} · ${puja.toFixed(2).replace('.', ',')}` })
      // Que la AUTO y la AMPLIA no compitan con la exacta por la misma búsqueda
      for (const x of ['AUTO RADAR', 'MANUAL AMPLIA'] as Rol[]) await negativizar(x, { ...s, motivo: `Para que no compita con la exacta: ${s.motivo}` })
    } else if (s.destino === 'asin') {
      await paso(grupos['ATAQUE ASIN'], s, (g) => crearSegmentacionDeProducto(cuenta.conexionId, cuenta.profileId, { campaignId: g.campaignId, adGroupId: g.adGroupId, asin: s.texto, puja }), { entidad: 'target', accion: 'crear', campo: 'segmentación por producto (ASIN)', valorNuevo: `${s.texto.toUpperCase()} · ${puja.toFixed(2).replace('.', ',')}` })
    } else if (s.destino === 'negativa') {
      for (const x of ['AUTO RADAR', 'MANUAL AMPLIA'] as Rol[]) await negativizar(x, s)
    } else if (s.destino === 'negativa-asin') {
      await paso(grupos['AUTO RADAR'], s, (g) => crearNegativaDeProducto(cuenta.conexionId, cuenta.profileId, { campaignId: g.campaignId, adGroupId: g.adGroupId, asin: s.texto }), { entidad: 'negativa', accion: 'negativizar', campo: 'segmentación negativa por productos', valorNuevo: s.texto.toUpperCase() })
    }
  }
  return r
}
