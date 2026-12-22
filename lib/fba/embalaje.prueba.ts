import { readFileSync, readdirSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { LibroError, abrir, buscarHoja, cadenasCompartidas, decode, leerCelda } from '@/lib/fba/libro'
import { rellenarEmbalaje, type CajaParaPlantilla } from '@/lib/fba/embalaje'

let fallos = 0
const ok = (n: string, bien: boolean, d = '') => {
  if (!bien) fallos++
  console.log(`  ${bien ? 'OK   ' : 'FALLA'} ${n}${bien || !d ? '' : ` -> ${d}`}`)
}

/**
 * EL EMBALAJE, CONTRA LAS PLANTILLAS DE VERDAD Y DE VARIOS TAMAÑOS.
 *
 * Lo único que de verdad hay que demostrar aquí es que el generador encuentra el
 * bloque de peso y medidas EN CADA TAMAÑO de plantilla. Ese bloque se mueve con
 * el número de referencias —fila 9 con 1 SKU, 31 con 23, 58 con 50, 91 con 83— y
 * el procedimiento que se sigue a mano lo tiene clavado en la 31, así que falla
 * en todas menos en la de 23. Con una sola plantilla de prueba esto no se ve.
 */
const DESCARGAS = join(homedir(), 'Downloads')

function plantillasDeEmbalaje(): string[] {
  let ficheros: string[] = []
  try {
    ficheros = readdirSync(DESCARGAS).filter((f) => f.endsWith('.xlsx'))
  } catch {
    return []
  }
  const porTamano = new Map<number, string>()
  for (const f of ficheros) {
    try {
      const paquete = abrir(readFileSync(join(DESCARGAS, f)), f)
      const hoja = buscarHoja(paquete, ['Información de embalaje'])
      if (!hoja) continue
      const xml = decode(paquete[hoja.ruta])
      const compartidas = cadenasCompartidas(paquete)
      let n = 0
      while (leerCelda(xml, `A${6 + n}`, compartidas).trim()) n += 1
      // Una por tamaño distinto: lo que se prueba es la geometría, no el fichero
      if (n > 0 && !porTamano.has(n)) porTamano.set(n, f)
    } catch {
      /* no es una plantilla de embalaje */
    }
  }
  return [...porTamano.entries()].sort((a, b) => a[0] - b[0]).map(([n, f]) => `${n}|${f}`)
}

const encontradas = plantillasDeEmbalaje()
if (encontradas.length === 0) {
  console.log('\n  (saltada: no hay ninguna plantilla de embalaje en ~/Downloads)\n')
  process.exit(0)
}

console.log(`\n=== ${encontradas.length} tamaños distintos de plantilla ===`)
for (const entrada of encontradas) {
  const [nTexto, fichero] = entrada.split('|')
  const nSku = Number(nTexto)
  const bytes = readFileSync(join(DESCARGAS, fichero))

  // Los SKU de verdad de ESA plantilla, para que el cruce por nombre case
  const paquete = abrir(bytes, fichero)
  const hoja = buscarHoja(paquete, ['Información de embalaje'])!
  const xml = decode(paquete[hoja.ruta])
  const compartidas = cadenasCompartidas(paquete)
  const skus: Array<{ sku: string; previstas: number }> = []
  for (let i = 0; i < nSku; i += 1) {
    const f = 6 + i
    skus.push({
      sku: leerCelda(xml, `A${f}`, compartidas).trim(),
      previstas: Number(leerCelda(xml, `J${f}`, compartidas)) || 0,
    })
  }

  // Todo en una caja: lo que se prueba es la geometría, no el reparto
  const cajas: CajaParaPlantilla[] = [
    {
      numero: 1,
      pesoKg: 19.8,
      anchoCm: 40,
      largoCm: 60,
      altoCm: 60,
      contenido: skus.filter((s) => s.previstas > 0).map((s) => ({ sku: s.sku, unidades: s.previstas })),
    },
  ]

  try {
    const r = rellenarEmbalaje(bytes, cajas)
    const esperadas = skus.reduce((s, x) => s + x.previstas, 0)
    console.log(`\n  ${nSku} referencias — ${fichero.slice(0, 40)}`)
    console.log(`     peso/medidas en ${unidadesTexto(r)} · ${r.cajas} caja · ${r.unidades} unidades`)
    ok(`    ${nSku} SKU: cuadra con lo previsto`, r.descuadres.length === 0, JSON.stringify(r.descuadres.slice(0, 3)))
    ok(`    ${nSku} SKU: mete todas las unidades`, r.unidades === esperadas, `${r.unidades} de ${esperadas}`)
    ok(`    ${nSku} SKU: avisa de la caja de 19,8 kg`, r.pesadas.length === 1, JSON.stringify(r.pesadas))
    ok(`    ${nSku} SKU: el fichero tiene contenido`, r.xlsx.byteLength > 5000, `${r.xlsx.byteLength}`)
  } catch (e) {
    ok(`    ${nSku} SKU: se genera`, false, String(e))
  }
}

function unidadesTexto(r: { unidadPeso: string; unidadMedida: string }) {
  return `${r.unidadPeso}/${r.unidadMedida}`
}

console.log('\n=== se niega en vez de romper el fichero ===')
const [primero] = encontradas
const bytes = readFileSync(join(DESCARGAS, primero.split('|')[1]))
try {
  rellenarEmbalaje(bytes, [
    { numero: 1, pesoKg: 1, anchoCm: 1, largoCm: 1, altoCm: 1, contenido: [{ sku: 'NO-EXISTE/99', unidades: 2 }] },
  ])
  ok('un SKU que no está en la plantilla se rechaza', false)
} catch (e) {
  ok('un SKU que no está en la plantilla se rechaza', e instanceof LibroError, String(e).slice(0, 90))
}
try {
  rellenarEmbalaje(bytes, [{ numero: 1, pesoKg: 1, anchoCm: 1, largoCm: 1, altoCm: 1, contenido: [] }])
  ok('sin ninguna caja con contenido, se niega', false)
} catch (e) {
  ok('sin ninguna caja con contenido, se niega', e instanceof LibroError)
}
try {
  const c = (numero: number) => ({ numero, pesoKg: 1, anchoCm: 1, largoCm: 1, altoCm: 1, contenido: [{ sku: 'X', unidades: 1 }] })
  rellenarEmbalaje(bytes, [c(1), c(3), c(4)])
  ok('cajas 1, 3 y 4 (falta la 2): se niega con un motivo claro', false)
} catch (e) {
  ok('cajas 1, 3 y 4 (falta la 2): se niega con un motivo claro', e instanceof LibroError && /caja 2/.test(String(e)), String(e).slice(0, 120))
}
try {
  const muchas: CajaParaPlantilla[] = Array.from({ length: 60 }, (_, i) => ({
    numero: i + 1, pesoKg: 1, anchoCm: 1, largoCm: 1, altoCm: 1,
    contenido: [{ sku: 'x', unidades: 1 }],
  }))
  rellenarEmbalaje(bytes, muchas)
  ok('más cajas de las que caben, se niega', false)
} catch (e) {
  ok('más cajas de las que caben, se niega', e instanceof LibroError, String(e).slice(0, 80))
}

console.log('\n=== grupos de paquetes: una plantilla por grupo (22 dic 2026) ===')
{
  const p = abrir(bytes, 'g')
  const h = buscarHoja(p, ['Información de embalaje'])!
  const x = decode(p[h.ruta])
  const cc = cadenasCompartidas(p)
  const skuA = leerCelda(x, 'A6', cc).trim()
  const caja = (numero: number, contenido: Array<{ sku: string; unidades: number }>, pesoKg = 7): CajaParaPlantilla => ({ numero, pesoKg, anchoCm: 40, largoCm: 50, altoCm: 50, contenido })
  // Las cajas 1 y 2 son de otro grupo (no están en la plantilla); la 3, de este
  try {
    const r = rellenarEmbalaje(bytes, [caja(1, [{ sku: 'SOPORTE-OTRO-GRUPO', unidades: 3 }]), caja(2, [{ sku: 'SOPORTE-OTRO-GRUPO', unidades: 3 }], 16), caja(3, [{ sku: skuA, unidades: 24 }])])
    ok('solo entra la caja de su grupo', r.cajas === 1 && r.unidades === 24 && r.numeros.join() === '3', JSON.stringify([r.cajas, r.unidades, r.numeros]))
    ok('dice qué cajas son de otro grupo', r.otroGrupo.cajas === 2 && r.otroGrupo.numeros.join() === '1,2' && r.otroGrupo.skus.join() === 'SOPORTE-OTRO-GRUPO', JSON.stringify(r.otroGrupo))
    ok('la caja pesada de otro grupo no se avisa aquí', r.pesadas.length === 0, JSON.stringify(r.pesadas))
    ok('trae los SKU de la plantilla', r.skusPlantilla.includes(skuA))
    // La caja 3 del encaje va en la PRIMERA columna de la plantilla, y el número de cajas es 1
    const q = abrir(r.xlsx, 'r')
    const xr = decode(q[buscarHoja(q, ['Información de embalaje'])!.ruta])
    ok('la caja 3 va en la primera columna (M)', Number(leerCelda(xr, 'M6', cadenasCompartidas(q))) === 24, leerCelda(xr, 'M6', cadenasCompartidas(q)))
    ok('el número de cajas de la plantilla es 1', Number(leerCelda(xr, 'M3', cadenasCompartidas(q))) === 1, leerCelda(xr, 'M3', cadenasCompartidas(q)))
  } catch (e) {
    ok('una plantilla de un grupo se rellena con sus cajas', false, String(e).slice(0, 160))
  }
  try {
    rellenarEmbalaje(bytes, [caja(1, [{ sku: skuA, unidades: 2 }, { sku: 'SOPORTE-OTRO-GRUPO', unidades: 1 }])])
    ok('una caja con productos de dos grupos se niega', false)
  } catch (e) {
    ok('una caja con productos de dos grupos se niega', e instanceof LibroError && /caja 1/.test(String(e)) && /SOPORTE-OTRO-GRUPO/.test(String(e)), String(e).slice(0, 140))
  }
}

console.log(fallos === 0 ? '\nTODO BIEN\n' : `\n${fallos} FALLOS\n`)
if (fallos > 0) process.exit(1)
