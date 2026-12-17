import { agruparUsos, periodosInactivos, presenciaDe, resumenDeMinutos, tramosDeDiezMinutos, type CapturaDelDia, type FilaEquipo, type MinutoDelDia } from '@/lib/tracker/panel'
import { ajustesDelFormulario, ajustesEfectivos, dominioDeUrl, dominioValido, minutosValidos, texto, urlValida, usosValidos } from '@/lib/tracker/escritorio'

let fallos = 0
const ok = (n: string, bien: boolean, d: unknown = '') => {
  if (!bien) fallos++
  console.log(`  ${bien ? 'OK   ' : 'FALLA'} ${n}${bien || d === '' ? '' : ` -> ${JSON.stringify(d)}`}`)
}

const AHORA = Date.UTC(2026, 11, 17, 15, 0, 0)
const iso = (ms: number) => new Date(ms).toISOString()
const MIN = 60_000

console.log('\n=== textos y direcciones ===')
ok('quita saltos y espacios', texto('  Hola\n\tmundo  ', 50) === 'Hola mundo')
ok('recorta', texto('abcdef', 3) === 'abc')
ok('vacío = null', texto('   ', 10) === null && texto(5, 10) === null)
ok('dominio sin www y en minúsculas', dominioValido('WWW.Gmail.com') === 'gmail.com')
ok('un dominio con espacios no vale', dominioValido('no es un dominio') === null)
ok('el dominio de una dirección', dominioDeUrl('https://www.amazon.es/dp/B01?x=1') === 'amazon.es')
ok('localhost con puerto', dominioDeUrl('http://localhost:3000/a') === 'localhost:3000')
ok('una dirección que no es web no da dominio', dominioDeUrl('file:///C:/x.pdf') === null && urlValida('javascript:alert(1)') === null)
ok('direcciones larguísimas se recortan a 600', (urlValida('https://a.com/' + 'x'.repeat(1000)) ?? '').length === 600)

console.log('\n=== minutos que manda la app ===')
const mins = minutosValidos(
  [
    { m: iso(AHORA - 10 * MIN), s: 60, a: 45, t: 20, r: 30, px: 900, i: 0, app: 'Google Chrome', dom: 'mail.google.com' },
    { m: iso(AHORA - 10 * MIN + 25_000), s: 60, a: 50, t: 20, r: 30, px: 900, i: 0 }, // el mismo minuto: manda el último
    { m: iso(AHORA - 9 * MIN), s: 80, a: 99, t: 99, r: 99, px: -5, i: 70 }, // fuera de rango: se acota
    { m: iso(AHORA + 10 * MIN), s: 60, a: 1, t: 1, r: 0, px: 0, i: 0 }, // del futuro
    { m: iso(AHORA - 20 * 86_400_000), s: 60, a: 1, t: 1, r: 0, px: 0, i: 0 }, // de hace 20 días
    { m: iso(AHORA - 8 * MIN), s: 0, a: 0, t: 0, r: 0, px: 0, i: 0 }, // sin un segundo en marcha
    { m: 'no es una fecha', s: 60 },
    null,
  ],
  AHORA
)
ok('quedan dos minutos', mins.length === 2, mins)
ok('el minuto repetido se queda con lo último', mins[0]?.activos === 50 && mins[0]?.minuto === iso(AHORA - 10 * MIN))
ok('se redondea al minuto', mins[0]?.minuto.endsWith(':50:00.000Z') === true, mins[0]?.minuto)
ok('nada pasa de los segundos en marcha', mins[1]?.segundos === 60 && mins[1]?.activos === 60 && mins[1]?.inactivos === 60 && mins[1]?.px_raton === 0)
ok('no es un array: nada', minutosValidos({ m: 1 }, AHORA).length === 0)

