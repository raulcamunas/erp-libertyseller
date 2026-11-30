/**
 * PRUEBAS DE LA PROPUESTA CON IA (lib/seo/propuesta.ts y aplicarPropuesta): marcas ajenas, descartadas, la marca en el título, cifras inventadas, propuesta vieja y caducidad.
 *   npx tsx lib/seo/propuesta.prueba.ts
 * No llama a la IA, ni a Amazon, ni a la base: aplicarPropuesta se prueba con validarYAplicar simulado.
 */
import { avisosRojos, cambiosDesdeLaPropuesta, cantidadesDe, marcasAjenasDe, motivoFichaCambiada, problemasDeLaPropuesta, problemasDeLaRevision, propuestaCaducada, rellenarBackend, sinMarcasAjenas, vigilarPropuesta, type ContextoDeRevision, type ContextoDeVigilancia, type TextosPropuestos } from './propuesta'
import { hechosDeAtributos, textoDeHechos } from './hechos'
import { bytesDe } from './cobertura'
import { edadesEn, revisarFicha } from './norma'
import { bloqueosDeEdicion } from './edicion'
import { aplicarPropuesta, type DepsDeAplicar, type PropuestaGuardada } from './propuesta-servidor'

let fallos = 0
const ok = (n: string, bien: boolean, d = '') => {
  if (!bien) fallos++
  console.log(`  ${bien ? 'OK   ' : 'FALLA'} ${n}${bien || !d ? '' : ` -> ${d}`}`)
}

const fichaActual = { titulo: 'Cecotec Freidora de aire 5L sin aceite', highlights: null, bullets: ['CAPACIDAD: 5L para 4 personas', 'FÁCIL: cesta antiadherente'], descripcion: null, backend: 'airfryer freidora' }
const ctx = (o: Partial<ContextoDeVigilancia> = {}): ContextoDeVigilancia => ({ fichaActual, consultasRelevantes: [], descartadas: [], marcasAjenas: [], ...o })
const propuesta = (o: Partial<TextosPropuestos> = {}): TextosPropuestos => ({ titulo: 'Cecotec Freidora de aire 5L sin aceite digital', highlights: 'Cesta de 5L', bullets: ['CAPACIDAD: 5L para 4 personas', 'FÁCIL: cesta antiadherente'], backend: 'airfryer', ...o })

console.log('\n=== (a) marcas ajenas en el backend: se quitan y se avisa ===')
{
  const r = vigilarPropuesta(propuesta({ backend: 'cecotec cosori philips airfryer' }), ctx({ marcasAjenas: ['Cosori', 'Philips'] }))
  ok('backend sin cosori ni philips', r.propuesta.backend === 'cecotec airfryer', r.propuesta.backend)
  ok('aviso del backend', r.avisos.some((a) => a.campo === 'backend' && /cosori/i.test(a.texto) && /philips/i.test(a.texto)), JSON.stringify(r.avisos))
  ok('no es rojo (solo estaba en el backend)', avisosRojos(r.avisos).length === 0, JSON.stringify(r.avisos))
  const m = vigilarPropuesta(propuesta({ backend: 'airfryer de longhi cesta' }), ctx({ marcasAjenas: ["De'Longhi"] }))
  ok('marca de dos palabras con apóstrofo', m.propuesta.backend === 'airfryer cesta', m.propuesta.backend)
}

console.log('\n=== marcas ajenas arriba: rojo y sin tocar ===')
{
  const r = vigilarPropuesta(propuesta({ bullets: ['COMO COSORI: misma capacidad', 'FÁCIL: cesta'] }), ctx({ marcasAjenas: ['Cosori'] }))
  ok('rojo en las viñetas', avisosRojos(r.avisos).some((a) => a.campo === 'bullets'), JSON.stringify(r.avisos))
  ok('la viñeta no se toca', r.propuesta.bullets[0] === 'COMO COSORI: misma capacidad')
  const t = vigilarPropuesta(propuesta({ titulo: 'Cecotec Freidora tipo Philips 5L' }), ctx({ marcasAjenas: ['Philips'] }))
  ok('rojo en el título', avisosRojos(t.avisos).some((a) => a.campo === 'titulo'))
  const parte = vigilarPropuesta(propuesta({ bullets: ['PHILIPSHUE no es la marca', 'b'] }), ctx({ marcasAjenas: ['Philips'] }))
  ok('no casa dentro de otra palabra', avisosRojos(parte.avisos).length === 0, JSON.stringify(parte.avisos))
}

