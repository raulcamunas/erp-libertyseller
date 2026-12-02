/**
 * Pruebas de los idiomas de las imágenes.
 *   npx tsx lib/imagenes-listing/idiomas.prueba.ts
 */
import { aplicarTextos, demasiadoLargo, esRutaDeTexto, pendientes, separarEdicion, textosTraducibles, textosVacios } from './idiomas'
import type { Plan } from './tipos'

let fallos = 0
let comprobaciones = 0
const ok = (n: string, bien: boolean, d = '') => {
  comprobaciones++
  if (!bien) fallos++
  console.log(`  ${bien ? 'OK   ' : 'FALLA'} ${n}${bien || !d ? '' : ` -> ${d}`}`)
}

const plan = {
  fotos: [{ archivo: 'f1', tipo: 'producto', que_muestra: 'La chaira' }],
  producto: { nombre: 'Chaira', marca: 'Montevalle', que_es: 'Una chaira', hechos: ['30 cm'], comprador: 'x', dudas_del_comprador: [], producto_en: 'a', como_se_usa_en: 'b', errores_de_uso_en: 'c', bodegon_en: 'd', otras_marcas_impresas: [] },
  marca: { pareja: 'p', titulos_en_mayusculas: false, colores: { oscuro: '#000', acento: '#f00', claro: '#fff' }, estilo_foto_en: 'e', tono: 't', sello: { linea1: 'Acero', linea2: 'Forjado', linea3: 'Desde 1920' } },
  foto1: { principal: 'f1', extras: [] },
  foto2: { titular: 'El filo, listo para cocinar', subtitulo: 'Asienta el filo entre usos', beneficios: [{ icono: 'cocina', titulo: 'Estrías', texto: 'Recorren la varilla' }, { icono: 'mano', titulo: 'Guarda', texto: '' }], escena_en: 'a kitchen', texto_arriba: true },
  foto3: { titular: 'Cada parte', subtitulo: 's', etiquetas: [{ texto: 'Mango', detalle: 'De madera', foto: 'f1', caja: [0, 0, 1, 1] }], datos: [{ icono: 'medida', valor: '30 cm', etiqueta: 'de varilla' }] },
  aplus4: { titular: 'Lo que te preguntas', preguntas: [{ pregunta: '¿Sirve para cerámica?', respuesta: 'No: es de acero.' }] },
} as unknown as Plan

console.log('\n=== qué se traduce ===')
const t = textosTraducibles(plan)
const rutas = t.map(([r]) => r)
ok('los titulares y textos', rutas.includes('foto2.titular') && rutas.includes('foto2.beneficios.0.texto') && rutas.includes('aplus4.preguntas.0.respuesta'), rutas.join(' '))
ok('el sello', rutas.includes('marca.sello.linea3'))
ok('ni iconos, ni fotos, ni cajas, ni escenas', !rutas.some((r) => /icono|\.foto$|caja|_en|texto_arriba/.test(r)), rutas.join(' '))
ok('ni lo del producto (no sale en las imágenes)', !rutas.some((r) => r.startsWith('producto') || r.startsWith('fotos') || r.startsWith('foto1')))
ok('los vacíos no', !rutas.includes('foto2.beneficios.1.texto'))
ok('una cifra con unidad sí (se adapta la puntuación)', rutas.includes('foto3.datos.0.valor'))

console.log('\n=== rutas válidas ===')
ok('texto de una imagen', esRutaDeTexto('foto5.filas.2.suyo'))
ok('sello', esRutaDeTexto('marca.sello.linea1'))
ok('no: la escena', !esRutaDeTexto('foto2.escena_en'))
ok('no: un icono', !esRutaDeTexto('foto2.beneficios.0.icono'))
ok('no: la marca o el producto', !esRutaDeTexto('marca.pareja') && !esRutaDeTexto('producto.nombre'))
ok('no: prototipos', !esRutaDeTexto('foto2.__proto__.x') && !esRutaDeTexto('foto2.constructor'))

