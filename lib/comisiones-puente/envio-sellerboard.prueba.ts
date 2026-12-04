import * as XLSX from 'xlsx'
import { envioDeSellerboard, sellerboardConEspana, unidadesDelTaxReport } from '@/lib/comisiones-puente/envio-sellerboard'

let fallos = 0
const ok = (n: string, bien: boolean, d = '') => {
  if (!bien) fallos++
  console.log(`  ${bien ? 'OK   ' : 'FALLA'} ${n}${bien || !d ? '' : ` -> ${d}`}`)
}

const libro = (filas: unknown[][], tipo: 'xlsx' | 'csv' = 'xlsx'): Uint8Array => {
  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(filas), 'TDSheet')
  return new Uint8Array(XLSX.write(wb, { type: 'array', bookType: tipo }))
}

console.log('\n=== el envío del Tablero de productos de Sellerboard ===')
{
  const r = envioDeSellerboard(
    libro([
      ['Product', 'ASIN', 'SKU', 'Units', 'Sales', 'Shipping', 'Net profit'],
      ['Tubo T8', 'B0AAAAAAA1', 'S-1', 35, 525.65, -289.08, 12.62],
      ['Halógeno', 'B0AAAAAAA2', 'S-2', 24, 357.38, -129.28, -32.77],
      ['Sin ventas', 'B0AAAAAAA3', 'S-3', null, null, null, null],
      ['Sin envío', 'B0AAAAAAA4', 'S-4', 1, 10, 0, 3],
    ])
  )
  ok('suma la columna Shipping y la da en positivo', r.total === 418.36, String(r.total))
  ok('cuenta solo las filas con envío', r.filasConEnvio === 2, String(r.filasConEnvio))
  ok('dice cómo se llamaba la columna', r.columna === 'Shipping')
}
{
  const r = envioDeSellerboard(
    libro([
      ['Product', 'ASIN', 'SKU', 'Shipping'],
      ['A', 'B0AAAAAAA1', 'S-1', -10],
      ['B', 'B0AAAAAAA2', 'S-2', -5.5],
      ['Total', null, null, -15.5],
    ])
  )
  ok('una fila de totales sin ASIN ni SKU no se suma dos veces', r.total === 15.5, String(r.total))
}
{
  const r = envioDeSellerboard(libro([['Producto', 'ASIN', 'SKU', 'Envío'], ['A', 'B0AAAAAAA1', 'S-1', '-1.941,06']], 'csv'))
  ok('vale el CSV en español con «Envío» y coma decimal', r.total === 1941.06, String(r.total))
}
{
  let mensaje = ''
  try {
    envioDeSellerboard(libro([['Product', 'ASIN', 'Sales'], ['A', 'B0AAAAAAA1', 10]]))
  } catch (e) {
    mensaje = e instanceof Error ? e.message : ''
  }
  ok('sin columna de envío no se inventa un cero: da error', mensaje.includes('Shipping'), mensaje)
}


console.log('\n=== solo el envío de fuera de España (4 dic 2026) ===')
{
  const r = envioDeSellerboard(
    libro([
      ['Product', 'ASIN', 'SKU', 'Units', 'Shipping'],
      ['A', 'B0AAAAAAA1', 'S-1', 12, -26.28],
      ['B', 'B0AAAAAAA2', 'S-2', 3, -13.14],
    ])
  )
  ok('cuenta las unidades del fichero', r.unidades === 15, String(r.unidades))
  const sinUnidades = envioDeSellerboard(libro([['Product', 'ASIN', 'Shipping'], ['A', 'B0AAAAAAA1', -5]]))
  ok('sin columna de unidades no se sabe: null', sinUnidades.unidades === null)
  const tax = unidadesDelTaxReport([
    { 'Transaction Type': 'SHIPMENT', 'Transaction ID': 't1', Quantity: '2', 'Ship To Country': 'ES' },
    { 'Transaction Type': 'SHIPMENT', 'Transaction ID': 't1', Quantity: '2', 'Ship To Country': 'ES' },
    { 'Transaction Type': 'SHIPMENT', 'Transaction ID': 't2', Quantity: '3', 'Ship To Country': 'FR' },
    { 'Transaction Type': 'REFUND', 'Transaction ID': 't3', Quantity: '1', 'Ship To Country': 'FR' },
    { 'Transaction Type': 'SHIPMENT', 'Transaction ID': 't4', Quantity: '1', 'Ship To Country': 'IT' },
  ])
  ok('tax report: envíos una vez por transacción, sin devoluciones', tax.total === 6 && tax.espana === 2, JSON.stringify(tax))
  // Noviembre 2026 de verdad: 614 en total, 333 a España; el Sellerboard sin filtrar trae 617 y el bueno 278
  const nov = { total: 614, espana: 333 }
  ok('el de todos los mercados se rechaza', sellerboardConEspana(617, nov) === true)
  ok('el bajado sin Amazon.es pasa', sellerboardConEspana(278, nov) === false)
  ok('octubre (ya bajado sin España: 245 uds de 648, 412 a España) pasa', sellerboardConEspana(245, { total: 648, espana: 412 }) === false)
  ok('sin unidades no se puede saber y no se bloquea', sellerboardConEspana(null, nov) === false)
  ok('un mes sin pedidos a España no se bloquea', sellerboardConEspana(300, { total: 300, espana: 0 }) === false)
}

console.log(fallos === 0 ? '\nTodo bien.\n' : `\n${fallos} FALLOS\n`)
if (fallos > 0) process.exit(1)