console.log('\n=== tramos de uso ===')
const usos = usosValidos(
  [
    { ini: iso(AHORA - 5 * MIN), fin: iso(AHORA - 4 * MIN), app: 'Google Chrome', tit: 'Bandeja', url: 'https://mail.google.com/mail/u/0/', dom: 'otro.com' },
    { ini: iso(AHORA - 4 * MIN), fin: iso(AHORA - 4 * MIN), app: 'Excel' }, // dura 0
    { ini: iso(AHORA - 3 * MIN), fin: iso(AHORA - 3 * MIN + 2 * 3_600_000), app: 'Excel' }, // más de una hora y del futuro
    { ini: iso(AHORA - 3 * MIN), fin: iso(AHORA - 2 * MIN), app: '' }, // sin programa
    { ini: iso(AHORA - 2 * MIN), fin: iso(AHORA - MIN), app: 'Excel', tit: 'Libro1.xlsx', dom: 'NO VALE' },
  ],
  AHORA
)
ok('quedan dos', usos.length === 2, usos)
ok('el dominio sale de la dirección, no del que dice la app', usos[0]?.dominio === 'mail.google.com')
ok('segundos bien contados', usos[0]?.segundos === 60)
ok('un dominio inválido se queda en null', usos[1]?.dominio === null && usos[1]?.titulo === 'Libro1.xlsx')

console.log('\n=== ajustes ===')
const general = { clave: 'general', capturas_cada_min: 10, desenfocar: false, inactivo_tras_min: 5, guardar_capturas_dias: 90 }
ok('sin fila: los de partida', ajustesEfectivos(null).capturasCadaMin === 10)
ok('lo de la persona pisa lo general', ajustesEfectivos(general, { clave: 'x', capturas_cada_min: 5, desenfocar: null, inactivo_tras_min: null, guardar_capturas_dias: null }).capturasCadaMin === 5)
ok('y lo que deja en null lo hereda', ajustesEfectivos(general, { clave: 'x', capturas_cada_min: 5, desenfocar: null, inactivo_tras_min: null, guardar_capturas_dias: null }).inactivoTrasMin === 5)
ok('0 capturas = apagadas', ajustesEfectivos({ ...general, capturas_cada_min: 0 }).capturasCadaMin === 0)
const f1 = ajustesDelFormulario({ capturasCadaMin: 99, inactivoTrasMin: 0, desenfocar: true }, true)
ok('el formulario se acota', f1?.capturas_cada_min === 60 && f1?.inactivo_tras_min === 1 && f1?.desenfocar === true, f1)
ok('en la general, null no borra', ajustesDelFormulario({ capturasCadaMin: null }, true) === null)
ok('en una persona, null = heredar', ajustesDelFormulario({ capturasCadaMin: null }, false)?.capturas_cada_min === null)
ok('nada que cambiar = null', ajustesDelFormulario({}, true) === null && ajustesDelFormulario('x', true) === null)

console.log('\n=== resumen del día ===')
const m = (min: number, segundos: number, activos: number, inactivos = 0, dominio: string | null = null): MinutoDelDia => ({ ms: AHORA + min * MIN, segundos, activos, inactivos, teclado: 0, raton: activos, app: 'Chrome', dominio })
const dia = [m(0, 60, 30), m(1, 60, 60), m(2, 60, 0, 60), m(3, 60, 0, 60), m(4, 30, 15)]
const r = resumenDeMinutos(dia)
ok('conectado = todo lo que estuvo en marcha', r.conectadoSeg === 270, r)
ok('inactivo', r.inactivoSeg === 120)
ok('trabajado = conectado - inactivo', r.trabajadoSeg === 150)
ok('actividad sobre lo trabajado', r.pct === 70, r.pct)
ok('primero y último', r.primeroMs === AHORA && r.ultimoMs === AHORA + 5 * MIN)
ok('día vacío: sin %', resumenDeMinutos([]).pct === null && resumenDeMinutos([]).primeroMs === null)

console.log('\n=== tramos de 10 minutos ===')
const T0 = Date.UTC(2026, 11, 17, 14, 0, 0)
const cap = (msx: number): CapturaDelDia => ({ id: String(msx), ms: msx, mini: null, grande: null, actividad: 50, app: null, titulo: null, dominio: null, desenfocada: false, pantallas: 1 })
const tramos = tramosDeDiezMinutos(
  [
    { ms: T0 + 2 * MIN, segundos: 60, activos: 30, inactivos: 0, teclado: 0, raton: 0, app: 'Chrome', dominio: 'gmail.com' },
    { ms: T0 + 3 * MIN, segundos: 60, activos: 30, inactivos: 0, teclado: 0, raton: 0, app: 'Excel', dominio: null },
    { ms: T0 + 4 * MIN, segundos: 60, activos: 60, inactivos: 0, teclado: 0, raton: 0, app: 'Excel', dominio: null },
    { ms: T0 + 25 * MIN, segundos: 60, activos: 0, inactivos: 60, teclado: 0, raton: 0, app: 'Excel', dominio: null },
  ],
  [cap(T0 + 7 * MIN), cap(T0 + 6 * MIN), cap(T0 + 41 * MIN)]
)
ok('tres tramos (dos con tiempo y uno solo con captura)', tramos.length === 3, tramos.map((t) => t.inicioMs))
ok('el primero junta sus minutos', tramos[0]?.trabajadoSeg === 180 && tramos[0]?.pct === 67)
ok('el programa principal', tramos[0]?.principal === 'Excel')
ok('las capturas, en orden', tramos[0]?.capturas.map((c) => c.ms).join() === [T0 + 6 * MIN, T0 + 7 * MIN].join())
ok('un tramo solo inactivo no tiene %', tramos[1]?.pct === null && tramos[1]?.inactivoSeg === 60)

