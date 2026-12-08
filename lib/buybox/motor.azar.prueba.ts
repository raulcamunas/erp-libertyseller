/**
 * BUY BOX · PRUEBA A FUERZA BRUTA DEL MOTOR (decidir). 20.000 situaciones al azar —precios, rivales, Prime, FBA/FBM, costes, comisiones, stock,
 * esperas y frenos— y en TODAS se comprueban las reglas que nunca se pueden romper, porque cambian precios de verdad:
 *   1. Sin el dinámico encendido no se mueve nada.
 *   2. Un precio nuevo es un número válido, en céntimos y mayor que 0.
 *   3. Nunca por debajo del suelo ni por encima del techo; sin suelo (sin coste o comisiones) no se mueve.
 *   4. «Bajar» baja y «subir» sube.
 *   5. Una bajada dentro de los límites no pasa del cambio máximo de golpe.
 *   6. Con poco stock no se baja; con las bajadas del día agotadas, tampoco.
 *   7. Sin la Buy Box no se sube para «ganarla» (solo para volver al suelo). Salvo «Igualar», que promete ponerse al precio de la Buy Box.
 *   8. La bajada del día no pasa del tope sobre el precio más alto de hoy (salvo que el suelo esté más arriba).
 *   9. Con un dato que no cuadra (coste, comisión, tarifa FBA, suelo disparatado frente al mercado) no se mueve nada.
 *  12. Con la Buy Box repartida hoy a este precio: sin ella y con el otro casi igual, «Ganar y subir» y «Proteger margen» no bajan; con ella a ratos
 *      y un rival más barato, no se sube (salvo que el FOEP diga que se mantiene más arriba).
 * `npx tsx lib/buybox/motor.azar.prueba.ts`
 */
import { barreraEscritura, cuotaHoy, decidir, precioParaGanar, REGLAS_POR_DEFECTO, REPARTO, rivales, SUBIDA_MAX_DIA_PCT, SUELO_MAX_SOBRE_MERCADO, type Canal, type Comisiones, type EstadoBuyBox, type Estrategia, type Lectura, type Oferta, type Producto, type Reglas } from './motor'

// mulberry32: con la multiplicación «a pelo» en coma flotante el generador se repetía cada ~185 casos
// SEMILLA y CASOS por entorno para barrer más (p. ej. `SEMILLA=7 CASOS=300000 npx tsx …`); sin ellos, lo de siempre
let semilla = Number(process.env.SEMILLA) || 20261129
const CASOS = Math.max(1, Math.floor(Number(process.env.CASOS) || 20_000))
const azar = () => {
  semilla = (semilla + 0x6d2b79f5) | 0
  let t = Math.imul(semilla ^ (semilla >>> 15), 1 | semilla)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}
const entre = (a: number, b: number) => a + azar() * (b - a)
const uno = <T,>(xs: readonly T[]): T => xs[Math.floor(azar() * xs.length)]
const cent = (n: number) => Math.round(n * 100) / 100

const ESTRATEGIAS: Estrategia[] = ['ganar', 'agresiva', 'igualar', 'solo_subir', 'margen']
const fallos: string[] = []
const fallo = (n: number, regla: string, datos: unknown) => { if (fallos.length < 15) fallos.push(`#${n} ${regla}: ${JSON.stringify(datos).slice(0, 600)}`) }
const cuenta: Record<string, number> = {}

