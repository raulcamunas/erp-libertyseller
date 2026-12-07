/**
 * PRUEBAS DE CREAR BRANDS Y DISPLAY (lib/ads/sbsd-crear-calculo.ts) y de cómo se lee un recurso de la biblioteca de Amazon (sbsd-crear.ts · recursoDe).
 *   npx tsx lib/ads/sbsd-crear-calculo.prueba.ts
 */
import { asinsDeTexto, esAsin, expresionesSd, hoyParaDisplay, keywordsDeTexto, nombreSbSd, planSb, planSd, sugerenciasDeTerminos, yaHayCampana, type OpcionesSb } from './sbsd-crear-calculo'
import { recursoDe } from './sbsd-crear'

let fallos = 0
const ok = (n: string, bien: boolean, d = '') => {
  if (!bien) fallos++
  console.log(`  ${bien ? 'OK   ' : 'FALLA'} ${n}${bien || !d ? '' : ` -> ${d}`}`)
}

const prod = { asin: 'B0FK5X28D6', sku: 'T7-0CG9-DSP7', resumen: 'Dios Hitler y Gandhi' }

console.log('Nombre y ASIN')
ok('nomenclatura', nombreSbSd(prod, 'SB VIDEO') === 'B0FK5X28D6 | T7-0CG9-DSP7 | Dios Hitler y Gandhi | SB VIDEO')
ok('recorta el resumen, nunca el rol', (() => {
  const n = nombreSbSd({ ...prod, resumen: 'x'.repeat(200) }, 'SD REMARKETING')
  return n.length === 128 && n.endsWith('| SD REMARKETING') && n.startsWith('B0FK5X28D6 |')
})())
ok('ASIN válido', esAsin('b0fk5x28d6') && !esAsin('1234567890') && !esAsin('B0FK5X28D'))
const la = asinsDeTexto('B0AAAAAAAA, b0aaaaaaaa\nB0BBBBBBBB  hola')
ok('ASIN del texto: sin repetir y con descartados', la.asins.join() === 'B0AAAAAAAA,B0BBBBBBBB' && la.descartados.join() === 'HOLA')

console.log('Keywords del formulario')
const kw = keywordsDeTexto('Juego de Mesa  Adultos\njuego de mesa adultos | frase\njuego de mesa adultos\ncartas | amplia\nalgo | rara\n\n', 'exact')
ok('concordancia por defecto y por línea', kw.keywords.length === 3 && kw.keywords[0].coincidencia === 'exact' && kw.keywords[1].coincidencia === 'phrase' && kw.keywords[2].coincidencia === 'broad', JSON.stringify(kw))
ok('minúsculas y espacios', kw.keywords[0].texto === 'juego de mesa adultos')
ok('concordancia desconocida, descartada', kw.descartadas.length === 1 && kw.descartadas[0].startsWith('algo'))
ok('más de 10 palabras, descartada', keywordsDeTexto('a b c d e f g h i j k', 'exact').keywords.length === 0)