console.log('\n=== (b) búsqueda descartada en la salida ===')
{
  const r = vigilarPropuesta(propuesta({ titulo: 'Marca Freidora de aire 5L', bullets: ['COMPATIBLE: como la cecotec de siempre', 'b'] }), ctx({ fichaActual: { ...fichaActual, titulo: 'Marca Freidora de aire 5L' }, descartadas: ['cecotec'] }))
  ok('rojo por «cecotec» en las viñetas', avisosRojos(r.avisos).some((a) => /cecotec/.test(a.texto) && a.campo === 'bullets'), JSON.stringify(r.avisos))
  const plural = vigilarPropuesta(propuesta({ bullets: ['JUEGOS DE MESA para adultos', 'b'] }), ctx({ descartadas: ['juego de mesa'] }))
  ok('casa con el plural y sin palabras vacías', avisosRojos(plural.avisos).length === 1, JSON.stringify(plural.avisos))
  const yaEstaba = vigilarPropuesta(propuesta(), ctx({ descartadas: ['freidora'] }))
  ok('una descartada que ya estaba en la ficha no avisa', avisosRojos(yaEstaba.avisos).length === 0, JSON.stringify(yaEstaba.avisos))
  const dentro = vigilarPropuesta(propuesta({ highlights: 'Cesta antiadherente' }), ctx({ fichaActual: { ...fichaActual, titulo: 'Cecotec 5L', bullets: [] }, descartadas: ['freidora'], consultasRelevantes: ['freidora de aire'] }))
  ok('ni la que va dentro de una búsqueda buena', avisosRojos(dentro.avisos).length === 0, JSON.stringify(dentro.avisos))
  const suelta = vigilarPropuesta(propuesta({ bullets: ['MESA para el juego', 'b'] }), ctx({ descartadas: ['juego de mesa'] }))
  ok('las palabras sueltas y en otro orden no cuentan', avisosRojos(suelta.avisos).length === 0, JSON.stringify(suelta.avisos))
}

console.log('\n=== (c) el título no empieza por la marca ===')
{
  const r = vigilarPropuesta(propuesta({ titulo: 'Freidora de aire Cecotec 5L sin aceite' }), ctx())
  ok('rojo', avisosRojos(r.avisos).some((a) => a.campo === 'titulo' && /no empieza por la marca/.test(a.texto)), JSON.stringify(r.avisos))
  const bien = vigilarPropuesta(propuesta(), ctx())
  ok('con la marca delante, ningún rojo', avisosRojos(bien.avisos).length === 0, JSON.stringify(bien.avisos))
  const mayus = vigilarPropuesta(propuesta({ titulo: 'CECOTEC Freidora de aire 5L' }), ctx())
  ok('mayúsculas no cuentan', avisosRojos(mayus.avisos).length === 0)
}

console.log('\n=== cifras con unidad que no están en la ficha ===')
{
  ok('cantidades normalizadas', JSON.stringify(cantidadesDe('5L, 30 cm, 1.500 W y 2,5 litros')) === JSON.stringify(['5 l', '30 cm', '1500 w', '2.5 l']), JSON.stringify(cantidadesDe('5L, 30 cm, 1.500 W y 2,5 litros')))
  const r = vigilarPropuesta(propuesta({ highlights: 'Cesta de 6L y 1500 W' }), ctx({ consultasRelevantes: ['freidora 6l'] }))
  const amb = r.avisos.filter((a) => a.nivel === 'ambar')
  ok('6 l y 1500 w son ámbar', amb.some((a) => a.texto.includes('6 l')) && amb.some((a) => a.texto.includes('1500 w')), JSON.stringify(amb))
  ok('dice de qué búsqueda sale', amb.some((a) => a.texto.includes('freidora 6l')))
  ok('5 l (ya en la ficha) no avisa', !r.avisos.some((a) => a.texto.includes('«5 l»')))
  ok('una palabra nueva sin cifra no avisa', vigilarPropuesta(propuesta({ highlights: 'Cesta antiadherente digital' }), ctx()).avisos.length === 0)
}

