import { anunciosQueFaltan, asinsPropios, MAX_VARIANTES, stockDeFamilias, variantesDeFila, variantesDesde } from './variantes'

let fallos = 0
const ok = (n: string, bien: boolean, d = '') => {
  if (!bien) fallos++
  console.log(`  ${bien ? 'OK   ' : 'FALLA'} ${n}${bien || !d ? '' : ` -> ${d}`}`)
}

/** Variantes = otros colores dentro de las campañas del producto. Lo que duele si falla: guardar basura, frenar el producto por un color agotado o duplicar anuncios */

const principal = { asin: 'B0GTMVGJXP', sku: 'SBB-VERDE' }

console.log('\n=== lo que llega del formulario ===')
{
  const r = variantesDesde([{ asin: ' b0gtmvgjxq ', sku: ' SBB-GRIS ' }, { asin: 'B0GTMVGJXR', sku: 'SBB-ROSA' }], principal)
  ok('ASIN en mayúsculas y SKU recortado', r.ok && r.variantes[0].asin === 'B0GTMVGJXQ' && r.variantes[0].sku === 'SBB-GRIS', JSON.stringify(r))
  const rep = variantesDesde([{ asin: 'B0GTMVGJXQ', sku: 'SBB-GRIS' }, { asin: 'B0GTMVGJXQ', sku: 'OTRO' }, { asin: 'B0GTMVGJXS', sku: 'SBB-GRIS' }], principal)
  ok('sin repetidos por ASIN ni por SKU', rep.ok && rep.variantes.length === 1, JSON.stringify(rep))
  const propio = variantesDesde([{ asin: 'B0GTMVGJXP', sku: 'SBB-VERDE' }, { asin: 'B0GTMVGJXQ', sku: 'SBB-VERDE' }], principal)
  ok('el propio producto no es variante de sí mismo', propio.ok && propio.variantes.length === 0)
  ok('ASIN inválido → error, no se guarda a medias', !variantesDesde([{ asin: 'XYZ', sku: 'A' }], principal).ok)
  ok('sin SKU → error', !variantesDesde([{ asin: 'B0GTMVGJXQ', sku: '' }], principal).ok)
  ok('filas vacías se ignoran', (() => { const x = variantesDesde([{ asin: '', sku: '' }], principal); return x.ok && x.variantes.length === 0 })())
  ok('sin campo → lista vacía', (() => { const x = variantesDesde(undefined, principal); return x.ok && x.variantes.length === 0 })())
  const muchas = Array.from({ length: MAX_VARIANTES + 1 }, (_, i) => ({ asin: `B0${String(i).padStart(8, '0')}`, sku: `S${i}` }))
  ok(`más de ${MAX_VARIANTES} → error`, !variantesDesde(muchas, principal).ok)
  ok('lo guardado raro se descarta al leer', variantesDeFila([{ asin: 'B0GTMVGJXQ', sku: 'A' }, { asin: 1 }, null, 'x']).length === 1 && variantesDeFila(null).length === 0)
}

console.log('\n=== ASIN propios ===')
{
  const s = asinsPropios([{ asin: 'b0gtmvgjxp', variantes: [{ asin: 'B0GTMVGJXQ', sku: 'G' }] }, { asin: 'B0DJQ1XJ43' }])
  ok('productos y variantes, en mayúsculas', s.has('B0GTMVGJXP') && s.has('B0GTMVGJXQ') && s.has('B0DJQ1XJ43') && s.size === 3)
}