console.log('Brands')
const baseSb: OpcionesSb = {
  rol: 'SB VIDEO',
  formato: 'coleccion',
  presupuestoDiario: 10,
  puja: 0.8,
  brandEntityId: 'ENTITY123',
  marca: 'Tapas Party',
  logoAssetId: null,
  titular: 'El juego que rompe el hielo',
  videoAssetId: 'amzn1.assetlibrary.asset1.abc:version_v1',
  asinsColeccion: [],
  urlTienda: null,
  keywords: [{ texto: 'juego de mesa adultos', coincidencia: 'exact' }],
  asinsObjetivo: [],
}
const v = planSb(prod, baseSb)
ok('SB VIDEO es siempre vídeo', v.ok && v.plan.formato === 'video' && v.plan.videoAssetId === baseSb.videoAssetId, JSON.stringify(v))
ok('SB VIDEO sin vídeo, no', !planSb(prod, { ...baseSb, videoAssetId: null }).ok)
ok('sin marca, no', !planSb(prod, { ...baseSb, brandEntityId: '' }).ok)
ok('titular de más de 50, no', !planSb(prod, { ...baseSb, titular: 'x'.repeat(51) }).ok)
ok('puja mayor que el presupuesto, no', !planSb(prod, { ...baseSb, puja: 20 }).ok)
ok('sin keywords, no', !planSb(prod, { ...baseSb, keywords: [] }).ok)
const col = { ...baseSb, rol: 'SB CATEGORIA' as const, formato: 'coleccion' as const, logoAssetId: 'LOGO1' }
ok('colección sin Tienda y con 1 producto, no', !planSb(prod, col).ok)
const c3 = planSb(prod, { ...col, asinsColeccion: ['B0BBBBBBBB', 'B0CCCCCCCC', 'B0FK5X28D6'] })
ok('colección con 3: el anunciado primero y sin repetir', c3.ok && c3.plan.asinsColeccion.join() === 'B0FK5X28D6,B0BBBBBBBB,B0CCCCCCCC', JSON.stringify(c3))
const cT = planSb(prod, { ...col, urlTienda: 'https://www.amazon.es/stores/TapasParty/page/ABC' })
ok('colección con Tienda: basta 1 producto', cT.ok && cT.plan.asinsColeccion.length === 1)
ok('una Tienda que no es de Amazon, no', !planSb(prod, { ...col, urlTienda: 'https://ejemplo.com/tienda' }).ok)
ok('colección sin logo, no', !planSb(prod, { ...col, logoAssetId: null, urlTienda: 'https://www.amazon.es/stores/x' }).ok)
const at = planSb(prod, { ...col, rol: 'SB ATAQUE', urlTienda: 'https://www.amazon.es/stores/x', asinsObjetivo: ['B0RIVAL001', 'B0FK5X28D6'] })
ok('ataque: ASIN rivales, sin el propio y sin keywords', at.ok && at.plan.asinsObjetivo.join() === 'B0RIVAL001' && at.plan.keywords.length === 0, JSON.stringify(at))
ok('ataque sin ASIN, no', !planSb(prod, { ...col, rol: 'SB ATAQUE', urlTienda: 'https://www.amazon.es/stores/x', asinsObjetivo: [] }).ok)

console.log('Display')
const rem = planSd(prod, { rol: 'SD REMARKETING', presupuestoDiario: 5, puja: 0.5, asinsObjetivo: [], dias: NaN })
ok('remarketing: audiencia de vistas a 30 días, T00030, conversiones', rem.ok && rem.plan.tactica === 'T00030' && rem.plan.optimizacion === 'conversions' && rem.plan.dias === 30 && JSON.stringify(rem.plan.expresiones) === JSON.stringify(expresionesSd('SD REMARKETING', [], 30)), JSON.stringify(rem))
ok('remarketing a 365 días, no (vistas: hasta 90)', !planSd(prod, { rol: 'SD REMARKETING', presupuestoDiario: 5, puja: 0.5, asinsObjetivo: [], dias: 365 }).ok)
const rec = planSd(prod, { rol: 'SD RECOMPRA', presupuestoDiario: 5, puja: 0.5, asinsObjetivo: [], dias: 180 })
ok('recompra: compras a 180 días', rec.ok && (rec.plan.expresiones[0][0] as { type: string }).type === 'purchases' && rec.plan.dias === 180)
const def = planSd(prod, { rol: 'SD DEFENSA', presupuestoDiario: 5, puja: 0.5, asinsObjetivo: ['B0PROPIO01', 'B0FK5X28D6'], dias: 0 }, ['B0PROPIO01'])
ok('defensa: en las fichas propias, T00020, clics', def.ok && def.plan.tactica === 'T00020' && def.plan.optimizacion === 'clicks' && def.plan.expresiones.length === 1, JSON.stringify(def))
const atq = planSd(prod, { rol: 'SD ATAQUE', presupuestoDiario: 5, puja: 0.5, asinsObjetivo: ['B0PROPIO01', 'B0RIVAL001'], dias: 0 }, ['B0PROPIO01'])
ok('ataque: fuera los ASIN propios', atq.ok && atq.plan.asinsObjetivo.join() === 'B0RIVAL001')
ok('ataque solo con propios, no', !planSd(prod, { rol: 'SD ATAQUE', presupuestoDiario: 5, puja: 0.5, asinsObjetivo: ['B0PROPIO01'], dias: 0 }, ['B0PROPIO01']).ok)