console.log('\n=== marcas ajenas de los rivales y filtro antes de la IA ===')
{
  const m = marcasAjenasDe(['COSORI', 'Cosori', 'Cecotec Conga', 'Generic', 'Philips', null, 'Freidora'], 'Cecotec Freidora de aire 5L')
  ok('sin repetidas, sin la propia, sin Generic ni palabras del título', JSON.stringify(m) === JSON.stringify(['COSORI', 'Philips']), JSON.stringify(m))
  const f = sinMarcasAjenas(['freidora cosori', 'freidora de aire', 'philips airfryer xl'], (x) => x, m)
  ok('quita las búsquedas con marca', JSON.stringify(f.quedan) === JSON.stringify(['freidora de aire']) && f.fuera.length === 2, JSON.stringify(f))
}

console.log('\n=== ficha cambiada y caducidad ===')
{
  const antes = { titulo: 'Cecotec  Freidora', bullets: ['A', 'B'], backend: 'x y' }
  ok('espacios no cuentan', cambiosDesdeLaPropuesta(antes, { titulo: 'Cecotec Freidora', bullets: ['A ', 'B'], backend: 'x  y' }).length === 0)
  ok('viñetas y backend cambiados', JSON.stringify(cambiosDesdeLaPropuesta(antes, { titulo: 'Cecotec Freidora', bullets: ['A2', 'B'], backend: 'z' })) === '["bullets","backend"]')
  ok('motivo', motivoFichaCambiada(['bullets', 'backend']) === 'La ficha ha cambiado desde que se pidió esta propuesta (viñetas, backend): pide una nueva.', motivoFichaCambiada(['bullets', 'backend']))
  const ahora = Date.parse('2026-11-21T12:00:00Z')
  ok('pendiente de 8 días caduca', propuestaCaducada('pendiente', '2026-11-13T11:00:00Z', ahora))
  ok('pendiente de 6 días no', !propuestaCaducada('pendiente', '2026-11-15T12:00:00Z', ahora))
  ok('una aplicada no caduca', !propuestaCaducada('aplicada', '2026-10-01T12:00:00Z', ahora))
}

