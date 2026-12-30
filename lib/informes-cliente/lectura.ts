/**
 * LA LECTURA DEL INFORME: el titular y «Cómo ha ido», construidos con las cifras.
 *
 * Reglas (Raúl, 4 dic 2026, y las del sistema de documentos de Liberty Seller):
 *   · Informativo. Nada de «vamos a», «conseguiremos», fechas ni planes.
 *   · Pone en valor el trabajo de la agencia y lo que ha ido bien: abre con lo conseguido y lo hecho, y lo que ha ido peor se cuenta como cifra
 *     neutra o no se destaca. NUNCA se inventa ni se cambia una cifra: todo sale de los datos y el cliente lo puede comprobar en Amazon.
 *   · Nada que abra preguntas innecesarias: sin «lo que señalan los datos» ni avisos (se quitaron el 4 dic 2026).
 *   · Sin jerga: ni ACoS, ni TACOS, ni «negativizar», ni nombres de campaña internos.
 */
import { diasEspeciales, entero, euros, fecha, motorDePrecios, porcentaje, variacion, mesLargo, ventaSinAnuncio, type InformeCliente } from './tipos'

const pctAbs = (v: number | null) => (v == null ? '—' : porcentaje(Math.abs(v), 0))
const lista = (xs: string[]) => (xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} y ${xs[xs.length - 1]}`)

export function construirLectura(d: Omit<InformeCliente, 'lectura'>): InformeCliente['lectura'] {
  const a = d.negocio.actual
  const b = d.negocio.anterior
  const pa = d.publicidad.actual
  const pb = d.publicidad.anterior
  const mensual = d.tipo === 'mensual'
  const vVentas = variacion(a.ventas, b.ventas)
  // Sujeto y comparación con concordancia: «Noviembre 2026 cierra», «La semana cierra», «Estas dos semanas cierran», «Estos 30 días cierran» (el mensual del ciclo)
  const mesNatural = d.mesNatural ?? mensual
  const sujeto = mesNatural ? `${capital(mesLargo(d.hasta.slice(0, 7)))} cierra` : d.tipo === 'semanal' ? 'La semana cierra' : d.tipo === 'quincenal' ? 'Estas dos semanas cierran' : `Estos ${d.dias} días cierran`
  const anteriorTxt = mesNatural ? 'el mes anterior' : d.tipo === 'semanal' ? 'la semana anterior' : d.tipo === 'quincenal' ? 'las dos semanas anteriores' : `los ${d.dias} días anteriores`
  const anteriorCorto = mesNatural ? 'el mes anterior' : d.tipo === 'semanal' ? 'la anterior' : d.tipo === 'quincenal' ? 'las dos anteriores' : 'los anteriores'

  /* ---------- lo que destaca del mes en el año ---------- */
  let destacadoMes: string | null = null
  if (mesNatural) {
    const mes = d.hasta.slice(0, 7)
    const meses = d.negocio.serie.filter((x) => x.ventas > 0).slice(-12)
    const este = meses.find((x) => x.mes === mes)
    if (este && meses.length >= 4) {
      const puesto = 1 + meses.filter((x) => x.ventas > este.ventas).length
      const ambito = meses.every((x) => x.mes.slice(0, 4) === mes.slice(0, 4)) ? 'del año' : 'de los últimos doce meses'
      const media = meses.reduce((t, x) => t + x.ventas, 0) / meses.length
      if (puesto <= 3) destacadoMes = `${['el mejor', 'el segundo mejor', 'el tercer mejor'][puesto - 1]} mes ${ambito}`
      else if (este.ventas > media * 1.02) destacadoMes = `por encima de la media mensual ${ambito}`
    }
  }

  /* ---------- titular: siempre con lo que suma ---------- */
  // Las optimizaciones son lo que se cambia en la cuenta; los envíos a Amazon se cuentan aparte (no son «optimizaciones de la publicidad»)
  // Ni el montaje de campañas nuevas (ponerlas en marcha no es optimizarlas: 10 dic 2026, mensual de Solter con «260 optimizaciones»)
  const optimizaciones = d.trabajo.hecho.filter((h) => h.clave !== 'envios' && h.clave !== 'montaje')
  const envios = d.trabajo.hecho.find((h) => h.clave === 'envios') ?? null
  const montaje = d.trabajo.hecho.find((h) => h.clave === 'montaje' && h.cantidad > 0) ?? null
  const montajeTxt = montaje ? (montaje.desglose?.[0]?.match(/campañas? para/) ? montaje.desglose[0].replace(/^(\d[\d.]*) (campañas?) para/, (_, k: string, c: string) => `${k} ${c} ${c === 'campaña' ? 'nueva' : 'nuevas'} para`) : `${entero(montaje.cantidad)} ${montaje.cantidad === 1 ? 'campaña nueva' : 'campañas nuevas'}`) : null
  const nFichas = d.seo?.productos ?? new Set(d.trabajo.fichas.map((f) => f.asin)).size
  const n = optimizaciones.reduce((t, h) => t + h.cantidad, 0)
  const reventa = d.enfoque === 'reventa' || d.enfoque === 'mixto'
  const donde = reventa ? 'en la cuenta' : 'en la publicidad'
  // Reventa con solo el motor de precios (Shoplamp): son ajustes de precio, no «optimizaciones» (30 dic 2026)
  const soloPrecios = optimizaciones.length > 0 && optimizaciones.every((h) => h.clave === 'precios')
  const trabajoTxt = n > 0 ? (soloPrecios ? `${entero(n)} ${n === 1 ? 'ajuste de precio' : 'ajustes de precio'}` : `${entero(n)} ${n === 1 ? 'optimización aplicada' : 'optimizaciones aplicadas'} ${donde}`) : null
  let titular: string
  // Sin ventas leídas (cuenta sin datos del periodo): nunca un «0 € vendidos» de titular; se abre con lo que sí hay
  if (!(a.ventas > 0)) {
    const resumen = `Resumen ${mesNatural ? `de ${mesLargo(d.hasta.slice(0, 7))}` : d.tipo === 'semanal' ? 'de la semana' : 'del periodo'}`
    titular = trabajoTxt
      ? `${sujeto} con ${trabajoTxt}${pa.ventas > 0 ? `, y la publicidad ha traído ${euros(pa.ventas)} en ventas` : ''}.`
      : pa.ventas > 0
        ? `${sujeto} con ${euros(pa.ventas)} en ventas que llegan por la publicidad.`
        : `${resumen}.`
  } else if (vVentas != null && vVentas >= 0.02) titular = `${sujeto} con ${euros(a.ventas)} vendidos, un ${pctAbs(vVentas)} más que ${anteriorCorto}${destacadoMes ? `: ${destacadoMes}` : ''}.`
  else if (vVentas != null && vVentas > -0.02) titular = `${sujeto} con ${euros(a.ventas)} vendidos, en línea con ${anteriorCorto}${trabajoTxt ? `, y ${trabajoTxt}` : ''}.`
  else if (destacadoMes) titular = `${sujeto} con ${euros(a.ventas)} vendidos, ${destacadoMes}${trabajoTxt ? `, y ${trabajoTxt}` : ''}.`
  else titular = `${sujeto} con ${euros(a.ventas)} vendidos${trabajoTxt ? ` y ${trabajoTxt}` : ''}.`

  /* ---------- cómo ha ido ---------- */
  const puntos: string[] = []

  // 1 · El trabajo, lo primero
  // En primera persona del plural, nunca «Liberty Seller ha…» (Raúl, 11 dic 2026: «pon hemos analizado, no Liberty Seller desde tercera persona»)
  const ademas = [montajeTxt ? `hemos puesto en marcha ${montajeTxt}` : null, nFichas ? `hemos actualizado ${nFichas} ${nFichas === 1 ? 'ficha' : 'fichas'}` : null].filter((x): x is string => Boolean(x))
  if (n > 0) {
    // Los bloques (7 dic 2026) traen su desglose («312 búsquedas excluidas», «7 pujas bajadas»): hasta cuatro líneas, de lo más numeroso
    // Primero la línea principal de cada bloque y luego el resto: así se ve lo que se impulsa y lo que se capta, no solo lo que se recorta
    // (Abril, diciembre: salían «88 pujas bajadas, 32 búsquedas excluidas, 13 presupuestos bajados…», todo recortes; 30 dic 2026)
    const lineas = [...optimizaciones]
      .sort((x, y) => y.cantidad - x.cantidad)
      .map((h) => (h.desglose?.length ? h.desglose : [h.cantidad === 1 ? `1 ${h.singular}` : `${entero(h.cantidad)} ${h.titulo.charAt(0).toLowerCase()}${h.titulo.slice(1)}`]))
    const partes = [...lineas.map((l) => l[0]), ...lineas.flatMap((l) => l.slice(1))].filter(Boolean).slice(0, 4)
    const ahorro = optimizaciones.find((h) => h.ahorro != null)?.ahorro ?? null
    puntos.push(
      `Hemos ${reventa ? 'vigilado la cuenta' : 'analizado la publicidad'} a diario y hemos aplicado ${entero(n)} ${soloPrecios ? (n === 1 ? 'ajuste de precio' : 'ajustes de precio') : n === 1 ? 'optimización' : 'optimizaciones'}${partes.length ? ` (${lista(partes)})` : ''}${ademas.length ? `; además, ${lista(ademas)}` : ''}.${ahorro ? ` Las búsquedas excluidas habían gastado ${euros(ahorro)} en el mes anterior sin traer ninguna venta: ese dinero queda para lo que vende.` : ''}`,
    )
  } else if (ademas.length) puntos.push(`${capital(lista(ademas))}.`)
  // Sin optimizaciones no se dice nada: «no ha hecho falta aplicar cambios» suena a que no se ha hecho nada (Raúl, 7 dic 2026: «la 1 no la ponemos»)
  if (envios && envios.cantidad > 0)
    puntos.push(`${envios.cantidad === 1 ? 'Ha salido 1 envío' : `Han salido ${envios.cantidad} envíos`} a los almacenes de Amazon${envios.desglose?.length ? ` (${envios.desglose[0]})` : ''}.`)

  // 2 · Lo que ha ido bien, ordenado por lo que pesa
  const logros: Array<{ peso: number; texto: string }> = []
  const e = d.mercado?.embudo
  if (e && e.impresiones.sector > 0 && e.compras.sector > 0) {
    const ci = e.impresiones.nuestro / e.impresiones.sector
    const cc = e.compras.nuestro / e.compras.sector
    // «El producto» solo si hay uno: con un catálogo, son los productos de la marca (Solter, 10 dic 2026)
    const varios = d.negocio.productos.filter((p) => p.ventas > 0).length > 1
    if (ci > 0 && cc > ci * 1.3)
      logros.push({
        peso: 90,
        texto: varios
          ? `En las búsquedas de su sector, los productos de ${d.cliente} se llevan el ${porcentaje(cc)} de las compras con el ${porcentaje(ci)} de lo que se enseña: quien los ve, los compra ${(cc / ci).toFixed(1).replace('.', ',')} veces más que la media del mercado.`
          : `En las búsquedas de su sector, el producto se lleva el ${porcentaje(cc)} de las compras con el ${porcentaje(ci)} de lo que se enseña: quien lo ve, lo compra ${(cc / ci).toFixed(1).replace('.', ',')} veces más que la media del mercado.`,
      })
  }
  // El precio como argumento: más barato que el mercado donde mejor vende
  const pm = d.mercado?.precio
  const ventaja = pm ? (pm.ventaja ?? (pm.mercado > 0 ? 1 - pm.nuestro / pm.mercado : 0)) : 0
  if (pm && ventaja >= 0.03)
    logros.push({
      peso: 78,
      texto:
        pm.busquedas === 1
          ? `En la búsqueda donde mejor vende, su precio está un ${porcentaje(ventaja, 0)} por debajo de la mediana del mercado.`
          : `En las ${pm.busquedas} búsquedas donde mejor vende, su precio está de media un ${porcentaje(ventaja, 0)} por debajo de la mediana del mercado${pm.masBaratas ? ` (más barato en ${pm.masBaratas} de ellas)` : ''}.`,
    })
  // El contexto del mes: el mejor día, y si cae en Black Friday o Cyber Monday, se dice
  const dias = d.negocio.diario.filter((x) => x.ventas > 0)
  const mejorDia = dias.reduce<(typeof dias)[number] | null>((m, x) => (!m || x.ventas > m.ventas ? x : m), null)
  const mediaDia = d.dias > 0 ? a.ventas / d.dias : 0
  if (mejorDia && d.dias >= 7 && mediaDia > 0 && mejorDia.ventas >= mediaDia * 1.8) {
    const especial = diasEspeciales(d.desde, d.hasta).find((x) => x.dia === mejorDia.dia)
    logros.push({ peso: 58, texto: `El mejor día fue el ${fecha(mejorDia.dia)}${especial ? ` (${especial.nombre})` : ''}, con ${euros(mejorDia.ventas)} vendidos: ${(mejorDia.ventas / mediaDia).toFixed(1).replace('.', ',')} veces la media diaria.` })
  }
  // SEO: una ficha trabajada que ya ha dado resultado
  const medida = [...(d.seo?.fichas ?? []).filter((f) => f.resultado).map((f) => ({ producto: f.producto, texto: f.resultado! })), ...(d.seo?.medidas ?? [])][0]
  if (medida) {
    const nombre = medida.producto.replace(/ · [^·]+$/, '')
    // «de 1,2 a 2,0 unidades al día…» (las unidades) lleva verbo; la frase de Brand Analytics ya lo trae
    const t = /^de /.test(medida.texto) ? `pasa ${medida.texto}` : `${medida.texto.charAt(0).toLowerCase()}${medida.texto.slice(1)}`
    logros.push({ peso: 72, texto: `Tras actualizar la ficha de «${nombre.length > 50 ? `${nombre.slice(0, 49).trim()}…` : nombre}», ${t.replace(/\.?$/, '.')}` })
  }
  // Sin «cada 100 € vendidos con anuncio cuestan…» (11 dic 2026, Raúl: «quita eso de 100 €»)
  const ganadas = d.mercado?.busquedas.filter((x) => x.etiqueta === 'Búsqueda ganada') ?? []
  if (ganadas.length)
    logros.push({
      peso: 80,
      texto:
        ganadas.length === 1
          ? `En la búsqueda «${ganadas[0].consulta}» la cuenta se lleva más de un tercio de todas las compras.`
          : `Hay ${ganadas.length} búsquedas en las que la cuenta se lleva más de un tercio de todas las compras, como ${lista(ganadas.slice(0, 2).map((x) => `«${x.consulta}»`))}.`,
    })
  const vPub = variacion(pa.ventas, pb.ventas)
  if (vPub != null && vPub >= 0.03) logros.push({ peso: 70, texto: `Las ventas que llegan por la publicidad suben un ${pctAbs(vPub)}, hasta ${euros(pa.ventas)}.` })
  // Solo si la tasa ya es baja: una tasa alta, aunque baje, abre preguntas
  if (a.tasaDevolucion != null && b.tasaDevolucion != null && a.tasaDevolucion < b.tasaDevolucion * 0.9 && a.tasaDevolucion <= 0.08)
    logros.push({ peso: 65, texto: `Las devoluciones bajan del ${porcentaje(b.tasaDevolucion)} al ${porcentaje(a.tasaDevolucion)} de las unidades vendidas.` })
  const vUds = variacion(a.unidades, b.unidades)
  if (vUds != null && vUds >= 0.03) logros.push({ peso: 60, texto: `Se han vendido ${entero(a.unidades)} unidades, un ${pctAbs(vUds)} más que ${anteriorTxt}.` })
  for (const m of d.negocio.mercados) {
    const v = variacion(m.actual.ventas, m.anterior.ventas)
    if (v != null && v >= 0.05 && m.actual.ventas >= Math.max(100, a.ventas * 0.05) && d.negocio.mercados.length > 1) logros.push({ peso: 55, texto: `${m.nombre} crece un ${pctAbs(v)}, hasta ${euros(m.actual.ventas)}.` })
  }
  // Reventa: la Buy Box, SOLO si la mueve nuestro motor de precios (si no, lo que se gana o se pierde no es trabajo nuestro: ShoesF, 7 dic 2026).
  // Del stock no se dice nada: lo que falta se lee como un problema (Raúl, 7 dic 2026: «no poner que hay cosas sin stock»)
  const bb = d.reventa?.buybox
  if (motorDePrecios(bb) && bb) {
    if (bb.pct != null && bb.pct >= 0.5) logros.push({ peso: 92, texto: `La cuenta tiene la Buy Box en el ${porcentaje(bb.pct, 0)} de sus ofertas (${entero(bb.nuestras)} de ${entero(bb.ofertas)}).` })
    if (bb.cambiosPrecio > 0 && !optimizaciones.some((h) => h.clave === 'precios'))
      logros.push({
        peso: 86,
        texto: `Nuestro motor de precios ha ajustado ${entero(bb.cambiosPrecio)} ${bb.cambiosPrecio === 1 ? 'precio' : 'precios'} en el periodo${bb.subidas > 0 && bb.bajadas > 0 ? ` (${entero(bb.subidas)} ${bb.subidas === 1 ? 'subida' : 'subidas'} donde había margen y ${entero(bb.bajadas)} ${bb.bajadas === 1 ? 'bajada' : 'bajadas'} para recuperar la Buy Box)` : ''}.`,
      })
  }
  // El beneficio, cuando sube (lo que baja no se destaca)
  const vBen = a.beneficio != null && a.beneficio > 0 && b.beneficio != null && b.beneficio > 0 ? variacion(a.beneficio, b.beneficio) : null
  if (vBen != null && vBen >= 0.05 && a.beneficio != null) logros.push({ peso: 88, texto: `El beneficio neto sube un ${pctAbs(vBen)}, hasta ${euros(a.beneficio)}.` })
  const organica = ventaSinAnuncio(a.ventas, pa.ventas, a.ventasPublicidad)
  if (!reventa && organica != null && organica >= 0.5) logros.push({ peso: 50, texto: `El ${porcentaje(organica, 0)} de la venta llega sin anuncio, de forma orgánica.` })
  const vGasto = variacion(pa.gasto, pb.gasto)
  if (vGasto != null && vGasto <= -0.05) logros.push({ peso: 45, texto: `La inversión en publicidad se ha ajustado a ${euros(pa.gasto)}, un ${pctAbs(vGasto)} menos que ${anteriorTxt}, concentrada en lo que vende.` })
  const vTicket = variacion(a.ticketMedio, b.ticketMedio)
  if (vTicket != null && vTicket >= 0.03 && a.ticketMedio != null) logros.push({ peso: 40, texto: `El ticket medio sube a ${euros(a.ticketMedio, 2)}.` })
  if (a.conversion != null && b.conversion != null && a.conversion > b.conversion * 1.03)
    logros.push({ peso: 75, texto: `De cada 100 visitas a las fichas salen ${(a.conversion * 100).toFixed(1).replace('.', ',')} unidades, frente a ${(b.conversion * 100).toFixed(1).replace('.', ',')} antes.` })
  logros.sort((x, y) => y.peso - x.peso)
  puntos.push(...logros.slice(0, mensual ? 5 : 4).map((x) => x.texto))

  // 3 · Las cifras de base, en neutro (sin destacar lo que baja)
  const conVenta = d.negocio.mercados.filter((m) => m.actual.ventas > 0)
  if (conVenta.length > 1) {
    const [p0, ...resto] = conVenta
    const otros = resto.filter((m) => m.actual.ventas >= a.ventas * 0.03).slice(0, 2)
    puntos.push(`${p0.nombre} aporta el ${porcentaje(p0.actual.ventas / Math.max(1, a.ventas), 0)} de la venta (${euros(p0.actual.ventas)})${otros.length ? `, seguida de ${lista(otros.map((m) => `${m.nombre} (${euros(m.actual.ventas)})`))}` : ''}.`)
  }
  const yaTicket = logros.some((x) => x.texto.includes('ticket medio'))
  if (a.unidades > 0 && !logros.some((x) => x.texto.includes('unidades, un')))
    puntos.push(`${entero(a.unidades)} unidades en ${entero(a.pedidos)} pedidos${yaTicket || a.ticketMedio == null ? '' : `, con un ticket medio de ${euros(a.ticketMedio, 2)}`}.`)
  if (pa.gasto > 0 && !logros.some((x) => x.texto.startsWith('Las ventas que llegan por la publicidad'))) puntos.push(`La publicidad ha traído ${euros(pa.ventas)} en ventas y ${entero(pa.pedidos)} pedidos.`)

  return { titular, puntos, destacadoMes }
}

const capital = (t: string) => t.charAt(0).toUpperCase() + t.slice(1)

/** Palabras que no pueden salir en lo que lee el cliente (promesas y vocabulario interno) */
export function textoNoPermitido(texto: string): string[] {
  const malos = [/\bTACOS\b/i, /\bvamos a\b/i, /\bconseguiremos\b/i, /\blograremos\b/i, /\bgarantiz/i, /\bACoS\b/, /\bbulk\b/i, /\bnegativiz/i, /\bS[1-4]\b/, /\bSOP\b/, /\bLog\b/]
  return malos.filter((r) => r.test(texto)).map((r) => r.source)
}
