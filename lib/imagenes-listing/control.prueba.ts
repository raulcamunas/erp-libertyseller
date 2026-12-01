/**
 * Pruebas del control de textos y de los colores de imágenes de listing (casos reales de las pruebas del 1 dic 2026: castañuelas Qbano, bombo, fuet).
 *   npx tsx lib/imagenes-listing/control.prueba.ts
 */
import { controlarTextos } from './control'
import { contraste, paletaLegible, partirTitular } from './estilos'
import type { Plan } from './tipos'

let fallos = 0
let comprobaciones = 0
const ok = (n: string, bien: boolean, d = '') => {
  comprobaciones++
  if (!bien) fallos++
  console.log(`  ${bien ? 'OK   ' : 'FALLA'} ${n}${bien || !d ? '' : ` -> ${d}`}`)
}

const base = (): Plan => ({
  fotos: [],
  producto: { nombre: 'Castañuelas', marca: 'Qbano', que_es: '', hechos: [], comprador: '', dudas_del_comprador: [], producto_en: '', como_se_usa_en: '', errores_de_uso_en: '', bodegon_en: '', otras_marcas_impresas: ['Triana Profesional'] },
  marca: { pareja: 'elegante', titulos_en_mayusculas: false, colores: { oscuro: '#2A1915', acento: '#B5523B', claro: '#F8F2EC' }, estilo_foto_en: '', tono: '', sello: { linea1: 'QBANO', linea2: 'RITMO EN', linea3: 'TUS MANOS' } },
  foto1: { principal: 'f1', extras: [] },
  foto2: { titular: 'Dos manos, un ritmo que contagia', subtitulo: '', beneficios: [], escena_en: '', texto_arriba: true },
  foto3: { titular: 'El carácter también está en el detalle', subtitulo: '', etiquetas: [{ texto: 'Cordón negro', detalle: 'Trenzado', foto: 'f1', caja: [0, 0, 1, 1] }], datos: [{ icono: 'ubicacion', valor: 'España', etiqueta: 'Fabricación' }] },
  foto4: { titular: 'Que se escuche tu baile', subtitulo: '', claves: [], escena_en: '', texto_arriba: true },
  foto5: { titular: 'Elige la pareja que quieres tocar', subtitulo: '', nosotros: 'Qbano', ellos: 'Castañuelas de juguete de plástico', filas: [{ nuestro: 'Marrón veteado', detalle: '', suyo: 'Acabado liso' }, { nuestro: 'Cordón', detalle: '', suyo: 'Lazada fina' }], generico_en: '' },
  foto6: { titular: 'Del pulgar al primer compás', subtitulo: '', pasos: [] },
  foto7: { titular: 'Abre la caja y empieza el ensayo', subtitulo: '', incluye: [{ cantidad: '2', pieza: 'Castañuelas', para_que: '' }], ideal_para: [] },
  aplus1: { titular: 'El compás tiene nombre: Qbano', subtitulo: '', datos: [{ valor: 'España', etiqueta: 'Fabricación' }] },
  aplus2: { titular: 'Así nace el toque entre tus dedos', pilares: [] },
  aplus3: { titular: 'Una presencia que acompaña el baile', texto: '', puntos: [], escena_en: '' },
  aplus4: { titular: 'Tu próxima práctica empieza sin dudas', preguntas: [] },
})

console.log('\n=== un plan limpio no tiene fallos ===')
ok('sin fallos', controlarTextos(base()).length === 0, JSON.stringify(controlarTextos(base())))

console.log('\n=== lo que se le escapaba a la IA ===')
{
  const p = base()
  p.foto5.ellos = 'Otras castañuelas'
  p.foto5.filas[0].suyo = '¿Se aprecia su acabado?'
  p.foto5.filas[1].suyo = '¿Se aprecia su acabado?'
  p.foto7.incluye = [{ cantidad: '1', pieza: 'Castañuela izquierda', para_que: '' }, { cantidad: '1', pieza: 'Castañuela derecha', para_que: '' }]
  p.aplus1.titular = 'El compás tiene nombre: Triana Profesional'
  p.aplus1.datos.push({ valor: '2', etiqueta: 'Castañuelas' })
  p.foto3.datos[0] = { icono: 'medida', valor: 'La ficha indica 30 cm', etiqueta: 'Varilla' }
  const f = controlarTextos(p).map((x) => x.ruta)
  ok('«otras castañuelas» es vago', f.includes('foto5.ellos'))
  ok('una pregunta en la comparativa', f.includes('foto5.filas[0].suyo'))
  ok('una fila repetida', controlarTextos(p).some((x) => x.ruta === 'foto5.filas[1].suyo' && /repite/.test(x.problema)))
  ok('izquierda / derecha en lo que recibes', f.includes('foto7.incluye[0].pieza') && f.includes('foto7.incluye[1].pieza'))
  ok('la marca impresa en un titular', f.includes('aplus1.titular'))
  ok('«2 · Castañuelas» es relleno', f.includes('aplus1.datos[1]'))
  ok('«la ficha indica»', f.includes('foto3.datos[0].valor'))
}
{
  const p = base()
  p.foto3.datos = [{ icono: 'medida', valor: '2', etiqueta: 'kg de peso' }, { icono: 'caja', valor: '12', etiqueta: 'Fuets' }]
  ok('un número con unidad no es relleno', !controlarTextos(p).some((x) => x.ruta.startsWith('foto3.datos')))
  p.marca.sello.linea1 = 'TRIANA'
  ok('la marca impresa en el sello', controlarTextos(p).some((x) => x.ruta === 'marca.sello.linea1'))
  p.foto5.ellos = 'Chaira básica de varilla lisa'
  ok('«básica» también es vago', controlarTextos(p).some((x) => x.ruta === 'foto5.ellos'))
  p.foto2.titular = 'Ritmo'
  ok('un titular de una palabra', controlarTextos(p).some((x) => x.ruta === 'foto2.titular'))
}

console.log('\n=== colores legibles ===')
{
  const p = paletaLegible({ oscuro: '#777777', acento: '#B7A17B', claro: '#FFFFFF' })
  ok('el acento apagado (beige) se cambia por uno vivo', p.acento !== '#B7A17B', p.acento)
  ok('el acento se lee sobre blanco', contraste(p.acento, '#FFFFFF') >= 3, `${contraste(p.acento, '#FFFFFF')}`)
  ok('el oscuro es oscuro de verdad', contraste(p.oscuro, '#FFFFFF') >= 11)
  const q = paletaLegible({ oscuro: '#1A1426', acento: '#F5D76E', claro: '#FAF7F3' })
  ok('un acento amarillo claro se oscurece hasta leerse', contraste(q.acento, '#FFFFFF') >= 3)
  ok('y su texto encima se lee', contraste(q.sobreAcento, q.acento) >= 3)
}

console.log('\n=== titulares en dos partes ===')
ok('«El buen corte empieza antes»', JSON.stringify(partirTitular('El buen corte empieza antes')) === JSON.stringify(['El buen corte', 'empieza antes']), JSON.stringify(partirTitular('El buen corte empieza antes')))
ok('dos palabras: todo destacado', partirTitular('Hecho bien')[0] === '')
ok('la parte destacada no pasa de 3 palabras', partirTitular('Uno dos tres cuatro cinco seis siete ocho')[1].split(' ').length <= 3)

console.log(fallos === 0 ? `\nTODO BIEN (${comprobaciones} comprobaciones)\n` : `\n${fallos} FALLOS de ${comprobaciones} comprobaciones\n`)
if (fallos > 0) process.exit(1)