console.log('\n=== poner un idioma encima ===')
const fr = aplicarTextos(plan, { 'foto2.titular': 'Le fil, prêt à cuisiner', 'foto2.beneficios.0.titulo': 'Stries', 'foto2.escena_en': 'HACK', 'foto9.titular': 'x', 'foto2.beneficios.7.titulo': 'x' })
ok('cambia lo traducido', fr.foto2.titular === 'Le fil, prêt à cuisiner' && fr.foto2.beneficios[0].titulo === 'Stries')
ok('lo demás sigue en español', fr.foto2.subtitulo === 'Asienta el filo entre usos')
ok('no toca la escena aunque se lo pidan', fr.foto2.escena_en === 'a kitchen')
ok('no crea rutas ni elementos', !('foto9' in fr) && fr.foto2.beneficios.length === 2)
ok('no cambia el original', plan.foto2.titular === 'El filo, listo para cocinar')

console.log('\n=== pendientes ===')
ok('sin traducir: todo', pendientes(plan, null).length === t.length)
const hecho = { textos: Object.fromEntries(t.map(([r, es]) => [r, `FR ${es}`])), ia: {}, origen: Object.fromEntries(t) }
ok('traducido entero: nada', pendientes(plan, hecho).length === 0)
const cambiado = { ...plan, foto2: { ...plan.foto2, subtitulo: 'Otro subtítulo' } } as Plan
ok('el español cambia: solo ese', JSON.stringify(pendientes(cambiado, hecho)) === JSON.stringify(['foto2.subtitulo']), pendientes(cambiado, hecho).join(' '))

console.log('\n=== editar en otro idioma ===')
{
  const vista = aplicarTextos(plan, hecho.textos)
  const editado = { ...vista, foto2: { ...vista.foto2, titular: 'Le fil, toujours prêt' } } as Plan
  const r = separarEdicion(plan, editado, hecho)
  ok('el texto va al francés', r.t.textos['foto2.titular'] === 'Le fil, toujours prêt' && JSON.stringify(r.cambiados) === '["foto2.titular"]', r.cambiados.join(' '))
  ok('el español no se toca', !r.cambioEs && r.planEs === plan)
}
{
  const vista = aplicarTextos(plan, hecho.textos)
  const editado = { ...vista, foto1: { principal: 'f2', extras: [] }, foto2: { ...vista.foto2, beneficios: [{ ...vista.foto2.beneficios[0], icono: 'estrella' }, vista.foto2.beneficios[1]] } } as Plan
  const r = separarEdicion(plan, editado, hecho)
  ok('la foto del producto y el icono van al español', r.cambioEs && r.planEs.foto1.principal === 'f2' && r.planEs.foto2.beneficios[0].icono === 'estrella')
  ok('y el español conserva sus textos', r.planEs.foto2.titular === plan.foto2.titular && r.planEs.foto2.beneficios[0].titulo === 'Estrías')
  ok('sin tocar los textos del francés', r.cambiados.length === 0)
}
{
  // Un texto pendiente (el español cambió) que la persona retoca a mano: queda al día
  const vista = aplicarTextos(cambiado, hecho.textos)
  const editado = { ...vista, foto2: { ...vista.foto2, subtitulo: 'Un autre sous-titre' } } as Plan
  const r = separarEdicion(cambiado, editado, hecho)
  ok('retocado a mano: ya no está pendiente', pendientes(cambiado, r.t).length === 0, pendientes(cambiado, r.t).join(' '))
}
{
  const vista = aplicarTextos(plan, hecho.textos)
  const editado = { ...vista, foto3: { ...vista.foto3, subtitulo: '' } } as Plan
  const r = separarEdicion(plan, editado, hecho)
  ok('vaciar un texto también cuenta', r.t.textos['foto3.subtitulo'] === '' && r.cambiados.includes('foto3.subtitulo'))
}
{
  const r = separarEdicion(plan, aplicarTextos(plan, {}), textosVacios())
  ok('sin traducción y sin tocar nada: nada cambia', r.cambiados.length === 0 && !r.cambioEs)
}

console.log('\n=== largo ===')
ok('un poco más largo cabe', !demasiadoLargo('El filo, listo para cocinar', 'Le fil, prêt pour la cuisine'))
ok('mucho más largo no', demasiadoLargo('El filo, listo para cocinar', 'Die Klinge ist jederzeit bereit für die anspruchsvolle Küche'))
ok('los cortos tienen margen', !demasiadoLargo('Mango', 'Handgriff'))

console.log(fallos === 0 ? `\nTODO BIEN (${comprobaciones} comprobaciones)\n` : `\n${fallos} FALLOS de ${comprobaciones} comprobaciones\n`)
if (fallos > 0) process.exit(1)
