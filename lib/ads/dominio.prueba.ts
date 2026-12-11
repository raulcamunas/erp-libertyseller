import { busquedasPorProducto, completarDominio, FACTOR_PUJA_DOMINIO, MAX_DOMINIO, type ContextoDeDominio } from './dominio'
import { pujaDePromover, type PropuestaNueva } from './motor-calculo'
import type { FilaDeTermino } from './terminos'

let fallos = 0
const ok = (n: string, bien: boolean, d = '') => {
  if (!bien) fallos++
  console.log(`  ${bien ? 'OK   ' : 'FALLA'} ${n}${bien || !d ? '' : ` -> ${d}`}`)
}

/** DOMINIO = las 5 búsquedas que más venden del producto. Lo que duele si falla: subir a DOMINIO lo que no vende, subir dos veces, o dejar dos exactas propias compitiendo */

const A = 'B0C64LHJT2'
const nombre = (rol: string) => `${A} | NIPPON | NIPPON JUEGO MESA | ${rol}`
const AUTO = { id: 'c-auto', nombre: nombre('AUTO RADAR') }
const AMPLIA = { id: 'c-amplia', nombre: nombre('MANUAL AMPLIA') }
const ESTAB = { id: 'c-estab', nombre: nombre('MANUAL EXACTA / ESTABILIDAD') }
const DOM = { id: 'c-dom', nombre: nombre('MANUAL EXACTA / DOMINIO') }
const ATAQUE = { id: 'c-ataque', nombre: nombre('ATAQUE ASIN') }

const fila = (c: { id: string; nombre: string }, termino: string, compras: number, clics: number, gasto: number, ventas: number, keyword: string | null = null): FilaDeTermino => ({
  termino,
  campaignId: c.id,
  campaignName: c.nombre,
  adGroupId: `${c.id}-g`,
  keyword,
  matchType: null,
  impresiones: clics * 20,
  clics,
  gasto,
  compras,
  ventas,
})

const ctx = (o: Partial<ContextoDeDominio> = {}): ContextoDeDominio => ({
  umbrales: { comprasParaExacta: 2, clicsMinimosNegativizar: 10, muestraMinimaClics: 10 },
  objetivos: new Map([[A, { acosObjetivoPct: 25, gastoMaximoSinVenta: 10 }]]),
  dominio: (asin) => (asin === A ? { campaignId: DOM.id, nombre: DOM.nombre, adGroupId: null } : null),
  enDominio: () => false,
  exactaQueLoTiene: () => null,
  yaHay: () => false,
  cvrDe: () => 0.1,
  ...o,
})

console.log('\n=== sumar una búsqueda en todas las campañas del producto ===')
{
  const b = busquedasPorProducto([fila(AUTO, 'nippon', 1, 6, 3, 25), fila(AMPLIA, 'Nippon ', 2, 8, 4, 50), fila(AUTO, 'b0abcdefgh', 3, 5, 2, 75), { ...fila(AUTO, 'otra', 3, 5, 2, 75), campaignName: 'CB-01 - SP - AUTO' }])
  const n = b.get(A)?.find((x) => x.termino.toLowerCase() === 'nippon')
  ok('«nippon» en AUTO y AMPLIA es una sola búsqueda con 3 pedidos', n?.pedidos === 3 && n.clics === 14 && n.filas.length === 2, JSON.stringify(n))
  ok('ACoS sumado (7 / 75 = 9,3 %)', n?.acosPct === 9.3, String(n?.acosPct))
  ok('los ASIN no entran (van a ATAQUE ASIN)', !b.get(A)?.some((x) => x.termino.startsWith('b0')))
  ok('lo que no es de la nomenclatura no entra', b.size === 1)
}

console.log('\n=== las 5 primeras, por pedidos ===')
{
  const terminos = [
    fila(AUTO, 'nippon juego de mesa', 5, 20, 8, 125),
    fila(AUTO, 'nippon', 4, 18, 9, 100),
    fila(AMPLIA, 'juego de mesa japones', 4, 15, 10, 100),
    fila(AUTO, 'anime', 3, 31, 12, 75),
    fila(AMPLIA, 'regalo japon', 3, 12, 6, 75),
    fila(AUTO, 'juego japones', 3, 10, 5, 60),
    fila(AUTO, 'caro', 6, 30, 80, 150),
    fila(AUTO, 'poca muestra', 1, 3, 0.5, 25),
  ]
  const r = completarDominio([], terminos, ctx())
  const subidas = r.nuevas.map((p) => p.termino)
  ok(`sube ${MAX_DOMINIO} como mucho`, r.anadidas === MAX_DOMINIO && subidas.length === MAX_DOMINIO, subidas.join(', '))
  ok('la 6.ª en pedidos se queda fuera (empate a 3: decide la que más vende)', !subidas.includes('juego japones'), subidas.join(', '))
  ok('ACoS por encima del objetivo no entra aunque venda más', !subidas.includes('caro'))
  ok('sin muestra no entra', !subidas.includes('poca muestra'))
  const p = r.nuevas[0]
  ok('va a la DOMINIO activa, como cosecha con negativa en el origen', p.tipo === 'promover' && p.haciaRol === 'MANUAL EXACTA / DOMINIO' && p.haciaCampaignId === DOM.id && p.negativizarEnOrigen)
  ok('lleva el +20 % de puja y su puesto', p.metricas.factorDePuja === FACTOR_PUJA_DOMINIO && p.metricas.puestoEnDominio === 1)
  ok('el motivo dice el puesto y las cifras', /1\.ª búsqueda que más vende/.test(p.motivo) && /5 pedidos/.test(p.motivo), p.motivo)
}