for (let n = 0; n < CASOS; n++) {
  const base = cent(entre(5, 400))
  const coste = azar() < 0.1 ? null : azar() < 0.05 ? 0 : cent(base * entre(0.15, 0.7))
  const canal: Canal = uno(['FBA', 'FBM'] as const)
  const com: Comisiones = { refPct: azar() < 0.05 ? null : uno([0.07, 0.08, 0.15, 0.17]), fba: canal === 'FBA' ? cent(entre(2, 12)) : null, fbaSiFba: cent(entre(2, 12)), otras: azar() < 0.5 ? 0 : cent(entre(0, 2)) }
  const reglas: Reglas = {
    ...REGLAS_POR_DEFECTO,
    margenMinPct: uno([0, 5, 10, 20]),
    techoExtraPct: uno([10, 25, 50]),
    pasoBajada: uno([0.01, 0.05, 0.1]),
    maxCambioPct: uno([5, 15, 30]),
    siNoAlcanza: uno(['mantener', 'suelo'] as const),
    noCompetirAmazon: azar() < 0.5,
    comisionesConIva: azar() < 0.5,
    envioFbm: azar() < 0.5 ? null : cent(entre(0, 8)),
    ivaPct: uno([0, 21, 20, 19]),
    maxBajadasDia: uno([2, 6, 10]),
    bajadaMaxDiaPct: uno([10, 25, 50]),
    stockMinimo: uno([0, 2, 5]),
  }
  const p: Producto = {
    sku: `S${n}`, dinamico: azar() < 0.85, estrategia: uno(ESTRATEGIAS),
    suelo: azar() < 0.2 ? cent(base * entre(0.6, 1)) : null, techo: azar() < 0.2 ? cent(base * entre(1, 1.6)) : null,
    sueloAuto: azar() < 0.8, techoAuto: azar() < 0.8, margenMinPct: azar() < 0.2 ? uno([0, 8, 15]) : null, coste,
  }
  // Los rivales y la Buy Box
  const nRivales = Math.floor(entre(0, 6))
  const ofertas: Oferta[] = []
  const nuestro = azar() < 0.05 ? null : cent(base * entre(0.8, 1.3))
  if (nuestro != null) ofertas.push({ v: 'YO', p: nuestro, e: canal === 'FBM' && azar() < 0.3 ? cent(entre(0, 5)) : 0, c: canal, g: false, n: true })
  for (let i = 0; i < nRivales; i++) ofertas.push({ v: azar() < 0.1 ? 'A1RKKUPIHCS9HS' : `R${i}`, p: cent(base * entre(0.7, 1.4)), e: azar() < 0.3 ? cent(entre(0, 6)) : 0, c: uno(['FBA', 'FBM'] as const), g: false, n: false })
  const estado: EstadoBuyBox = ofertas.length === 0 ? 'nadie' : uno(['nuestra', 'de_otro', 'de_otro', 'nadie', 'desconocido'] as const)
  let dueña: Oferta | undefined
  if (estado === 'nuestra') dueña = ofertas.find((o) => o.n)
  if (estado === 'de_otro') dueña = ofertas.filter((o) => !o.n).sort((a, b) => (a.p ?? 0) - (b.p ?? 0))[0]
  if (dueña) dueña.g = true
  const estadoReal: EstadoBuyBox = estado === 'nuestra' && !dueña ? 'nadie' : estado === 'de_otro' && !dueña ? 'nadie' : estado
  // Un cuarto de las veces el precio no ha cambiado en todo el día (así se ejercita el reparto de la Buy Box, que solo se mira entonces)
  const estable = nuestro != null && azar() < 0.25
  const precioMaxHoy = estable ? nuestro : azar() < 0.4 && nuestro != null ? cent(nuestro * entre(1, 1.3)) : null
  const precioMinHoy = estable ? nuestro : azar() < 0.4 && nuestro != null ? cent(nuestro * entre(0.85, 1)) : null
  const l: Lectura = {
    precioNuestro: nuestro, envioNuestro: ofertas.find((o) => o.n)?.e ?? null, canalNuestro: canal, hayOferta: nuestro != null,
    buybox: estadoReal, precioBuybox: dueña?.p ?? null, envioBuybox: dueña?.e ?? null, canalBuybox: dueña?.c ?? null, vendedorBuybox: dueña?.v ?? null,
    ofertas, foep: azar() < 0.4 ? cent(base * entre(0.8, 1.3)) : null, foepViejo: azar() < 0.3, foepNoElegible: azar() < 0.08, amazonVende: uno(['si', 'no', 'indeterminado'] as const),
    buyboxMax30: azar() < 0.5 ? cent(base * entre(1, 1.5)) : null, stock: azar() < 0.2 ? null : Math.floor(entre(0, 40)),
  }
  const ahora = Date.parse('2026-11-29T12:00:00Z')
  const bajadasHoy = Math.floor(entre(0, 12))
  const lecturasHoy = azar() < 0.6 ? Math.floor(entre(0, 30)) : 0
  const ganadasHoy = Math.min(lecturasHoy, Math.floor(entre(0, lecturasHoy + 1)))
  const buyboxEstadoDesde = azar() < 0.8 ? ahora - entre(0, 6) * 3_600_000 : null
  const t = { ahora, cambiadoAt: azar() < 0.3 ? ahora - entre(0, 30) * 60_000 : null, subidoAt: azar() < 0.3 ? ahora - entre(0, 90) * 60_000 : null, bajadasHoy, precioMaxHoy, precioMinHoy, lecturasHoy, ganadasHoy, buyboxEstadoDesde }

  let d
  try {
    d = decidir(p, l, com, reglas, t)
  } catch (e) {
    fallo(n, 'decidir lanzó una excepción', { error: String(e), p, l })
    continue
  }
  cuenta[d.dudoso ? 'dudoso' : d.accion] = (cuenta[d.dudoso ? 'dudoso' : d.accion] ?? 0) + 1
  const datos = { p, l: { ...l, ofertas: l.ofertas.length }, com, d: { accion: d.accion, precio: d.precio, suelo: d.limites.suelo, techo: d.limites.techo, motivo: d.motivo }, t: { bajadasHoy, precioMaxHoy, precioMinHoy, lecturasHoy, ganadasHoy, horasEstado: buyboxEstadoDesde == null ? null : (ahora - buyboxEstadoDesde) / 3_600_000 } }
  const mueve = d.precio != null && d.accion !== 'mantener'
  // 1
  if (!p.dinamico && mueve) fallo(n, '1 · se mueve sin el dinámico', datos)
  // 9 · BLINDAJE (8 dic 2026): con un dato que no cuadra no se mueve nada, y un suelo automático disparatado frente al mercado nunca se aplica
  if (d.dudoso && mueve) fallo(n, '9 · se mueve con un dato dudoso', datos)
  const mercado = Math.max(l.precioNuestro ?? 0, l.precioBuybox ?? 0)
  if (mueve && p.sueloAuto && d.limites.suelo != null && mercado > 0 && d.limites.suelo > mercado * SUELO_MAX_SOBRE_MERCADO) fallo(n, '9 · se mueve con un suelo disparatado', datos)
  if (!mueve) continue
  // 10 · La barrera final (la última antes de Amazon) no puede parar nada de lo que decide el motor: si lo para, o el motor tiene un fallo o la barrera
  // es demasiado estricta y pararía precios buenos. Las dos cosas hay que verlas
  const barrera = barreraEscritura(d, l, reglas)
  if (barrera) fallo(n, `10 · la barrera para una decisión del motor (${barrera})`, datos)
  const precio = d.precio as number
  // 2
  if (!Number.isFinite(precio) || precio <= 0 || Math.abs(precio * 100 - Math.round(precio * 100)) > 1e-6) fallo(n, '2 · precio no válido', datos)
  // 3
  if (d.limites.suelo == null) fallo(n, '3 · se mueve sin suelo', datos)
  if (d.limites.suelo != null && precio < d.limites.suelo - 0.005) fallo(n, '3 · por debajo del suelo', datos)
  if (d.limites.techo != null && precio > d.limites.techo + 0.005) fallo(n, '3 · por encima del techo', datos)
  // 4
  if (l.precioNuestro != null && d.accion === 'bajar' && !(precio < l.precioNuestro)) fallo(n, '4 · «bajar» no baja', datos)
  if (l.precioNuestro != null && d.accion === 'subir' && !(precio > l.precioNuestro)) fallo(n, '4 · «subir» no sube', datos)
  const dentro = l.precioNuestro != null && d.limites.suelo != null && l.precioNuestro >= d.limites.suelo && (d.limites.techo == null || l.precioNuestro <= d.limites.techo)
  if (d.accion === 'bajar' && dentro && l.precioNuestro != null) {
    // 5
    const caida = (l.precioNuestro - precio) / l.precioNuestro
    if (caida > reglas.maxCambioPct / 100 + 0.011) fallo(n, '5 · baja más que el cambio máximo de golpe', { ...datos, caida })
    // 6
    if (reglas.stockMinimo > 0 && l.stock != null && l.stock <= reglas.stockMinimo) fallo(n, '6 · baja con poco stock', datos)
    if (bajadasHoy >= reglas.maxBajadasDia) fallo(n, '6 · baja con las bajadas del día agotadas', datos)
    // 8
    if (precioMaxHoy != null && d.limites.suelo != null) {
      const minimoDia = Math.max(d.limites.suelo, precioMaxHoy * (1 - reglas.bajadaMaxDiaPct / 100))
      if (precio < minimoDia - 0.011) fallo(n, '8 · baja más que el tope del día', { ...datos, minimoDia })
    }
  }
  // 7
  if (d.accion === 'subir' && l.buybox !== 'nuestra' && dentro && p.estrategia !== 'igualar') fallo(n, '7 · sube sin la Buy Box estando dentro de los límites', datos)
  // 11 · (8 dic 2026) Con la Buy Box, dentro de los límites: nunca más de un SUBIDA_MAX_DIA_PCT sobre el mínimo de hoy, y con el techo automático,
  // sin nadie por encima ni FOEP, nunca por encima del rival más caro + el extra del techo (y sin rivales, nada)
  if (d.accion === 'subir' && l.buybox === 'nuestra' && dentro && l.precioNuestro != null) {
    if (precioMinHoy != null && precio > precioMinHoy * (1 + SUBIDA_MAX_DIA_PCT / 100) + 0.005) fallo(n, '11 · sube más que el tope del día', { ...datos, precioMinHoy })
    const envio = l.envioNuestro ?? 0
    const todos = l.ofertas.filter((o) => !o.n && o.p != null && !reglas.vendedoresIgnorados.includes(o.v)).map((o) => (o.p ?? 0) + (o.e ?? 0) - envio)
    const hayArriba = todos.some((x) => x > l.precioNuestro!) || (l.foep != null && l.foep > l.precioNuestro)
    if (p.techoAuto && !hayArriba) {
      if (todos.length === 0) fallo(n, '11 · sube solo sin nadie con quien compararse', datos)
      else if (precio > Math.max(...todos) * (1 + reglas.techoExtraPct / 100) + 0.005) fallo(n, '11 · sube por encima del rival más caro + el extra', datos)
    }
  }
  // 12 · (8 dic 2026) Reparto de la Buy Box
  const cuota = l.precioNuestro != null ? cuotaHoy(t, l.precioNuestro) : null
  if (cuota != null && dentro && l.precioNuestro != null) {
    const nuestroCasa = l.precioNuestro + (l.envioNuestro ?? 0)
    if (d.accion === 'bajar' && l.buybox === 'de_otro' && (p.estrategia === 'ganar' || p.estrategia === 'margen') && l.precioBuybox != null) {
      const dif = ((nuestroCasa - (l.precioBuybox + (l.envioBuybox ?? 0))) / nuestroCasa) * 100
      if (cuota * 100 >= REPARTO.cuotaParaNoBajarPct && dif >= 0 && dif <= REPARTO.difMaxPct) fallo(n, '12 · baja con la Buy Box repartida y el otro casi igual', { ...datos, cuota, dif })
    }
    const masBarato = rivales(l, reglas).some((o) => (o.p ?? 0) + (o.e ?? 0) < nuestroCasa - 0.005)
    if (d.accion === 'subir' && l.buybox === 'nuestra' && cuota * 100 < REPARTO.cuotaParaSubirPct && masBarato && !(l.foep != null && l.foep > l.precioNuestro)) fallo(n, '12 · sube con la Buy Box a ratos y un rival más barato', { ...datos, cuota })
  }
  // 13 · (8 dic 2026) Amazon dice que la oferta no puede ser la destacada: sin la Buy Box, el motor nunca baja
  if (l.foepNoElegible && l.buybox !== 'nuestra' && d.accion === 'bajar' && !/^Estaba por encima del techo/.test(d.motivo)) fallo(n, '13 · baja aunque Amazon dice que no puede ser la destacada', datos)
  // 14 · (8 dic 2026) Un FOEP de hace horas nunca pide más caro que lo que dicen los rivales de ahora
  if (l.foepViejo && l.foep != null && l.buybox !== 'nuestra' && !l.foepNoElegible) {
    const g = precioParaGanar(l, reglas), sinFoep = precioParaGanar({ ...l, foep: null, foepViejo: false }, reglas)
    if (g.precio != null && sinFoep.precio != null && g.precio > sinFoep.precio + 0.005) fallo(n, '14 · un FOEP viejo pide más caro que los rivales de ahora', { ...datos, g, sinFoep })
  }
  // 7b · «Igualar» sube, pero nunca por encima del precio de la Buy Box (con su envío)
  if (d.accion === 'subir' && l.buybox !== 'nuestra' && dentro && p.estrategia === 'igualar' && l.precioBuybox != null && precio > l.precioBuybox + (l.envioBuybox ?? 0) + 0.005) fallo(n, '7b · «Igualar» sube por encima de la Buy Box', datos)
}

console.log('Decisiones:', JSON.stringify(cuenta))
if (fallos.length) {
  console.log(`\n${fallos.length} FALLOS (se enseñan hasta 15):`)
  for (const f of fallos) console.log(' ✗', f)
  process.exit(1)
}
console.log(`Todo bien: ${CASOS.toLocaleString('es-ES')} situaciones al azar sin romper ninguna regla (semilla ${process.env.SEMILLA || 20261129})`)