async function pruebasDeAplicar() {
  console.log('\n=== (d) aplicarPropuesta con la ficha cambiada (validarYAplicar simulado) ===')
  const c = { connectionId: 'c', marketplaceId: 'A1RKKUPIHCS9HS' }
  const base: PropuestaGuardada = {
    id: '00000000-0000-0000-0000-000000000001',
    asin: 'B000000001',
    sku: 'SKU-1',
    estado: 'pendiente',
    antes: { titulo: 'Cecotec Freidora', bullets: ['A', 'B', 'C', 'D', 'E'], backend: 'viejo' },
    propuesta: { titulo: 'Cecotec Freidora de aire', highlights: 'H', bullets: ['A1', 'B1', 'C1', 'D1', 'E1'], backend: 'nuevo' },
    razonamiento: { resumen: '', cambios: [], palabrasNuevas: [], vigilancia: [] },
    modelo: null,
    caducada: false,
    creadaAt: new Date().toISOString(),
    aplicadaAt: null,
    resultado: null,
    error: null,
  }
  const viva = { titulo: 'Cecotec Freidora', highlights: '', bullets: ['A2', 'B2', 'C', 'D', 'E'], descripcion: '', backend: 'nuevo de otro' }
  const montar = (p: PropuestaGuardada) => {
    const registro = { mandado: false, esperado: null as unknown, actualizaciones: [] as Array<Record<string, unknown>> }
    const deps: DepsDeAplicar = {
      leer: async () => p,
      actualizar: async (_id, cambios) => void registro.actualizaciones.push(cambios),
      ventana: async () => null,
      vigilancia: async (_c, x) => x.razonamiento.vigilancia ?? [],
      // Simula validarYAplicar de A3: compara `esperado` con la ficha viva y solo manda si coincide
      validarYAplicar: async (_c, _e, opciones = {}) => {
        registro.esperado = opciones.esperado ?? null
        const cambiados = opciones.esperado ? cambiosDesdeLaPropuesta(opciones.esperado, viva) : []
        if (cambiados.length > 0) return { ok: false, motivo: motivoFichaCambiada(cambiados), issues: [], fichaCambiada: cambiados }
        registro.mandado = true
        return { ok: true, edicion: null, submissionId: 'sub-1', avisos: null, campos: ['titulo'], antes: viva }
      },
    }
    return { deps, registro }
  }

  {
    const { deps, registro } = montar(base)
    const r = await aplicarPropuesta(c, base.id, 'u', {}, deps)
    ok('no se manda nada', !registro.mandado && !r.ok)
    ok('se pasa esperado = p.antes', JSON.stringify((registro.esperado as { bullets: string[] } | null)?.bullets) === JSON.stringify(base.antes.bullets))
    ok('motivo con viñetas y backend', !r.ok && r.motivo === 'La ficha ha cambiado desde que se pidió esta propuesta (viñetas, backend): pide una nueva.', !r.ok ? r.motivo : '')
    ok('la propuesta queda descartada', registro.actualizaciones.some((u) => u.estado === 'descartada' && typeof u.error === 'string'), JSON.stringify(registro.actualizaciones))
  }
  {
    const coincide = { ...base, antes: { titulo: viva.titulo, bullets: viva.bullets, backend: viva.backend } }
    const { deps, registro } = montar(coincide)
    const r = await aplicarPropuesta(c, base.id, 'u', {}, deps)
    ok('si la ficha es la misma, se manda y queda aplicada', r.ok && registro.mandado && registro.actualizaciones.some((u) => u.estado === 'aplicada'))
  }
  {
    const conRojo: PropuestaGuardada = { ...base, antes: { titulo: viva.titulo, bullets: viva.bullets, backend: viva.backend }, razonamiento: { ...base.razonamiento, vigilancia: [{ nivel: 'rojo', campo: 'titulo', texto: 'Marca de un rival en el título: Cosori.' }] } }
    const a = montar(conRojo)
    const r1 = await aplicarPropuesta(c, base.id, 'u', {}, a.deps)
    ok('con un aviso rojo sin confirmar, no se manda', !r1.ok && !a.registro.mandado && (r1.avisosRojos?.length ?? 0) === 1)
    const b = montar(conRojo)
    const r2 = await aplicarPropuesta(c, base.id, 'u', { aceptarAvisos: true }, b.deps)
    ok('con la segunda confirmación, sí', r2.ok && b.registro.mandado)
  }
  {
    const { deps, registro } = montar({ ...base, caducada: true })
    const r = await aplicarPropuesta(c, base.id, 'u', {}, deps)
    ok('caducada: no se manda', !r.ok && !registro.mandado && /caducado/.test(r.motivo))
  }
}

