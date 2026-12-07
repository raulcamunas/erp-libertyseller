/**
 * EL INFORME QUE VE EL CLIENTE: una página web que también se imprime como PDF A4 (mismo componente, mismo HTML).
 *
 * Identidad de Liberty Seller: negro 141414, naranja F26212, crema EDE6DC; Sora en titulares e Inter en el cuerpo. Sin verdes.
 * Informativo y en positivo (Raúl, 4 dic 2026): nada de planes ni promesas; lo que mejora se destaca en naranja con su porcentaje, lo que empeora
 * sale como dato neutro («octubre: 9.551 €»); sin avisos ni «lo que señalan los datos». Las cifras, siempre las reales.
 *
 * El CSS va dentro del componente (clases con prefijo `lsi-`) para que la página pública y el PDF no dependan de nada más.
 */
import type { ReactNode } from 'react'
import {
  TITULO,
  acosDe,
  entero,
  euros,
  fecha,
  mesCorto,
  mesLargo,
  motorDePrecios,
  periodoEnTexto,
  porcentaje,
  variacion,
  type Enfoque,
  type InformeCliente,
  type ProductoInforme,
  type Seccion,
  type BusquedaMercado,
} from '@/lib/informes-cliente/tipos'
import { NOMBRE_ACCION } from '@/lib/informes-cliente/acciones'

const ETIQUETAS: Record<string, { clase: string; explica: string }> = {
  'Búsqueda ganada': { clase: 'gana', explica: 'La cuenta se lleva al menos un tercio de las compras de esa búsqueda.' },
  'Convierte por encima de la media': { clase: 'sube', explica: 'Quien ve el producto, lo compra más que la media del mercado.' },
  'En la media del mercado': { clase: 'media', explica: 'Se lleva de las compras lo mismo que de lo que se enseña.' },
  'Con recorrido': { clase: 'poca', explica: 'Búsquedas donde todavía queda cuota por ganar.' },
}

const esAsin = (t: string) => /^b0[a-z0-9]{8}$/i.test(t.trim())
const terminoLegible = (t: string) => (esAsin(t) ? `En la ficha de un competidor` : t)
const pctCuota = (v: number | null) => (v == null ? '—' : porcentaje(v, v < 0.1 ? 1 : 0))

/**
 * La comparación de una cifra con el periodo anterior, en positivo: si mejora, en naranja con su porcentaje; si se mantiene, «en línea»;
 * si empeora, solo el dato de antes en gris (o, en las ventas del mes, su puesto en el año si está entre los tres mejores).
 */
function Delta({
  actual,
  anterior,
  etiqueta,
  formato,
  menorEsMejor = false,
  alternativa = null,
}: {
  actual: number | null
  anterior: number | null
  etiqueta: string
  formato: (n: number) => string
  menorEsMejor?: boolean
  alternativa?: string | null
}) {
  const v = variacion(actual, anterior)
  if (v == null || anterior == null) return alternativa ? <span className="lsi-delta lsi-up">{alternativa}</span> : null
  const mejora = menorEsMejor ? v < -0.02 : v > 0.02
  if (mejora)
    return (
      <span className="lsi-delta lsi-up">
        {v > 0 ? '▲' : '▼'} {porcentaje(Math.abs(v), 0)} <span className="lsi-delta-vs">vs {etiqueta}</span>
      </span>
    )
  if (alternativa) return <span className="lsi-delta lsi-up">{alternativa}</span>
  if (Math.abs(v) <= 0.02) return <span className="lsi-delta">en línea con {etiqueta}</span>
  return (
    <span className="lsi-delta">
      {etiqueta}: {formato(anterior)}
    </span>
  )
}

function Kpi({ etiqueta, valor, nota, hero }: { etiqueta: string; valor: string; nota?: ReactNode; hero?: boolean }) {
  return (
    <div className={`lsi-kpi ${hero ? 'lsi-kpi-hero' : ''}`}>
      <div className="lsi-kpi-label">{etiqueta}</div>
      <div className="lsi-kpi-valor">{valor}</div>
      {nota && <div className="lsi-kpi-nota">{nota}</div>}
    </div>
  )
}

function Seccion({ n, kicker, titulo, entradilla, children, salto, junto }: { n: string; kicker: string; titulo: string; entradilla?: ReactNode; children?: ReactNode; salto?: boolean; junto?: ReactNode }) {
  const cabeza = (
    // La cabecera de la sección no se queda sola al pie de una página: reserva sitio para lo que la sigue
    <div className="lsi-cabeza-seccion">
      <div className="lsi-kicker">
        <span className="lsi-kicker-n">{n}</span> · {kicker}
      </div>
      <h2 className="lsi-h1">{titulo}</h2>
      <div className="lsi-regla" />
      {entradilla && <p className="lsi-entradilla">{entradilla}</p>}
    </div>
  )
  return (
    <section className={`lsi-seccion ${salto ? 'lsi-salto' : ''}`}>
      {/* `junto`: lo primero de la sección (una tabla) va en la misma página que su título; si no cabe, pasan los dos a la siguiente */}
      {junto ? (
        <div className="lsi-junto">
          {cabeza}
          {junto}
        </div>
      ) : (
        cabeza
      )}
      {children}
    </section>
  )
}

/** Barras de ventas por mes: el mes del informe en naranja, los demás en gris */
function SerieMeses({ serie, mesActual }: { serie: InformeCliente['negocio']['serie']; mesActual: string }) {
  const datos = serie.filter((s) => s.ventas > 0).slice(-12)
  if (datos.length < 2) return null
  // La marca de lo invertido en publicidad, solo en una cuenta que anuncia (en ShoesF no hay publicidad y la marca era una raya sin sentido)
  const conPublicidad = datos.some((d) => d.publicidad > 0)
  const max = Math.max(...datos.map((d) => d.ventas))
  const W = 640
  const H = 190
  const ancho = W / datos.length
  return (
    <svg viewBox={`0 0 ${W} ${H + 34}`} className="lsi-grafico" role="img" aria-label="Ventas por mes">
      <line x1="0" y1={H} x2={W} y2={H} stroke="#E5E1DB" />
      {datos.map((d, i) => {
        const h = Math.max(2, (d.ventas / max) * (H - 26))
        const x = i * ancho + ancho * 0.18
        const w = ancho * 0.64
        const actual = d.mes === mesActual
        return (
          <g key={d.mes}>
            <rect x={x} y={H - h} width={w} height={h} rx="3" fill={actual ? '#F26212' : '#D9D2C7'} />
            {/* La inversión en publicidad de ese mes, como una marca oscura dentro de la barra */}
            {conPublicidad && <rect x={x + w * 0.3} y={H - Math.max(1, (d.publicidad / max) * (H - 26))} width={w * 0.4} height={Math.max(1, (d.publicidad / max) * (H - 26))} rx="2" fill={actual ? '#141414' : '#9C9289'} opacity="0.55" />}
            {(actual || d.ventas === max) && (
              <text x={x + w / 2} y={H - h - 7} textAnchor="middle" className="lsi-g-valor">
                {euros(d.ventas)}
              </text>
            )}
            <text x={x + w / 2} y={H + 18} textAnchor="middle" className={`lsi-g-eje ${actual ? 'lsi-g-eje-actual' : ''}`}>
              {mesCorto(d.mes)}
            </text>
          </g>
        )
      })}
    </svg>
  )
}

/** Barras día a día del periodo */
function Diario({ diario }: { diario: InformeCliente['negocio']['diario'] }) {
  if (diario.length < 5) return null
  const max = Math.max(...diario.map((d) => d.ventas), 1)
  const W = 640
  const H = 110
  const ancho = W / diario.length
  return (
    <svg viewBox={`0 0 ${W} ${H + 22}`} className="lsi-grafico" role="img" aria-label="Ventas por día">
      <line x1="0" y1={H} x2={W} y2={H} stroke="#E5E1DB" />
      {diario.map((d, i) => {
        const h = Math.max(1.5, (d.ventas / max) * (H - 8))
        return <rect key={d.dia} x={i * ancho + ancho * 0.15} y={H - h} width={ancho * 0.7} height={h} rx="1.5" fill="#F26212" opacity={d.ventas === max ? 1 : 0.7} />
      })}
      {[0, Math.floor(diario.length / 2), diario.length - 1].map((i, k) => (
        <text key={i} x={k === 0 ? i * ancho + ancho * 0.15 : k === 2 ? i * ancho + ancho * 0.85 : i * ancho + ancho / 2} y={H + 16} textAnchor={k === 0 ? 'start' : k === 2 ? 'end' : 'middle'} className="lsi-g-eje">
          {Number(diario[i].dia.slice(8, 10))}/{Number(diario[i].dia.slice(5, 7))}
        </text>
      ))}
    </svg>
  )
}

/** El embudo de la búsqueda: qué parte del mercado es nuestra en cada paso */
function Embudo({ e }: { e: NonNullable<InformeCliente['mercado']>['embudo'] }) {
  const pasos = [
    { nombre: 'Se enseña', sub: 'impresiones', ...e.impresiones },
    { nombre: 'Hacen clic', sub: 'clics', ...e.clics },
    { nombre: 'Al carrito', sub: 'añadidos', ...e.cesta },
    { nombre: 'Compran', sub: 'compras', ...e.compras },
  ].map((p) => ({ ...p, cuota: p.sector > 0 ? p.nuestro / p.sector : 0 }))
  const max = Math.max(...pasos.map((p) => p.cuota), 0.01)
  return (
    <div className="lsi-embudo">
      {pasos.map((p) => (
        <div key={p.nombre} className="lsi-embudo-fila">
          <div className="lsi-embudo-nombre">
            {p.nombre}
            <span>
              {entero(p.nuestro)} de {entero(p.sector)} {p.sub}
            </span>
          </div>
          <div className="lsi-embudo-barra">
            <div style={{ width: `${Math.max(2, (p.cuota / max) * 100)}%` }} />
          </div>
          <div className="lsi-embudo-cuota">{porcentaje(p.cuota)}</div>
        </div>
      ))}
    </div>
  )
}