console.log('\n=== stock de la familia ===')
{
  const st = (stock: number | null, at: string | null, enCamino: number | null = null) => ({ stock, actualizadoAt: at, fuente: 'ES', enCamino })
  const porAsin = new Map([
    ['B0GTMVGJXP', st(0, '2026-12-11T08:00:00Z')],
    ['B0GTMVGJXQ', st(40, '2026-12-11T06:00:00Z', 10)],
    ['B0GTMVGJXR', st(null, null)],
    ['B0DJQ1XJ43', st(5, '2026-12-11T08:00:00Z')],
  ])
  const productos = [
    { asin: 'B0GTMVGJXP', variantes: [{ asin: 'B0GTMVGJXQ', sku: 'G' }, { asin: 'B0GTMVGJXR', sku: 'R' }] },
    { asin: 'B0DJQ1XJ43', variantes: [] },
  ]
  const r = stockDeFamilias(porAsin, productos)
  const f = r.get('B0GTMVGJXP')
  ok('el verde agotado y el gris con 40: el producto tiene 40', f?.stock === 40, JSON.stringify(f))
  ok('la fecha es la más vieja de los que tienen número', f?.actualizadoAt === '2026-12-11T06:00:00Z')
  ok('lo que está en camino se suma', f?.enCamino === 10)
  ok('la fuente dice que es una suma', /suma de 2 variantes/.test(f?.fuente ?? ''), f?.fuente)
  ok('cada variante sigue con su stock propio (pausar su anuncio)', r.get('B0GTMVGJXQ')?.stock === 40 && r.get('B0GTMVGJXR')?.stock === null)
  ok('sin variantes, igual que antes', r.get('B0DJQ1XJ43')?.stock === 5)
  const nada = stockDeFamilias(new Map([['B0GTMVGJXP', st(null, null)]]), productos)
  ok('sin número en ninguno, se deja null', nada.get('B0GTMVGJXP')?.stock === null)
  const todos0 = stockDeFamilias(new Map([['B0GTMVGJXP', st(0, '2026-12-11T08:00:00Z')], ['B0GTMVGJXQ', st(0, '2026-12-11T08:00:00Z')]]), productos)
  ok('todos los colores agotados: 0 (sí está sin stock)', todos0.get('B0GTMVGJXP')?.stock === 0)
}

console.log('\n=== qué anuncios faltan en cada grupo ===')
{
  const familia = [principal, { asin: 'B0GTMVGJXQ', sku: 'SBB-GRIS' }, { asin: 'B0GTMVGJXR', sku: 'SBB-ROSA' }]
  const grupos = [{ campaignId: 'c1', adGroupId: 'g1' }, { campaignId: 'c1', adGroupId: 'g2' }]
  const anuncios = [
    { adGroupId: 'g1', asin: 'B0GTMVGJXP', sku: 'SBB-VERDE', estado: 'ENABLED' },
    { adGroupId: 'g1', asin: 'B0GTMVGJXQ', sku: 'SBB-GRIS', estado: 'PAUSED' },
    { adGroupId: 'g1', asin: 'B0GTMVGJXR', sku: 'SBB-ROSA', estado: 'ARCHIVED' },
    { adGroupId: 'g2', asin: 'B0GTMVGJXP', sku: 'SBB-VERDE', estado: 'ENABLED' },
  ]
  const f = anunciosQueFaltan(grupos, anuncios, familia, 'seller')
  const clave = f.map((x) => `${x.adGroupId}:${x.variante.sku}`).sort().join(',')
  ok('faltan el rosa en g1 (archivado no cuenta) y gris+rosa en g2', clave === 'g1:SBB-ROSA,g2:SBB-GRIS,g2:SBB-ROSA', clave)
  ok('lo pausado no se duplica (alguien lo pausó)', !f.some((x) => x.adGroupId === 'g1' && x.variante.sku === 'SBB-GRIS'))
  const vendor = anunciosQueFaltan([{ campaignId: 'c1', adGroupId: 'g1' }], [{ adGroupId: 'g1', asin: 'B0GTMVGJXQ', sku: null, estado: 'ENABLED' }], familia, 'vendor')
  ok('proveedor (vendor): se compara por ASIN', vendor.map((x) => x.variante.asin).sort().join() === 'B0GTMVGJXP,B0GTMVGJXR')
}

console.log(fallos === 0 ? '\nTODO OK' : `\n${fallos} FALLOS`)
process.exit(fallos === 0 ? 0 : 1)
