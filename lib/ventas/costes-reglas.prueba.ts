/**
 * EL COGS POR REGLAS, SIN TIENDA NI BASE: el orden de las reglas, el redondeo y cómo se leen el Excel y los SKU.
 *
 *   npx tsx lib/ventas/costes-reglas.prueba.ts
 */
import { codigoDeSku, costeDe, normMarca, prepararReglas, redondear, referenciaDeSku, reglasDelExcel } from './costes-reglas'

let fallos = 0
function ok(que: string, real: unknown, esperado: unknown) {
  const bien = JSON.stringify(real) === JSON.stringify(esperado)
  if (!bien) fallos++
  console.log(`  ${bien ? 'OK  ' : 'MAL '}  ${que}${bien ? '' : `  (${JSON.stringify(real)} != ${JSON.stringify(esperado)})`}`)
}

// Un Excel como el de Enrique, en pequeño (cabecera en la primera fila de cada hoja)
const hojas = {
  Tabla: [
    ['MARCA_TABLA', 'PVP', 'COSTE_NETO', 'FUENTE', 'NOTA'],
    ['FLUCHOS', 119, 46.8],
    ['FLUCHOS', 99.9, 39.2],
    ['LUISETTI', 69.9, 28.755],
    ['MUNICH DEPORTE', 90, 37],
    ['MUNICH', 85, 33],
    ['PANAMA', 159, 70],
    ['', 10, 2],
  ],
  Alias: [
    ['MARCA_CLACCLAC', 'MARCA_TABLA', 'ORDEN'],
    ['PANAMA JACK', 'PANAMA', 1],
    ['MUNICH DEPORTE', 'MUNICH', 2],
    ['MUNICH DEPORTE', 'MUNICH DEPORTE', 1],
  ],
  Porcentajes: [
    ['MARCA_TABLA', 'ESCALONES', 'PCT_COSTE'],
    ['FLUCHOS', 2, 0.4],
    ['(GENERAL: marca sin tabla)', 258, 0.4173],
  ],
  Excepciones: [
    ['MARCA_CLACCLAC', 'PVP', 'MODELO_CONTIENE', 'COSTE_NETO'],
    ['J´HAYBER', 59.9, '51139', 24.97],
  ],
  'Parámetros': [
    ['PARAMETRO', 'VALOR'],
    ['Tolerancia escalón exacto (€)', 0.01],
    ['Distancia máxima escalón cercano (€)', 1],
    ['% coste general (marca sin tabla)', 0.4173],
    ['Diferencia mínima para cambiar un coste (€)', 0.01],
    ['Redondeo (decimales)', 2],
  ],
}

console.log('Leer el Excel')
const l = reglasDelExcel(hojas)
ok('se lee', l.ok, true)
if (!l.ok) throw new Error(l.error)
ok('la fila sin marca no cuenta y avisa', [l.reglas.tabla.length, l.avisos.length], [6, 1])
ok('% general y parámetros (la hoja con tilde también vale)', [l.reglas.general, l.reglas.tolerancia, l.reglas.distancia, l.reglas.decimales, l.reglas.diferenciaMinima], [0.4173, 0.01, 1, 2, 0.01])
ok('el % de la marca es la 3.ª columna, no los escalones', l.reglas.porcentajes, [{ marca: 'FLUCHOS', pct: 0.4 }])
ok('sin «Tabla» es un error', reglasDelExcel({ Alias: [] }).ok, false)
ok('sin % general es un error', reglasDelExcel({ Tabla: hojas.Tabla, Porcentajes: [['M', 'E', 'P']] }).ok, false)

console.log('Calcular')
const p = prepararReglas(l.reglas)
const c = (marca: string | null, pvp: number | null, modelo: string | null = null) => {
  const r = costeDe(p, marca, pvp, modelo)
  return r ? [r.coste, r.origen] : null
}
ok('PVP exacto', c('FLUCHOS', 119), [46.8, 'exacto'])
ok('PVP exacto con 1 céntimo de tolerancia', c('FLUCHOS', 118.99), [46.8, 'exacto'])
ok('escalón cercano a menos de 1 €', c('FLUCHOS', 99.95), [39.2, 'cercano'])
ok('fuera de tabla: % de la marca', c('FLUCHOS', 140), [56, 'marca'])
ok('marca sin tabla: % general', c('ECOALF', 100), [41.73, 'general'])
ok('sin marca: % general', c(null, 100), [41.73, 'general'])
ok('sin PVP: nada', c('FLUCHOS', null), null)
ok('alias: PANAMA JACK usa la tabla PANAMA', c('Panama Jack', 159), [70, 'exacto'])
ok('alias por orden: MUNICH DEPORTE mira su tabla y después MUNICH', [c('MUNICH DEPORTE', 90), c('MUNICH DEPORTE', 85)], [[37, 'exacto'], [33, 'exacto']])
ok('excepción por modelo (y la tilde rara de J´hayber da igual)', c('J´hayber', 59.9, 'AVT OLIMPO 51139-181'), [24.97, 'excepcion'])
ok('la excepción no vale para otro modelo', c('J´HAYBER', 59.9, 'NEW PISTA 60608-850'), [redondear(59.9 * 0.4173), 'general'])
ok('redondeo al alza en el medio (28,755 → 28,76)', c('LUISETTI', 69.9), [28.76, 'exacto'])
ok('redondear', [redondear(28.755), redondear(1.005), redondear(2.675), redondear(-1.005)], [28.76, 1.01, 2.68, -1.01])
ok('normMarca', [normMarca('J´hayber'), normMarca("J'HAYBER"), normMarca('Munich  Niño'), normMarca(' laura azaña ')], ['J HAYBER', 'J HAYBER', 'MUNICH NINO', 'LAURA AZANA'])

console.log('SKU → código de la tienda')
ok('códigos', ['779490-39', 'FBA023997-39', 'FBA-787141-41', 'FBA_195757-40', '779490', '257-40', 'B0ABC123', ''].map(codigoDeSku), ['779490', '023997', '787141', '195757', '779490', '000257', null, null])
ok('referencias de talla', ['779490-39', 'FBA023997-39', '257-40', '779490', 'FBA-787141-41', 'FBA_195757-40'].map(referenciaDeSku), ['779490-39', '023997-39', '000257-40', null, '787141-41', '195757-40'])

console.log(fallos ? `\n${fallos} FALLOS` : '\nTodo bien')
if (fallos) process.exit(1)