function Etiqueta({ texto }: { texto: string }) {
  return <span className={`lsi-etq lsi-etq-${ETIQUETAS[texto]?.clase ?? 'media'}`}>{texto}</span>
}

type ElementoKpi = { id: string; el: ReactNode } | null

export function InformeClienteDoc({ d, excelHref }: { d: InformeCliente; excelHref?: string | null }) {
  const a = d.negocio.actual
  const b = d.negocio.anterior
  const pa = d.publicidad.actual
  const pb = d.publicidad.anterior
  const mensual = d.tipo === 'mensual'
  const semanal = d.tipo === 'semanal'
  const enfoque: Enfoque = d.enfoque ?? 'marca_propia'
  // El mensual del ciclo S1–S4 son 30 días que acaban un domingo: se titula con sus fechas y se compara con los 30 días de antes
  const mesNatural = d.mesNatural ?? mensual
  const etiquetaAnterior = mesNatural ? mesLargo(d.anterior.hasta.slice(0, 7)).split(' ')[0] : `${d.dias} días antes`
  const titulo = mesNatural ? capital(mesLargo(d.hasta.slice(0, 7))) : capital(periodoEnTexto(d.desde, d.hasta))
  // Los módulos del cliente (Configuración, 378) menos lo que el gestor ha quitado al editar (aplicarEdiciones). Los informes de antes, todos
  const ve = (s: Seccion) => (!d.modulos || d.modulos.includes(s)) && !d.ocultas?.includes(s)
  const topN = semanal ? 3 : d.tipo === 'quincenal' ? 5 : 10
  const bb = d.reventa?.buybox ?? null
  // La Buy Box solo se enseña si la mueve NUESTRO motor de precios: si no, ni es trabajo nuestro ni suma (ShoesF, 7 dic 2026)
  const motor = motorDePrecios(bb)
  const st = d.reventa?.stock ?? null
  const tareas = d.trabajo.tareas ?? []
  // ¿Anuncia la cuenta? En ShoesF no hay publicidad y no se nombra (Raúl, 7 dic 2026: «lo de invertido no sé qué hace ahí»)
  const conPublicidad = a.publicidad > 0 || d.negocio.serie.some((x) => x.publicidad > 0)
  // ¿Tiene la cuenta sus costes de producto? Sin ellos el beneficio no sale (el motor lo deja en null si cubren menos del 95 % de las unidades) y en su sitio va
  // la facturación (Raúl, 7 dic 2026: «hay clientes que no vamos a tener sus COGS»)
  const conCostes = a.beneficio != null
  const mercadosTxt = d.negocio.mercados.filter((m) => m.actual.ventas > 0).map((m) => m.nombre).join(', ').replace(/, ([^,]*)$/, ' y $1')
  const vendidos = d.negocio.productos.filter((p) => p.ventas > 0)
  const propias = vendidos.filter((p) => p.propia !== false)
  const reventas = vendidos.filter((p) => p.propia === false)
  const estrella = (enfoque === 'reventa' ? vendidos : propias.length ? propias : vendidos)[0] ?? null
  const organica = a.ventas > 0 && a.ventasPublicidad > 0 ? 1 - a.ventasPublicidad / a.ventas : null
  const organicaAntes = b.ventas > 0 && b.ventasPublicidad > 0 ? 1 - b.ventasPublicidad / b.ventas : null
  let n = 0
  const sig = () => String(++n).padStart(2, '0')

  /* ---------- las cifras de la primera página, según el enfoque y el informe ---------- */
  const K: Record<string, ElementoKpi> = {
    ventas: { id: 'ventas', el: <Kpi hero etiqueta="Ventas totales" valor={euros(a.ventas)} nota={<Delta actual={a.ventas} anterior={b.ventas} etiqueta={etiquetaAnterior} formato={(x) => euros(x)} alternativa={d.lectura.destacadoMes ? capital(d.lectura.destacadoMes.replace(/^el /, '')) : null} />} /> },
    unidades: { id: 'unidades', el: <Kpi etiqueta="Unidades" valor={entero(a.unidades)} nota={<Delta actual={a.unidades} anterior={b.unidades} etiqueta={etiquetaAnterior} formato={entero} />} /> },
    pub100:
      a.publicidad > 0 && a.tacos != null
        ? { id: 'pub100', el: <Kpi etiqueta="Publicidad por cada 100 € vendidos" valor={euros(a.tacos * 100, 2)} nota={<Delta actual={a.tacos * 100} anterior={b.tacos != null ? b.tacos * 100 : null} etiqueta={etiquetaAnterior} formato={(x) => euros(x, 2)} menorEsMejor />} /> }
        : null,
    estrella: estrella ? { id: 'estrella', el: <Kpi etiqueta="Producto estrella" valor={euros(estrella.ventas)} nota={<span className="lsi-delta">{corto(estrella.nombre, 38)}</span>} /> } : null,
    // Beneficio, margen y ROI solo cuando suman (lo que resta no se destaca: se omite, nunca se maquilla la cifra)
    beneficio: a.beneficio != null && a.beneficio > 0 ? { id: 'beneficio', el: <Kpi etiqueta="Beneficio neto" valor={euros(a.beneficio)} nota={<Delta actual={a.beneficio} anterior={b.beneficio ?? null} etiqueta={etiquetaAnterior} formato={(x) => euros(x)} />} /> } : null,
    margen: a.margen != null && a.margen > 0 ? { id: 'margen', el: <Kpi etiqueta="Margen" valor={porcentaje(a.margen)} nota={<Delta actual={a.margen} anterior={b.margen ?? null} etiqueta={etiquetaAnterior} formato={(x) => porcentaje(x)} />} /> } : null,
    roi: a.roi != null && a.roi > 0 ? { id: 'roi', el: <Kpi etiqueta="Retorno sobre el coste (ROI)" valor={porcentaje(a.roi, 0)} nota={<Delta actual={a.roi} anterior={b.roi ?? null} etiqueta={etiquetaAnterior} formato={(x) => porcentaje(x, 0)} />} /> } : null,
    organica: organica != null ? { id: 'organica', el: <Kpi etiqueta="Venta sin anuncio" valor={porcentaje(organica, 0)} nota={<Delta actual={organica} anterior={organicaAntes} etiqueta={etiquetaAnterior} formato={(x) => porcentaje(x, 0)} />} /> } : null,
    buybox: motor && bb?.pct != null && bb.pct >= 0.5 ? { id: 'buybox', el: <Kpi etiqueta="Buy Box ahora" valor={porcentaje(bb.pct, 0)} nota={<span className="lsi-delta">{`${entero(bb.nuestras)} de ${entero(bb.ofertas)} ofertas`}</span>} /> } : null,
    precios: bb && bb.cambiosPrecio > 0 ? { id: 'precios', el: <Kpi etiqueta="Precios ajustados" valor={entero(bb.cambiosPrecio)} nota={<span className="lsi-delta">{`${entero(bb.subidas)} subidas · ${entero(bb.bajadas)} bajadas`}</span>} /> } : null,
    pedidos: { id: 'pedidos', el: <Kpi etiqueta="Pedidos" valor={entero(a.pedidos)} nota={<Delta actual={a.pedidos} anterior={b.pedidos} etiqueta={etiquetaAnterior} formato={entero} />} /> },
    ticket: a.ticketMedio != null ? { id: 'ticket', el: <Kpi etiqueta="Ticket medio" valor={euros(a.ticketMedio, 2)} nota={<Delta actual={a.ticketMedio} anterior={b.ticketMedio} etiqueta={etiquetaAnterior} formato={(x) => euros(x, 2)} />} /> } : null,
    // Las devoluciones, solo si son pocas y bajan (una tasa alta, aunque baje, abre preguntas)
    devueltas: a.tasaDevolucion != null && a.tasaDevolucion <= 0.08 && (b.tasaDevolucion == null || a.tasaDevolucion <= b.tasaDevolucion) ? { id: 'devueltas', el: <Kpi etiqueta="Unidades devueltas" valor={porcentaje(a.tasaDevolucion)} nota={<Delta actual={a.tasaDevolucion} anterior={b.tasaDevolucion} etiqueta={etiquetaAnterior} formato={(x) => porcentaje(x)} menorEsMejor />} /> } : null,
    conAnuncio: pa.ventas > 0 ? { id: 'conAnuncio', el: <Kpi etiqueta="Vendido con anuncio" valor={euros(pa.ventas)} nota={<Delta actual={pa.ventas} anterior={pb.ventas} etiqueta={etiquetaAnterior} formato={(x) => euros(x)} />} /> } : null,
  }
  const PRINCIPALES: Record<Enfoque, Record<'corto' | 'largo', string[]>> = {
    marca_propia: { corto: ['ventas', 'unidades', 'pub100', 'estrella'], largo: ['ventas', 'unidades', 'beneficio', 'pub100', 'organica', 'margen', 'conAnuncio', 'estrella'] },
    reventa: { corto: ['ventas', 'unidades', 'buybox', 'precios'], largo: ['ventas', 'unidades', 'beneficio', 'margen', 'buybox', 'precios', 'roi', 'pedidos'] },
    mixto: { corto: ['ventas', 'unidades', 'buybox', 'pub100'], largo: ['ventas', 'unidades', 'beneficio', 'margen', 'buybox', 'pub100', 'organica', 'estrella'] },
  }
  const RELLENO = ['pedidos', 'ticket', 'conAnuncio', 'organica', 'pub100', 'devueltas', 'estrella']
  const objetivo = semanal ? 4 : 8
  const kpis: Array<{ id: string; el: ReactNode }> = []
  for (const id of [...PRINCIPALES[enfoque][semanal ? 'corto' : 'largo'], ...RELLENO]) {
    const k = K[id]
    if (k && !kpis.some((x) => x.id === id) && kpis.length < objetivo) kpis.push(k)
  }

  /* ---------- la cabecera negra: cuatro cifras ---------- */
  // Los envíos a Amazon se enseñan en su tarjeta, pero no cuentan como optimizaciones
  const nOptimizaciones = d.trabajo.hecho.filter((h) => h.clave !== 'envios').reduce((t, h) => t + h.cantidad, 0)
  // Cuatro cifras que suman: lo que sale a cero o va mal no entra (ShoesF salía con «0 ajustes y optimizaciones» y un 37 % de Buy Box que no es nuestra)
  const cabecera = (
    [
      [euros(a.ventas), 'vendido'],
      [entero(a.unidades), 'unidades'],
      enfoque !== 'marca_propia' && motor && bb?.pct != null && bb.pct >= 0.5 ? [porcentaje(bb.pct, 0), 'con la Buy Box'] : null,
      enfoque !== 'reventa' && a.publicidad > 0 ? [euros(a.publicidad), 'en publicidad'] : null,
      nOptimizaciones > 0 ? [entero(nOptimizaciones), enfoque === 'reventa' ? 'ajustes y optimizaciones' : 'optimizaciones'] : null,
      tareas.length > 0 ? [entero(tareas.length), tareas.length === 1 ? 'tarea del equipo' : 'tareas del equipo'] : null,
      a.beneficio != null && a.beneficio > 0 ? [euros(a.beneficio), 'de beneficio neto'] : null,
      [entero(a.pedidos), 'pedidos'],
      a.ticketMedio != null ? [euros(a.ticketMedio, 2), 'de ticket medio'] : null,
    ] as Array<[string, string] | null>
  )
    .filter((x): x is [string, string] => x != null)
    .slice(0, 4)

  /* ---------- las secciones de cada módulo ---------- */
  /** En lugar de la rentabilidad, en una cuenta sin costes de producto: lo facturado, su ritmo y por marca. Solo lo que suma */
  const facturacion = () => {
    if (!(a.ventas > 0)) return null
    const dias = d.negocio.diario.filter((x) => x.ventas > 0)
    const mejor = dias.reduce<(typeof dias)[number] | null>((m, x) => (!m || x.ventas > m.ventas ? x : m), null)
    const anio = d.hasta.slice(0, 4)
    const delAnio = d.negocio.serie.filter((x) => x.mes.startsWith(anio) && x.ventas > 0)
    const acumulado = delAnio.reduce((t, x) => t + x.ventas, 0)
    const marcas = (d.facturacionPorMarca ?? []).slice(0, topN)
    return (
      <Seccion
        key="facturacion"
        n={sig()}
        kicker="Facturación"
        titulo="Lo que factura la cuenta"
        entradilla={`Lo vendido en Amazon en el periodo${marcas.length ? ', y cómo se reparte entre las marcas del catálogo' : ''}.`}
      >
        <div className="lsi-kpis">
          <Kpi hero etiqueta="Facturación" valor={euros(a.ventas)} nota={<Delta actual={a.ventas} anterior={b.ventas} etiqueta={etiquetaAnterior} formato={(x) => euros(x)} />} />
          {d.dias > 0 && <Kpi etiqueta="Media diaria" valor={euros(a.ventas / d.dias)} nota={`en ${entero(d.dias)} días`} />}
          {mejor && <Kpi etiqueta="Mejor día" valor={euros(mejor.ventas)} nota={`el ${fecha(mejor.dia)}`} />}
          {mensual && delAnio.length >= 2 && <Kpi etiqueta={`Facturado en ${anio}`} valor={euros(acumulado)} nota={`de ${mesLargo(delAnio[0].mes).split(' ')[0]} a ${mesLargo(delAnio[delAnio.length - 1].mes).split(' ')[0]}`} />}
        </div>
        {marcas.length >= 2 && (
          <table className="lsi-tabla lsi-tabla-corta lsi-tabla-entera">
            <thead>
              <tr>
                <th>Marca</th>
                <th className="lsi-num">Ventas</th>
                <th className="lsi-num">Unidades</th>
                <th className="lsi-num">Peso</th>
              </tr>
            </thead>
            <tbody>
              {marcas.map((m) => (
                <tr key={m.marca}>
                  <td className="lsi-fuerte">{corto(m.marca, 40)}</td>
                  <td className="lsi-num lsi-fuerte">{euros(m.ventas)}</td>
                  <td className="lsi-num">{entero(m.unidades)}</td>
                  <td className="lsi-num">{porcentaje(a.ventas ? m.ventas / a.ventas : null, 0)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Seccion>
    )
  }

  const tablaProductos = (lista: ProductoInforme[], tipoTabla: 'propia' | 'reventa') => {
    const filas = lista.slice(0, topN)
    if (!filas.length) return null
    const col = {
      bsr: tipoTabla === 'propia' && filas.some((p) => p.bsr),
      conv: tipoTabla === 'propia' && filas.some((p) => p.conversion != null),
      pub: tipoTabla === 'propia' && filas.some((p) => p.acos != null),
      nota: tipoTabla === 'propia' && mensual && filas.some((p) => p.valoracion != null),
      margen: conCostes && tipoTabla === 'reventa' && filas.some((p) => p.margenUnidad != null && p.margenUnidad > 0),
      bb: motor && tipoTabla === 'reventa' && filas.some((p) => p.buybox != null),
    }
    return (
      <table className="lsi-tabla lsi-tabla-entera">
        <thead>
          <tr>
            <th>Referencia</th>
            <th className="lsi-num">Ventas</th>
            <th className="lsi-num">Uds.</th>
            {col.bsr && <th className="lsi-num" title="Puesto del producto en su categoría de Amazon (cuanto más bajo, mejor)">Ranking</th>}
            {col.conv && <th className="lsi-num">Conversión</th>}
            {col.pub && <th className="lsi-num" title="Lo gastado en anuncios sobre lo que el producto vende con anuncio">ACoS</th>}
            {col.nota && <th className="lsi-num">Nota</th>}
            {col.margen && <th className="lsi-num">Margen / ud.</th>}
            {col.bb && <th className="lsi-num">Buy Box</th>}
          </tr>
        </thead>
        <tbody>
          {filas.map((p) => (
            <tr key={`${p.mercado}${p.asin}`}>
              <td>
                <div className="lsi-prod">
                  {p.imagen ? <img src={p.imagen} alt="" /> : <span className="lsi-prod-sin" />}
                  <div>
                    <div className="lsi-prod-nombre">{corto(p.nombre, 58)}</div>
                    <div className="lsi-prod-sub">
                      {p.mercado} · {p.asin}
                    </div>
                  </div>
                </div>
              </td>
              <td className="lsi-num lsi-fuerte">{euros(p.ventas)}</td>
              <td className="lsi-num">{entero(p.unidades)}</td>
              {col.bsr && (
                <td className="lsi-num">
                  {p.bsr ? `n.º ${entero(p.bsr)}` : '—'}
                  {p.bsr && p.bsrAntes && p.bsr < p.bsrAntes ? <div className="lsi-prod-sub lsi-naranja">▲ sube {entero(p.bsrAntes - p.bsr)} puestos</div> : null}
                </td>
              )}
              {col.conv && <td className="lsi-num">{p.conversion != null ? porcentaje(p.conversion) : '—'}</td>}
              {col.pub && <td className="lsi-num">{p.acos != null ? porcentaje(p.acos, p.acos < 0.1 ? 1 : 0) : '—'}</td>}
              {col.nota && (
                <td className="lsi-num">
                  {p.valoracion != null ? `${p.valoracion.toFixed(1).replace('.', ',')} ★` : '—'}
                  {p.numResenas != null && <div className="lsi-prod-sub">{entero(p.numResenas)} reseñas</div>}
                </td>
              )}
              {col.margen && <td className="lsi-num">{p.margenUnidad != null && p.margenUnidad > 0 ? euros(p.margenUnidad, 2) : '—'}</td>}
              {col.bb && <td className="lsi-num">{p.buybox == null ? '—' : p.buybox ? <span className="lsi-si">Nuestra</span> : <span className="lsi-gris">Otro vendedor</span>}</td>}
            </tr>
          ))}
        </tbody>
      </table>
    )
  }

  const SECCION: Record<Seccion, () => ReactNode> = {
    serie: () =>
      mensual && d.negocio.serie.filter((s) => s.ventas > 0).length >= 2 ? (
        <Seccion key="serie" n={sig()} kicker="Los últimos 12 meses" titulo="Cómo viene la cuenta mes a mes" entradilla={d.negocio.serie.some((x) => x.ventas > 0 && x.publicidad > 0) ? 'Ventas totales de cada mes; la marca oscura de dentro es lo invertido en publicidad ese mes.' : 'Ventas totales de cada mes.'}>
          <SerieMeses serie={d.negocio.serie} mesActual={d.hasta.slice(0, 7)} />
          <h3 className="lsi-h2">Día a día</h3>
          <Diario diario={d.negocio.diario} />
        </Seccion>
      ) : null,

    productos: () => {
      if (!vendidos.length) return null
      const dos = enfoque === 'mixto' && propias.length > 0 && reventas.length > 0
      const lista = enfoque === 'reventa' ? reventas.length ? reventas : vendidos : propias.length ? propias : vendidos
      const pieProductos = (
        <p className="lsi-pie">
          {enfoque !== 'reventa' && (dos ? propias : lista).some((p) => p.acos != null && p.propia !== false)
            ? '«ACoS»: lo invertido en anuncios sobre lo que la referencia vende con anuncio (un 40 % son 40 € de publicidad por cada 100 € vendidos con anuncio). '
            : ''}
          {enfoque !== 'marca_propia' && conCostes && vendidos.some((p) => p.margenUnidad != null && p.margenUnidad > 0)
            ? `«Margen / ud.»: lo que deja cada unidad tras el coste del producto, las tarifas de Amazon${conPublicidad ? ', la publicidad' : ''} y el IVA.`
            : ''}
        </p>
      )
      return (
        <Seccion
          key="productos"
          n={sig()}
          kicker="Producto a producto"
          titulo={semanal ? 'Lo que más ha vendido' : `Las ${Math.min(topN, vendidos.length)} referencias que más venden`}
          salto={mensual}
          junto={
            <>
              {dos ? (
                <>
                  <h3 className="lsi-h2">Marca propia</h3>
                  {tablaProductos(propias, 'propia')}
                </>
              ) : (
                tablaProductos(lista, enfoque === 'reventa' || (enfoque === 'mixto' && !propias.length) ? 'reventa' : 'propia')
              )}
              {!dos && pieProductos}
            </>
          }
        >
          {dos && (
            <>
              <h3 className="lsi-h2">Reventa</h3>
              {tablaProductos(reventas, 'reventa')}
              {pieProductos}
            </>
          )}
          {!semanal && d.negocio.mercados.filter((m) => m.actual.ventas > 0).length > 1 && (
            <>
            <h3 className="lsi-h2">Por país</h3>
            <table className="lsi-tabla lsi-tabla-corta lsi-tabla-entera">
              <thead>
                <tr>
                  <th>País</th>
                  <th className="lsi-num">Ventas</th>
                  <th className="lsi-num">Unidades</th>
                  <th className="lsi-num">Peso</th>
                </tr>
              </thead>
              <tbody>
                {d.negocio.mercados.filter((m) => m.actual.ventas > 0).slice(0, 10).map((m) => (
                  <tr key={m.codigo}>
                    <td className="lsi-fuerte">{m.nombre}</td>
                    <td className="lsi-num lsi-fuerte">{euros(m.actual.ventas)}</td>
                    <td className="lsi-num">{entero(m.actual.unidades)}</td>
                    <td className="lsi-num">{porcentaje(a.ventas ? m.actual.ventas / a.ventas : null, 0)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            </>
          )}
        </Seccion>
      )
    },

    trabajo: () => {
      const hecho = d.trabajo.hecho
      const fichas = d.trabajo.fichas
      const resultadosFichas = d.trabajo.resultadosFichas ?? []
      if (!hecho.length && !fichas.length && !resultadosFichas.length && !d.trabajo.total && !tareas.length) return null
      const tituloT = nOptimizaciones
        ? `${entero(nOptimizaciones)} ${enfoque === 'reventa' ? 'ajustes y optimizaciones' : 'optimizaciones'}${fichas.length ? ` y ${fichas.length} ${fichas.length === 1 ? 'ficha actualizada' : 'fichas actualizadas'}` : ''}`
        : tituloDelTrabajo(hecho, tareas.length)
      const bloqueTareas =
        tareas.length > 0 ? (
          <div className="lsi-trabajo-item lsi-tareas">
            <div className="lsi-trabajo-cab">
              <span className="lsi-trabajo-n">{entero(tareas.length)}</span>
              <div>
                <div className="lsi-trabajo-titulo">{tareas.length === 1 ? 'Tarea del equipo' : 'Tareas del equipo'}</div>
                <div className="lsi-trabajo-porque">Lo que el equipo de Liberty Seller ha completado en la cuenta en el periodo.</div>
              </div>
            </div>
            <ul className="lsi-tareas-lista">
              {tareas.slice(0, semanal ? 5 : 30).map((t) => (
                <li key={t.id}>
                  {t.texto}
                  {t.area ? <span className="lsi-tarea-area">{capital(t.area.toLowerCase())}</span> : null}
                </li>
              ))}
            </ul>
          </div>
        ) : null
      return (
        <Seccion
          key="trabajo"
          n={sig()}
          kicker="Lo que hemos hecho"
          titulo={tituloT}
          entradilla={
            semanal
              ? undefined
              : nOptimizaciones
                ? 'Liberty Seller analiza la cuenta todos los días con su sistema de optimización y su equipo. Este es el trabajo del periodo, agrupado, con el motivo y, cuando ya se puede medir, su resultado en euros.'
                : 'Lo que Liberty Seller ha hecho en la cuenta en el periodo, con el motivo de cada cosa.'
          }
          salto={mensual}
        >
          {semanal ? (
            <div className="lsi-trabajo-lineas">
              {bloqueTareas}
              {hecho.slice(0, 3).map((h) => (
                <div key={h.clave} className="lsi-trabajo-linea">
                  <span className="lsi-trabajo-n">{entero(h.cantidad)}</span>
                  <div>
                    <div className="lsi-trabajo-titulo">{h.cantidad === 1 ? capital(h.singular) : h.titulo}</div>
                    <div className="lsi-trabajo-porque">{(h.desglose ?? h.ejemplos).slice(0, 3).join(' · ')}</div>
                    {h.resultado && <div className="lsi-trabajo-porque lsi-naranja">{h.resultado}</div>}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="lsi-trabajo">
              {hecho.map((h) => (
                <div key={h.clave} className="lsi-trabajo-item">
                  <div className="lsi-trabajo-cab">
                    <span className="lsi-trabajo-n">{entero(h.cantidad)}</span>
                    <div>
                      <div className="lsi-trabajo-titulo">{h.cantidad === 1 ? capital(h.singular) : h.titulo}</div>
                      <div className="lsi-trabajo-porque">{h.porque}</div>
                    </div>
                  </div>
                  {h.desglose?.length ? (
                    <div className="lsi-trabajo-ej lsi-trabajo-desglose">
                      {h.desglose.slice(0, 5).map((e, i) => (
                        <span key={i}>{e}</span>
                      ))}
                    </div>
                  ) : (
                    h.ejemplos.length > 0 && (
                      <div className="lsi-trabajo-ej">
                        {h.ejemplos.slice(0, 3).map((e, i) => (
                          <span key={i}>{e}</span>
                        ))}
                        {h.cantidad > h.ejemplos.length && <span className="lsi-gris">y {h.cantidad - Math.min(3, h.ejemplos.length)} más</span>}
                      </div>
                    )
                  )}
                  {h.resultado && (
                    <div className="lsi-trabajo-res">
                      {h.impacto != null && <b className="lsi-trabajo-impacto">{euros(h.impacto)}</b>}
                      {h.resultado}
                    </div>
                  )}
                </div>
              ))}
              {(fichas.length > 0 || resultadosFichas.length > 0) && (
                <div className="lsi-trabajo-item">
                  <div className="lsi-trabajo-cab">
                    <span className="lsi-trabajo-n">{fichas.length || resultadosFichas.length}</span>
                    <div>
                      <div className="lsi-trabajo-titulo">{fichas.length ? (fichas.length === 1 ? 'Ficha actualizada' : 'Fichas actualizadas') : 'Fichas trabajadas: cómo van'}</div>
                      <div className="lsi-trabajo-porque">Textos trabajados para aparecer en las búsquedas que compran este producto.</div>
                    </div>
                  </div>
                  {fichas.length > 0 && (
                    <div className="lsi-trabajo-ej">
                      {fichas.slice(0, 6).map((f, i) => (
                        <span key={i}>
                          {corto(f.producto, 50)}: {f.campos.join(', ')}
                        </span>
                      ))}
                    </div>
                  )}
                  {[...fichas.filter((f) => f.resultado).map((f) => ({ producto: f.producto, texto: f.resultado as string })), ...resultadosFichas].slice(0, 4).map((r, i) => (
                    <div key={i} className="lsi-trabajo-res">
                      <b>{corto(r.producto, 46)}</b>: {r.texto}
                    </div>
                  ))}
                </div>
              )}
              {bloqueTareas}
            </div>
          )}
        </Seccion>
      )
    },

    acciones: () => {
      const ac = d.acciones
      if (!ac || !ac.total) return null
      return (
        <Seccion
          key="acciones"
          n={sig()}
          kicker="Desglose de acciones"
          titulo={`Las ${entero(ac.total)} acciones en la publicidad, una a una`}
          entradilla="Cada cambio aplicado en las campañas durante el periodo, agrupado por tipo. El Excel trae todas, una por fila: fecha, producto, búsqueda, cómo estaba, cómo queda y por qué."
          salto={mensual}
        >
          {excelHref && (
            <a className="lsi-boton no-imprimir" href={excelHref}>
              Descargar las {entero(ac.total)} acciones en Excel
            </a>
          )}
          <table className="lsi-tabla">
            <thead>
              <tr>
                <th>Acción</th>
                <th className="lsi-num">Cantidad</th>
                <th>Por ejemplo</th>
              </tr>
            </thead>
            <tbody>
              {ac.porTipo.slice(0, 12).map((t) => (
                <tr key={t.tipo}>
                  <td className="lsi-fuerte">{capital(NOMBRE_ACCION[t.tipo][t.cantidad === 1 ? 0 : 1])}</td>
                  <td className="lsi-num lsi-fuerte">{entero(t.cantidad)}</td>
                  <td className="lsi-prod-sub lsi-ejemplos">{t.ejemplos.slice(0, 2).join(' · ')}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {!semanal && ac.muestra.length > 0 && (
            <>
              <h3 className="lsi-h2">Algunas de las últimas</h3>
              <table className="lsi-tabla lsi-tabla-acciones">
                <thead>
                  <tr>
                    <th>Fecha</th>
                    <th>Producto</th>
                    <th>Acción</th>
                    <th>Cambio</th>
                    <th>Motivo</th>
                  </tr>
                </thead>
                <tbody>
                  {ac.muestra.slice(0, 10).map((x, i) => (
                    <tr key={i}>
                      <td className="lsi-num">{`${Number(x.fecha.slice(8, 10))}/${Number(x.fecha.slice(5, 7))}`}</td>
                      <td>
                        <div className="lsi-fuerte">{corto(x.producto, 34)}</div>
                        <div className="lsi-prod-sub">{x.campana}</div>
                      </td>
                      <td>{capital(NOMBRE_ACCION[x.tipo][0])}</td>
                      <td>
                        <div>{corto(x.objeto, 44)}</div>
                        {x.antes && x.despues ? <div className="lsi-prod-sub">{`${x.antes} → ${x.despues}`}</div> : x.despues ? <div className="lsi-prod-sub">{x.despues}</div> : null}
                      </td>
                      <td className="lsi-prod-sub">{x.motivo}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </>
          )}
          <p className="lsi-pie">{excelHref ? 'Todas las acciones, con su motivo, en el Excel.' : `Las ${entero(ac.total)} acciones, una a una, están en el Excel que se descarga desde el informe en la web.`}</p>
        </Seccion>
      )
    },

    buybox: () => {
      if (!bb || !motor) return null
      const conPrecio = (reventas.length ? reventas : vendidos).filter((p) => p.precioNuestro != null || p.buybox != null).slice(0, topN)
      return (
        <Seccion key="buybox" n={sig()} kicker="Buy Box y precios" titulo="La Buy Box y los precios" entradilla="En los productos que se revenden, lo que decide la venta es tener la Buy Box. El motor de precios la vigila y ajusta el precio de cada oferta, sin bajar nunca del mínimo rentable.">
          <div className="lsi-kpis">
            <Kpi hero etiqueta="Buy Box ahora" valor={bb.pct != null ? porcentaje(bb.pct, 0) : '—'} nota={`${entero(bb.nuestras)} de ${entero(bb.ofertas)} ofertas`} />
            <Kpi etiqueta="Veces recuperada" valor={entero(bb.ganadas)} nota="en el periodo" />
            <Kpi etiqueta="Subidas de precio" valor={entero(bb.subidas)} nota="donde había margen para ganar más" />
            <Kpi etiqueta="Bajadas para recuperarla" valor={entero(bb.bajadas)} nota="sin pasar del mínimo rentable" />
          </div>
          {conPrecio.length > 0 ? (
            <table className="lsi-tabla">
              <thead>
                <tr>
                  <th>Producto</th>
                  <th className="lsi-num">Ventas</th>
                  <th className="lsi-num">Nuestro precio</th>
                  <th className="lsi-num">Precio de la Buy Box</th>
                  <th className="lsi-num">Buy Box</th>
                </tr>
              </thead>
              <tbody>
                {conPrecio.map((p) => (
                  <tr key={`${p.mercado}${p.asin}`}>
                    <td>
                      <div className="lsi-fuerte">{corto(p.nombre, 60)}</div>
                      <div className="lsi-prod-sub">{p.mercado}</div>
                    </td>
                    <td className="lsi-num">{euros(p.ventas)}</td>
                    <td className="lsi-num lsi-fuerte">{euros(p.precioNuestro, 2)}</td>
                    <td className="lsi-num">{euros(p.precioBuybox, 2)}</td>
                    <td className="lsi-num">{p.buybox == null ? '—' : p.buybox ? <span className="lsi-si">Nuestra</span> : <span className="lsi-gris">Otro vendedor</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            bb.ejemplos.length > 0 && (
              <>
                <h3 className="lsi-h2">Algunos de los ajustes</h3>
                <table className="lsi-tabla">
                  <thead>
                    <tr>
                      <th>Producto</th>
                      <th className="lsi-num">Antes</th>
                      <th className="lsi-num">Ahora</th>
                    </tr>
                  </thead>
                  <tbody>
                    {bb.ejemplos.map((e, i) => (
                      <tr key={i}>
                        <td className="lsi-fuerte">{corto(e.producto, 70)}</td>
                        <td className="lsi-num lsi-gris">{euros(e.antes, 2)}</td>
                        <td className="lsi-num lsi-fuerte">{euros(e.despues, 2)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </>
            )
          )}
        </Seccion>
      )
    },

    stock: () => {
      if (!st) return null
      // Solo lo que suma: lo que hay en Amazon y lo que va de camino. Nada de lo que falta ni de «conviene enviar» (Raúl, 7 dic 2026: lo que falta nos perjudica)
      // Las que más stock tienen de las que se venden (una referencia que vende mucho con 1 unidad en Amazon no luce)
      const conStock = (enfoque === 'mixto' && reventas.length ? reventas : vendidos)
        .filter((p) => p.stock != null && p.stock > 0)
        .sort((x, y) => (y.stock ?? 0) - (x.stock ?? 0) || y.ventas - x.ventas)
        .slice(0, topN)
      if (!(st.vendibles > 0)) return null
      return (
        <Seccion key="stock" n={sig()} kicker="Stock en Amazon" titulo="El stock en los almacenes de Amazon" entradilla={`Lo que hay en los almacenes de Amazon listo para vender${st.deCamino > 0 ? ' y lo que va de camino' : ''}, según el plan de reposición de la cuenta.`}>
          <div className="lsi-kpis">
            <Kpi hero etiqueta="Unidades en Amazon" valor={entero(st.vendibles)} nota="listas para vender" />
            {st.deCamino > 0 && <Kpi etiqueta="De camino" valor={entero(st.deCamino)} nota="unidades hacia Amazon" />}
            <Kpi etiqueta="Referencias vigiladas" valor={entero(st.referencias)} nota="con su ritmo de venta" />
          </div>
          {!semanal && conStock.length > 0 && (
            <table className="lsi-tabla">
              <thead>
                <tr>
                  <th>Producto</th>
                  <th className="lsi-num">Ventas</th>
                  <th className="lsi-num">En Amazon</th>
                </tr>
              </thead>
              <tbody>
                {conStock.map((p) => (
                  <tr key={`${p.mercado}${p.asin}`}>
                    <td>
                      <div className="lsi-fuerte">{corto(p.nombre, 60)}</div>
                      <div className="lsi-prod-sub">{p.mercado}</div>
                    </td>
                    <td className="lsi-num">{euros(p.ventas)}</td>
                    <td className="lsi-num lsi-fuerte">{entero(p.stock)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Seccion>
      )
    },

    rentabilidad: () => {
      if (!conCostes) return facturacion()
      if (a.beneficio == null || !(a.beneficio > 0)) return null
      const conBeneficio = vendidos.filter((p) => p.beneficio != null && p.beneficio > 0).sort((x, y) => (y.beneficio ?? 0) - (x.beneficio ?? 0)).slice(0, topN)
      return (
        <Seccion key="rentabilidad" n={sig()} kicker="Rentabilidad" titulo="Lo que deja cada venta" entradilla={`Beneficio después del coste del producto, las tarifas de Amazon${conPublicidad ? ', la publicidad' : ''}, las devoluciones y el IVA.`}>
          <div className="lsi-kpis">
            <Kpi hero etiqueta="Beneficio neto" valor={euros(a.beneficio)} nota={<Delta actual={a.beneficio} anterior={b.beneficio ?? null} etiqueta={etiquetaAnterior} formato={(x) => euros(x)} />} />
            <Kpi etiqueta="Margen" valor={porcentaje(a.margen)} nota={<Delta actual={a.margen ?? null} anterior={b.margen ?? null} etiqueta={etiquetaAnterior} formato={(x) => porcentaje(x)} />} />
            {a.roi != null && a.roi > 0 && <Kpi etiqueta="ROI" valor={porcentaje(a.roi, 0)} nota="beneficio sobre el coste del producto" />}
            {/* Los reembolsos no: es lo que se devuelve (Raúl, 7 dic 2026: lo malo no se enseña). En su sitio, lo que deja cada unidad */}
            {a.unidades > 0 && <Kpi etiqueta="Beneficio por unidad" valor={euros(a.beneficio / a.unidades, 2)} nota={`en ${entero(a.unidades)} unidades vendidas`} />}
          </div>
          {conBeneficio.length > 0 && (
            <table className="lsi-tabla">
              <thead>
                <tr>
                  <th>Producto</th>
                  <th className="lsi-num">Ventas</th>
                  <th className="lsi-num">Beneficio</th>
                  <th className="lsi-num">Margen</th>
                  <th className="lsi-num">ROI</th>
                </tr>
              </thead>
              <tbody>
                {conBeneficio.map((p) => (
                  <tr key={`${p.mercado}${p.asin}`}>
                    <td>
                      <div className="lsi-fuerte">{corto(p.nombre, 60)}</div>
                      <div className="lsi-prod-sub">{p.mercado}</div>
                    </td>
                    <td className="lsi-num">{euros(p.ventas)}</td>
                    <td className="lsi-num lsi-fuerte">{euros(p.beneficio)}</td>
                    <td className="lsi-num">{porcentaje(p.margen)}</td>
                    <td className="lsi-num">{p.roi != null && p.roi > 0 ? porcentaje(p.roi, 0) : ''}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Seccion>
      )
    },

    publicidad: () =>
      pa.gasto > 0 && !semanal ? (
        <Seccion key="publicidad" n={sig()} kicker="Publicidad" titulo="Lo invertido y lo que ha traído">
          <div className="lsi-kpis">
            <Kpi hero etiqueta="Ventas por anuncio" valor={euros(pa.ventas)} nota={<Delta actual={pa.ventas} anterior={pb.ventas} etiqueta={etiquetaAnterior} formato={(x) => euros(x)} />} />
            <Kpi etiqueta="Inversión" valor={euros(pa.gasto)} nota={<Delta actual={pa.gasto} anterior={pb.gasto} etiqueta={etiquetaAnterior} formato={(x) => euros(x)} menorEsMejor />} />
            <Kpi
              etiqueta="Coste por cada 100 € vendidos"
              valor={euros((acosDe(pa) ?? 0) * 100)}
              nota={<Delta actual={acosDe(pa) != null ? acosDe(pa)! * 100 : null} anterior={acosDe(pb) != null ? acosDe(pb)! * 100 : null} etiqueta={etiquetaAnterior} formato={(x) => euros(x)} menorEsMejor />}
            />
            <Kpi etiqueta="Pedidos por anuncio" valor={entero(pa.pedidos)} nota={<Delta actual={pa.pedidos} anterior={pb.pedidos} etiqueta={etiquetaAnterior} formato={entero} />} />
          </div>
          {mensual && d.publicidad.porTipo.length > 0 && (
            <table className="lsi-tabla">
              <thead>
                <tr>
                  <th>Tipo de campaña</th>
                  <th className="lsi-num">Inversión</th>
                  <th className="lsi-num">Ventas</th>
                  <th className="lsi-num">Pedidos</th>
                  <th className="lsi-num">Coste / 100 €</th>
                </tr>
              </thead>
              <tbody>
                {d.publicidad.porTipo.slice(0, 4).map((t) => (
                  <tr key={t.nombre}>
                    <td>
                      <div className="lsi-fuerte">{t.nombre}</div>
                      <div className="lsi-prod-sub">{t.explicacion}</div>
                    </td>
                    <td className="lsi-num">{euros(t.gasto)}</td>
                    <td className="lsi-num lsi-fuerte">{euros(t.ventas)}</td>
                    <td className="lsi-num">{entero(t.pedidos)}</td>
                    <td className="lsi-num">{t.ventas > 0 ? euros((t.gasto / t.ventas) * 100) : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {d.publicidad.queVenden.length > 0 && (
            <>
              <h3 className="lsi-h2">Las búsquedas que más venden con anuncio</h3>
              <p className="lsi-pie">
                Últimos 30 días disponibles ({d.publicidad.busquedasPeriodo ? periodoEnTexto(d.publicidad.busquedasPeriodo.split('|')[0], d.publicidad.busquedasPeriodo.split('|')[1]) : ''}): {d.publicidad.busquedasConVenta} búsquedas distintas han traído ventas.
              </p>
              <div className="lsi-caja lsi-caja-terminos">
                {d.publicidad.queVenden.slice(0, 5).map((x) => (
                  <div key={x.termino} className="lsi-fila-termino">
                    <span>{terminoLegible(x.termino)}</span>
                    <b>
                      {x.pedidos} {x.pedidos === 1 ? 'pedido' : 'pedidos'} · {euros(x.ventas)}
                    </b>
                  </div>
                ))}
              </div>
            </>
          )}
        </Seccion>
      ) : null,

    mercado: () => {
      const m = d.mercado
      if (!m) return null
      const ganadas = m.busquedas.filter((x) => x.etiqueta === 'Búsqueda ganada' || x.etiqueta === 'Convierte por encima de la media').slice(0, 5)
      const recorrido = m.busquedas.filter((x) => x.etiqueta === 'Con recorrido').slice(0, 3)
      const tabla = (xs: BusquedaMercado[]) => (
        <table className="lsi-tabla lsi-tabla-mercado">
          <thead>
            <tr>
              <th>Búsqueda</th>
              <th className="lsi-num">Compras del mercado</th>
              <th className="lsi-num">Nos ven</th>
              <th className="lsi-num">Nos compran</th>
              <th className="lsi-num">Precio</th>
              <th>Qué pasa</th>
            </tr>
          </thead>
          <tbody>
            {xs.map((x) => (
              <tr key={x.consulta}>
                <td className="lsi-fuerte">{x.consulta}</td>
                <td className="lsi-num">{entero(x.comprasSector)}</td>
                <td className="lsi-num">{pctCuota(x.cuotaImpresiones)}</td>
                <td className="lsi-num lsi-fuerte">{pctCuota(x.cuotaCompras)}</td>
                <td className="lsi-num">
                  {euros(x.precioSector, 2)}
                  {x.precioNuestro != null && <div className="lsi-prod-sub">nuestro {euros(x.precioNuestro, 2)}</div>}
                </td>
                <td>
                  <Etiqueta texto={x.etiqueta} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )
      return (
        <Seccion
          key="mercado"
          n={sig()}
          kicker="Visibilidad en las búsquedas"
          titulo="La posición en el mercado"
          entradilla={`Las búsquedas de Amazon donde compiten estos productos (${periodoEnTexto(m.periodo.split('|')[0], m.periodo.split('|')[1])}): qué parte de lo que se enseña, se clica y se compra es nuestra.`}
          salto={mensual}
        >
          <Embudo e={m.embudo} />
          {mensual && ganadas.length > 0 && (
            <>
              <h3 className="lsi-h2">Búsquedas donde ganamos</h3>
              {tabla(ganadas)}
            </>
          )}
          {mensual && recorrido.length > 0 && (
            <>
              <h3 className="lsi-h2">Búsquedas con recorrido</h3>
              {tabla(recorrido)}
            </>
          )}
          {mensual && (ganadas.length > 0 || recorrido.length > 0) && (
            <div className="lsi-leyenda">
              {Object.entries(ETIQUETAS)
                .filter(([k]) => [...ganadas, ...recorrido].some((x) => x.etiqueta === k))
                .map(([k, v]) => (
                  <div key={k}>
                    <Etiqueta texto={k} /> {v.explica}
                  </div>
                ))}
            </div>
          )}
        </Seccion>
      )
    },

    resenas: () => {
      const r = d.resenas
      if (!r || !r.productos.length) return null
      return (
        <Seccion key="resenas" n={sig()} kicker="Reseñas" titulo={r.nota != null ? `Una nota media de ${r.nota.toFixed(1).replace('.', ',')} sobre 5` : 'Las reseñas de los productos'} entradilla="La nota y el número de reseñas de cada producto en Amazon, leídos a diario.">
          <div className="lsi-kpis">
            <Kpi hero etiqueta="Nota media" valor={r.nota != null ? `${r.nota.toFixed(1).replace('.', ',')} ★` : '—'} nota="ponderada por reseñas" />
            <Kpi etiqueta="Reseñas en total" valor={entero(r.resenas)} nota="en los productos de la tabla" />
            <Kpi etiqueta="Reseñas nuevas" valor={entero(r.nuevas)} nota="en el periodo" />
            <Kpi etiqueta="Productos" valor={entero(r.productos.length)} nota="con su nota vigilada" />
          </div>
          <table className="lsi-tabla">
            <thead>
              <tr>
                <th>Producto</th>
                <th className="lsi-num">Nota</th>
                <th className="lsi-num">Reseñas</th>
                <th className="lsi-num">Nuevas</th>
              </tr>
            </thead>
            <tbody>
              {r.productos.map((p) => (
                <tr key={`${p.mercado}${p.asin}`}>
                  <td>
                    <div className="lsi-fuerte">{corto(p.nombre, 60)}</div>
                    <div className="lsi-prod-sub">{p.mercado}</div>
                  </td>
                  <td className="lsi-num lsi-fuerte">{p.nota != null ? `${p.nota.toFixed(1).replace('.', ',')} ★` : '—'}</td>
                  <td className="lsi-num">{entero(p.resenas)}</td>
                  <td className="lsi-num">{p.nuevas != null && p.nuevas > 0 ? `+${entero(p.nuevas)}` : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Seccion>
      )
    },

    competencia: () => {
      const c = d.competencia
      if (!c || !c.rivales.length) return null
      return (
        <Seccion key="competencia" n={sig()} kicker="Competencia" titulo="Cómo están los competidores" entradilla={`Se siguen ${c.seguidos} productos de la competencia todos los días: su precio, su ficha y sus cambios.`}>
          <div className="lsi-rivales">
            {c.rivales.slice(0, 6).map((r, i) => (
              <div key={i} className="lsi-rival">
                {r.imagen ? <img src={r.imagen} alt="" /> : <span className="lsi-prod-sin" />}
                <div>
                  <div className="lsi-rival-marca">{r.marca ?? 'Sin marca'}</div>
                  <div className="lsi-prod-sub">{corto(r.nombre, 60)}</div>
                  <div className="lsi-rival-cifras">
                    <span>{r.precio != null ? `Su precio: ${euros(r.precio, 2)}` : 'Sin precio a la vista'}</span>
                    {r.precioFrente != null && <span>el nuestro: {euros(r.precioFrente, 2)}</span>}
                  </div>
                </div>
              </div>
            ))}
          </div>
          {c.movimientos.length > 0 && (
            <>
              <h3 className="lsi-h2">Movimientos detectados</h3>
              <ul className="lsi-lista lsi-lista-fechas">
                {c.movimientos.slice(0, 6).map((m, i) => (
                  <li key={i}>
                    <b>
                      {Number(m.fecha.slice(8, 10))}/{Number(m.fecha.slice(5, 7))}
                    </b>{' '}
                    · {m.quien}: {m.que}
                  </li>
                ))}
              </ul>
            </>
          )}
        </Seccion>
      )
    },
  }
  const ORDEN: Record<Enfoque, Seccion[]> = {
    marca_propia: ['serie', 'productos', 'trabajo', 'publicidad', 'mercado', 'resenas', 'competencia', 'stock', 'buybox', 'rentabilidad', 'acciones'],
    reventa: ['serie', 'productos', 'trabajo', 'buybox', 'stock', 'rentabilidad', 'publicidad', 'mercado', 'resenas', 'competencia', 'acciones'],
    mixto: ['serie', 'productos', 'trabajo', 'publicidad', 'mercado', 'buybox', 'stock', 'rentabilidad', 'resenas', 'competencia', 'acciones'],
  }

  // El 01 se numera antes que el resto; luego se pintan las secciones que tienen algo que contar
  const n01 = sig()
  const bloques = ORDEN[enfoque].filter(ve).flatMap((id) => {
    const el = SECCION[id]()
    return el ? [{ id, el }] : []
  })
  // «De dónde sale cada dato»: solo lo que sale en ESTE informe (en ShoesF salían la publicidad, el mercado y la competencia, que no tiene)
  const pinta = new Set(bloques.map((x) => x.id))
  const FUENTE_DE: Array<[RegExp, boolean]> = [
    [/^Sesiones/, vendidos.some((p) => p.conversion != null) || a.conversion != null],
    [/^Inversión/, pinta.has('publicidad') || pa.gasto > 0],
    [/^Cuota de mercado/, pinta.has('mercado')],
    [/^Competencia/, pinta.has('competencia')],
    [/^Optimizaciones/, nOptimizaciones > 0 || pinta.has('acciones')],
    [/^Buy Box/, pinta.has('buybox')],
    [/^Stock/, pinta.has('stock')],
    [/^Reseñas/, pinta.has('resenas')],
  ]
  const fuentes = [
    ...d.fuentes
      .filter((f) => FUENTE_DE.find(([re]) => re.test(f.dato))?.[1] ?? true)
      // Sin publicidad en la cuenta, la línea de ventas no la nombra
      .map((f) => (!conPublicidad && /^Ventas, unidades/.test(f.dato) ? { ...f, dato: f.dato.replace(' y publicidad sobre la venta total', '') } : f)),
    ...(tareas.length ? [{ dato: 'Tareas del equipo', fuente: 'Tablero de tareas de Liberty Seller de la cuenta' }] : []),
    ...(!conCostes && pinta.has('rentabilidad') && (d.facturacionPorMarca?.length ?? 0) >= 2 ? [{ dato: 'Marca de cada referencia', fuente: 'Catálogo de la cuenta en Amazon' }] : []),
  ]

  return (
    <div className="lsi">
      <style>{CSS}</style>
      {/* Para el PDF: los márgenes de cada página van dentro (la cabecera y el pie de la tabla se repiten en cada hoja) y la página no lleva margen, así
          el navegador no imprime su encabezado («about:blank», la fecha) */}
      <table className="lsi-pagina">
        <thead>
          <tr>
            <td>
              <div className="lsi-margen" />
            </td>
          </tr>
        </thead>
        <tfoot>
          <tr>
            <td>
              <div className="lsi-margen" />
            </td>
          </tr>
        </tfoot>
        <tbody>
          <tr>
            <td>
              {/* ---------------- Cabecera ---------------- */}
              <header className="lsi-cabecera">
                <div className="lsi-marca">
                  Liberty <span>Seller</span>
                </div>
                <div className="lsi-cab-kicker">{TITULO[d.tipo]}</div>
                <h1 className="lsi-cab-titulo">
                  {d.cliente}
                  <span>{titulo}</span>
                </h1>
                <div className="lsi-cab-periodo">
                  {capital(periodoEnTexto(d.desde, d.hasta))} · Amazon {mercadosTxt}
                </div>
                <div className="lsi-cab-cifras">
                  {cabecera.map(([v, t]) => (
                    <div key={t}>
                      <b>{v}</b>
                      <span>{t}</span>
                    </div>
                  ))}
                </div>
              </header>

              <main className="lsi-cuerpo">
                {/* ---------------- 01 · El periodo en una página ---------------- */}
                <Seccion n={n01} kicker={mesNatural ? 'El mes en una página' : 'El periodo en una página'} titulo={d.lectura.titular}>
                  <div className="lsi-kpis">
                    {kpis.map((k) => (
                      <div key={k.id} className="lsi-kpi-celda">
                        {k.el}
                      </div>
                    ))}
                  </div>
                  <h3 className="lsi-h2">Cómo ha ido</h3>
                  <ul className="lsi-lista lsi-lista-ancha">
                    {d.lectura.puntos.map((p, i) => (
                      <li key={i}>{p}</li>
                    ))}
                  </ul>
                </Seccion>

                {bloques.map((x) => x.el)}

                {/* ---------------- La nota del gestor (la escribe al editar) ---------------- */}
                {d.nota?.texto && (
                  <section className="lsi-seccion">
                    <div className="lsi-nota">
                      <div className="lsi-caja-titulo">{d.nota.titulo || 'Nota de tu gestor'}</div>
                      {d.nota.texto.split(/\n{2,}/).map((p, i) => (
                        <p key={i}>{p}</p>
                      ))}
                    </div>
                  </section>
                )}

                {/* ---------------- Cierre ---------------- */}
                <section className="lsi-cierre">
                  <div className="lsi-caja-negra">
                    <div className="lsi-caja-titulo">Sobre este informe</div>
                    <p>
                      Resume la evolución de la cuenta {periodoEnTexto(d.desde, d.hasta)} y el trabajo que Liberty Seller ha hecho en ella. Todas las cifras salen directamente de Amazon y del registro de trabajo de la agencia.
                    </p>
                  </div>
                  {d.fichas && <p className="lsi-pie">Liberty Seller revisa cada día las {entero(d.fichas.revisadas)} fichas de la cuenta frente a las normas de Amazon.</p>}
                  <div className="lsi-fin">
                    <div className="lsi-fuentes">
                      <div className="lsi-caja-titulo">De dónde sale cada dato</div>
                      {fuentes.map((f) => (
                        <div key={f.dato}>
                          <b>{f.dato}</b> · {f.fuente}
                        </div>
                      ))}
                    </div>
                    <div className="lsi-firma">
                      Liberty <span>Seller</span> · Gestión y crecimiento de cuentas en Amazon
                    </div>
                  </div>
                </section>
              </main>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  )
}

const capital = (t: string) => t.charAt(0).toUpperCase() + t.slice(1)

/**
 * El título de «Lo que hemos hecho» cuando no hay optimizaciones (una cuenta de reventa sin publicidad): lo que hay, contado. «2 envíos a Amazon y 3 tareas
 * completadas». Nunca «0 ajustes» ni «Cuenta revisada a diario» (Raúl, 7 dic 2026).
 */
function tituloDelTrabajo(hecho: InformeCliente['trabajo']['hecho'], tareas: number): string {
  const partes = hecho
    .filter((h) => h.cantidad > 0)
    .map((h) => `${entero(h.cantidad)} ${h.cantidad === 1 ? h.singular : h.titulo.charAt(0).toLowerCase() + h.titulo.slice(1)}`)
  if (tareas > 0) partes.push(`${entero(tareas)} ${tareas === 1 ? 'tarea completada' : 'tareas completadas'}`)
  if (partes.length === 0 || partes.length > 3) return 'El trabajo del periodo'
  return partes.length === 1 ? capital(partes[0]) : `${capital(partes.slice(0, -1).join(', '))} y ${partes[partes.length - 1]}`
}
const corto = (t: string, n: number) => (t.length > n ? `${t.slice(0, n - 1).trim()}…` : t)

const CSS = `
.lsi{--negro:#141414;--naranja:#F26212;--crema:#EDE6DC;--gris:#5E5852;--gris2:#9C9289;--linea:#E5E1DB;--soft:#F7F5F2;background:#fff;color:var(--negro);font-family:Inter,system-ui,sans-serif;font-size:13.5px;line-height:1.55;max-width:900px;margin:0 auto;box-shadow:0 1px 40px rgba(20,20,20,.08)}
.lsi *{box-sizing:border-box}
.lsi-cabecera{background:#0E0E0E;color:#fff;padding:34px 44px 30px;border-top:4px solid var(--naranja);position:relative;overflow:hidden}
.lsi-cabecera:after{content:"";position:absolute;right:-120px;top:-120px;width:340px;height:340px;border-radius:50%;background:radial-gradient(circle,rgba(242,98,18,.28),transparent 70%)}
.lsi-marca{font-family:Sora,Inter,sans-serif;font-weight:700;font-size:19px;letter-spacing:-.01em}.lsi-marca span{color:var(--naranja);font-weight:400}
.lsi-cab-kicker{margin-top:30px;font-size:11px;letter-spacing:.16em;text-transform:uppercase;color:var(--naranja);font-weight:600}
.lsi-cab-titulo{font-family:Sora,Inter,sans-serif;font-size:34px;font-weight:700;line-height:1.1;margin:8px 0 0;letter-spacing:-.02em}.lsi-cab-titulo span{display:block;color:var(--naranja);font-weight:600;font-size:22px;margin-top:4px}
.lsi-cab-periodo{margin-top:10px;color:var(--crema);font-size:13px;opacity:.85}
.lsi-cab-cifras{display:grid;grid-template-columns:repeat(4,1fr);gap:1px;margin-top:26px;background:rgba(255,255,255,.12);border-radius:12px;overflow:hidden}
.lsi-cab-cifras>div{background:#161616;padding:14px 16px}.lsi-cab-cifras b{display:block;font-family:Sora,Inter,sans-serif;font-size:21px;font-weight:600;letter-spacing:-.01em}.lsi-cab-cifras span{font-size:11.5px;color:#B8AE9F}
.lsi-cuerpo{padding:8px 44px 40px}
.lsi-seccion{padding-top:34px;break-inside:auto}
.lsi-kicker{font-size:11px;letter-spacing:.14em;text-transform:uppercase;color:var(--gris);font-weight:600}.lsi-kicker-n{color:var(--naranja);font-weight:700}
.lsi-h1{font-family:Sora,Inter,sans-serif;font-size:21px;font-weight:700;line-height:1.25;margin:6px 0 0;letter-spacing:-.015em}
.lsi-regla{width:46px;height:3px;background:var(--naranja);border-radius:2px;margin:12px 0 14px}
.lsi-entradilla{color:var(--gris);margin:0 0 16px;max-width:680px}
.lsi-h2{font-family:Sora,Inter,sans-serif;font-size:14px;font-weight:600;margin:22px 0 8px}
.lsi-kpis{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin:6px 0 4px}
.lsi-kpi{background:var(--soft);border-radius:12px;padding:13px 14px;break-inside:avoid}
.lsi-kpi-hero{background:var(--negro);color:#fff}.lsi-kpi-hero .lsi-kpi-label{color:#B8AE9F}.lsi-kpi-hero .lsi-kpi-valor{color:var(--naranja)}.lsi-kpi-hero .lsi-delta{color:#D9D2C7}
.lsi-kpi-label{font-size:11px;color:var(--gris);font-weight:500}
.lsi-kpi-valor{font-family:Sora,Inter,sans-serif;font-size:22px;font-weight:600;letter-spacing:-.02em;margin-top:4px;white-space:nowrap}
.lsi-kpi-nota{margin-top:3px}
.lsi-delta{font-size:11.5px;color:var(--gris);font-variant-numeric:tabular-nums}.lsi-up{color:var(--naranja);font-weight:600}.lsi-down{color:var(--negro);font-weight:600}.lsi-kpi-hero .lsi-down{color:#fff}.lsi-delta-vs{font-weight:400;color:var(--gris2)}
.lsi-dos{display:grid;grid-template-columns:1.35fr 1fr;gap:18px;align-items:start}.lsi-dos-igual{grid-template-columns:1fr 1fr}
.lsi-lista{margin:0;padding:0;list-style:none}.lsi-lista-ancha{max-width:760px}.lsi-caja-terminos{max-width:560px;margin-top:10px}.lsi-lista li{position:relative;padding:0 0 9px 16px}.lsi-lista li:before{content:"";position:absolute;left:0;top:8px;width:6px;height:6px;border-radius:50%;background:var(--naranja)}
.lsi-lista-fechas li b{font-variant-numeric:tabular-nums}
.lsi-caja-negra{background:#0E0E0E;color:#EDE6DC;border-radius:14px;padding:16px 18px;margin-top:22px;break-inside:avoid}.lsi-caja-negra ul{margin:8px 0 0;padding-left:18px}.lsi-caja-negra li{margin-bottom:6px}.lsi-caja-negra p{margin:6px 0 0}
.lsi-caja-titulo{font-family:Sora,Inter,sans-serif;font-weight:600;font-size:12.5px;color:var(--naranja);letter-spacing:.02em}
.lsi-caja{background:var(--soft);border-radius:12px;padding:12px 14px;break-inside:avoid}
.lsi-fila-termino{display:flex;justify-content:space-between;gap:10px;padding:6px 0;border-bottom:1px solid var(--linea);font-size:12.5px}.lsi-fila-termino:last-child{border-bottom:0}.lsi-fila-termino b{white-space:nowrap;font-weight:600;font-variant-numeric:tabular-nums}
.lsi-grafico{width:100%;height:auto;display:block;margin:4px 0}
.lsi-g-valor{font:600 11px Inter,sans-serif;fill:var(--negro)}.lsi-g-eje{font:500 10.5px Inter,sans-serif;fill:var(--gris2);text-transform:capitalize}.lsi-g-eje-actual{fill:var(--naranja);font-weight:700}
.lsi-tabla{width:100%;border-collapse:collapse;margin:14px 0 6px;font-size:12.5px;break-inside:auto}
.lsi-tabla th{text-align:left;font-size:10.5px;text-transform:uppercase;letter-spacing:.08em;color:var(--gris);font-weight:600;padding:8px 8px;border-bottom:2px solid var(--negro)}
.lsi-tabla td{padding:9px 8px;border-bottom:1px solid var(--linea);vertical-align:middle}
.lsi-tabla tr{break-inside:avoid}
.lsi-tabla-corta{max-width:640px}
.lsi-tareas{grid-column:1/-1}.lsi-tareas-lista{margin:10px 0 0;padding-left:18px;columns:2;column-gap:28px}.lsi-tareas-lista li{margin:0 0 6px;break-inside:avoid;color:var(--negro);font-size:12.5px;line-height:1.45}.lsi-tareas-lista li::marker{color:var(--naranja)}.lsi-tarea-area{margin-left:6px;font-size:10.5px;color:var(--gris2);white-space:nowrap}
.lsi-num{text-align:right!important;font-variant-numeric:tabular-nums;white-space:nowrap}
.lsi-fuerte{font-weight:600}.lsi-gris{color:var(--gris2)}
.lsi-prod{display:flex;align-items:center;gap:10px}.lsi-prod img,.lsi-prod-sin{width:38px;height:38px;object-fit:contain;border-radius:8px;background:#fff;border:1px solid var(--linea);flex-shrink:0}
.lsi-prod-nombre{font-weight:600;line-height:1.3}.lsi-prod-sub{font-size:11px;color:var(--gris2);line-height:1.35}
.lsi-pie{font-size:11.5px;color:var(--gris);margin:6px 0 0}
.lsi-trabajo{display:grid;grid-template-columns:1fr 1fr;gap:12px}
.lsi-trabajo-item{border:1px solid var(--linea);border-radius:14px;padding:14px 16px;break-inside:avoid}
.lsi-trabajo-cab{display:flex;gap:12px;align-items:flex-start}
.lsi-trabajo-n{font-family:Sora,Inter,sans-serif;font-weight:700;font-size:24px;color:var(--naranja);line-height:1;min-width:34px}
.lsi-trabajo-titulo{font-family:Sora,Inter,sans-serif;font-weight:600;font-size:14px}.lsi-trabajo-porque{color:var(--gris);font-size:12px;margin-top:2px}
.lsi-trabajo-ej{display:flex;flex-wrap:wrap;gap:6px;margin-top:10px}.lsi-trabajo-ej span{background:var(--soft);border-radius:999px;padding:3px 10px;font-size:11.5px}
.lsi-trabajo-res{margin-top:10px;background:#FEF3EC;border-left:3px solid var(--naranja);padding:8px 10px;border-radius:0 8px 8px 0;font-size:12px}
.lsi-embudo{display:grid;gap:8px;margin:4px 0 6px;max-width:700px}
.lsi-embudo-fila{display:grid;grid-template-columns:170px 1fr 64px;gap:12px;align-items:center}
.lsi-embudo-nombre{font-weight:600}.lsi-embudo-nombre span{display:block;font-weight:400;font-size:11px;color:var(--gris2)}
.lsi-embudo-barra{height:12px;background:var(--soft);border-radius:999px;overflow:hidden}.lsi-embudo-barra div{height:100%;background:var(--naranja);border-radius:999px}
.lsi-embudo-cuota{font-family:Sora,Inter,sans-serif;font-weight:600;text-align:right;font-variant-numeric:tabular-nums}
.lsi-etq{display:inline-block;border-radius:999px;padding:2px 9px;font-size:11px;font-weight:600;white-space:nowrap}
.lsi-etq-gana{background:var(--naranja);color:#fff}.lsi-etq-sube{border:1px solid var(--naranja);color:var(--naranja)}.lsi-etq-media{background:var(--soft);color:var(--gris)}.lsi-etq-fuga{background:var(--crema);color:var(--negro)}.lsi-etq-poca{border:1px solid var(--linea);color:var(--gris2)}
.lsi-leyenda{display:grid;grid-template-columns:1fr 1fr;gap:6px 18px;margin-top:10px;font-size:11.5px;color:var(--gris)}
.lsi-rivales{display:grid;grid-template-columns:1fr 1fr;gap:10px}
.lsi-rival{display:flex;gap:12px;align-items:center;border:1px solid var(--linea);border-radius:12px;padding:10px 12px;break-inside:avoid}.lsi-rival img,.lsi-rival .lsi-prod-sin{width:52px;height:52px;object-fit:contain;border-radius:8px;border:1px solid var(--linea);background:#fff;flex-shrink:0}
.lsi-rival-marca{font-family:Sora,Inter,sans-serif;font-weight:600}.lsi-rival-cifras{display:flex;gap:10px;margin-top:4px;font-size:12px;font-weight:600}.lsi-rival-cifras span:last-child{color:var(--gris);font-weight:500}

.lsi-tabla-mercado{font-size:12px}.lsi-tabla-mercado th{letter-spacing:.04em;padding:8px 6px}.lsi-tabla-mercado td{padding:8px 6px}.lsi-tabla-mercado td:first-child{min-width:150px}
.lsi-cierre{padding-top:30px}
.lsi-pagina{width:100%;border-collapse:collapse;border-spacing:0}.lsi-pagina>thead>tr>td,.lsi-pagina>tfoot>tr>td,.lsi-pagina>tbody>tr>td{padding:0;border:0}.lsi-margen{height:0}
.lsi-kpi-celda{display:contents}
.lsi-naranja{color:var(--naranja)!important}.lsi-si{color:var(--naranja);font-weight:600}
.lsi-boton{display:inline-flex;align-items:center;gap:8px;background:var(--negro);color:#fff;text-decoration:none;border-radius:10px;padding:9px 14px;font-weight:600;font-size:12.5px;margin:2px 0 6px}.lsi-boton:hover{background:#000}
.lsi-ejemplos{max-width:420px}
.lsi-tabla-acciones{font-size:12px}.lsi-tabla-acciones td{vertical-align:top}.lsi-tabla-acciones td:last-child{max-width:240px}
.lsi-trabajo-desglose span{font-weight:600}
.lsi-trabajo-impacto{display:block;font-family:Sora,Inter,sans-serif;font-size:17px;color:var(--naranja);margin-bottom:2px}
.lsi-trabajo-lineas{display:grid;gap:10px;max-width:760px}.lsi-trabajo-linea{display:flex;gap:12px;align-items:flex-start;border:1px solid var(--linea);border-radius:12px;padding:12px 14px;break-inside:avoid}
.lsi-nota{background:var(--soft);border-left:3px solid var(--naranja);border-radius:12px;padding:16px 18px;max-width:760px;break-inside:avoid}.lsi-nota p{margin:6px 0 0;white-space:pre-line}
.lsi-fuentes{margin-top:18px;font-size:11.5px;color:var(--gris);display:grid;gap:4px}.lsi-fuentes .lsi-caja-titulo{margin-bottom:4px}.lsi-fuentes b{color:var(--negro);font-weight:600}
.lsi-firma{margin-top:26px;padding-top:14px;border-top:1px solid var(--linea);font-family:Sora,Inter,sans-serif;font-size:12px;color:var(--gris)}.lsi-firma span{color:var(--naranja)}
@media (max-width:720px){.lsi-cabecera{padding:26px 20px}.lsi-cuerpo{padding:4px 18px 30px}.lsi-cab-cifras,.lsi-kpis{grid-template-columns:1fr 1fr}.lsi-dos,.lsi-dos-igual,.lsi-trabajo,.lsi-rivales,.lsi-leyenda{grid-template-columns:1fr}.lsi-embudo-fila{grid-template-columns:110px 1fr 54px}.lsi-tabla{display:block;overflow-x:auto}.lsi-cab-titulo{font-size:27px}}
@media print{.no-imprimir{display:none!important}.lsi-tabla-entera,.lsi-junto{break-inside:avoid}.lsi{box-shadow:none;max-width:none;font-size:12px}.lsi-kicker,.lsi-h1,.lsi-regla,.lsi-entradilla,.lsi-h2{break-after:avoid}.lsi-pie{break-before:avoid}.lsi-cierre{padding-top:18px}.lsi-fin,.lsi-embudo,.lsi-kpis,.lsi-leyenda{break-inside:avoid}.lsi-cabeza-seccion{break-inside:avoid}.lsi-cabeza-seccion::after{content:'';display:block;height:160px;margin-bottom:-160px}.lsi-tabla thead{display:table-header-group}.lsi-cabecera{-webkit-print-color-adjust:exact;print-color-adjust:exact}.lsi *{-webkit-print-color-adjust:exact;print-color-adjust:exact}@page{size:A4;margin:0}.lsi-margen{height:12mm}.lsi-fondo{padding:0!important;background:#fff!important;min-height:0!important}}
`
