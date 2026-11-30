import { limpiarBusquedas, limpiarPalabras, nombresAjenos, palabrasConPosicion, palabrasSinRevisar, subrayar, type ContextoDeSubrayado } from '@/lib/seo/analisis-ia'

/**
 * EL ANÁLISIS CON IA DE UN PRODUCTO: lo que contesta la IA corregido y el subrayado del editor. El caso es el de Nippon (Creative Toys, 30 nov 2026): el editor
 * recomendaba «la cuenta juego de mesa» (otro juego) y «hipster» (Hitster, mal escrito).
 */
let fallos = 0
let comprobaciones = 0
const ok = (n: string, bien: boolean, d = '') => {
  comprobaciones++
  if (!bien) fallos++
  console.log(`  ${bien ? 'OK   ' : 'FALLA'} ${n}${bien || !d ? '' : ` -> ${d}`}`)
}

console.log('\n=== lo que contesta la IA, corregido ===')
{
  const dadas = ['la cuenta juego de mesa', 'juegos de mesa adulto', 'trivial', 'hipster juego de mesa rock', 'harry potter juego de mesa']
  const b = limpiarBusquedas(
    [
      { q: 'La cuenta juego de mesa', t: 'otro_producto', n: 'La Cuenta', m: 'es otro juego' },
      { q: 'juegos de mesa adulto', t: 'generica', n: null, m: 'categoría' },
      { q: 'trivial', t: 'producto', n: null },
      { q: 'hipster juego de mesa rock', t: 'otro_producto', n: 'Hitster', m: 'Hitster mal escrito' },
      { q: 'harry potter juego de mesa', t: 'otro_producto', n: 'harry potter' },
      { q: 'una que no se le dio', t: 'producto' },
      { q: 'trivial', t: 'inventado' },
    ],
    dadas,
  )
  ok('solo las búsquedas dadas, con un tipo válido (la inventada y la de tipo raro fuera)', b.length === 5, JSON.stringify(b.map((x) => x.q)))
  ok('se queda la búsqueda TAL CUAL se dio (no como la escribió la IA)', b[0].q === 'la cuenta juego de mesa' && b[0].tipo === 'otro_producto' && b[0].nombre === 'La Cuenta')
  ok('un nombre ajeno que no está en la búsqueda no se guarda («Hitster» no está en «hipster…»)', b.find((x) => x.q.startsWith('hipster'))?.nombre === null)
  ok('los nombres ajenos, sin repetir', JSON.stringify(nombresAjenos(b)) === JSON.stringify(['La Cuenta', 'harry potter']), JSON.stringify(nombresAjenos(b)))
  const p = limpiarPalabras([{ p: 'Japonés', c: 'verde', m: 'describe el producto' }, { p: 'hipster', c: 'rojo', m: 'Hitster, otro juego' }, { p: 'de', c: 'verde' }, { p: 'adulto', c: 'amarillo', m: 'es para 6+' }, { p: 'x', c: 'azul' }])
  ok('el léxico va por palabra normalizada, sin palabras vacías ni colores raros', Object.keys(p).sort().join(',') === 'adulto,hipster,japones', Object.keys(p).join(','))
}

console.log('\n=== el subrayado del editor ===')
const ctx: ContextoDeSubrayado = {
  palabras: limpiarPalabras([
    { p: 'juego', c: 'verde', m: 'búsqueda principal' },
    { p: 'mesa', c: 'verde', m: 'búsqueda principal' },
    { p: 'japones', c: 'verde', m: 'describe el producto' },
    { p: 'anime', c: 'verde', m: 'tema del juego' },
    { p: 'hipster', c: 'rojo', m: 'Hitster: otro juego' },
    { p: 'adulto', c: 'amarillo', m: 'el juego es para 6+' },
  ]),
  ajenas: [
    { clave: 'la cuenta', texto: 'La Cuenta' },
    { clave: 'winning moves', texto: 'Winning Moves' },
  ],
  marcaPropia: 'Nippon',
}
{
  const titulo = 'Nippon - Juego de Mesa Japonés como La Cuenta para adulto'
  const t = subrayar(titulo, 'titulo', ctx)
  const de = (x: string) => t.find((y) => y.texto.toLowerCase() === x.toLowerCase())
  ok('«La Cuenta» entera en rojo (una marca de dos palabras)', de('La Cuenta')?.nivel === 'rojo' && titulo.slice(de('La Cuenta')!.inicio, de('La Cuenta')!.fin) === 'La Cuenta')
  ok('lo que dice la IA: juego, mesa y japonés en verde (con tilde también)', de('Juego')?.nivel === 'verde' && de('Mesa')?.nivel === 'verde' && de('Japonés')?.nivel === 'verde')
  ok('«adulto» en amarillo, con su motivo', de('adulto')?.nivel === 'amarillo' && de('adulto')?.motivo === 'el juego es para 6+')
  ok('las palabras vacías y lo que la IA no ha visto, sin color', !de('de') && !de('como') && !de('para') && !de('Nippon'))
  ok('los trozos van en orden y no se pisan', t.every((x, i) => i === 0 || x.inicio >= t[i - 1].fin))
  const promo = subrayar('Juego de mesa oferta', 'titulo', ctx)
  ok('lenguaje promocional en el título: rojo', promo.find((x) => x.texto === 'oferta')?.nivel === 'rojo')
  const rep = subrayar('juego juego juego de mesa', 'titulo', ctx)
  ok('una palabra más de dos veces en el título: amarillo', rep.filter((x) => x.texto === 'juego').every((x) => x.nivel === 'amarillo'))
  const back = subrayar('juego anime sushi', 'backend', { ...ctx, restoDeLaFicha: 'Juego de mesa japonés de anime' })
  ok('en el backend, lo que ya está arriba: amarillo (repetir no suma)', back.find((x) => x.texto === 'juego')?.nivel === 'amarillo' && back.find((x) => x.texto === 'anime')?.nivel === 'amarillo' && !back.find((x) => x.texto === 'sushi'))
  const roja = subrayar('hipster juego', 'backend', { ...ctx, restoDeLaFicha: 'hipster' })
  ok('un rojo de la IA no lo tapa el «repetido» del backend', roja.find((x) => x.texto === 'hipster')?.nivel === 'rojo')
  const propia = subrayar('Winning Moves Trivial', 'titulo', { ...ctx, marcaPropia: 'Winning Moves' })
  ok('la marca propia nunca sale en rojo aunque esté en la lista de la competencia', !propia.find((x) => x.nivel === 'rojo'))
}

console.log('\n=== las palabras nuevas que se preguntan a la IA ===')
{
  const nuevas = palabrasSinRevisar(['Juego de mesa japonés con palillos y sushi', 'sushi sushi kawaii', 'La Cuenta'], ctx.palabras, ctx.ajenas)
  ok('solo las que no ha visto, una vez y sin vacías ni marcas ya conocidas', JSON.stringify(nuevas) === JSON.stringify(['palillos', 'sushi', 'kawaii']), JSON.stringify(nuevas))
  ok('con tope', palabrasSinRevisar(['a1b ccc ddd eee fff'], {}, [], 2).length === 2)
  ok('las posiciones de las palabras sirven para el texto original', palabrasConPosicion('Hola, Japón').map((p) => p.palabra).join('|') === 'Hola|Japón')
}

console.log(fallos ? `\n${fallos} FALLOS` : `\nTODO BIEN (${comprobaciones} comprobaciones)`)
process.exit(fallos ? 1 : 0)
