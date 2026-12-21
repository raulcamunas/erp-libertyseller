import { clientesParaElegir, clienteSugerido, columnaDelApunte, fechaDelApunte, limpiarTitular, textoDelPunto, titularDeTarea } from './apunte'

let mal = 0
const es = (que: string, sale: unknown, espero: unknown) => {
  const a = JSON.stringify(sale)
  const b = JSON.stringify(espero)
  if (a !== b) {
    mal++
    console.error(`✗ ${que}\n   sale   ${a}\n   espero ${b}`)
  } else console.log(`✓ ${que}`)
}

const c = (id: string, nombre: string, grupo = 'agencia') => ({ id, nombre, grupo: grupo as never })
const lista = [c('alp', 'ALP Global', 'marcas_eeuu'), c('sho', 'ShoesF'), c('lam', 'Shoplamp'), c('por', 'Portico', 'marcas_eeuu'), c('sol', 'Solter'), c('yo', 'Yo by Yolanda'), c('abr', 'Abril Store'), c('far', 'Farmacia Garrachón')]
const nombres = (l: Array<{ nombre: string }>) => l.map((x) => x.nombre)

es('una nota normal no es tarea', titularDeTarea('Seguir con los informes'), null)
es('la barra abre el modo tarea', titularDeTarea('/'), '')
es('lo de detrás de la barra es el titular', titularDeTarea('/ Revisar precios'), 'Revisar precios')
es('una barra en medio no cuenta (15/12)', titularDeTarea('Reunión 15/12'), null)
es('titular limpio', limpiarTitular('  Revisar   precios '), 'Revisar precios')

es('sin buscar salen todos', clientesParaElegir(lista, '').length, lista.length)
es('cada grupo junto', new Set(clientesParaElegir(lista, '').map((x) => x.grupo as string).filter((g, i, l) => g !== l[i - 1])).size, 2)
es('empezar por lo escrito va primero', nombres(clientesParaElegir(lista, 'sho')), ['ShoesF', 'Shoplamp'])
es('por una palabra de en medio', nombres(clientesParaElegir(lista, 'yolanda')), ['Yo by Yolanda'])
es('sin acentos', nombres(clientesParaElegir(lista, 'garrachon')), ['Farmacia Garrachón'])
es('lo que no existe no sale', clientesParaElegir(lista, 'zzz'), [])
es('un grupo desconocido no se pierde', nombres(clientesParaElegir([c('x', 'Raro', 'otro')], '')), ['Raro'])

es('el cliente nombrado en el titular', clienteSugerido('Revisar campaña en Solter', lista, 'lam'), 'sol')
es('nombrado con signos alrededor', clienteSugerido('Shoplamp: precios', lista, null), 'lam')
es('«abril» a secas no es Abril Store', clienteSugerido('Informe de abril', lista, null), null)
es('Abril Store entero sí', clienteSugerido('Pedido de abril store', lista, null), 'abr')
es('sin nombrar, el último elegido', clienteSugerido('Cambiar precios', lista, 'lam'), 'lam')
es('un último que ya no está no vale', clienteSugerido('Cambiar precios', lista, 'borrado'), null)

es('nace en En progreso', columnaDelApunte({ opciones: {} } as never), 'En progreso')
es('si no tiene esa columna, la primera del cliente', columnaDelApunte({ opciones: { estados: [{ nombre: 'Ideas', grupo: 'pendiente', color: 'gray' }] } } as never), null)
es('hoy', fechaDelApunte('2026-12-21', '2026-12-21'), '2026-12-21')
es('en un día pasado, hoy', fechaDelApunte('2026-12-18', '2026-12-21'), '2026-12-21')
es('preparando mañana, mañana', fechaDelApunte('2026-12-22', '2026-12-21'), '2026-12-22')
es('como los demás puntos del plan', textoDelPunto('Shoplamp', 'Poner precios'), 'Shoplamp ⇒ Poner precios')

console.log(mal ? `\n${mal} FALLOS` : '\nTODO BIEN')
process.exit(mal ? 1 : 0)