console.log('\n=== de dónde sale ===')
{
  const t = [fila(AUTO, 'nippon', 1, 8, 4, 25), fila(AMPLIA, 'nippon', 2, 10, 5, 50), fila(ATAQUE, 'nippon', 3, 9, 3, 75)]
  const r = completarDominio([], t, ctx())
  ok('desde la campaña de palabra donde más vende (AMPLIA), nunca desde ATAQUE ASIN', r.nuevas[0]?.campaignId === AMPLIA.id, r.nuevas[0]?.campaignId)
  const conExacta = completarDominio([], [...t, fila(ESTAB, 'nippon', 1, 4, 2, 25, 'nippon')], ctx({ exactaQueLoTiene: () => ({ campaignId: ESTAB.id, nombre: ESTAB.nombre }) }))
  ok('si ya es exacta en ESTABILIDAD, sale de ahí (no compiten dos exactas propias)', conExacta.nuevas[0]?.campaignId === ESTAB.id && conExacta.nuevas[0].desdeRol === 'MANUAL EXACTA / ESTABILIDAD', conExacta.nuevas[0]?.campaignId)
  const soloAtaque = completarDominio([], [fila(ATAQUE, 'nippon', 4, 9, 3, 100)], ctx())
  ok('si solo vende en ATAQUE ASIN no se sube (no hay origen de palabra)', soloAtaque.nuevas.length === 0)
}

console.log('\n=== lo que no se toca ===')
{
  const t = [fila(AUTO, 'nippon', 4, 18, 9, 100), fila(AUTO, 'anime', 3, 31, 12, 75)]
  ok('lo que ya está en DOMINIO ocupa su puesto y no se vuelve a subir', completarDominio([], t, ctx({ enDominio: (_a, x) => x === 'nippon' })).nuevas.map((p) => p.termino).join() === 'anime')
  ok('sin DOMINIO activa, nada', completarDominio([], t, ctx({ dominio: () => null })).nuevas.length === 0)
  ok('sin ACoS objetivo, nada', completarDominio([], t, ctx({ objetivos: new Map([[A, null]]) })).nuevas.length === 0)
  const r = completarDominio([], t, ctx({ yaHay: (c, x) => c === AUTO.id && x === 'nippon' }))
  ok('en cuarentena (propuesta hace < 14 días): no se repite', r.repetidas === 1 && r.nuevas.map((p) => p.termino).join() === 'anime')
}

console.log('\n=== la cosecha de hoy se redirige, no se duplica ===')
{
  const cosecha: PropuestaNueva = {
    tipo: 'promover',
    asin: A,
    termino: 'nippon',
    campaignId: AUTO.id,
    campaignNombre: AUTO.nombre,
    adGroupId: null,
    desdeRol: 'AUTO RADAR',
    haciaRol: 'MANUAL EXACTA / ESTABILIDAD',
    haciaCampaignId: ESTAB.id,
    haciaCampaignNombre: ESTAB.nombre,
    haciaAdGroupId: null,
    negativizarEnOrigen: true,
    motivo: 'cosecha',
    metricas: { clics: 18, gasto: 9, pedidos: 4, ventas: 100, acosPct: 9 },
    esAsin: false,
  }
  const otra: PropuestaNueva = { ...cosecha, termino: 'fuera del top', metricas: { ...cosecha.metricas } }
  const r = completarDominio([cosecha, otra], [fila(AUTO, 'nippon', 4, 18, 9, 100)], ctx())
  ok('una sola propuesta para «nippon», ahora a DOMINIO', r.nuevas.filter((p) => p.termino === 'nippon').length === 1 && r.nuevas.find((p) => p.termino === 'nippon')?.haciaCampaignId === DOM.id && r.redirigidas === 1 && r.anadidas === 0)
  ok('la que no está entre las 5 sigue yendo a ESTABILIDAD', r.nuevas.find((p) => p.termino === 'fuera del top')?.haciaRol === 'MANUAL EXACTA / ESTABILIDAD')
}

console.log('\n=== la puja de partida ===')
{
  ok('CPC × 1,2 en DOMINIO (10 € en 20 clics → 0,60)', pujaDePromover({ clics: 20, gasto: 10, factorDePuja: 1.2 }) === 0.6)
  ok('sin factor, el CPC (como siempre)', pujaDePromover({ clics: 20, gasto: 10 }) === 0.5)
  ok('la puja máxima manda', pujaDePromover({ clics: 20, gasto: 10, factorDePuja: 1.2 }, 0.55) === 0.55)
  ok('un factor raro se acota a [1, 2]', pujaDePromover({ clics: 20, gasto: 10, factorDePuja: 50 }) === 1 && pujaDePromover({ clics: 20, gasto: 10, factorDePuja: 0.1 }) === 0.5)
}

console.log(fallos === 0 ? '\nTODO OK' : `\n${fallos} FALLOS`)
process.exit(fallos === 0 ? 0 : 1)