console.log('\n=== el motor de 30 nov 2026: lo que el código comprueba del borrador (Abuelita Voladora) ===')
{
  const abuelita = {
    titulo: 'Creative Toys Abuelita Voladora Juego de Mesa Familiar | Set de Habilidad y Reflejos con Tendedero Giratorio | Actividad Creativa con Dado para Fiestas en Casa | 2 a 4 Jugadores',
    highlights: '',
    bullets: ['ACCIÓN DIVERTIDA EN FAMILIA: Disfruta de partidas dinámicas', 'CONTENIDO COMPLETO DE JUEGO: tendedero central mecanizado, figura articulada y dado'],
    descripcion: null,
    backend: 'juego de acción, juego para niños',
  }
  const ctxA = (o: Partial<ContextoDeRevision> = {}): ContextoDeRevision => ({ fichaActual: abuelita, consultasRelevantes: [], descartadas: [], marcasAjenas: [], ...o })
  const cinco = ['REFLEJOS EN CADA TURNO: lanza el dado y cuelga la ropa antes de que gire el tendedero.', 'PARA 2 A 4 JUGADORES: partidas cortas en familia.', 'DESTREZA: practica la coordinación ojo-mano.', 'QUÉ TRAE: tendedero mecanizado, figura articulada, prendas y dado.', 'REGALO: para cumpleaños y tardes de juego.']
  const bueno = { nombreDelProducto: 'Abuelita Voladora', terminoDeCategoria: 'Juego de Mesa', titulo: 'Creative Toys Abuelita Voladora Juego de Mesa de Reflejos 2-4 Jugadores', highlights: 'Juego de la abuela que tiende la colada antes de que sople el viento, con tendedero giratorio', bullets: cinco, backend: 'pinzas' }
  const pb = problemasDeLaPropuesta(bueno, ctxA())
  ok('el bueno no tiene problemas', pb.length === 0, JSON.stringify(pb))

  const malo = { ...bueno, nombreDelProducto: 'Abuela Voladora', titulo: 'Creative Toys Juego reflejos Abuela voladora giratorio 2-4 jugadores' }
  const pm = problemasDeLaPropuesta(malo, ctxA())
  ok('«Abuela Voladora» no es el nombre de la ficha: grave', pm.some((x) => x.grave && /no está escrito así/.test(x.texto)), JSON.stringify(pm))
  ok('y el título no dice qué es (falta «Juego de Mesa»)', pm.some((x) => /no dice qué es/.test(x.texto)), JSON.stringify(pm))

  const sinNombre = problemasDeLaPropuesta({ ...bueno, titulo: 'Creative Toys Juego de Mesa Abuela Voladora de Reflejos' }, ctxA())
  ok('nombre bien dicho pero el título lo cambia: grave', sinNombre.some((x) => x.grave && /no lleva el nombre/.test(x.texto)), JSON.stringify(sinNombre))

  const repite = problemasDeLaPropuesta({ ...bueno, highlights: 'Abuelita Voladora: cuelga la colada antes del viento' }, ctxA())
  ok('highlights que repiten el nombre del título', repite.some((x) => x.campo === 'highlights' && /repiten/.test(x.texto)), JSON.stringify(repite))

  const largo = problemasDeLaPropuesta({ ...bueno, titulo: `${bueno.titulo} con Tendedero Giratorio y Dado` }, ctxA())
  ok('título de más de 75: se pide acortar (no se corta a ciegas)', largo.some((x) => /caracteres y el máximo/.test(x.texto)), JSON.stringify(largo))

  const cuatro = problemasDeLaPropuesta({ ...bueno, bullets: cinco.slice(0, 4) }, ctxA())
  ok('cuatro viñetas: problema', cuatro.some((x) => x.campo === 'bullets' && /tienen que ser 5/.test(x.texto)), JSON.stringify(cuatro))

  const prohibida = problemasDeLaPropuesta({ ...bueno, bullets: [...cinco.slice(0, 4), 'COMO ANTON ZAMPON: pero con ropa.'] }, ctxA({ noPuedenIr: ['zampon'] }))
  ok('palabra que no puede ir en una viñeta: grave', prohibida.some((x) => x.grave && /zampon/.test(x.texto)), JSON.stringify(prohibida))

  const marca = problemasDeLaPropuesta({ ...bueno, titulo: 'Abuelita Voladora Juego de Mesa de Reflejos de Creative Toys' }, ctxA())
  ok('el título no abre con la marca: grave', marca.some((x) => x.grave && /marca/.test(x.texto)), JSON.stringify(marca))

  const pilas = problemasDeLaPropuesta({ ...bueno, bullets: [...cinco.slice(0, 4), 'QUÉ TRAE: 30 cm de tendedero.'] }, ctxA({ datosDelProducto: textoDeHechos([{ dato: 'item dimensions', valor: 'length 30 cm' }]) }))
  ok('una cifra que está en los datos del producto no es invención', !pilas.some((x) => /30 cm/.test(x.texto)), JSON.stringify(pilas))
  const inventada = problemasDeLaPropuesta({ ...bueno, bullets: [...cinco.slice(0, 4), 'QUÉ TRAE: 45 cm de tendedero.'] }, ctxA())
  ok('una cifra que no está en ningún sitio: se avisa', inventada.some((x) => /45 cm/.test(x.texto)), JSON.stringify(inventada))

  const sinCategoria = problemasDeLaPropuesta({ ...bueno, terminoDeCategoria: '' }, ctxA())
  ok('sin término de categoría: se pide', sinCategoria.some((x) => /terminoDeCategoria/.test(x.texto)), JSON.stringify(sinCategoria))
}

