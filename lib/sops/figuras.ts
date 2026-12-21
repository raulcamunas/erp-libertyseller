/**
 * FIGURAS DE LOS MANUALES: SVG de 680 de ancho dibujados en el servidor. Los colores son variables de la interfaz (--ls-* y las --sop-* de components/sops/sops.css), así que
 * la misma figura vale en claro y en oscuro. Las claves del objeto C son las de la guía en papel: n = tinta, o = naranja, g = gris de texto, s = fondo suave, w = lo que va
 * encima de un relleno oscuro… `@@` se cambia por el id de la figura para que las puntas de flecha de dos figuras no se pisen.
 */
interface OT { z?: number; b?: number; c?: string; a?: 'start' | 'middle' | 'end'; ls?: number; h?: number }
interface OR { r?: number; st?: string; sw?: number; d?: string }
const C = {
  n: 'var(--ls-t1)', nn: 'var(--ls-t1)', o: 'var(--sop-o)', o2: 'var(--sop-o2)', g: 'var(--ls-t3)', g2: 'var(--ls-t4)', g3: 'var(--sop-g3)', l: 'var(--ls-linea2)', s: 'var(--ls-sup3)',
  ob: 'var(--ls-sel)', c: 'var(--sop-c)', w: 'var(--ls-sup)',
}
const esc = (s: string | number) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;')
const tx = (x: number, y: number, s: string | number, o: OT = {}) => `<text x="${x}" y="${y}" font-size="${o.z || 12}" font-weight="${o.b || 400}" fill="${o.c || C.n}" text-anchor="${o.a || 'start'}"${o.ls ? ` letter-spacing="${o.ls}"` : ''}>${esc(s)}</text>`
const mtx = (x: number, y: number, l: string[], o: OT = {}) => l.map((s, i) => tx(x, y + i * (o.h || 15), s, o)).join('')
const re = (x: number, y: number, w: number, h: number, f: string, o: OR = {}) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${o.r ?? 4}" fill="${f}"${o.st ? ` stroke="${o.st}" stroke-width="${o.sw || 1}"` : ''}${o.d ? ` stroke-dasharray="${o.d}"` : ''}/>`
const li = (x1: number, y1: number, x2: number, y2: number, c = C.l, w = 1, d = '') => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${c}" stroke-width="${w}"${d ? ` stroke-dasharray="${d}"` : ''}/>`
const fl = (d: string, c = C.n, w = 1.6) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" marker-end="url(#@@-${c === C.o ? 'fo' : c === C.g2 ? 'fg' : 'fn'})"/>`
const DEFS = (p: string) => `<defs>${[['fn', C.n], ['fo', C.o], ['fg', C.g2]].map(([i, c]) => `<marker id="${p}-${i}" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="${c}"/></marker>`).join('')}</defs>`
const svg = (w: number, h: number, b: string) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" role="img">${DEFS('@@')}${b}</svg>`
const F: Record<string, () => string> = {}

F.resultados = () => {
  let b = re(0, 0, 680, 318, C.s, { r: 6 })
  b += re(16, 14, 460, 28, C.w, { st: C.l, r: 4 }) + tx(28, 32.5, 'zapatillas de estar por casa mujer', { z: 12 }) + re(444, 14, 32, 28, C.n, { r: 4 }) + `<circle cx="458" cy="26.5" r="5" fill="none" stroke="${C.w}" stroke-width="1.6"/>` + li(462, 31, 466, 35, C.w, 1.8)
  b += re(16, 54, 460, 44, C.ob, { st: C.o }) + re(26, 64, 24, 24, C.o, { r: 3 }) + tx(60, 74, 'Tu marca', { b: 700 }) + tx(60, 89, 'Patrocinado · varios productos juntos', { z: 11, c: C.g })
  const card = (x: number, y: number, p: number, n: number) => re(x, y, 107, 92, C.w, { st: p ? C.o : C.l, sw: p ? 1.6 : 1 }) + re(x + 32, y + 10, 43, 34, p ? C.ob : C.s, { r: 3 }) + tx(x + 10, y + 59, p ? 'Patrocinado' : 'Orgánico', { z: 10.5, c: p ? C.o : C.g, b: p ? 700 : 500 }) + re(x + 10, y + 66, 84, 5, C.l, { r: 2 }) + re(x + 10, y + 76, n, 5, C.l, { r: 2 })
  ;[[1, 60], [1, 50], [0, 66], [0, 44]].forEach(([p, n], i) => (b += card(16 + i * 117.7, 110, p, n)))
  ;[[0, 55], [0, 64], [0, 48], [1, 58]].forEach(([p, n], i) => (b += card(16 + i * 117.7, 212, p, n)))
  const nota = (y: number, t: string, l: string[], c: string) => li(484, y - 4, 506, y - 4, c, 1.4) + tx(512, y, t, { b: 700, z: 12, c }) + mtx(512, y + 15, l, { z: 11, c: C.g, h: 14 })
  b += nota(72, 'Sponsored Brands', ['La banda de la marca'], C.o)
  b += nota(140, 'Sponsored Products', ['Los primeros huecos', 'se pagan por clic'], C.o)
  b += nota(196, 'Orgánico', ['Gratis. Se gana', 'vendiendo'], C.g)
  b += nota(262, 'Y vuelta a empezar', ['Entre los gratis hay', 'más anuncios'], C.g)
  return svg(680, 318, b)
}

F.bucle = () => {
  const n = [['Impresiones', 'te ven'], ['Clics', 'entran'], ['Ventas', 'compran'], ['Posición', 'subes']]
  let b = ''
  const x0 = 150, w = 112, g = 26
  n.forEach(([t, s], i) => {
    const x = x0 + i * (w + g)
    b += re(x, 34, w, 58, i === 0 ? C.n : C.s, { st: i === 0 ? C.n : C.l, r: 5 }) + tx(x + w / 2, 60, t, { a: 'middle', b: 700, z: 13, c: i === 0 ? C.w : C.n }) + tx(x + w / 2, 77, s, { a: 'middle', z: 11.5, c: i === 0 ? C.g3 : C.g })
    if (i < 3) b += fl(`M${x + w + 3} 63 H${x + w + g - 3}`)
  })
  const xf = x0 + 3 * (w + g) + w / 2, xi = x0 + w / 2
  b += fl(`M${xf} 95 V132 Q${xf} 140 ${xf - 8} 140 H${xi + 8} Q${xi} 140 ${xi} 132 V96`)
  b += re((xf + xi) / 2 - 130, 129, 260, 22, C.w, { r: 0 }) + tx((xf + xi) / 2, 144.5, 'Amazon te enseña más, y vuelta a empezar', { a: 'middle', z: 11.5, c: C.g })
  b += re(0, 34, 116, 58, C.ob, { st: C.o, r: 5 }) + tx(58, 58, 'Publicidad', { a: 'middle', b: 700, z: 13, c: C.o }) + tx(58, 76, 'la primera vuelta', { a: 'middle', z: 11.5, c: C.g }) + fl('M119 63 H146', C.o, 2)
  return svg(680, 130, `<g transform="translate(0 -30)">${b}</g>`)
}

F.colalarga = () => {
  let b = tx(222, 14, 'Cuánta gente la busca', { z: 11.5, b: 600, c: C.g }) + tx(462, 14, 'Cuánta de esa gente compra', { z: 11.5, b: 600, c: C.g })
  ;([['reloj', 'genérica', 205, 14], ['reloj hombre', 'intermedia', 92, 58], ['reloj hombre negro', 'sumergible digital', 20, 178]] as [string, string, number, number][]).forEach(([t, s, q, v], i) => {
    const y = 28 + i * 44
    b += tx(0, y + 14, t, { b: 600, z: 12.5 }) + tx(0, y + 29, s, { z: i === 2 ? 12.5 : 11, c: i === 2 ? C.n : C.g, b: i === 2 ? 600 : 400 })
    b += re(222, y + 4, 205, 20, C.s, { r: 3 }) + re(222, y + 4, q, 20, C.g2, { r: 3 }) + re(462, y + 4, 205, 20, C.s, { r: 3 }) + re(462, y + 4, v, 20, C.o, { r: 3 })
  })
  return svg(680, 160, b)
}

F.subasta = () => {
  const e = (v: number) => 150 + v * 1000
  let b = ''
  const f = (y: number, n: string, v: number, ours = false) => {
    b += tx(138, y + 17, n, { a: 'end', b: ours ? 700 : 400, z: 12.5 })
    if (ours) b += re(150, y, 400, 26, C.ob, { st: C.o, d: '4 3', r: 3 }) + re(150, y, 340, 26, C.o, { r: 3 }) + tx(480, y + 17, 'pagamos 0,34 €', { a: 'end', c: C.w, b: 700 }) + tx(560, y + 17, 'puja 0,40 €', { b: 600, c: C.o })
    else b += re(150, y, v * 1000, 26, C.g3, { r: 3 }) + tx(e(v) + 10, y + 17, 'puja ' + v.toFixed(2).replace('.', ',') + ' €', { c: C.g })
  }
  f(4, 'Nosotros', 0.4, true); f(40, 'Vendedor B', 0.33); f(76, 'Vendedor C', 0.25)
  b += li(480, 34, 480, 106, C.n, 1.2, '3 3') + tx(488, 100, 'basta con superar esto por poco', { z: 11.5, c: C.g })
  return svg(680, 112, b)
}

const MES = [[2500, 1000], [3200, 1800], [3800, 3000], [4000, 4200], [4000, 5200], [4000, 6000]]
F.tacos = () => {
  let b = tx(0, 14, 'Ventas del mes', { b: 700, z: 12.5 }) + re(120, 5, 10, 10, C.o, { r: 2 }) + tx(135, 14, 'con anuncios', { z: 11.5, c: C.g }) + re(222, 5, 10, 10, C.g3, { r: 2 }) + tx(237, 14, 'sin anuncios', { z: 11.5, c: C.g })
  const y = (v: number) => 200 - v * 0.0158
  ;[0, 2500, 5000, 7500, 10000].forEach((v) => (b += li(44, y(v), 326, y(v), C.l) + tx(38, y(v) + 4, v.toLocaleString('de-DE'), { a: 'end', z: 10.5, c: C.g })))
  MES.forEach(([a, o], i) => {
    const x = 54 + i * 46
    b += re(x, y(a), 28, y(0) - y(a), C.o, { r: 0 }) + re(x, y(a + o), 28, y(a) - y(a + o) - 2, C.g3, { r: 2 }) + tx(x + 14, 217, 'mes ' + (i + 1), { a: 'middle', z: 10.5, c: C.g })
  })
  b += tx(370, 14, 'Lo que pesa la publicidad', { b: 700, z: 12.5 })
  const y2 = (v: number) => 200 - v * 3.7
  ;[0, 10, 20, 30, 40].forEach((v) => (b += li(400, y2(v), 610, y2(v), C.l) + tx(394, y2(v) + 4, v + ' %', { a: 'end', z: 10.5, c: C.g })))
  const px = (i: number) => 408 + i * 39
  const A = MES.map(([a]) => (1000 / a) * 100), TT = MES.map(([a, o]) => (1000 / (a + o)) * 100)
  const l = (s: number[], c: string) => `<polyline fill="none" stroke="${c}" stroke-width="2.4" stroke-linejoin="round" points="${s.map((v, i) => `${px(i)},${y2(v).toFixed(1)}`).join(' ')}"/>` + s.map((v, i) => `<circle cx="${px(i)}" cy="${y2(v).toFixed(1)}" r="3.6" fill="${c}" stroke="${C.w}" stroke-width="1.5"/>`).join('')
  b += l(A, C.n) + l(TT, C.o)
  b += tx(616, y2(25) + 0, 'ACoS', { b: 700, z: 12 }) + tx(616, y2(25) + 14, '25 %', { z: 12 }) + tx(616, y2(10) + 0, 'TACoS', { b: 700, z: 12, c: C.o }) + tx(616, y2(10) + 14, '10 %', { z: 12, c: C.o })
  MES.forEach((_, i) => (b += tx(px(i), 217, String(i + 1), { a: 'middle', z: 10.5, c: C.g })))
  return svg(680, 224, b)
}

F.margen = () => {
  const p: [string, number, string, string][] = [['IVA', 5.21, C.l, C.n], ['Producto', 7.5, C.g3, C.n], ['Comisión', 4.5, C.g2, C.n], ['FBA', 3.8, C.g, C.w], ['Margen', 8.99, C.o, C.w]]
  let x = 0, b = ''
  p.forEach(([n, v, c, t]) => {
    const w = (v / 30) * 680
    b += re(x + 1, 20, w - 2, 44, c, { r: 3 }) + tx(x + w / 2, 40, n, { a: 'middle', z: 12, b: 600, c: t }) + tx(x + w / 2, 56, v.toFixed(2).replace('.', ',') + ' €', { a: 'middle', z: 12, c: t })
    x += w
  })
  b += tx(0, 12, 'Precio con IVA: 30 €', { b: 700, z: 12.5 }) + tx(680, 12, '30 % del precio', { a: 'end', b: 700, z: 12, c: C.o })
  return svg(680, 68, b)
}

F.mapa = () => {
  let b = ''
  const caja = (x: number, y: number, w: number, t: string, s: string, tipo = '') => re(x, y, w, 54, tipo === 'n' ? C.n : tipo === 'o' ? C.o : tipo === 'f' ? C.w : C.s, { st: tipo === 'f' ? C.g3 : tipo ? undefined : C.l, d: tipo === 'f' ? '4 3' : '', r: 5 }) + tx(x + w / 2, y + 23, t, { a: 'middle', b: 700, z: 12, c: tipo === 'n' || tipo === 'o' ? C.w : C.n }) + tx(x + w / 2, y + 40, s, { a: 'middle', z: 11, c: tipo === 'n' ? C.g3 : tipo === 'o' ? C.w : C.g })
  b += tx(60, 12, 'DE DÓNDE VIENE', { a: 'middle', z: 10.5, b: 600, c: C.g, ls: 1 }) + tx(230, 12, 'SE PRUEBA', { a: 'middle', z: 10.5, b: 600, c: C.g, ls: 1 }) + tx(520, 12, 'SE AÍSLA', { a: 'middle', z: 10.5, b: 600, c: C.g, ls: 1 })
  b += caja(0, 24, 120, 'Helium 10 y SEO', 'palabras con dato', 'f') + caja(0, 112, 120, 'Amazon', 'lee nuestra ficha', 'f') + caja(0, 200, 120, 'Helium 10', 'lista de rivales', 'f')
  b += caja(160, 24, 140, 'MANUAL AMPLIA', 'amplía') + caja(160, 112, 140, 'AUTO RADAR', 'descubre', 'n')
  b += caja(400, 68, 124, 'ESTABILIDAD', 'sostiene') + caja(556, 68, 124, 'DOMINIO', 'gana posición', 'o') + caja(400, 200, 124, 'ATAQUE ASIN', 'ocupa fichas')
  b += fl('M123 51 H156', C.g2) + fl('M123 139 H156', C.g2) + fl('M123 227 H396', C.g2)
  b += fl('M303 51 H342 Q350 51 350 59 V78 Q350 86 358 86 H396', C.o, 2) + fl('M303 132 H342 Q350 132 350 124 V112 Q350 104 358 104 H396', C.o, 2)
  b += fl('M527 95 H552', C.o, 2)
  b += fl('M303 148 H452 Q460 148 460 156 V196', C.o, 2)
  b += tx(312, 43, 'vende', { z: 11, c: C.o, b: 600 }) + tx(312, 125, 'vende', { z: 11, c: C.o, b: 600 }) + tx(312, 165, 'un ASIN que vende', { z: 11, c: C.o, b: 600 }) + tx(540, 142, 'las 5 que más venden', { z: 11, c: C.o, b: 600, a: 'middle' })
  b += re(0, 274, 680, 30, C.s, { r: 4 }) + tx(14, 293.5, 'NEGATIVAS', { b: 700, z: 11.5 }) + tx(100, 293.5, 'Aquí acaba lo que gasta y no vende. Y lo que se aísla se excluye también en su origen.', { z: 11, c: C.g })
  return svg(680, 304, b)
}

F.reparto = () => {
  let b = ''
  ;([['MANUAL AMPLIA', 7.18, C.o], ['AUTO RADAR', 3.65, C.g2], ['EXACTA / DOMINIO', 3.65, C.g2], ['EXACTA / ESTABILIDAD', 2.76, C.g2], ['ATAQUE ASIN', 2.76, C.g2]] as [string, number, string][]).forEach(([n, v, c], i) => {
    const y = i * 27
    b += tx(160, y + 15, n, { a: 'end', z: 12, b: i ? 400 : 700 }) + re(172, y + 1, v * 58, 20, c, { r: 3 }) + tx(172 + v * 58 + 10, y + 15.5, v.toFixed(2).replace('.', ',') + ' €', { z: 12, b: 600 })
  })
  return svg(680, 132, b)
}

F.viaje = () => {
  const p: [number, number, string, string, string[]][] = [[0, 150, 'Día 1', 'AUTO RADAR', ['la encuentra']], [140, 116, 'Semana 3', 'ESTABILIDAD', ['3 pedidos,', 'ACoS 18 %']], [280, 82, 'Semana 6', 'Sube la puja', ['8 pedidos,', 'ACoS 11 %']], [420, 48, 'Semana 9', 'DOMINIO', ['entre las', '5 mejores']], [560, 14, 'Mes 4', 'Orgánico', ['ya vende', 'sin pagar']]]
  let b = ''
  p.forEach(([x, y, c, t, s], i) => {
    const u = i === 4
    b += re(x, y, 120, 76, u ? C.o : i === 0 ? C.n : C.s, { r: 5, st: u || i === 0 ? undefined : C.l }) + tx(x + 10, y + 18, c, { z: 10.5, b: 600, c: u ? C.w : i === 0 ? C.g3 : C.g }) + tx(x + 10, y + 36, t, { z: 12.5, b: 700, c: u || i === 0 ? C.w : C.n }) + mtx(x + 10, y + 52, s, { z: 11, c: u ? C.w : i === 0 ? C.g3 : C.g, h: 14 })
    if (i < 4) b += fl(`M${x + 60} ${y - 3} V${y - 13} Q${x + 60} ${y - 21} ${x + 68} ${y - 21} H${x + 136}`, C.o, 1.8)
  })
  return svg(680, 230, b)
}

const DULCE = [[0.6, 100, 10], [0.5, 100, 10], [0.45, 98, 10], [0.37, 97, 10], [0.3, 60, 5]]
F.dulce = () => {
  let b = tx(0, 14, 'Puja', { z: 11.5, b: 600, c: C.g }) + tx(0, 74, 'Ventas a la semana', { z: 11.5, b: 600, c: C.g }) + tx(0, 142, 'Gasto en anuncios', { z: 11.5, b: 600, c: C.g }) + tx(0, 166, 'Beneficio tras anuncios', { z: 11.5, b: 600, c: C.g })
  DULCE.forEach(([p, cl, v], i) => {
    const x = 170 + i * 104, m = i === 3, g = Math.round(cl * p), be = v * 9 - g
    if (m) b += re(x - 12, 0, 92, 176, C.ob, { r: 5 })
    b += tx(x + 34, 14, p.toFixed(2).replace('.', ',') + ' €', { a: 'middle', b: 700, z: 13, c: m ? C.o : C.n })
    b += re(x + 12, 118 - v * 9, 44, v * 9, m ? C.o : C.g3, { r: 3 }) + tx(x + 34, 118 - v * 9 + 15, String(v), { a: 'middle', z: 12, b: 700, c: m ? C.w : C.n })
    b += tx(x + 34, 142, g + ' €', { a: 'middle', z: 12 }) + tx(x + 34, 166, be + ' €', { a: 'middle', z: 12.5, b: 700, c: m ? C.o : C.n })
  })
  b += li(170, 118, 676, 118, C.g3)
  return svg(680, 178, b)
}

F.ventanas = () => {
  let b = ''
  const w = 20.6
  for (let i = 0; i < 33; i++) {
    const u = i >= 30
    b += re(i * w + 1, 0, w - 3, 24, u ? C.w : i >= 23 ? C.o : i >= 16 ? C.o2 : C.g3, { r: 2, st: u ? C.g2 : undefined, d: u ? '3 2' : '' })
  }
  const br = (d: number, y: number, t: string, s: string) => { const x1 = (30 - d) * w + 1, x2 = 30 * w - 2; b += `<path d="M${x1} ${y - 6} V${y} H${x2} V${y - 6}" fill="none" stroke="${C.n}" stroke-width="1.2"/>` + tx(x2, y + 16, t, { a: 'end', b: 700, z: 12 }) + tx(x2 - 62, y + 16, s, { a: 'end', z: 11.5, c: C.g }) }
  br(7, 36, '7 días', 'vistazo:'); br(14, 66, '14 días', 'pujas:'); br(30, 96, '30 días', 'cosechas, negativas y decisiones:')
  b += tx(680, 40, 'sin cerrar', { a: 'end', z: 11, c: C.g })
  return svg(680, 118, b)
}

F.vida = () => {
  const v = [66, 60, 52, 45, 39, 34, 30.5, 27.5, 25.5, 24, 23, 22.3, 22]
  const x = (i: number) => 46 + i * 47.5, y = (p: number) => 196 - p * 2.35
  let b = re(46, 18, 22, 178, C.ob, { r: 0 }) + re(68, 18, 168, 178, C.s, { r: 0 })
  b += tx(48, 12, 'Cuarentena', { z: 11, b: 600, c: C.o }) + tx(152, 12, 'Lanzamiento', { z: 11, b: 600, c: C.g, a: 'middle' }) + tx(330, 12, 'Crecimiento', { z: 11, b: 600, c: C.g, a: 'middle' }) + tx(560, 12, 'Madurez', { z: 11, b: 600, c: C.g, a: 'middle' })
  ;[0, 20, 40, 60].forEach((p) => (b += li(46, y(p), 620, y(p), C.l) + tx(40, y(p) + 4, p + ' %', { a: 'end', z: 10.5, c: C.g })))
  b += li(424, 18, 424, 196, C.l, 1, '3 3')
  b += li(46, y(30), 620, y(30), C.n, 1.2, '5 4') + tx(618, y(30) - 6, 'ACoS de equilibrio', { a: 'end', z: 11, c: C.n })
  b += `<polyline fill="none" stroke="${C.o}" stroke-width="2.8" stroke-linejoin="round" points="${v.map((p, i) => `${x(i)},${y(p).toFixed(1)}`).join(' ')}"/><circle cx="${x(12)}" cy="${y(22)}" r="4" fill="${C.o}"/>` + tx(626, y(22) + 4, 'ACoS', { b: 700, c: C.o, z: 12 })
  for (let m = 0; m <= 6; m++) b += tx(x(m * 2), 213, m === 0 ? 'inicio' : 'mes ' + m, { a: 'middle', z: 10.5, c: C.g })
  return svg(680, 218, b)
}

F.dia = () => {
  const x = (h: number) => 104 + h * 23.6
  let b = tx(0, 21, 'Vigila', { z: 12, b: 600 }) + tx(0, 53, 'Aplica cambios', { z: 12, b: 600 }) + tx(0, 85, 'Momentos fijos', { z: 12, b: 600 })
  for (let i = 0; i < 48; i++) b += re(x(i / 2) + 1, 8, 8.8, 20, C.g3, { r: 1.5 })
  for (let i = 0; i < 144; i++) b += re(x(i / 6) + 0.6, 40, 2.5, 20, C.o, { r: 0.6 })
  b += li(x(0), 82, x(24), 82, C.l, 2)
  ;([[8, 'IA', -1], [9, 'Resumen', 1], [15, 'IA', 0]] as [number, string, number][]).forEach(([h, t, d]) => (b += `<circle cx="${x(h)}" cy="82" r="6" fill="${C.n}" stroke="${C.w}" stroke-width="2"/>` + tx(x(h) + (d < 0 ? 5 : d > 0 ? -5 : 0), 102, `${h}:00 ${t}`, { a: d < 0 ? 'end' : d > 0 ? 'start' : 'middle', z: 11.5, b: 600 })))
  ;[0, 6, 12, 18, 24].forEach((h) => (b += tx(x(h), 122, h + ' h', { a: h === 24 ? 'end' : h === 0 ? 'start' : 'middle', z: 10.5, c: C.g })))
  return svg(680, 126, b)
}

F.stock = () => {
  const s: [number, number, string, string, string, string][] = [[0, 110, C.n, C.w, 'Pausa', '3 días o menos'], [110, 170, C.o, C.w, 'Bajan las pujas', 'de 4 a 7 días'], [280, 180, C.c, C.n, 'No sube nada', 'de 8 a 14 días'], [460, 220, C.s, C.n, 'Reglas normales', 'más de 14 días']]
  return svg(680, 56, s.map(([x, w, f, t, a, d]) => re(x + 1, 0, w - 2, 56, f, { r: 4, st: f === C.s ? C.l : undefined }) + tx(x + w / 2, 25, a, { a: 'middle', b: 700, z: 12.5, c: t }) + tx(x + w / 2, 42, d, { a: 'middle', z: 11.5, c: t })).join(''))
}

F.escalones = () => {
  const p: [string, string, string[]][] = [['Te ven', '¿No sales?', ['Palabras de la', 'ficha y pujas']], ['Pulsan', '¿No entran?', ['Foto, precio', 'y estrellas']], ['Lo añaden', '¿No les convence?', ['Puntos clave,', 'fotos, reseñas']], ['Compran', '¿No terminan?', ['Envío, Buy Box', 'y otro más barato']]]
  let b = ''
  p.forEach(([t, q, l], i) => {
    const x = i * 172, h = 96 - i * 22
    b += re(x, 100 - h, 156, h, i === 3 ? C.o : [C.g3, C.c, C.c][i], { r: 4 }) + tx(x + 78, 90, t, { a: 'middle', b: 700, z: 13, c: i === 3 ? C.w : C.n })
    b += tx(x + 78, 122, q, { a: 'middle', b: 700, z: 12, c: C.o }) + mtx(x + 78, 138, l, { a: 'middle', z: 11.5, c: C.g, h: 14 })
  })
  return svg(680, 158, b)
}

/** Las dos palancas del growth: hacia arriba, el mismo producto vende más; hacia la derecha, más productos */
const palancas = (arriba: [string, string][], derecha: [string, string][], esquina: string[]) => {
  const x0 = 40, y0 = 206, w = 151, h = 58, px = 161, py = 68
  const caja = (x: number, y: number, [t, s]: [string, string], f: string, st: string, c: string, cs: string) => re(x, y, w, h, f, { st, r: 5 }) + tx(x + w / 2, y + 26, t, { a: 'middle', b: 700, z: 12.5, c }) + tx(x + w / 2, y + 42, s, { a: 'middle', z: 11, c: cs })
  let b = tx(x0, 28, 'Crecimiento vertical', { b: 700, z: 13, c: C.o }) + tx(x0, 45, 'Lo mismo, vendido más', { z: 11.5, c: C.g })
  b += fl(`M18 ${y0 + h} V62`, C.o, 2) + fl(`M${x0} ${y0 + h + 20} H672`, C.n, 2)
  b += tx(672, y0 + h + 42, 'Crecimiento horizontal', { a: 'end', b: 700, z: 13 }) + tx(x0, y0 + h + 42, 'Más productos que vender', { z: 11.5, c: C.g })
  b += re(x0 + px, y0 - 2 * py, 3 * px - 10, 2 * py - 10, 'none', { st: C.g2, r: 5, d: '4 4' }) + mtx(x0 + px + (3 * px - 10) / 2, y0 - 2 * py + 56, esquina, { a: 'middle', z: 12, c: C.g, h: 18 })
  b += caja(x0, y0, ['Lo que vende hoy', 'sano y con stock'], C.n, C.n, C.w, C.g3)
  arriba.forEach((t, i) => (b += caja(x0, y0 - (i + 1) * py, t, C.ob, C.o, C.n, C.g)))
  derecha.forEach((t, i) => (b += caja(x0 + (i + 1) * px, y0, t, C.s, C.l, C.n, C.g)))
  return svg(680, 312, b)
}
F.palancas = () => palancas([['Más en su país', 'más visitas, más compras'], ['En más países', 'el mismo producto']], [['Más opciones', 'color, tamaño, pack'], ['Algo que le pega', 'lo compra la misma gente'], ['Catálogo nuevo', 'otra línea, otra marca']], ['Después se juntan:', 'lo nuevo también sale a otros países'])
F.palancasmarca = () => palancas([['Más en su país', 'ficha, fotos y anuncios'], ['En más países', 'con su ficha y su tienda']], [['Una variación', 'otro color o tamaño'], ['Un complemento', 'se compra con el primero'], ['Otro producto', 'de su tienda o su fábrica']], ['Después se juntan:', 'el producto nuevo también sale a otros países'])
F.palancasarbitraje = () => palancas([['Más Buy Box', 'precio, coste y entrega'], ['En más países', 'con la marca autorizada']], [['Más referencias', 'de lo que ya tiene'], ['Más de sus marcas', 'lo que aún no compra'], ['Marcas nuevas', 'otros proveedores']], ['Después se juntan:', 'cada marca nueva se mira en todos los países'])

export const HAY_FIGURA = (id: string) => id in F
export const figura = (id: string) => (F[id] ? F[id]().replaceAll('@@', `sop-${id}`) : '')
