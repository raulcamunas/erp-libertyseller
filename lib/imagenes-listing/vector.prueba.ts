/**
 * Pruebas del vectorizador de logos.
 *   npx tsx lib/imagenes-listing/vector.prueba.ts
 */
import { quitarFondoDeLogo, vectorizar } from './vector'

let fallos = 0
let comprobaciones = 0
const ok = (n: string, bien: boolean, d = '') => {
  comprobaciones++
  if (!bien) fallos++
  console.log(`  ${bien ? 'OK   ' : 'FALLA'} ${n}${bien || !d ? '' : ` -> ${d}`}`)
}

const lienzo = (w: number, h: number, pinta: (x: number, y: number) => boolean) => {
  const a = new Uint8Array(w * h)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) a[y * w + x] = pinta(x, y) ? 255 : 0
  return a
}

console.log('\n=== un cuadrado ===')
{
  const v = vectorizar(lienzo(20, 20, (x, y) => x >= 5 && x < 15 && y >= 5 && y < 15), 20, 20)
  ok('un contorno', v.contornos === 1, String(v.contornos))
  ok('cuatro esquinas, sin curvas', !v.d.includes('Q') && (v.d.match(/L/g) ?? []).length === 8, v.d)
  const nums = (v.d.match(/\d+/g) ?? []).map(Number)
  ok('en su sitio (±1 px por el suavizado)', Math.min(...nums) >= 4 && Math.min(...nums) <= 6 && Math.max(...nums) >= 14 && Math.max(...nums) <= 16, v.d)
}

console.log('\n=== un anillo (la «o»): contorno de fuera y hueco ===')
{
  const v = vectorizar(lienzo(60, 60, (x, y) => { const d = Math.hypot(x - 30, y - 30); return d < 25 && d > 14 }), 60, 60)
  ok('dos contornos', v.contornos === 2, String(v.contornos))
  const vertices = (v.d.match(/[LQ]/g) ?? []).length
  ok('la escalera se simplifica', vertices < 120, String(vertices))
  ok('y el círculo sale con curvas', v.d.includes('Q'), v.d.slice(0, 80))
}

console.log('\n=== una diagonal escalonada se queda en una recta ===')
{
  const v = vectorizar(lienzo(40, 40, (x, y) => y >= x), 40, 40)
  ok('pocos vértices', (v.d.match(/[LQ]/g) ?? []).length <= 8, v.d)
}

console.log('\n=== motas fuera ===')
{
  const v = vectorizar(lienzo(30, 30, (x, y) => (x === 3 && y === 3) || (x >= 10 && x < 20 && y >= 10 && y < 20)), 30, 30)
  ok('la mota de 1 px no sale', v.contornos === 1, String(v.contornos))
}

console.log('\n=== las líneas de 1 px (restos del antialias) no salen ===')
{
  const v = vectorizar(lienzo(60, 30, (x, y) => (y === 25 && x > 5 && x < 55) || (x >= 10 && x < 30 && y >= 5 && y < 20)), 60, 30)
  ok('solo el bloque', v.contornos === 1, String(v.contornos))
}

console.log('\n=== quitar el fondo ===')
{
  const w = 120, h = 120
  const px = new Uint8ClampedArray(w * h * 4)
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4
      const logo = x >= 32 && x < 88 && y >= 32 && y < 88
      const ojo = x >= 52 && x < 68 && y >= 52 && y < 68
      const [r, g, b] = logo && !ojo ? [200, 30, 40] : [255, 255, 255]
      px[i] = r; px[i + 1] = g; px[i + 2] = b; px[i + 3] = 255
    }
  const { alfa, teniaTransparencia } = quitarFondoDeLogo(px, w, h)
  ok('detecta el fondo blanco', !teniaTransparencia)
  ok('el fondo se va', alfa[0] === 0 && alfa[w * h - 1] === 0)
  ok('el logo se queda', alfa[40 * w + 40] === 255)
  ok('el ojo de dentro también se va', alfa[60 * w + 60] === 0)
  const v = vectorizar(alfa, w, h)
  ok('y sale con su hueco', v.contornos === 2, String(v.contornos))
}
{
  const w = 10, h = 10
  const px = new Uint8ClampedArray(w * h * 4)
  for (let p = 0; p < w * h; p++) { px[p * 4] = 0; px[p * 4 + 3] = p % w > 3 && p % w < 7 ? 255 : 0 }
  ok('un PNG transparente se respeta', quitarFondoDeLogo(px, w, h).teniaTransparencia)
}

console.log(fallos === 0 ? `\nTODO BIEN (${comprobaciones} comprobaciones)\n` : `\n${fallos} FALLOS de ${comprobaciones} comprobaciones\n`)
if (fallos > 0) process.exit(1)