{
  const ficha = { titulo: 'Creative Toys Abuelita Voladora Juego de Mesa | 2 a 4 Jugadores', highlights: null, bullets: ['Para niños a partir de 4 años'], descripcion: null, backend: null }
  const r = vigilarPropuesta({ titulo: ficha.titulo, highlights: 'Necesita 3 pilas AA no incluidas; de 2 a 4 jugadores, desde 4 años', bullets: ['Partidas de 20 minutos'], backend: '' }, { fichaActual: ficha, consultasRelevantes: [], descartadas: [], marcasAjenas: [] })
  ok('«3 pilas» que no está en ningún sitio: se avisa (Abuelita Voladora, 30 nov 2026)', r.avisos.some((a) => /3 pila/.test(a.texto)), JSON.stringify(r.avisos))
  ok('«20 minutos» inventados: se avisa', r.avisos.some((a) => /20 minuto/.test(a.texto)), JSON.stringify(r.avisos))
  const enLetra = vigilarPropuesta({ titulo: ficha.titulo, highlights: '', bullets: ['Funciona con tres pilas AA, no incluidas.', 'Gana quien cuelgue cuatro jugadores'], backend: '' }, { fichaActual: ficha, consultasRelevantes: [], descartadas: [], marcasAjenas: [] })
  ok('«tres pilas» con letra también se avisa', enLetra.avisos.some((a) => /3 pila/.test(a.texto)), JSON.stringify(enLetra.avisos))
  ok('«cuatro jugadores» con letra está en la ficha (2 a 4 Jugadores): no se avisa', !enLetra.avisos.some((a) => /jugador/.test(a.texto)), JSON.stringify(enLetra.avisos))
  ok('«4 jugadores» y «4 años» sí están en la ficha: no se avisa', !r.avisos.some((a) => /jugador|año/.test(a.texto)), JSON.stringify(r.avisos))
  const conDatos = vigilarPropuesta({ titulo: ficha.titulo, highlights: 'Necesita 3 pilas AA', bullets: [], backend: '' }, { fichaActual: ficha, consultasRelevantes: [], descartadas: [], marcasAjenas: [], datosDelProducto: 'number of batteries: 3 pilas' })
  ok('si está en los datos del producto, no es invención', !conDatos.avisos.some((a) => /pila/.test(a.texto)), JSON.stringify(conDatos.avisos))
}

console.log('\n=== el backend se llena con lo que se busca y no está arriba ===')
{
  const arriba = 'Creative Toys Abuelita Voladora Juego de Mesa de Reflejos 2-4 Jugadores'
  const r = rellenarBackend('pinzas', arriba, ['juego abuela voladora', 'juego para niños', 'acción, fiesta infantil', 'anton zampon', 'B0F8VTB344'], ['Anton Zampon', 'Creative Toys'])
  ok('añade abuela, niños, acción, fiesta, infantil (con sus tildes)', r.texto === 'pinzas abuela niños acción fiesta infantil', r.texto)
  ok('no repite lo de arriba (juego, voladora) ni mete prohibidas ni ASIN', !/juego|voladora|zampon|b0f8/.test(r.texto), r.texto)
  const lleno = rellenarBackend('', '', Array.from({ length: 80 }, (_, i) => `palabra${String.fromCharCode(97 + (i % 26))}${String.fromCharCode(97 + Math.floor(i / 26))}`))
  ok('nunca pasa de 249 bytes', bytesDe(lleno.texto) <= 249 && bytesDe(lleno.texto) > 230, String(bytesDe(lleno.texto)))
}

