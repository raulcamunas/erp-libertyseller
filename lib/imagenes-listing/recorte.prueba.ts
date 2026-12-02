/**
 * Pruebas del recorte del fondo blanco (con imágenes de mentira).
 *   npx tsx lib/imagenes-listing/recorte.prueba.ts
 */
import { mascaraDeFondo, recortarFoto } from './recorte'

let fallos = 0
let comprobaciones = 0
const ok = (n: string, bien: boolean, d = '') => {
  comprobaciones++
  if (!bien) fallos++
  console.log(`  ${bien ? 'OK   ' : 'FALLA'} ${n}${bien || !d ? '' : ` -> ${d}`}`)
}

/** Una imagen gris (RGBA) de ancho × alto pintada con `tono(x, y)` */
const imagen = (ancho: number, alto: number, tono: (x: number, y: number) => number) => {
  const px = new Uint8ClampedArray(ancho * alto * 4)
  for (let y = 0; y < alto; y++)
    for (let x = 0; x < ancho; x++) {
      const v = Math.round(tono(x, y)), i = (y * ancho + x) * 4
      px[i] = v; px[i + 1] = v; px[i + 2] = v; px[i + 3] = 255
    }
  return px
}

console.log('\n=== un tubo blanco sobre blanco que toca el borde y se difumina (2 dic 2026) ===')
{
  const W = 400, H = 200
  // Fondo 253; tubo de 243 (con un degradado suave de 238 a 246 de arriba abajo) de x = 60 al borde derecho; los últimos 30 px se difuminan a blanco
  const px = imagen(W, H, (x, y) => {
    if (y < 60 || y > 140 || x < 60) return 253
    const cuerpo = 238 + ((y - 60) / 80) * 8
    return x < W - 30 ? cuerpo : cuerpo + ((x - (W - 30)) / 30) * (253 - cuerpo)
  })
  const a = mascaraDeFondo(px, W, H)
  ok('el fondo se va', a[10 * W + 10] === 0 && a[180 * W + 200] === 0)
  ok('el cuerpo del tubo se queda entero', a[100 * W + 200] === 255 && a[70 * W + 300] === 255 && a[130 * W + 100] === 255)
  ok('y también cerca del borde por el que entraba antes', a[100 * W + 340] === 255)
}

console.log('\n=== una sombra suave bajo un producto oscuro se sigue quitando ===')
{
  const W = 300, H = 300
  // Producto 90 en el centro; debajo, una sombra que va de 240 (pegada) a 253 en 20 px
  const px = imagen(W, H, (x, y) => {
    if (x >= 100 && x < 200 && y >= 80 && y < 200) return 90
    if (x >= 100 && x < 200 && y >= 200 && y < 220) return 240 + ((y - 200) / 20) * 13
    return 253
  })
  const a = mascaraDeFondo(px, W, H)
  ok('el producto se queda', a[140 * W + 150] === 255)
  ok('la sombra clara se va', a[215 * W + 150] === 0 && a[208 * W + 150] === 0)
}

console.log('\n=== el filo claro del contorno no se queda ===')
{
  const W = 200, H = 200
  // Producto 60 con un borde de antialias de 245 de un píxel
  const px = imagen(W, H, (x, y) => {
    if (x >= 60 && x < 140 && y >= 60 && y < 140) return 60
    if (x >= 59 && x <= 140 && y >= 59 && y <= 140) return 245
    return 253
  })
  const a = mascaraDeFondo(px, W, H)
  ok('el filo de 245 se va', a[59 * W + 100] === 0 && a[100 * W + 140] === 0)
  ok('el producto no', a[61 * W + 100] === 255)
}

console.log('\n=== la receta entera ===')
{
  const gris = imagen(100, 100, () => 180)
  ok('sin fondo blanco no se recorta', recortarFoto(gris, 100, 100).alfa === null)
  const todoBlanco = imagen(100, 100, (x, y) => (x === 50 && y === 50 ? 120 : 253))
  ok('si casi todo es fondo, entera', recortarFoto(todoBlanco, 100, 100).alfa === null)
  const conProducto = imagen(200, 200, (x, y) => (x >= 50 && x < 150 && y >= 40 && y < 160 ? 70 : 253))
  const r = recortarFoto(conProducto, 200, 200)
  ok('con producto: recorte y caja con margen', r.alfa !== null && r.caja.x < 50 && r.caja.x >= 45 && r.caja.ancho > 100 && r.caja.ancho < 112, JSON.stringify(r.caja))
}

console.log(fallos === 0 ? `\nTODO BIEN (${comprobaciones} comprobaciones)\n` : `\n${fallos} FALLOS de ${comprobaciones} comprobaciones\n`)
if (fallos > 0) process.exit(1)