console.log('\n=== periodos de inactividad ===')
const p = periodosInactivos([
  { ...m(0, 60, 30, 20) }, // los últimos 20 s
  { ...m(1, 60, 0, 60) },
  { ...m(2, 60, 10, 15) }, // vuelve a los 15 s
  { ...m(10, 60, 0, 60) }, // otro, tras un hueco
  { ...m(20, 60, 50, 10) }, // menos de un minuto: no sale
])
ok('dos periodos', p.length === 2, p)
ok('empieza cuando dejó de tocar', p[0]?.desdeMs === AHORA + 40_000)
ok('acaba cuando volvió', p[0]?.hastaMs === AHORA + 2 * MIN + 15_000)
ok('y suma sus segundos', p[0]?.segundos === 95)

console.log('\n=== programas y webs ===')
const g = agruparUsos([
  { app: 'Google Chrome', dominio: 'mail.google.com', titulo: 'Bandeja', segundos: 300, veces: 3, url: 'https://mail.google.com/a' },
  { app: 'Microsoft Edge', dominio: 'mail.google.com', titulo: 'Bandeja', segundos: 100, veces: 1, url: null },
  { app: 'Google Chrome', dominio: 'mail.google.com', titulo: 'Un correo', segundos: 50, veces: 1, url: null },
  { app: 'Excel', dominio: null, titulo: 'Libro1', segundos: 200, veces: 2, url: null },
  { app: 'Excel', dominio: null, titulo: null, segundos: 10, veces: 1, url: null },
])
ok('una web y un programa', g.length === 2 && g[0]?.esWeb === true && g[1]?.esWeb === false, g)
ok('la web suma lo de los dos navegadores', g[0]?.segundos === 450 && g[0]?.app === 'Google Chrome')
ok('los títulos se juntan y se ordenan', g[0]?.titulos[0]?.titulo === 'Bandeja' && g[0]?.titulos[0]?.segundos === 400)
ok('sin título', g[1]?.titulos.some((t) => t.titulo === '(sin título)') === true)

console.log('\n=== presencia ===')
const eq = (o: Partial<FilaEquipo>): FilaEquipo => ({ id: 'e', user_id: 'u', estado: 'trabajando', estado_desde: iso(AHORA - 30 * MIN), ultimo_contacto_at: iso(AHORA - 30_000), app_ahora: 'Excel', titulo_ahora: 'Libro1', dominio_ahora: null, version_app: '1.0.1', nombre_equipo: 'PC-ANA', revocado_at: null, creado_at: iso(AHORA - 86_400_000), ...o })
ok('trabajando', presenciaDe([eq({})], AHORA).estado === 'trabajando')
ok('habló hace 5 min: desconectado', presenciaDe([eq({ ultimo_contacto_at: iso(AHORA - 5 * MIN) })], AHORA).estado === 'desconectado')
ok('parado no enseña el programa', presenciaDe([eq({ estado: 'parado' })], AHORA).app === null)
ok('manda el ordenador que habló el último', presenciaDe([eq({ estado: 'parado', ultimo_contacto_at: iso(AHORA - 2 * MIN) }), eq({ id: 'b', estado: 'inactivo' })], AHORA).estado === 'inactivo')
ok('sin sesión abierta: sin la app', presenciaDe([eq({ revocado_at: iso(AHORA) })], AHORA).estado === 'sin_app' && presenciaDe([], AHORA).estado === 'sin_app')

console.log(fallos === 0 ? '\nTODO BIEN\n' : `\n${fallos} FALLOS\n`)
if (fallos > 0) process.exit(1)