console.log('\n=== los datos del producto salen de los atributos de Amazon ===')
{
  const MP = 'A1RKKUPIHCS9HS'
  const h = hechosDeAtributos(
    {
      item_name: [{ value: 'Título', marketplace_id: MP }],
      bullet_point: [{ value: 'Viñeta', marketplace_id: MP }],
      compliance_media: [{ source_location: 'https://x', marketplace_id: MP }],
      brand: [{ value: 'Creative Live Games', marketplace_id: MP }],
      manufacturer_minimum_age: [{ value: 48, unit: 'months', marketplace_id: MP }],
      batteries_required: [{ value: true, marketplace_id: MP }],
      item_dimensions: [{ length: { value: 26.7, unit: 'centimeters' }, width: { value: 8.5, unit: 'centimeters' }, marketplace_id: MP }],
      material: [{ value: 'Cartón', language_tag: 'es_ES', marketplace_id: MP }, { value: 'Plástico', language_tag: 'es_ES', marketplace_id: MP }, { value: 'Karton', language_tag: 'de_DE', marketplace_id: MP }],
      color: [{ value: 'Rojo', marketplace_id: 'A13V1IB3VIYZZH' }],
      num_batteries: [{ quantity: 3, type: 'aa', marketplace_id: MP }],
      maximum_number_of_players: [{ value: 4, marketplace_id: MP }],
      target_age_minimum: [{ value: 6, unit: 'years', marketplace_id: MP }],
    },
    MP,
    'es_ES'
  )
  const de = (d: string) => h.find((x) => x.dato === d)?.valor
  ok('fuera los textos, las fotos y el cumplimiento', !h.some((x) => /item name|bullet point|compliance/.test(x.dato)), JSON.stringify(h))
  ok('marca', de('brand') === 'Creative Live Games', JSON.stringify(h))
  ok('las edades NO llegan a la IA (no pueden ir en la ficha)', de('manufacturer minimum age') === undefined && de('target age minimum') === undefined, JSON.stringify(h))
  ok('pilas: sí', de('batteries required') === 'sí', JSON.stringify(h))
  ok('medidas anidadas', de('item dimensions') === 'length 26.7 centimeters, width 8.5 centimeters', JSON.stringify(h))
  ok('material solo en su idioma', de('material') === 'Cartón, Plástico', JSON.stringify(h))
  ok('lo de otro marketplace no entra', de('color') === undefined, JSON.stringify(h))
  ok('pilas contadas en español', de('num batteries') === 'quantity 3, type aa (3 pilas)', JSON.stringify(h))
  ok('jugadores contados', de('maximum number of players') === '4 jugadores', JSON.stringify(h))
  ok('«package» y «voltage» no se toman por edades', hechosDeAtributos({ item_package_quantity_x: [{ value: 2, marketplace_id: MP }], voltage: [{ value: 12, unit: 'volts', marketplace_id: MP }] }, MP).length === 2)
  ok('y la comprobación de cifras las encuentra', cantidadesDe(textoDeHechos(h)).includes('3 pila') && cantidadesDe(textoDeHechos(h)).includes('4 jugador'), JSON.stringify(cantidadesDe(textoDeHechos(h))))
}