console.log('Sugerencias desde Products')
const sug = sugerenciasDeTerminos(
  [
    { termino: 'juegos de mesa adultos', campana: 'B0FK5X28D6 | S | J | MANUAL AMPLIA', clics: 10, pedidos: 2, ventas: 40 },
    { termino: 'Juegos de  mesa adultos', campana: 'B0FK5X28D6 | S | J | AUTO RADAR', clics: 3, pedidos: 1, ventas: 20 },
    { termino: 'cartas', campana: 'B0FK5X28D6 | S | J | AUTO RADAR', clics: 30, pedidos: 0, ventas: 0 },
    { termino: 'b0rival001', campana: 'B0FK5X28D6 | S | J | AUTO RADAR', clics: 5, pedidos: 1, ventas: 20 },
    { termino: 'b0propio01', campana: 'B0FK5X28D6 | S | J | AUTO RADAR', clics: 9, pedidos: 3, ventas: 60 },
    { termino: 'otra cosa', campana: 'B0OTROXXXX | S | J | AUTO RADAR', clics: 9, pedidos: 3, ventas: 60 },
  ],
  'B0FK5X28D6',
  ['B0PROPIO01']
)
ok('keywords con pedidos, juntas', sug.keywords.length === 1 && sug.keywords[0].pedidos === 3, JSON.stringify(sug))
ok('ASIN rivales sin los propios ni otros productos', sug.asinsCompetencia.length === 1 && sug.asinsCompetencia[0].asin === 'B0RIVAL001')

console.log('Ya existe')
const lista = [
  { nombre: 'B0FK5X28D6 | T7 | Dios | SB VÍDEO', estado: 'ENABLED' },
  { nombre: 'B0FK5X28D6 | T7 | Dios | SD REMARKETING', estado: 'ARCHIVED' },
]
ok('con tilde también cuenta', yaHayCampana(lista, 'b0fk5x28d6', 'SB VIDEO'))
ok('archivada no cuenta', !yaHayCampana(lista, 'B0FK5X28D6', 'SD REMARKETING'))
ok('fecha de Display en Madrid', hoyParaDisplay(new Date('2026-12-07T23:30:00Z')) === '20261208')

console.log('Recursos de la biblioteca de Amazon')
const r1 = recursoDe({ assetId: 'amzn1.assetlibrary.asset1.abc', name: 'Vídeo 1', assetVersionList: [{ version: 'version_v1', url: 'https://x/v.mp4', approvalStatus: 'APPROVED' }] })
ok('id con versión, url y estado', r1?.id === 'amzn1.assetlibrary.asset1.abc:version_v1' && r1.url === 'https://x/v.mp4' && r1.estado === 'APPROVED', JSON.stringify(r1))
const r2 = recursoDe({ assetGlobal: { assetId: 'amzn1.assetlibrary.asset1.def', name: 'Logo' }, assetVersionList: [{ version: 'v2', storageLocationUrls: { defaultUrl: 'https://x/l.png' } }] })
ok('forma anidada; versión sin prefijo', r2?.id === 'amzn1.assetlibrary.asset1.def:version_v2' && r2.nombre === 'Logo' && r2.url === 'https://x/l.png', JSON.stringify(r2))
ok('logo de la Tienda (assetID)', recursoDe({ assetID: 'amzn1.assetlibrary.asset1.ghi', url: 'https://x/t.png', name: 'logo' })?.id === 'amzn1.assetlibrary.asset1.ghi')
ok('sin id, nada', recursoDe({ name: 'x' }) === null)

console.log(fallos === 0 ? '\nTODO BIEN' : `\n${fallos} FALLO(S)`)
process.exit(fallos === 0 ? 0 : 1)
