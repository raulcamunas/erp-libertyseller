/**
 * PRUEBAS DEL COGS DESDE EL FICHERO DEL ERP: las unidades que dice el título (con títulos reales de Shoplamp) y qué se hace con cada coste.
 *   npx tsx lib/ventas/costes-erp.prueba.ts
 */
import { decidirCoste, unidadesDelTitulo } from './costes-erp'

let comprobaciones = 0
let fallos = 0
const igual = (n: string, a: unknown, b: unknown) => {
  comprobaciones++
  const bien = JSON.stringify(a) === JSON.stringify(b)
  if (!bien) fallos++
  console.log(`  ${bien ? 'OK   ' : 'FALLA'} ${n}${bien ? '' : ` -> ${JSON.stringify(a)}`}`)
}
const u = (t: string) => unidadesDelTitulo(t).unidades

console.log('Packs que dice el título (títulos reales de Shoplamp)')
igual('PACK X 50', u('PACK X 50 Portalámparas casquillos GU10 para bombillas halogenas hasta 100W'), 50)
igual('PACK X 30', u('PACK X 30 Portalámparas casquillos GU10 para bombillas halogenas hasta 100W y bombilla led'), 30)
igual('Pack 25x Tubo', u('Bellight Pack 25x Tubo Fluorescente T8 36W | 6500K 865 Luz Fría Industrial'), 25)
igual('Pack de 6 bombillas', u('Pack de 6 bombillas mr16 50w gu5.3 12v,ojos de buey de bajo consumo'), 6)
igual('Pack de 2×20W (el 20 son vatios)', u('ASPECTEK Tubos de Luz UV de Repuesto para Matainsectos 40W, Pack de 2×20W | Recambio para lámparas'), 2)
igual('Lote de 5', u('Osram – Lote de 5 bombillas halógenas CERAM ECO 150 W 230 V B15d 2870'), 5)
igual('Paquete de 2', u('ASPECTEK Foco de Repuesto UV para insecticida AC220, 240 V 10 W, Paquete de 2'), 2)
igual('1 paquete con 25 ud', u('Philips M286352 - Cebador fluorescente s-10 4-65w, 1 paquete con 25 ud'), 25)
igual('Caja 25 unds', u('Bellight CEBADOR S2 para Flourescentes 120/230V 4-22W Caja 25 unds sustituto'), 25)
igual('(10 unidades)', u('OSRAM ESB 64250 HLX (10 unidades)'), 10)
igual('10 pcs', u('10 pcs Dulux DE 18 Watt 840 840840 4 P G24q-2 Bombillas - Osram'), 10)
igual('6 unidades', u('64425 S AX 20 W 12 V G4 FS1 Osram 6 unidades'), 6)
igual('25er Pack', u('Osram cebadores - Cebador st151 25er pack'), 25)

console.log('Lo que NO es un pack')
igual('medidas «11,3 x 6,4 x 6,4 cm»', u('SYLVANIA Toledo - Molde de lágrima satinado, E27, 11,3 x 6,4 x 6,4 cm'), 1)
igual('«X 20 Watt»', u('Sylvania Halogenlampe Sp/Es X 20 Watt 50 mm 22301'), 1)
igual('«1 Stück»', u('Leuchtstofflampe T5 FQ 54 Watt 840 HO - Osram, 1 Stück'), 1)
igual('«lote de 1»', u('Tubo fluorescente Osram DULUX T/E 42 W/840 PLUS GX24Q, lote de 1'), 1)
igual('sin nada', u('Osram 64250 HLX Lámparas halógenas de baja tensión sin reflector'), 1)
igual('«1906_Lamps_LED»', u('1906_Lamps_LED'), 1)
igual('vacío', u(''), 1)
igual('«2TUBOS» de una regleta es una', u('REGLETA LED 16W 1800LM 4000K IP20 2TUBOS'), 1)
igual('«con 2 Tubos» es una bombilla', u('Osram Bombilla de bajo Consumo con 2 Tubos, Casquillo de 2 Pines'), 1)
igual('«2 en 1» no es nada', u('Lámpara 2 en 1 de techo'), 1)
igual('dos cantidades: dudoso', unidadesDelTitulo('Pack de 2 cajas, 10 unidades cada una').dudoso, true)

console.log('Qué se hace con cada coste')
igual('suelto, nuevo', decidirCoste({ costeUnidad: 2.05, titulo: 'COMPACTA PLS', precio: 16.49, actual: null, aMano: false }), { coste: 2.05, que: 'nuevo', unidades: 1, motivo: null })
igual('suelto, cambia (2,70 → 2,05)', decidirCoste({ costeUnidad: 2.05, titulo: '1906_Lamps_LED', precio: 16.49, actual: 2.7, aMano: false }).que, 'cambia')
igual('redondeo a céntimos (2,14045 → 2,14 = igual)', decidirCoste({ costeUnidad: 2.14045, titulo: 'x', precio: 9, actual: 2.14, aMano: false }).que, 'igual')
igual('pack de 25: 0,35148 × 25 = 8,79', decidirCoste({ costeUnidad: 0.35148, titulo: '1 paquete con 25 ud', precio: 24.9, actual: 8.79, aMano: false }), { coste: 8.79, que: 'igual', unidades: 25, motivo: null })
igual('pack de 25 que cambia: dice por qué', decidirCoste({ costeUnidad: 0.35148, titulo: '1 paquete con 25 ud', precio: 24.9, actual: 0.35, aMano: false }).motivo, 'Pack de 25 («paquete con 25»)')
igual('«G24q-2 Bombillas» no son 2', u('Osram Dulux D/E 18W G24q-2 Bombillas'), 1)
igual('pack que pasaría del precio: revisar, no se escribe', decidirCoste({ costeUnidad: 2.75, titulo: 'Osram LUMILUX T5 HO - Lámpara fluorescente, G5 54 W/865, 20 unidades', precio: 7.5, actual: 2.75, aMano: false }).que, 'revisar')
igual('… y sin coste que escribir', decidirCoste({ costeUnidad: 2.75, titulo: '20 unidades', precio: 7.5, actual: 2.75, aMano: false }).coste, null)
igual('pack sin precio conocido: se multiplica', decidirCoste({ costeUnidad: 0.62, titulo: 'Pack 25x Tubo', precio: null, actual: null, aMano: false }).coste, 15.5)
igual('a mano: se respeta', decidirCoste({ costeUnidad: 3.95, titulo: 'Lote de 5', precio: 40, actual: 12.6, aMano: true }).que, 'a mano')
igual('título dudoso: revisar', decidirCoste({ costeUnidad: 1, titulo: 'Pack de 2 cajas, 10 unidades cada una', precio: 40, actual: null, aMano: false }).que, 'revisar')

console.log(`\n${comprobaciones - fallos}/${comprobaciones} bien`)
if (fallos > 0) process.exit(1)