console.log('\n=== ninguna edad en la ficha (Raúl, 30 nov 2026: Amazon lo trata como juguete y pide informes TIC) ===')
{
  const si: Array<[string, string]> = [
    ['A partir de 6 años, para toda la familia', 'a partir de 6 años'],
    ['Para niños de 3 a 99 años', '3 a 99 años'],
    ['Juego para adultos +18', '+18'],
    ['Recomendado 14 años', 'recomendado 14 años'],
    ['Edad recomendada: 8', 'edad'],
    ['Apto 4+ con supervisión', '4+'],
    ['Desde los cuatro años', 'desde los 4 años'],
    ['Ages 8 and up', 'ages 8'],
    ['Diversión para niños y niñas de 8 años', '8 años'],
    ['Ideal a los 6 años', '6 años'],
    ['Juego para adultos +18 años', '+18'],
    ['regalo hombre mujer +18 cartas polemicas', '+18'],
  ]
  for (const [texto, esperado] of si) {
    const e = edadesEn(texto)
    ok(`edad en «${texto}»`, e.some((x) => x.includes(esperado)), JSON.stringify(e))
  }
  const no = ['Curado 12 Meses en Bodega', '2 años de garantía', 'Más de 20 años de experiencia', 'Funciona entre −40 °C y +60 °C', 'Para 2 a 4 jugadores', 'Para 4+ jugadores', 'Oferta 2+1', 'Arrancador 12/24V 7000A', 'Jamón Gran Reserva 24 meses', 'Pack de 5 tarjetas', 'Caudal de 170 a 230 L/min', 'OPINAS Placa Reseñas Google - Cartel + 2 Tarjetas NFC', 'Incluye +2 recambios', 'Zapatillas para personas de la tercera edad', 'Ideal para personas de edad avanzada', 'zapatillas tercera edad mujer', 'Diseño clásico para todas las edades', 'Versátiles para cualquier edad o estilo']
  for (const texto of no) ok(`sin edad en «${texto}»`, edadesEn(texto).length === 0, JSON.stringify(edadesEn(texto)))

  const ficha = { titulo: 'Nippon - Juego de Mesa Japonés de Preguntas', highlights: 'Trivial de cultura japonesa. A partir de 6 años', bullets: ['PARA TODOS: desde los 6 años'], descripcion: null, backend: 'juego 8 años' }
  const inc = revisarFicha(ficha).incidencias
  ok('la ficha con edad: grave en highlights, viñetas y backend', ['edad-highlights', 'edad-bullets', 'edad-backend'].every((id) => inc.some((i) => i.id === id && i.gravedad === 'grave')), JSON.stringify(inc.map((i) => i.id)))
  ok('el título sin edad no se marca', !inc.some((i) => i.id === 'edad-titulo'))

  const b = bloqueosDeEdicion({ titulo: ficha.titulo, highlights: 'Trivial japonés, a partir de 6 años', bullets: ['UNO: dos'], descripcion: 'Para niños de 8 años', backend: '' }, ['highlights', 'descripcion'])
  ok('el editor no deja mandar highlights ni descripción con edad', b.bloqueos.filter((x) => /edad/.test(x)).length === 2, JSON.stringify(b.bloqueos))
  const b2 = bloqueosDeEdicion({ titulo: ficha.titulo, highlights: 'Trivial japonés con palillos', bullets: ['UNO: dos'], descripcion: 'Para niños de 8 años', backend: '' }, ['highlights'])
  ok('lo que no se toca no bloquea', !b2.bloqueos.some((x) => /edad/.test(x)), JSON.stringify(b2.bloqueos))

  const ctxN: ContextoDeRevision = { fichaActual: ficha, consultasRelevantes: [], descartadas: [], marcasAjenas: [] }
  const borrador = { nombreDelProducto: 'Nippon', terminoDeCategoria: 'Juego de Mesa', titulo: 'Nippon - Juego de Mesa Japonés de Preguntas Tipo Trivial', highlights: 'Caja de sushi, palillos y cartas, desde los 6 años', bullets: ['A: b.', 'C: d.', 'E: f.', 'G: h.', 'I: j.'], backend: 'otaku' }
  const pe = problemasDeLaPropuesta(borrador, ctxN)
  ok('un borrador con edad: grave y con la orden de quitarla', pe.some((x) => x.grave && x.campo === 'highlights' && /edad/.test(x.texto) && /Quita la edad/.test(x.orden ?? '')), JSON.stringify(pe))
  const r = rellenarBackend('', '', ['juego de mesa 8 años', 'juego edad 6'])
  ok('el backend no se llena con «años» ni «edad»', !/años|edad/.test(r.texto), r.texto)
}

console.log('\n=== lo que devuelve la revisión ===')
{
  const r = problemasDeLaRevision({ problemas: [{ campo: 'titulo', problema: '«Abuela voladora giratorio» no concuerda', arreglo: 'Tendedero Giratorio' }, { campo: 'otro', problema: 'raro' }, { problema: '' }] })
  ok('dos problemas, el campo desconocido queda sin campo', r.length === 2 && r[0].campo === 'titulo' && r[1].campo === null, JSON.stringify(r))
  ok('con su arreglo', /→ Tendedero Giratorio/.test(r[0].texto), r[0].texto)
  ok('basura: ninguno', problemasDeLaRevision('nada').length === 0)
}

pruebasDeAplicar().then(() => {
  console.log(fallos === 0 ? '\nTodo bien.\n' : `\n${fallos} FALLOS.\n`)
  process.exit(fallos === 0 ? 0 : 1)
})
