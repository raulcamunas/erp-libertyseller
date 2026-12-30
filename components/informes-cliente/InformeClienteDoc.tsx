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
  diasEspeciales,
  entero,
  euros,
  fecha,
  mesCorto,
  mesLargo,
  motorDePrecios,
  ordenDeSecciones,
  periodoEnTexto,
  porcentaje,
  variacion,
  ventaSinAnuncio,
  type Enfoque,
  type InformeCliente,
  type ProductoInforme,
  type Seccion,
  type BusquedaMercado,
  type CampanaInforme,
  type FichaTrabajada,
} from '@/lib/informes-cliente/tipos'
import { NOMBRE_ACCION, motivoSinGestor } from '@/lib/informes-cliente/acciones'
import { cifrasDeEstrella } from '@/lib/informes-cliente/calculos'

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

/**
 * ¿Se ve la marca de la publicidad dentro de las barras? Solo si la cuenta anuncia y lo invertido llega a un 4 % de las ventas del mejor mes: por debajo es una raya
 * de un píxel y la leyenda habla de algo que no se ve (Solter, noviembre 2026: 203 € frente a 11.118 €).
 */
function publicidadVisible(serie: InformeCliente['negocio']['serie']): boolean {
  const datos = serie.filter((s) => s.ventas > 0).slice(-12)
  const max = Math.max(0, ...datos.map((d) => d.ventas))
  return max > 0 && datos.some((d) => d.publicidad >= max * 0.04)
}

/** Barras de ventas por mes: el mes del informe en naranja, los demás en gris */
function SerieMeses({ serie, mesActual }: { serie: InformeCliente['negocio']['serie']; mesActual: string }) {
  const datos = serie.filter((s) => s.ventas > 0).slice(-12)
  if (datos.length < 2) return null
  // La marca de lo invertido en publicidad, solo si se ve (en ShoesF no hay publicidad y la marca era una raya sin sentido)
  const conPublicidad = publicidadVisible(serie)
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

/** Barras día a día del periodo, con el mejor día y su cifra, y Black Friday o Cyber Monday marcados si caen dentro */
function Diario({ diario }: { diario: InformeCliente['negocio']['diario'] }) {
  if (diario.length < 5) return null
  const max = Math.max(...diario.map((d) => d.ventas), 1)
  const W = 640
  const H = 130
  const ARRIBA = 42
  const ancho = W / diario.length
  const iMejor = diario.findIndex((d) => d.ventas === max)
  const especiales = diasEspeciales(diario[0].dia, diario[diario.length - 1].dia)
  const xDe = (i: number) => i * ancho + ancho / 2
  return (
    <svg viewBox={`0 ${-ARRIBA} ${W} ${H + 22 + ARRIBA}`} className="lsi-grafico" role="img" aria-label="Ventas por día">
      <line x1="0" y1={H} x2={W} y2={H} stroke="#E5E1DB" />
      {especiales.map((e, k) => {
        const i = diario.findIndex((d) => d.dia === e.dia)
        if (i < 0) return null
        // Black Friday y Cyber Monday caen a tres días: si están cerca, la segunda etiqueta va en otra fila para no pisarse
        const anterior = k > 0 ? diario.findIndex((d) => d.dia === especiales[k - 1].dia) : -1
        const fila = anterior >= 0 && Math.abs(xDe(i) - xDe(anterior)) < 120 ? 1 : 0
        const y = -ARRIBA + 10 + fila * 13
        return (
          <g key={e.dia}>
            <line x1={xDe(i)} y1={y + 4} x2={xDe(i)} y2={H} stroke="#9C9289" strokeDasharray="3 3" />
            <text x={xDe(i)} y={y} textAnchor={i > diario.length * 0.75 ? 'end' : 'middle'} className="lsi-g-eje">
              {e.nombre}
            </text>
          </g>
        )
      })}
      {diario.map((d, i) => {
        const h = Math.max(1.5, (d.ventas / max) * (H - 8))
        return <rect key={d.dia} x={i * ancho + ancho * 0.15} y={H - h} width={ancho * 0.7} height={h} rx="1.5" fill="#F26212" opacity={i === iMejor ? 1 : 0.62} />
      })}
      {iMejor >= 0 && max > 1 && (
        <text x={xDe(iMejor)} y={H - (max / max) * (H - 8) - 6} textAnchor={iMejor > diario.length * 0.8 ? 'end' : iMejor < diario.length * 0.2 ? 'start' : 'middle'} className="lsi-g-valor">
          {euros(max)} · {Number(diario[iMejor].dia.slice(8, 10))}/{Number(diario[iMejor].dia.slice(5, 7))}
        </text>
      )}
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

/**
 * EL PRODUCTO ESTRELLA (10 dic 2026): el que más vende, en grande, con lo que suma de él. Solo cifras que suman: lo que crece, su puesto, su nota si es buena,
 * lo que vende sin anuncio y si convierte mejor que el mercado en sus búsquedas. Lo que baja no sale.
 */
function Estrella({ p, total, etiquetaAnterior }: { p: ProductoInforme; total: number; etiquetaAnterior: string }) {
  const datos = cifrasDeEstrella(p, etiquetaAnterior)
  return (
    <div className="lsi-estrella">
      {p.imagen ? <img src={p.imagen} alt="" /> : <span className="lsi-prod-sin" />}
      <div className="lsi-estrella-cuerpo">
        <div className="lsi-estrella-kicker">Producto estrella</div>
        <div className="lsi-estrella-nombre">{corto(p.nombre, 90)}</div>
        <div className="lsi-prod-sub">
          {p.mercado} · {p.asin}
        </div>
        <div className="lsi-estrella-cifras">
          <div className="lsi-estrella-hero">
            <b>{euros(p.ventas)}</b>
            <span>{total > 0 ? `el ${porcentaje(p.ventas / total, 0)} de la venta de la cuenta` : 'vendidos'}</span>
          </div>
          {datos.map(([v, t2]) => (
            <div key={t2}>
              <b>{v}</b>
              <span>{t2}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

/** Una ficha trabajada en SEO: qué se cambió, el título de antes y el de ahora, por qué y, si ya se mide, cómo ha ido */
function FichaSeo({ f }: { f: FichaTrabajada }) {
  return (
    <div className="lsi-seo">
      <div className="lsi-seo-cab">
        {f.imagen ? <img src={f.imagen} alt="" /> : <span className="lsi-prod-sin" />}
        <div>
          <div className="lsi-prod-nombre">{corto(f.producto, 90)}</div>
          <div className="lsi-prod-sub">
            {f.mercado} · {f.asin} · actualizada el {fecha(f.fecha)}
          </div>
          <div className="lsi-seo-campos">
            {f.campos.map((c) => (
              <span key={c}>{capital(c)}</span>
            ))}
          </div>
        </div>
      </div>
      {f.tituloAntes && f.tituloDespues && (
        <div className="lsi-seo-titulos">
          <div>
            <span>Título antes</span>
            {f.tituloAntes}
          </div>
          <div className="lsi-seo-ahora">
            <span>Título ahora</span>
            {f.tituloDespues}
          </div>
        </div>
      )}
      {f.porque && <p className="lsi-seo-porque">{f.porque}</p>}
      {f.detalle.length > 0 && (
        <ul className="lsi-seo-detalle">
          {f.detalle.map((c, i) => (
            <li key={i}>
              <b>{capital(c.campo)}.</b> {c.que}
              {c.porQue ? <span> {c.porQue}</span> : null}
            </li>
          ))}
        </ul>
      )}
      {(f.entran.length > 0 || f.palabrasNuevas.length > 0) && (
        <div className="lsi-seo-entran">
          {f.entran.length > 0 && (
            <div>
              <span className="lsi-seo-etq">Búsquedas que entran en la ficha</span>
              {f.entran.map((x) => (
                <span key={x.consulta} className="lsi-seo-chip">
                  «{x.consulta}»{x.compras ? ` · ${entero(x.compras)} ${x.compras === 1 ? 'compra' : 'compras'} a la semana en Amazon` : ''}
                </span>
              ))}
            </div>
          )}
          {f.palabrasNuevas.length > 0 && (
            <div>
              <span className="lsi-seo-etq">Palabras nuevas para salir en más búsquedas</span>
              {f.palabrasNuevas.map((x) => (
                <span key={x} className="lsi-seo-chip">
                  {x}
                </span>
              ))}
            </div>
          )}
        </div>
      )}
      {f.resultado && <div className="lsi-trabajo-res">{f.resultado}</div>}
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Publicidad con el desglose de campañas (desde el 11 dic 2026)       */
/* ------------------------------------------------------------------ */

/**
 * Raúl, 11 dic 2026: «más info de campañas de marketing de la cuenta y más desglose, no solo de qué se ha excluido: cómo van las campañas, presupuestos y todo eso»,
 * con el informe de septiembre de Creative Toys de modelo. Cuatro secciones con su número: inversión y retorno, campaña a campaña con su presupuesto,
 * emplazamiento (solo el mensual) y búsquedas. Los informes de antes no traen `campanas` y se pintan como estaban.
 */
type PartePublicidad = 'resumen' | 'campanas' | 'ubicaciones' | 'busquedas'

function partesDePublicidad(d: InformeCliente): PartePublicidad[] {
  const P = d.publicidad
  const partes: PartePublicidad[] = ['resumen']
  if (P.campanas?.length) partes.push('campanas')
  if (d.tipo === 'mensual' && (P.ubicaciones?.filas.length ?? 0) >= 2) partes.push('ubicaciones')
  if (P.queVenden.length || P.busquedasSinVenta > 0) partes.push('busquedas')
  return partes
}

const acosDe = (gasto: number, ventas: number) => (ventas > 0 ? gasto / ventas : null)
const roasDe = (gasto: number, ventas: number) => (gasto > 0 ? ventas / gasto : null)
const fAcos = (x: number | null) => (x == null ? '—' : porcentaje(x, 1))
const fRoas = (x: number | null) => (x == null ? '—' : x.toFixed(2).replace('.', ','))

/** El nombre de un producto, corto: hasta el primer « - », « | », «:» o «,» (si deja algo con sentido) y como mucho `max` letras, cortado en una palabra */
function nombreCorto(t: string, max = 46): string {
  const x = t.replace(/\s+/g, ' ').trim()
  const corte = x.search(/\s[-–|:]\s|,\s/)
  const base = corte >= 4 ? x.slice(0, corte) : x
  if (base.length <= max) return base
  const cortado = base.slice(0, max)
  return `${(cortado.lastIndexOf(' ') > max * 0.6 ? cortado.slice(0, cortado.lastIndexOf(' ')) : cortado).trimEnd()}…`
}

/** Un cociente (ACoS, ROAS, coste por clic…) frente al periodo anterior: en naranja si mejora; si no, el dato de antes en gris */
function Antes({ actual, anterior, etiqueta, formato, menorEsMejor = false }: { actual: number | null; anterior: number | null; etiqueta: string; formato: (n: number) => string; menorEsMejor?: boolean }) {
  if (actual == null || anterior == null) return null
  const mejora = menorEsMejor ? actual < anterior * 0.98 : actual > anterior * 1.02
  return mejora ? (
    <span className="lsi-delta lsi-up">
      {actual > anterior ? '▲' : '▼'} desde {formato(anterior)} <span className="lsi-delta-vs">en {etiqueta}</span>
    </span>
  ) : (
    <span className="lsi-delta">
      {etiqueta}: {formato(anterior)}
    </span>
  )
}

const Gris = ({ v }: { v: string | null }) => (v ? <div className="lsi-prod-sub">{v}</div> : null)

function EstadoDeCampana({ e }: { e: CampanaInforme['estado'] }) {
  if (!e) return <span className="lsi-gris">—</span>
  const [texto, clase] = e === 'activa' ? ['Activa', 'sube'] : e === 'pausada' ? ['Pausada', 'media'] : ['Archivada', 'poca']
  return <span className={`lsi-etq lsi-etq-${clase}`}>{texto}</span>
}

const CLASE_BUSQUEDA: Record<'generica' | 'marca' | 'producto', [string, string]> = {
  generica: ['Genéricas', 'Lo que busca quien todavía no conoce la marca'],
  marca: ['Con el nombre de la marca', 'Quien ya busca la marca o sus productos por su nombre'],
  producto: ['En fichas de producto', 'El anuncio sale dentro de la ficha de otro producto'],
}

function PublicidadDesglose({ d, nums, ant }: { d: InformeCliente; nums: Partial<Record<PartePublicidad, string>>; ant: string }) {
  const P = d.publicidad
  const pa = P.actual
  const pb = P.anterior
  const mensual = d.tipo === 'mensual'
  const conAntes = pb.gasto > 0
  const acosA = acosDe(pa.gasto, pa.ventas)
  const acosB = conAntes ? acosDe(pb.gasto, pb.ventas) : null
  const roasA = roasDe(pa.gasto, pa.ventas)
  const roasB = conAntes ? roasDe(pb.gasto, pb.ventas) : null
  const cpcA = pa.clics > 0 ? pa.gasto / pa.clics : null
  const cpcB = conAntes && pb.clics > 0 ? pb.gasto / pb.clics : null
  const ctrA = pa.impresiones > 0 ? pa.clics / pa.impresiones : null
  const convA = pa.clics > 0 ? pa.pedidos / pa.clics : null
  const convB = conAntes && pb.clics > 0 ? pb.pedidos / pb.clics : null
  const facA = d.negocio.actual.ventas
  const facB = d.negocio.anterior.ventas
  const pesoA = facA > 0 ? Math.min(1, pa.ventas / facA) : null
  const pesoB = conAntes && facB > 0 ? Math.min(1, pb.ventas / facB) : null

  // Lo que ha cambiado, en positivo o neutro (nada de avisos): cada frase con su cifra
  const puntos: string[] = []
  if (roasA != null) puntos.push(roasB != null && roasA > roasB * 1.02 ? `Cada euro invertido ha traído ${euros(roasA, 2)} en ventas, frente a ${euros(roasB, 2)} en ${ant}.` : `Cada euro invertido ha traído ${euros(roasA, 2)} en ventas.`)
  if (conAntes && pa.gasto < pb.gasto * 0.97 && pa.ventas >= pb.ventas * 0.97)
    puntos.push(`Se ha invertido un ${porcentaje(1 - pa.gasto / pb.gasto, 0)} menos que en ${ant} y ${pa.ventas >= pb.ventas * 1.02 ? `las ventas por anuncio suben un ${porcentaje(pa.ventas / pb.ventas - 1, 0)}` : 'las ventas por anuncio se mantienen'}.`)
  else if (conAntes && pb.ventas > 0 && pa.ventas > pb.ventas * 1.02) puntos.push(`Las ventas por anuncio suben un ${porcentaje(pa.ventas / pb.ventas - 1, 0)} frente a ${ant}.`)
  if (convA != null && convB != null && convA > convB * 1.02)
    puntos.push(`La conversión del clic sube del ${porcentaje(convB, 2)} al ${porcentaje(convA, 2)}${cpcA != null && cpcB != null && Math.abs(cpcA / cpcB - 1) <= 0.05 ? `, con un coste por clic prácticamente igual (${euros(cpcB, 3)} → ${euros(cpcA, 3)})` : ''}.`)
  // Si pesa menos que antes es porque se vende más sin anuncio: se cuenta así
  if (pesoA != null && pesoA > 0)
    puntos.push(
      pesoB != null && pesoA < pesoB * 0.95
        ? `La publicidad trae el ${porcentaje(pesoA, 1)} de la facturación del periodo: el ${porcentaje(1 - pesoA, 1)} restante llega sin anuncio (en ${ant}, el ${porcentaje(1 - pesoB, 1)}).`
        : `La publicidad trae el ${porcentaje(pesoA, 1)} de la facturación del periodo${pesoB != null ? ` (${porcentaje(pesoB, 1)} en ${ant})` : ''}.`,
    )

  const antTipo = new Map((P.porTipoAnterior ?? []).map((t) => [t.nombre, t]))
  const pr = P.presupuesto ?? null
  const campanas = P.campanas ?? []
  const propios = new Map(d.negocio.productos.map((p) => [p.asin.toLowerCase(), p.nombre]))
  const busqueda = (t: string) => (esAsin(t) ? (propios.has(t.toLowerCase()) ? `En la ficha de ${nombreCorto(propios.get(t.toLowerCase())!, 40)}` : 'En la ficha de un competidor') : t)
  const periodoB = P.busquedasPeriodo ? capital(periodoEnTexto(P.busquedasPeriodo.split('|')[0], P.busquedasPeriodo.split('|')[1])) : null
  const conVentaGasto = Math.max(0, P.gastoBusquedas - P.gastoSinVenta)
  const u = P.ubicaciones ?? null
  const gastoU = u ? u.filas.reduce((x, f) => x + f.gasto, 0) : 0
  const topVenden = P.queVenden.slice(0, mensual ? 8 : 5)

  return (
    <>
      <Seccion
        key="pub-resumen"
        n={nums.resumen!}
        kicker="Publicidad"
        titulo="Inversión y retorno"
        entradilla={
          (P.gastoCampanasNuevas ?? 0) >= pa.gasto * 0.4
            ? `El ${porcentaje(Math.min(1, (P.gastoCampanasNuevas ?? 0) / pa.gasto), 0)} de la inversión del periodo ha ido a campañas puestas en marcha en el propio periodo: en sus primeras semanas, una campaña está descubriendo qué búsquedas venden.`
            : 'Lo invertido en Amazon Ads y lo que ha traído, con las cifras de Amazon (ventas atribuidas a un clic en los 7 días siguientes).'
        }
      >
        <div className="lsi-kpis">
          <Kpi hero etiqueta="Ventas por anuncio" valor={euros(pa.ventas)} nota={<Delta actual={pa.ventas} anterior={conAntes ? pb.ventas : null} etiqueta={ant} formato={(x) => euros(x)} />} />
          <Kpi etiqueta="Inversión" valor={euros(pa.gasto)} nota={<Delta actual={pa.gasto} anterior={conAntes ? pb.gasto : null} etiqueta={ant} formato={(x) => euros(x)} menorEsMejor />} />
          <Kpi etiqueta="ACoS" valor={fAcos(acosA)} nota={<Antes actual={acosA} anterior={acosB} etiqueta={ant} formato={fAcos} menorEsMejor />} />
          <Kpi etiqueta="ROAS" valor={fRoas(roasA)} nota={<Antes actual={roasA} anterior={roasB} etiqueta={ant} formato={fRoas} />} />
        </div>
        <div className="lsi-kpis lsi-kpis-segunda">
          <Kpi etiqueta="Clics" valor={entero(pa.clics)} nota={ctrA != null ? <span className="lsi-delta">CTR {porcentaje(ctrA, 2)}</span> : undefined} />
          <Kpi etiqueta="Coste por clic" valor={cpcA == null ? '—' : euros(cpcA, 3)} nota={<Antes actual={cpcA} anterior={cpcB} etiqueta={ant} formato={(x) => euros(x, 3)} menorEsMejor />} />
          <Kpi etiqueta="Conversión del clic" valor={convA == null ? '—' : porcentaje(convA, 2)} nota={<Antes actual={convA} anterior={convB} etiqueta={ant} formato={(x) => porcentaje(x, 2)} />} />
          <Kpi etiqueta="Campañas activas" valor={entero(P.activas?.actual ?? 0)} nota={P.activas && conAntes ? <span className="lsi-delta">{ant}: {entero(P.activas.anterior)}</span> : undefined} />
        </div>
        {puntos.length > 0 && (
          <div className="lsi-caja lsi-caja-puntos">
            <div className="lsi-caja-titulo">{conAntes ? 'Qué ha cambiado' : 'En resumen'}</div>
            <ul className="lsi-lista">
              {puntos.map((x) => (
                <li key={x}>{x}</li>
              ))}
            </ul>
          </div>
        )}
        {P.porTipo.length > 0 && (
          <>
            <h3 className="lsi-h2">Por tipo de campaña</h3>
            <table className="lsi-tabla">
              <thead>
                <tr>
                  <th>Tipo de campaña</th>
                  <th className="lsi-num">Camp.</th>
                  <th className="lsi-num">Inversión</th>
                  <th className="lsi-num">Ventas</th>
                  <th className="lsi-num">ACoS</th>
                  <th className="lsi-num">ROAS</th>
                  <th className="lsi-num">Pedidos</th>
                </tr>
              </thead>
              <tbody>
                {P.porTipo.map((t) => {
                  const o = antTipo.get(t.nombre)
                  return (
                    <tr key={t.nombre}>
                      <td>
                        <div className="lsi-fuerte">{t.nombre}</div>
                        <div className="lsi-prod-sub">{t.explicacion}</div>
                      </td>
                      <td className="lsi-num">
                        {entero(t.campanas ?? 0)}
                        <Gris v={o ? entero(o.campanas ?? 0) : null} />
                      </td>
                      <td className="lsi-num">
                        {euros(t.gasto)}
                        <Gris v={o ? euros(o.gasto) : null} />
                      </td>
                      <td className="lsi-num lsi-fuerte">
                        {euros(t.ventas)}
                        <Gris v={o ? euros(o.ventas) : null} />
                      </td>
                      <td className="lsi-num">
                        {fAcos(acosDe(t.gasto, t.ventas))}
                        <Gris v={o ? fAcos(acosDe(o.gasto, o.ventas)) : null} />
                      </td>
                      <td className="lsi-num">
                        {fRoas(roasDe(t.gasto, t.ventas))}
                        <Gris v={o ? fRoas(roasDe(o.gasto, o.ventas)) : null} />
                      </td>
                      <td className="lsi-num">
                        {entero(t.pedidos)}
                        <Gris v={o ? entero(o.pedidos) : null} />
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
            <p className="lsi-pie">
              {antTipo.size ? `Debajo de cada cifra, en gris, la de ${ant}. ` : ''}ACoS: lo invertido sobre lo vendido por anuncio (más bajo, mejor). ROAS: lo vendido por cada euro invertido.
            </p>
          </>
        )}
      </Seccion>

      {nums.campanas && (
        <Seccion key="pub-campanas" n={nums.campanas} kicker="Campañas" titulo="Campaña a campaña, con su presupuesto" entradilla="Cada campaña con su presupuesto diario al acabar el periodo, lo invertido, lo que ha vendido y su estado.">
          {pr && (
            <div className={pr.agotadas != null ? 'lsi-kpis' : 'lsi-kpis lsi-kpis-3'}>
              <Kpi hero etiqueta="Presupuesto diario de la cuenta" valor={euros(pr.diario, 2)} nota={<span className="lsi-delta">entre {entero(pr.campanas)} {pr.campanas === 1 ? 'campaña activa' : 'campañas activas'}</span>} />
              <Kpi etiqueta="Inversión media al día" valor={euros(pr.gastoDia, 2)} nota={pr.diario > 0 ? <span className="lsi-delta">el {porcentaje(pr.gastoDia / pr.diario, 0)} del presupuesto diario</span> : undefined} />
              <Kpi etiqueta="Inversión del periodo" valor={euros(pa.gasto)} nota={<span className="lsi-delta">en {entero(d.dias)} días</span>} />
              {pr.agotadas != null && (
                <Kpi etiqueta="Campañas que llegaron a su tope" valor={entero(pr.agotadas)} nota={<span className="lsi-delta">{pr.diasAgotada ? `${entero(pr.diasAgotada)} ${pr.diasAgotada === 1 ? 'día' : 'días'} en total` : 'ningún día sin presupuesto'}</span>} />
              )}
            </div>
          )}
          <table className="lsi-tabla lsi-tabla-campanas">
            <thead>
              <tr>
                <th>Campaña</th>
                <th className="lsi-num">Presup./día</th>
                <th className="lsi-num">Inversión</th>
                <th className="lsi-num">Ventas</th>
                <th className="lsi-num">Ped.</th>
                <th className="lsi-num">ACoS</th>
                <th>Estado</th>
              </tr>
            </thead>
            <tbody>
              {campanas.map((c) => (
                <tr key={c.id}>
                  <td>
                    <div className="lsi-camp-nombre" title={c.producto}>
                      {nombreCorto(c.producto)}
                    </div>
                    <div className="lsi-prod-sub">
                      {c.tipo}
                      {c.pais ? ` · ${c.pais}` : ''}
                      {c.nueva ? ' · nueva en el periodo' : ''}
                    </div>
                  </td>
                  <td className="lsi-num">{c.presupuesto != null ? euros(c.presupuesto, 2) : '—'}</td>
                  <td className="lsi-num">
                    {euros(c.gasto, 2)}
                    <Gris v={c.gastoAntes > 0 ? euros(c.gastoAntes) : null} />
                  </td>
                  <td className="lsi-num lsi-fuerte">
                    {euros(c.ventas, 2)}
                    <Gris v={c.ventasAntes > 0 ? euros(c.ventasAntes) : null} />
                  </td>
                  <td className="lsi-num">{entero(c.pedidos)}</td>
                  <td className="lsi-num">{fAcos(acosDe(c.gasto, c.ventas))}</td>
                  <td>
                    <EstadoDeCampana e={c.estado} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="lsi-pie">
            {campanas.some((c) => c.gastoAntes > 0 || c.ventasAntes > 0) ? `En gris, la inversión y las ventas de ${ant}. ` : ''}
            {(P.campanasFuera ?? 0) > 0 ? `Y ${entero(P.campanasFuera!)} ${P.campanasFuera === 1 ? 'campaña más' : 'campañas más'} con menos inversión. ` : ''}
            El presupuesto es el diario de cada campaña; Amazon puede gastar algo más un día concreto y lo compensa en el mes.
          </p>
          {mensual && (P.porProducto?.length ?? 0) >= 2 && (
            <>
              <h3 className="lsi-h2">La publicidad de cada producto</h3>
              <table className="lsi-tabla">
                <thead>
                  <tr>
                    <th>Producto</th>
                    <th className="lsi-num">Camp.</th>
                    <th className="lsi-num">Presup./día</th>
                    <th className="lsi-num">Inversión</th>
                    <th className="lsi-num">Ventas</th>
                    <th className="lsi-num">ACoS</th>
                    <th className="lsi-num">ROAS</th>
                  </tr>
                </thead>
                <tbody>
                  {P.porProducto!.map((x) => (
                    <tr key={x.asin ?? x.producto}>
                      <td>
                        <div className="lsi-camp-nombre" title={x.producto}>
                          {nombreCorto(x.producto)}
                        </div>
                        {x.asin && <div className="lsi-prod-sub">{x.asin}</div>}
                      </td>
                      <td className="lsi-num">{entero(x.campanas)}</td>
                      <td className="lsi-num">{x.presupuesto > 0 ? euros(x.presupuesto, 2) : '—'}</td>
                      <td className="lsi-num">{euros(x.gasto)}</td>
                      <td className="lsi-num lsi-fuerte">{euros(x.ventas)}</td>
                      <td className="lsi-num">{fAcos(acosDe(x.gasto, x.ventas))}</td>
                      <td className="lsi-num">{fRoas(roasDe(x.gasto, x.ventas))}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </>
          )}
        </Seccion>
      )}

      {nums.ubicaciones && u && (
        <Seccion
          key="pub-ubicaciones"
          n={nums.ubicaciones}
          kicker="Emplazamiento"
          titulo="Dónde sale el anuncio y cuánto vende en cada sitio"
          entradilla="Amazon enseña el anuncio arriba del todo en los resultados de búsqueda, en el resto de la página de resultados o dentro de la ficha de otros productos. Cada sitio cuesta y vende distinto."
        >
          <table className="lsi-tabla">
            <thead>
              <tr>
                <th>Emplazamiento</th>
                <th>Reparto de la inversión</th>
                <th className="lsi-num">Inversión</th>
                <th className="lsi-num">Ventas</th>
                <th className="lsi-num">Pedidos</th>
                <th className="lsi-num">ACoS</th>
                <th className="lsi-num">Clics</th>
              </tr>
            </thead>
            <tbody>
              {u.filas.map((f) => {
                const parte = gastoU > 0 ? f.gasto / gastoU : 0
                return (
                  <tr key={f.clave}>
                    <td className="lsi-fuerte">{f.nombre}</td>
                    <td>
                      <div className="lsi-reparto">
                        <div className="lsi-embudo-barra">
                          <div style={{ width: `${Math.max(2, parte * 100)}%` }} />
                        </div>
                        <span>{porcentaje(parte, 0)}</span>
                      </div>
                    </td>
                    <td className="lsi-num">{euros(f.gasto)}</td>
                    <td className="lsi-num lsi-fuerte">{euros(f.ventas)}</td>
                    <td className="lsi-num">{entero(f.pedidos)}</td>
                    <td className="lsi-num">{fAcos(acosDe(f.gasto, f.ventas))}</td>
                    <td className="lsi-num">{entero(f.clics)}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
          <p className="lsi-pie">{capital(periodoEnTexto(u.desde, u.hasta))}: Amazon da el emplazamiento en informes de 14 días y este es el último que cae en el periodo. Solo campañas de productos patrocinados.</p>
        </Seccion>
      )}

      {nums.busquedas && (
        <Seccion key="pub-busquedas" n={nums.busquedas} kicker="Búsquedas" titulo="Lo que se busca antes de comprar por anuncio" entradilla={`${periodoB ?? 'Los últimos 30 días'}, según el último informe de búsquedas de Amazon Ads.`}>
          <table className="lsi-tabla lsi-tabla-corta">
            <thead>
              <tr>
                <th />
                <th className="lsi-num">Búsquedas</th>
                <th className="lsi-num">Inversión</th>
                <th className="lsi-num">Ventas</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td className="lsi-fuerte">Con venta</td>
                <td className="lsi-num">{entero(P.busquedasConVenta)}</td>
                <td className="lsi-num">{euros(conVentaGasto)}</td>
                <td className="lsi-num lsi-fuerte">{euros(P.ventasBusquedas ?? null)}</td>
              </tr>
              <tr>
                <td className="lsi-fuerte">Con clics y sin venta</td>
                <td className="lsi-num">{entero(P.busquedasSinVenta)}</td>
                <td className="lsi-num">{euros(P.gastoSinVenta)}</td>
                <td className="lsi-num lsi-gris">—</td>
              </tr>
              <tr>
                <td className="lsi-fuerte">Total</td>
                <td className="lsi-num lsi-fuerte">{entero(P.busquedasConVenta + P.busquedasSinVenta)}</td>
                <td className="lsi-num lsi-fuerte">{euros(P.gastoBusquedas)}</td>
                <td className="lsi-num lsi-fuerte">{euros(P.ventasBusquedas ?? null)}</td>
              </tr>
            </tbody>
          </table>
          {topVenden.length > 0 && (
            <>
              <h3 className="lsi-h2">Las búsquedas que más venden con anuncio</h3>
              <table className="lsi-tabla">
                <thead>
                  <tr>
                    <th>Búsqueda</th>
                    <th className="lsi-num">Inversión</th>
                    <th className="lsi-num">Ventas</th>
                    <th className="lsi-num">Ped.</th>
                    <th className="lsi-num">ACoS</th>
                  </tr>
                </thead>
                <tbody>
                  {topVenden.map((x) => (
                    <tr key={x.termino}>
                      <td>
                        <div className="lsi-fuerte">{busqueda(x.termino)}</div>
                        {esAsin(x.termino) && <div className="lsi-prod-sub">{x.termino.toUpperCase()}</div>}
                      </td>
                      <td className="lsi-num">{euros(x.gasto, 2)}</td>
                      <td className="lsi-num lsi-fuerte">{euros(x.ventas, 2)}</td>
                      <td className="lsi-num">{entero(x.pedidos)}</td>
                      <td className="lsi-num">{fAcos(acosDe(x.gasto, x.ventas))}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </>
          )}
          {mensual && P.sinVenta.length > 0 && (
            <>
              <h3 className="lsi-h2">Las que más han gastado sin vender</h3>
              <table className="lsi-tabla lsi-tabla-corta">
                <thead>
                  <tr>
                    <th>Búsqueda</th>
                    <th className="lsi-num">Inversión</th>
                    <th className="lsi-num">Clics</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {P.sinVenta.slice(0, 7).map((x) => (
                    <tr key={x.termino}>
                      <td>
                        <div className="lsi-fuerte">{busqueda(x.termino)}</div>
                        {esAsin(x.termino) && <div className="lsi-prod-sub">{x.termino.toUpperCase()}</div>}
                      </td>
                      <td className="lsi-num">{euros(x.gasto, 2)}</td>
                      <td className="lsi-num">{entero(x.clics)}</td>
                      <td>{x.excluida && <span className="lsi-etq lsi-etq-gana">Excluida</span>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {P.sinVenta.slice(0, 7).some((x) => x.excluida) && <p className="lsi-pie">Las marcadas ya las hemos excluido: desde ese día dejan de gastar.</p>}
            </>
          )}
          {mensual && (P.porClase?.length ?? 0) >= 2 && (
            <>
              <h3 className="lsi-h2">Genéricas, de marca o en fichas de producto</h3>
              <table className="lsi-tabla">
                <thead>
                  <tr>
                    <th>Tipo de búsqueda</th>
                    <th className="lsi-num">Búsquedas</th>
                    <th className="lsi-num">Inversión</th>
                    <th className="lsi-num">Ventas</th>
                    <th className="lsi-num">Pedidos</th>
                    <th className="lsi-num">ACoS</th>
                  </tr>
                </thead>
                <tbody>
                  {P.porClase!.map((x) => (
                    <tr key={x.clase}>
                      <td>
                        <div className="lsi-fuerte">{CLASE_BUSQUEDA[x.clase][0]}</div>
                        <div className="lsi-prod-sub">{CLASE_BUSQUEDA[x.clase][1]}</div>
                      </td>
                      <td className="lsi-num">{entero(x.busquedas)}</td>
                      <td className="lsi-num">{euros(x.gasto)}</td>
                      <td className="lsi-num lsi-fuerte">{euros(x.ventas)}</td>
                      <td className="lsi-num">{entero(x.pedidos)}</td>
                      <td className="lsi-num">{fAcos(acosDe(x.gasto, x.ventas))}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </>
          )}
        </Seccion>
      )}
    </>
  )
}

type ElementoKpi = { id: string; el: ReactNode } | null

/**
 * `alVerAcciones`: abre la pestaña «Acciones de marketing desglosadas» (InformeConPestanas, el editor). Sin él no sale el botón que lleva a ella.
 * `excelHref`: el Excel de las acciones, para el enlace del pie cuando no hay pestaña.
 */
export function InformeClienteDoc({ d, excelHref, alVerAcciones }: { d: InformeCliente; excelHref?: string | null; alVerAcciones?: () => void }) {
  const a = d.negocio.actual
  const b = d.negocio.anterior
  const pa = d.publicidad.actual
  const pb = d.publicidad.anterior
  // Lo pone el servidor al abrir el informe (no es una cifra congelada): ver lib/informes-cliente/servidor.ts, conLogo
  const logoCliente = (d as InformeCliente & { logoCliente?: string | null }).logoCliente ?? null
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
  const organica = ventaSinAnuncio(a.ventas, pa.ventas, a.ventasPublicidad)
  const organicaAntes = ventaSinAnuncio(b.ventas, pb.ventas, b.ventasPublicidad)
  let n = 0
  const sig = () => String(++n).padStart(2, '0')

  /* ---------- las cifras de la primera página, según el enfoque y el informe ---------- */
  const K: Record<string, ElementoKpi> = {
    ventas: { id: 'ventas', el: <Kpi hero etiqueta="Ventas totales" valor={euros(a.ventas)} nota={<Delta actual={a.ventas} anterior={b.ventas} etiqueta={etiquetaAnterior} formato={(x) => euros(x)} alternativa={d.lectura.destacadoMes ? capital(d.lectura.destacadoMes.replace(/^el /, '')) : null} />} /> },
    unidades: { id: 'unidades', el: <Kpi etiqueta="Unidades" valor={entero(a.unidades)} nota={<Delta actual={a.unidades} anterior={b.unidades} etiqueta={etiquetaAnterior} formato={entero} />} /> },
    estrella: estrella ? { id: 'estrella', el: <Kpi etiqueta="Producto estrella" valor={euros(estrella.ventas)} nota={<span className="lsi-delta">{corto(estrella.nombre, 38)}</span>} /> } : null,
    // Beneficio, margen y ROI solo cuando suman (lo que resta no se destaca: se omite, nunca se maquilla la cifra)
    beneficio: a.beneficio != null && a.beneficio > 0 ? { id: 'beneficio', el: <Kpi etiqueta="Beneficio neto" valor={euros(a.beneficio)} nota={<Delta actual={a.beneficio} anterior={b.beneficio ?? null} etiqueta={etiquetaAnterior} formato={(x) => euros(x)} />} /> } : null,
    margen: a.margen != null && a.margen > 0 ? { id: 'margen', el: <Kpi etiqueta="Margen" valor={porcentaje(a.margen)} nota={<Delta actual={a.margen} anterior={b.margen ?? null} etiqueta={etiquetaAnterior} formato={(x) => porcentaje(x)} />} /> } : null,
    roi: a.roi != null && a.roi > 0 ? { id: 'roi', el: <Kpi etiqueta="Retorno sobre el coste (ROI)" valor={porcentaje(a.roi, 0)} nota={<Delta actual={a.roi} anterior={b.roi ?? null} etiqueta={etiquetaAnterior} formato={(x) => porcentaje(x, 0)} />} /> } : null,
    organica: organica != null ? { id: 'organica', el: <Kpi etiqueta="Venta sin anuncio" valor={porcentaje(organica, 0)} nota={<Delta actual={organica} anterior={organicaAntes} etiqueta={etiquetaAnterior} formato={(x) => porcentaje(x, 0)} />} /> } : null,
    buybox: motor && bb?.pct != null && bb.pct >= 0.5 ? { id: 'buybox', el: <Kpi etiqueta="Buy Box ahora" valor={porcentaje(bb.pct, 0)} nota={<span className="lsi-delta">{`${entero(bb.nuestras)} de ${entero(bb.ofertas)} ofertas`}</span>} /> } : null,
    precios: bb && bb.cambiosPrecio > 0 ? { id: 'precios', el: <Kpi etiqueta="Precios ajustados" valor={entero(bb.cambiosPrecio)} nota={<span className="lsi-delta">{`${entero(bb.subidas)} subidas · ${entero(bb.bajadas)} bajadas`}</span>} /> } : null,
    pedidos: { id: 'pedidos', el: <Kpi etiqueta="Pedidos" valor={entero(a.pedidos)} nota={<Delta actual={a.pedidos} anterior={b.pedidos} etiqueta={etiquetaAnterior} formato={entero} />} /> },
    // El ticket medio, solo si no baja (Solter, noviembre 2026: «octubre: 73,15 €» al lado de 32,63 € abre una pregunta que no suma)
    ticket: a.ticketMedio != null && (b.ticketMedio == null || a.ticketMedio >= b.ticketMedio * 0.95) ? { id: 'ticket', el: <Kpi etiqueta="Ticket medio" valor={euros(a.ticketMedio, 2)} nota={<Delta actual={a.ticketMedio} anterior={b.ticketMedio} etiqueta={etiquetaAnterior} formato={(x) => euros(x, 2)} />} /> } : null,
    // Las devoluciones, solo si son pocas y bajan (una tasa alta, aunque baje, abre preguntas)
    devueltas: a.tasaDevolucion != null && a.tasaDevolucion <= 0.08 && (b.tasaDevolucion == null || a.tasaDevolucion <= b.tasaDevolucion) ? { id: 'devueltas', el: <Kpi etiqueta="Unidades devueltas" valor={porcentaje(a.tasaDevolucion)} nota={<Delta actual={a.tasaDevolucion} anterior={b.tasaDevolucion} etiqueta={etiquetaAnterior} formato={(x) => porcentaje(x)} menorEsMejor />} /> } : null,
    conAnuncio: pa.ventas > 0 ? { id: 'conAnuncio', el: <Kpi etiqueta="Vendido con anuncio" valor={euros(pa.ventas)} nota={<Delta actual={pa.ventas} anterior={pb.ventas} etiqueta={etiquetaAnterior} formato={(x) => euros(x)} />} /> } : null,
  }
  const PRINCIPALES: Record<Enfoque, Record<'corto' | 'largo', string[]>> = {
    marca_propia: { corto: ['ventas', 'unidades', 'organica', 'estrella'], largo: ['ventas', 'unidades', 'beneficio', 'organica', 'margen', 'conAnuncio', 'estrella', 'pedidos'] },
    reventa: { corto: ['ventas', 'unidades', 'buybox', 'precios'], largo: ['ventas', 'unidades', 'beneficio', 'margen', 'buybox', 'precios', 'roi', 'pedidos'] },
    mixto: { corto: ['ventas', 'unidades', 'buybox', 'organica'], largo: ['ventas', 'unidades', 'beneficio', 'margen', 'buybox', 'organica', 'estrella', 'conAnuncio'] },
  }
  // Sin cifras «por cada 100 €» (11 dic 2026, Raúl: «quita eso de 100 €»)
  const RELLENO = ['pedidos', 'ticket', 'conAnuncio', 'organica', 'devueltas', 'estrella']
  const objetivo = semanal ? 4 : 8
  const kpis: Array<{ id: string; el: ReactNode }> = []
  for (const id of [...PRINCIPALES[enfoque][semanal ? 'corto' : 'largo'], ...RELLENO]) {
    const k = K[id]
    if (k && !kpis.some((x) => x.id === id) && kpis.length < objetivo) kpis.push(k)
  }

  /* ---------- la cabecera negra: cuatro cifras ---------- */
  // Los envíos a Amazon y el montaje de campañas nuevas se enseñan en su tarjeta, pero no cuentan como optimizaciones (10 dic 2026)
  const nOptimizaciones = d.trabajo.hecho.filter((h) => h.clave !== 'envios' && h.clave !== 'montaje').reduce((t, h) => t + h.cantidad, 0)
  const montaje = d.trabajo.hecho.find((h) => h.clave === 'montaje' && h.cantidad > 0) ?? null
  // Las fichas trabajadas: productos distintos (no envíos a Amazon de la misma ficha)
  const nFichas = d.seo?.productos ?? new Set(d.trabajo.fichas.map((f) => f.asin)).size
  const verSeo = ve('seo') && Boolean(d.seo && (d.seo.fichas.length || d.seo.medidas.length))
  // Cuatro cifras que suman: lo que sale a cero o va mal no entra (ShoesF salía con «0 ajustes y optimizaciones» y un 37 % de Buy Box que no es nuestra)
  const cabecera = (
    [
      [euros(a.ventas), 'vendido'],
      [entero(a.unidades), 'unidades'],
      enfoque !== 'marca_propia' && motor && bb?.pct != null && bb.pct >= 0.5 ? [porcentaje(bb.pct, 0), 'con la Buy Box'] : null,
      enfoque !== 'reventa' && a.publicidad > 0 ? [euros(a.publicidad), 'en publicidad'] : null,
      nOptimizaciones > 0 ? [entero(nOptimizaciones), enfoque === 'reventa' ? 'ajustes y optimizaciones' : 'optimizaciones'] : null,
      montaje ? [entero(montaje.cantidad), montaje.cantidad === 1 ? 'campaña nueva' : 'campañas nuevas'] : null,
      nFichas > 0 ? [entero(nFichas), nFichas === 1 ? 'ficha trabajada' : 'fichas trabajadas'] : null,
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
        <Seccion key="serie" n={sig()} kicker="Los últimos 12 meses" titulo="Cómo viene la cuenta mes a mes" entradilla={publicidadVisible(d.negocio.serie) ? 'Ventas totales de cada mes; la marca oscura de dentro es lo invertido en publicidad ese mes.' : 'Ventas totales de cada mes.'}>
          <SerieMeses serie={d.negocio.serie} mesActual={d.hasta.slice(0, 7)} />
          <div className="lsi-junto">
            <h3 className="lsi-h2">Día a día</h3>
            <Diario diario={d.negocio.diario} />
          </div>
        </Seccion>
      ) : null,

    productos: () => {
      if (!vendidos.length) return null
      const dos = enfoque === 'mixto' && propias.length > 0 && reventas.length > 0
      const lista = enfoque === 'reventa' ? reventas.length ? reventas : vendidos : propias.length ? propias : vendidos
      const pieProductos = (
        <p className="lsi-pie">
          {enfoque !== 'marca_propia' && conCostes && vendidos.some((p) => p.margenUnidad != null && p.margenUnidad > 0)
            ? `«Margen / ud.»: lo que deja cada unidad tras el coste del producto, las tarifas de Amazon${conPublicidad ? ', la publicidad' : ''} y el IVA.`
            : ''}
        </p>
      )
      const top = lista[0]
      // Solo los que compran en sus búsquedas: una fila con 0 compras y «0,0 %» de conversión no suma. Ni los que convierten por debajo del mercado
      // («0,6 %» junto a «▲ 7,1× la media» se lee como un suspenso: Solter, noviembre 2026)
      const conTrafico = (dos ? propias : lista)
        .filter((p) => {
          const t = p.busquedas
          if (!t || !(t.clics > 0) || !(t.compras > 0)) return false
          const mercado = t.clicsMercado > 0 ? t.comprasMercado / t.clicsMercado : null
          return mercado == null || t.compras / t.clics >= mercado
        })
        .slice(0, mensual ? 8 : 5)
      return (
        <Seccion
          key="productos"
          n={sig()}
          kicker="Producto a producto"
          titulo={semanal ? 'Lo que más ha vendido' : `Las ${Math.min(topN, vendidos.length)} referencias que más venden`}
          salto={mensual}
          junto={
            <>
              {!semanal && top && enfoque !== 'reventa' && <Estrella p={top} total={a.ventas} etiquetaAnterior={etiquetaAnterior} />}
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
          {!semanal && conTrafico.length > 0 && (
            <div className="lsi-junto">
              <h3 className="lsi-h2">Tráfico y conversión en las búsquedas</h3>
              <p className="lsi-pie">
                Lo que cada producto se lleva en las búsquedas de Amazon donde aparece{d.mercado ? ` (${periodoEnTexto(d.mercado.periodo.split('|')[0], d.mercado.periodo.split('|')[1])})` : ''}: cuántas veces se enseña, cuántos clics recibe y cuántos acaban en compra.
              </p>
              <table className="lsi-tabla lsi-tabla-entera">
                <thead>
                  <tr>
                    <th>Producto</th>
                    <th className="lsi-num">Se enseña</th>
                    <th className="lsi-num">Clics</th>
                    <th className="lsi-num">Compras</th>
                    <th className="lsi-num" title="De cada 100 clics en sus búsquedas, cuántos acaban en compra">Conversión</th>
                  </tr>
                </thead>
                <tbody>
                  {conTrafico.map((p) => {
                    const t = p.busquedas!
                    const conv = t.clics > 0 ? t.compras / t.clics : null
                    const convMercado = t.clicsMercado > 0 ? t.comprasMercado / t.clicsMercado : null
                    return (
                      <tr key={`${p.mercado}${p.asin}`}>
                        <td>
                          <div className="lsi-fuerte">{corto(p.nombre, 60)}</div>
                          <div className="lsi-prod-sub">{p.mercado}</div>
                        </td>
                        <td className="lsi-num">{entero(t.impresiones)}</td>
                        <td className="lsi-num">{entero(t.clics)}</td>
                        <td className="lsi-num lsi-fuerte">{entero(t.compras)}</td>
                        <td className="lsi-num">
                          {conv != null ? porcentaje(conv) : '—'}
                          {conv != null && convMercado != null && convMercado > 0 && conv > convMercado * 1.1 ? (
                            <div className="lsi-prod-sub lsi-naranja">▲ {(conv / convMercado).toFixed(1).replace('.', ',')}× la media del mercado</div>
                          ) : null}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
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
      const partesTitulo = [
        nOptimizaciones ? `${entero(nOptimizaciones)} ${enfoque === 'reventa' ? 'ajustes y optimizaciones' : 'optimizaciones'}` : null,
        montaje ? `${entero(montaje.cantidad)} ${montaje.cantidad === 1 ? 'campaña nueva' : 'campañas nuevas'}` : null,
        nFichas ? `${entero(nFichas)} ${nFichas === 1 ? 'ficha actualizada' : 'fichas actualizadas'}` : null,
      ].filter((x): x is string => Boolean(x))
      const tituloT = nOptimizaciones || montaje ? capital(partesTitulo.length > 1 ? `${partesTitulo.slice(0, -1).join(', ')} y ${partesTitulo[partesTitulo.length - 1]}` : partesTitulo[0]) : tituloDelTrabajo(hecho, tareas.length)
      // Una tarjeta por producto (no por envío a Amazon de la ficha), con su nombre aunque el registro solo traiga el ASIN
      const nombreSeo = new Map((d.seo?.fichas ?? []).map((f) => [f.asin, f.producto]))
      const fichasUnicas = [...new Map(fichas.map((f) => [f.asin, { ...f, producto: nombreSeo.get(f.asin) ?? f.producto }])).values()]
      const bloqueTareas =
        tareas.length > 0 ? (
          <div className="lsi-trabajo-item lsi-tareas">
            <div className="lsi-trabajo-cab">
              <span className="lsi-trabajo-n">{entero(tareas.length)}</span>
              <div>
                <div className="lsi-trabajo-titulo">{tareas.length === 1 ? 'Tarea del equipo' : 'Tareas del equipo'}</div>
                <div className="lsi-trabajo-porque">Lo que nuestro equipo ha completado en la cuenta en el periodo.</div>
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
                ? 'Analizamos la cuenta todos los días con nuestro sistema de optimización y nuestro equipo. Este es el trabajo del periodo, agrupado, con el motivo y, cuando ya se puede medir, su resultado en euros.'
                : 'Lo que hemos hecho en la cuenta en el periodo, con el motivo de cada cosa.'
          }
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
                    <span className="lsi-trabajo-n">{fichasUnicas.length || resultadosFichas.length}</span>
                    <div>
                      <div className="lsi-trabajo-titulo">{fichasUnicas.length ? (fichasUnicas.length === 1 ? 'Ficha actualizada' : 'Fichas actualizadas') : 'Fichas trabajadas: cómo van'}</div>
                      <div className="lsi-trabajo-porque">
                        Textos trabajados para aparecer en las búsquedas que compran cada producto.{verSeo ? ' Qué se ha cambiado en cada una y por qué, en «Fichas trabajadas».' : ''}
                      </div>
                    </div>
                  </div>
                  {fichasUnicas.length > 0 && (
                    <div className="lsi-trabajo-ej">
                      {fichasUnicas.slice(0, 6).map((f, i) => (
                        <span key={i}>{verSeo ? corto(f.producto.replace(/ · [^·]+$/, ''), 46) : `${corto(f.producto, 50)}: ${f.campos.join(', ')}`}</span>
                      ))}
                      {fichasUnicas.length > 6 && <span className="lsi-gris">y {fichasUnicas.length - 6} más</span>}
                    </div>
                  )}
                  {!verSeo &&
                    [...fichas.filter((f) => f.resultado).map((f) => ({ producto: f.producto, texto: f.resultado as string })), ...resultadosFichas].slice(0, 4).map((r, i) => (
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

    seo: () => {
      const x = d.seo
      if (!x || (!x.fichas.length && !x.medidas.length)) return null
      const detalladas = x.fichas.slice(0, mensual ? 8 : 5)
      const resto = x.fichas.slice(detalladas.length)
      return (
        <Seccion
          key="seo"
          n={sig()}
          kicker="SEO de las fichas"
          titulo={x.fichas.length ? `${entero(x.productos)} ${x.productos === 1 ? 'ficha trabajada' : 'fichas trabajadas'} para salir en más búsquedas` : 'Las fichas trabajadas, a las tres semanas'}
          entradilla="Cada ficha se reescribe con los datos de búsqueda de Amazon: qué busca la gente, qué compra y qué palabras le faltaban al producto. Esto es lo que se ha cambiado en cada una y por qué; cuando ya han pasado tres semanas, también cómo ha ido."
        >
          <div className="lsi-seo-lista">
            {detalladas.map((f) => (
              <FichaSeo key={`${f.mercado}${f.asin}`} f={f} />
            ))}
          </div>
          {resto.length > 0 && (
            <div className="lsi-junto">
              <h3 className="lsi-h2">Otras fichas actualizadas</h3>
              <table className="lsi-tabla">
                <thead>
                  <tr>
                    <th>Producto</th>
                    <th>Qué se ha cambiado</th>
                    <th className="lsi-num">Fecha</th>
                  </tr>
                </thead>
                <tbody>
                  {resto.map((f) => (
                    <tr key={`${f.mercado}${f.asin}`}>
                      <td>
                        <div className="lsi-fuerte">{corto(f.producto, 60)}</div>
                        <div className="lsi-prod-sub">{f.porque ? corto(f.porque, 140) : f.mercado}</div>
                      </td>
                      <td className="lsi-prod-sub">{capital(f.campos.join(', '))}</td>
                      <td className="lsi-num">{`${Number(f.fecha.slice(8, 10))}/${Number(f.fecha.slice(5, 7))}`}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {x.medidas.length > 0 && (
            <div className="lsi-junto">
              <h3 className="lsi-h2">Fichas de las semanas anteriores que ya dan resultado</h3>
              <ul className="lsi-lista">
                {x.medidas.map((m, i) => (
                  <li key={i}>
                    <b>{corto(m.producto, 60)}</b> (actualizada el {fecha(m.fecha)}): {m.texto}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </Seccion>
      )
    },

    acciones: () => {
      const ac = d.acciones
      if (!ac || !ac.total) return null
      const mt = ac.montaje
      const nOptim = mt ? ac.total - mt.total : ac.total
      const tablaTipos = (filas: typeof ac.porTipo) => (
        <table className="lsi-tabla">
          <thead>
            <tr>
              <th>Acción</th>
              <th className="lsi-num">Cantidad</th>
              <th>Por ejemplo</th>
            </tr>
          </thead>
          <tbody>
            {filas.slice(0, 12).map((t) => (
              <tr key={t.tipo}>
                <td className="lsi-fuerte">{capital(NOMBRE_ACCION[t.tipo][t.cantidad === 1 ? 0 : 1])}</td>
                <td className="lsi-num lsi-fuerte">{entero(t.cantidad)}</td>
                <td className="lsi-prod-sub lsi-ejemplos">{t.ejemplos.slice(0, 2).join(' · ')}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )
      // Con el montaje aparte, el título cuadra con la portada («27 optimizaciones y 56 campañas nuevas»), no «Las 260 acciones»
      const campanasTxt = mt && mt.campanas > 0 ? `${entero(mt.campanas)} ${mt.campanas === 1 ? 'campaña nueva' : 'campañas nuevas'}` : 'las campañas nuevas'
      return (
        <Seccion
          key="acciones"
          n={sig()}
          kicker="Desglose de acciones"
          titulo={mt ? 'Cada acción en la publicidad, una a una' : `Las ${entero(ac.total)} acciones en la publicidad, una a una`}
          entradilla={
            mt
              ? `${nOptim > 0 ? `Las ${entero(nOptim)} ${nOptim === 1 ? 'optimización' : 'optimizaciones'} del periodo y las` : 'Las'} ${entero(mt.total)} acciones que ha llevado poner en marcha ${mt.campanas > 0 ? `las ${campanasTxt}` : campanasTxt}, agrupadas por tipo. Todas, una a una (fecha, producto, búsqueda, cómo estaba, cómo queda y por qué), en la pestaña «Acciones de marketing desglosadas».`
              : 'Cada cambio aplicado en las campañas durante el periodo, agrupado por tipo. Todos, uno a uno (fecha, producto, búsqueda, cómo estaba, cómo queda y por qué), en la pestaña «Acciones de marketing desglosadas».'
          }
          salto={mensual}
        >
          {alVerAcciones && (
            <button type="button" className="lsi-boton no-imprimir" onClick={alVerAcciones}>
              Ver las {entero(ac.total)} acciones, una a una →
            </button>
          )}
          {mt ? (
            <>
              {ac.porTipo.length > 0 && (
                <>
                  <h3 className="lsi-h2">{`${entero(nOptim)} ${nOptim === 1 ? 'optimización' : 'optimizaciones'}`}</h3>
                  {tablaTipos(ac.porTipo)}
                </>
              )}
              <h3 className="lsi-h2">{mt.campanas > 0 ? `La puesta en marcha de las ${campanasTxt}` : 'La puesta en marcha de las campañas nuevas'}</h3>
              {tablaTipos(mt.porTipo)}
            </>
          ) : (
            tablaTipos(ac.porTipo)
          )}
          {/* Todas, una a una, en su pestaña (AccionesUnaAUna, Raúl 11 dic 2026); aquí, una muestra de las últimas */}
          {!semanal && ac.muestra.length > 0 && (
            <div>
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
                      <td className="lsi-prod-sub">{motivoSinGestor(x.motivo)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <p className="lsi-pie">
            {`Las ${entero(ac.total)} acciones, una a una y con su motivo, están en la pestaña «Acciones de marketing desglosadas» del informe en la web`}
            {excelHref && !alVerAcciones ? (
              <>
                {' y en '}
                <a href={excelHref} className="lsi-una-excel">
                  Excel
                </a>
              </>
            ) : (
              ', y también en Excel'
            )}
            .
          </p>
        </Seccion>
      )
    },

    buybox: () => {
      if (!bb || !motor) return null
      const conPrecio = (reventas.length ? reventas : vendidos).filter((p) => p.precioNuestro != null || p.buybox != null).slice(0, topN)
      return (
        <Seccion key="buybox" n={sig()} kicker="Buy Box y precios" titulo="La Buy Box y los precios" entradilla="En los productos que se revenden, lo que decide la venta es tener la Buy Box. El motor de precios la vigila y ajusta el precio de cada oferta, sin bajar nunca del mínimo rentable.">
          <div className="lsi-kpis">
            {/* El porcentaje de Buy Box solo si pasa de la mitad: un «26 %» grande se lee como un problema (Shoplamp, diciembre; 30 dic 2026) */}
            {bb.pct != null && bb.pct >= 0.5 ? (
              <>
                <Kpi hero etiqueta="Buy Box ahora" valor={porcentaje(bb.pct, 0)} nota={`${entero(bb.nuestras)} de ${entero(bb.ofertas)} ofertas`} />
                <Kpi etiqueta="Veces recuperada" valor={entero(bb.ganadas)} nota="en el periodo" />
              </>
            ) : (
              <Kpi hero etiqueta="Veces recuperada" valor={entero(bb.ganadas)} nota="la Buy Box, en el periodo" />
            )}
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
      // Ni las de muy poco stock: «1 unidad en Amazon» se lee como que falta (Solter, noviembre 2026)
      const conStock = (enfoque === 'mixto' && reventas.length ? reventas : vendidos)
        .filter((p) => p.stock != null && p.stock >= 5 && (p.diasStock == null || p.diasStock >= 14))
        .sort((x, y) => (y.stock ?? 0) - (x.stock ?? 0) || y.ventas - x.ventas)
        .slice(0, topN)
      if (!(st.vendibles > 0)) return null
      return (
        <Seccion key="stock" n={sig()} kicker="Stock en Amazon" titulo="El stock en los almacenes de Amazon" entradilla={`Lo que hay en los almacenes de Amazon listo para vender${st.deCamino > 0 ? ' y lo que va de camino' : ''}, según el plan de reposición de la cuenta.`}>
          <div className="lsi-kpis">
            <Kpi hero etiqueta="Unidades en Amazon" valor={entero(st.vendibles)} nota="listas para vender" />
            {st.deCamino > 0 && <Kpi etiqueta="De camino" valor={entero(st.deCamino)} nota="unidades hacia Amazon" />}
          </div>
          {/* Sin «Referencias vigiladas»: contaba también las de poco stock que la tabla no enseña (4 arriba y 2 filas debajo, Solter noviembre) */}
          {!semanal && conStock.length > 0 && (
            <>
            <h3 className="lsi-h2">Las referencias con más stock</h3>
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
            </>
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

    publicidad: () => {
      // La tercera cifra (antes el coste por cada 100 € vendidos, fuera el 11 dic 2026): los clics o, si bajan, las veces que se ha visto el anuncio; si bajan las dos, tres tarjetas
      const alcance = [
        { etiqueta: 'Clics en los anuncios', a: pa.clics, b: pb.clics },
        { etiqueta: 'Veces que se ha visto el anuncio', a: pa.impresiones, b: pb.impresiones },
      ].find((x) => x.a > 0 && (!(x.b > 0) || x.a >= x.b * 0.95))
      // Desde el 11 dic 2026, con el desglose de campañas: cuatro secciones con su número (PublicidadDesglose). Los informes de antes, como estaban
      if (pa.gasto > 0 && !semanal && d.publicidad.campanas) {
        const nums = Object.fromEntries(partesDePublicidad(d).map((p) => [p, sig()])) as Partial<Record<PartePublicidad, string>>
        return <PublicidadDesglose key="publicidad" d={d} nums={nums} ant={etiquetaAnterior} />
      }
      return pa.gasto > 0 && !semanal ? (
        <Seccion
          key="publicidad"
          n={sig()}
          kicker="Publicidad"
          titulo="Lo invertido y lo que ha traído"
          entradilla={
            // Contexto de las campañas que acaban de arrancar (Solter, noviembre 2026: casi toda la inversión era de campañas montadas ese mes)
            (d.publicidad.gastoCampanasNuevas ?? 0) >= pa.gasto * 0.4
              ? `El ${porcentaje(Math.min(1, (d.publicidad.gastoCampanasNuevas ?? 0) / pa.gasto), 0)} de la inversión del periodo ha ido a campañas puestas en marcha en el propio periodo: en sus primeras semanas, una campaña está descubriendo qué búsquedas venden.`
              : undefined
          }
        >
          <div className={alcance ? 'lsi-kpis' : 'lsi-kpis lsi-kpis-3'}>
            <Kpi hero etiqueta="Ventas por anuncio" valor={euros(pa.ventas)} nota={<Delta actual={pa.ventas} anterior={pb.ventas} etiqueta={etiquetaAnterior} formato={(x) => euros(x)} />} />
            <Kpi etiqueta="Inversión" valor={euros(pa.gasto)} nota={<Delta actual={pa.gasto} anterior={pb.gasto} etiqueta={etiquetaAnterior} formato={(x) => euros(x)} menorEsMejor />} />
            {alcance && <Kpi etiqueta={alcance.etiqueta} valor={entero(alcance.a)} nota={<Delta actual={alcance.a} anterior={alcance.b} etiqueta={etiquetaAnterior} formato={entero} />} />}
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
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {d.publicidad.queVenden.length > 0 && (
            <>
              <h3 className="lsi-h2">Las búsquedas que más venden con anuncio</h3>
              <p className="lsi-pie">
                {d.publicidad.busquedasPeriodo ? `${capital(periodoEnTexto(d.publicidad.busquedasPeriodo.split('|')[0], d.publicidad.busquedasPeriodo.split('|')[1]))}, según el último informe de búsquedas de Amazon Ads` : 'Según el último informe de búsquedas de Amazon Ads'}: {d.publicidad.busquedasConVenta} {d.publicidad.busquedasConVenta === 1 ? 'búsqueda ha traído' : 'búsquedas distintas han traído'} ventas.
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
      ) : null
    },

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
                  {/* El nuestro, solo si no es más caro: una fila que nos deja caros no suma */}
                  {x.precioNuestro != null && (x.precioSector == null || x.precioNuestro <= x.precioSector * 1.03) && <div className="lsi-prod-sub">nuestro {euros(x.precioNuestro, 2)}</div>}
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
        >
          <Embudo e={m.embudo} />
          {m.precio && (m.precio.ventaja ?? (m.precio.mercado > 0 ? 1 - m.precio.nuestro / m.precio.mercado : 0)) >= 0.03 && (
            <div className="lsi-precio">
              <div className="lsi-precio-cifra">
                <b>−{porcentaje(m.precio.ventaja ?? 1 - m.precio.nuestro / m.precio.mercado, 0)}</b>
                <span>frente al mercado</span>
              </div>
              <div>
                <div className="lsi-caja-titulo">El precio, a favor</div>
                <p>
                  {m.precio.busquedas === 1
                    ? 'En la búsqueda donde mejor vende, su precio está por debajo de la mediana del mercado.'
                    : `En las ${m.precio.busquedas} búsquedas donde mejor vende, su precio está de media por debajo de la mediana del mercado${m.precio.masBaratas ? `, y es más barato en ${m.precio.masBaratas} de ellas` : ''}.`}{' '}
                  Cada búsqueda se compara con el precio mediano de lo que se compra en ella.
                </p>
              </div>
            </div>
          )}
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
      // Sin filas vacías (los informes de antes las traían) ni «0 reseñas nuevas»
      const filasR = r ? r.productos.filter((p) => p.nota != null || (p.resenas ?? 0) > 0) : []
      if (!r || !filasR.length) return null
      const conNuevas = filasR.some((p) => (p.nuevas ?? 0) > 0)
      return (
        <Seccion key="resenas" n={sig()} kicker="Reseñas" titulo={r.nota != null ? `Una nota media de ${r.nota.toFixed(1).replace('.', ',')} sobre 5` : 'Las reseñas de los productos'} entradilla="La nota y el número de reseñas de cada producto en Amazon, leídos a diario.">
          <div className="lsi-kpis">
            <Kpi hero etiqueta="Nota media" valor={r.nota != null ? `${r.nota.toFixed(1).replace('.', ',')} ★` : '—'} nota="ponderada por reseñas" />
            <Kpi etiqueta="Reseñas en total" valor={entero(r.resenas)} nota="en los productos de la tabla" />
            {r.nuevas > 0 && <Kpi etiqueta="Reseñas nuevas" valor={`+${entero(r.nuevas)}`} nota="en el periodo" />}
            <Kpi etiqueta="Productos" valor={entero(filasR.length)} nota="con su nota vigilada" />
          </div>
          <table className="lsi-tabla">
            <thead>
              <tr>
                <th>Producto</th>
                <th className="lsi-num">Nota</th>
                <th className="lsi-num">Reseñas</th>
                {conNuevas && <th className="lsi-num">Nuevas</th>}
              </tr>
            </thead>
            <tbody>
              {filasR.map((p) => (
                <tr key={`${p.mercado}${p.asin}`}>
                  <td>
                    <div className="lsi-fuerte">{corto(p.nombre, 60)}</div>
                    <div className="lsi-prod-sub">{p.mercado}</div>
                  </td>
                  <td className="lsi-num lsi-fuerte">{p.nota != null ? `${p.nota.toFixed(1).replace('.', ',')} ★` : '—'}</td>
                  <td className="lsi-num">{entero(p.resenas)}</td>
                  {conNuevas && <td className="lsi-num">{p.nuevas != null && p.nuevas > 0 ? `+${entero(p.nuevas)}` : ''}</td>}
                </tr>
              ))}
            </tbody>
          </table>
        </Seccion>
      )
    },

    competencia: () => {
      const c = d.competencia
      const directos = c?.directos ?? []
      if (!c || (!directos.length && !c.rivales.length && !c.movimientos.length)) return null
      return (
        <Seccion
          key="competencia"
          n={sig()}
          kicker="Competencia"
          titulo={directos.length ? 'Frente a sus rivales directos' : 'Cómo están los competidores'}
          entradilla={
            directos.length
              ? `Se siguen ${entero(c.seguidos)} productos de la competencia todos los días: su precio, su puesto y su ficha. Para cada producto que vende, a cuántos de sus rivales directos supera en el ranking de su categoría y en precio.`
              : `Se siguen ${entero(c.seguidos)} productos de la competencia todos los días: su precio, su ficha y sus cambios.`
          }
        >
          {directos.length > 0 ? (
            <div className="lsi-frentes">
              {directos.map((x) => (
                <div key={x.asin} className="lsi-frente">
                  {x.imagen ? <img src={x.imagen} alt="" /> : <span className="lsi-prod-sin" />}
                  <div className="lsi-frente-cuerpo">
                    <div className="lsi-prod-nombre">{corto(x.producto, 80)}</div>
                    <div className="lsi-prod-sub">
                      {[x.ranking ? `n.º ${entero(x.ranking)}${x.categoria ? ` en ${x.categoria}` : ''}` : null, x.precio ? `precio medio ${euros(x.precio, 2)}` : null].filter(Boolean).join(' · ')}
                    </div>
                    <div className="lsi-frente-cifras">
                      {x.porDetras > 0 && (
                        <div>
                          <b>
                            {entero(x.porDetras)} de {entero(x.conRanking)}
                          </b>
                          <span>{x.porDetras === 1 ? 'rival directo va' : 'rivales directos van'} por detrás en el ranking</span>
                        </div>
                      )}
                      {x.masCaros > 0 && (
                        <div>
                          <b>
                            {entero(x.masCaros)} de {entero(x.conPrecio)}
                          </b>
                          <span>{x.masCaros === 1 ? 'rival directo es' : 'rivales directos son'} más {x.masCaros === 1 ? 'caro' : 'caros'}</span>
                        </div>
                      )}
                    </div>
                    {x.supera.length > 0 && (
                      <div className="lsi-trabajo-ej">
                        {x.supera.map((r, i) => (
                          <span key={i}>
                            {r.marca}
                            {r.precio != null ? ` · ${euros(r.precio, 2)}` : ''}
                            {r.ranking != null ? ` · n.º ${entero(r.ranking)}` : ''}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            c.rivales.length > 0 && (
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
            )
          )}
          {c.movimientos.length > 0 && (
            <div className="lsi-junto">
              <h3 className="lsi-h2">{directos.length ? 'Movimientos de sus rivales directos' : 'Movimientos detectados'}</h3>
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
            </div>
          )}
        </Seccion>
      )
    },
  }
  // El 01 se numera antes que el resto; luego se pintan las secciones que tienen algo que contar, en el orden del gestor si lo ha cambiado
  const n01 = sig()
  const bloques = ordenDeSecciones(enfoque, d.orden).filter(ve).flatMap((id) => {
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
    [/^Fichas trabajadas/, pinta.has('seo')],
  ]
  const fuentes = [
    ...d.fuentes
      .filter((f) => FUENTE_DE.find(([re]) => re.test(f.dato))?.[1] ?? true)
      // Sin publicidad en la cuenta, la línea de ventas no la nombra
      .map((f) => (!conPublicidad && /^Ventas, unidades/.test(f.dato) ? { ...f, dato: f.dato.replace(' y publicidad sobre la venta total', '') } : f)),
    ...(tareas.length ? [{ dato: 'Tareas del equipo', fuente: 'Nuestro tablero de tareas de la cuenta' }] : []),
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
                {/* Nuestro logo (el de public/logos, blanco y naranja: va sobre la banda oscura), no el nombre escrito con la letra del informe */}
                <img className="lsi-logo" src="/logos/logo.png" alt="Liberty Seller" width={1024} height={162} />
                {/* El logo del cliente, si se ha subido en «Portal de clientes» (lib/informes-cliente/servidor.ts, conLogo): en blanco, porque cada logo es de un color */}
                {logoCliente && (
                  <div className="lsi-logo-cliente">
                    <img src={logoCliente} alt={d.cliente} />
                  </div>
                )}
                <div className="lsi-cab-kicker">{TITULO[d.tipo]}</div>
                <h1 className="lsi-cab-titulo">
                  {d.cliente}
                  <span>{titulo}</span>
                </h1>
                <div className="lsi-cab-periodo">
                  {/* El periodo solo si el título no lo dice ya (el semanal y el quincenal se titulan con él: salía dos veces seguidas) */}
                  {mesNatural ? `${capital(periodoEnTexto(d.desde, d.hasta))} · ` : ''}
                  {mercadosTxt ? `Amazon ${mercadosTxt}` : 'Amazon'}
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
                      Resume la evolución de la cuenta {periodoEnTexto(d.desde, d.hasta)} y el trabajo que hemos hecho en ella. Todas las cifras salen directamente de Amazon y de nuestro registro de trabajo.
                    </p>
                  </div>
                  {d.fichas && <p className="lsi-pie">Revisamos cada día las {entero(d.fichas.revisadas)} fichas de la cuenta frente a las normas de Amazon.</p>}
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
.lsi-logo{display:block;height:28px;width:auto;max-width:none}.lsi-logo-cliente{position:absolute;top:26px;right:44px;z-index:1;background:#fff;border-radius:12px;padding:10px 14px;display:flex;align-items:center;justify-content:center;height:68px;max-width:200px;box-sizing:border-box}.lsi-logo-cliente img{display:block;max-height:48px;max-width:172px;width:auto;height:auto;object-fit:contain}.lsi-marca{font-family:Sora,Inter,sans-serif;font-weight:700;font-size:19px;letter-spacing:-.01em}.lsi-marca span{color:var(--naranja);font-weight:400}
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
.lsi-kpis{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin:6px 0 4px}.lsi-kpis-3{grid-template-columns:repeat(3,1fr)}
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
.lsi-kpis-segunda{margin-top:10px}.lsi-caja-puntos{margin-top:14px;max-width:760px}.lsi-caja-puntos .lsi-lista{margin-top:8px}.lsi-caja-puntos .lsi-lista li{padding-bottom:5px}
.lsi-tabla-campanas{font-size:12px}.lsi-tabla-campanas th{padding:8px 6px;letter-spacing:.04em}.lsi-tabla-campanas td{padding:7px 6px}
.lsi-camp-nombre{font-weight:600;line-height:1.3;max-width:320px}
.lsi-reparto{display:flex;align-items:center;gap:8px;min-width:130px;font-size:11.5px;color:var(--gris);font-variant-numeric:tabular-nums}.lsi-reparto .lsi-embudo-barra{flex:1;height:8px}
.lsi-tareas{grid-column:1/-1}.lsi-tareas-lista{margin:10px 0 0;padding-left:18px;columns:2;column-gap:28px}.lsi-tareas-lista li{margin:0 0 6px;break-inside:avoid;color:var(--negro);font-size:12.5px;line-height:1.45}.lsi-tareas-lista li::marker{color:var(--naranja)}.lsi-tarea-area{margin-left:6px;font-size:10.5px;color:var(--gris2);white-space:nowrap}
.lsi-num{text-align:right!important;font-variant-numeric:tabular-nums;white-space:nowrap}
.lsi-fuerte{font-weight:600}.lsi-gris{color:var(--gris2)}
.lsi-prod{display:flex;align-items:center;gap:10px}.lsi-prod img,.lsi-prod-sin{width:38px;height:38px;object-fit:contain;border-radius:8px;background:#fff;border:1px solid var(--linea);flex-shrink:0}
.lsi-prod-nombre{font-weight:600;line-height:1.3}.lsi-prod-sub{font-size:11px;color:var(--gris2);line-height:1.35}
.lsi-pie{font-size:11.5px;color:var(--gris);margin:6px 0 0}
.lsi-trabajo{display:grid;grid-template-columns:1fr 1fr;gap:12px}
.lsi-trabajo-item{border:1px solid var(--linea);border-radius:14px;padding:14px 16px;break-inside:avoid}
.lsi-trabajo-cab{display:flex;gap:12px;align-items:flex-start}
.lsi-trabajo-n{font-family:Sora,Inter,sans-serif;font-weight:700;font-size:24px;color:var(--naranja);line-height:1;min-width:34px;flex-shrink:0;white-space:nowrap}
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
.lsi-pagina{width:100%;border-collapse:collapse;border-spacing:0;table-layout:fixed}.lsi-pagina>thead>tr>td,.lsi-pagina>tfoot>tr>td,.lsi-pagina>tbody>tr>td{padding:0;border:0}.lsi-margen{height:0}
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
.lsi-estrella{display:flex;gap:18px;align-items:flex-start;background:var(--soft);border-radius:14px;padding:16px 18px;margin:4px 0 8px;break-inside:avoid}.lsi-estrella>img,.lsi-estrella>.lsi-prod-sin{width:92px;height:92px;object-fit:contain;border-radius:12px;background:#fff;border:1px solid var(--linea);flex-shrink:0}
.lsi-estrella-cuerpo{flex:1;min-width:0}.lsi-estrella-kicker{font-size:10.5px;letter-spacing:.14em;text-transform:uppercase;color:var(--naranja);font-weight:700}.lsi-estrella-nombre{font-family:Sora,Inter,sans-serif;font-weight:600;font-size:15px;line-height:1.3;margin-top:3px}
.lsi-estrella-cifras{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:8px;margin-top:12px}.lsi-estrella-cifras>div{background:#fff;border-radius:10px;padding:8px 10px}.lsi-estrella-cifras b{display:block;font-family:Sora,Inter,sans-serif;font-size:16px;font-weight:600;letter-spacing:-.01em}.lsi-estrella-cifras span{display:block;font-size:10.5px;color:var(--gris);line-height:1.3;margin-top:2px}
.lsi-estrella-cifras .lsi-estrella-hero{background:var(--negro)}.lsi-estrella-hero b{color:var(--naranja)}.lsi-estrella-hero span{color:#B8AE9F}
.lsi-seo-lista{display:grid;gap:12px}
.lsi-seo{border:1px solid var(--linea);border-radius:14px;padding:14px 16px;break-inside:avoid}
.lsi-seo-cab{display:flex;gap:12px;align-items:flex-start}.lsi-seo-cab img,.lsi-seo-cab .lsi-prod-sin{width:52px;height:52px;object-fit:contain;border-radius:10px;border:1px solid var(--linea);background:#fff;flex-shrink:0}
.lsi-seo-campos{display:flex;flex-wrap:wrap;gap:5px;margin-top:6px}.lsi-seo-campos span{background:#FEF3EC;color:var(--naranja);border-radius:999px;padding:2px 9px;font-size:10.5px;font-weight:600}
.lsi-seo-titulos{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:12px;font-size:12px;line-height:1.45}.lsi-seo-titulos>div{background:var(--soft);border-radius:10px;padding:8px 10px;color:var(--gris)}.lsi-seo-titulos span{display:block;font-size:10px;letter-spacing:.1em;text-transform:uppercase;font-weight:700;color:var(--gris2);margin-bottom:3px}
.lsi-seo-titulos .lsi-seo-ahora{background:#FEF3EC;color:var(--negro)}.lsi-seo-ahora span{color:var(--naranja)}
.lsi-seo-porque{margin:10px 0 0;font-size:12.5px}
.lsi-seo-detalle{margin:8px 0 0;padding-left:16px;font-size:11.5px;color:var(--negro);display:grid;gap:4px}.lsi-seo-detalle li::marker{color:var(--naranja)}.lsi-seo-detalle span{color:var(--gris)}
.lsi-seo-entran{display:grid;gap:6px;margin-top:10px}.lsi-seo-entran>div{display:flex;flex-wrap:wrap;gap:5px;align-items:center}.lsi-seo-etq{font-size:10.5px;color:var(--gris);font-weight:600;margin-right:4px}.lsi-seo-chip{background:var(--soft);border-radius:999px;padding:2px 9px;font-size:11px}
.lsi-precio{display:flex;gap:16px;align-items:center;background:#FEF3EC;border-left:3px solid var(--naranja);border-radius:0 12px 12px 0;padding:12px 16px;margin:14px 0 4px;max-width:700px;break-inside:avoid}.lsi-precio p{margin:4px 0 0;font-size:12.5px}
.lsi-precio-cifra b{display:block;font-family:Sora,Inter,sans-serif;font-size:24px;font-weight:700;color:var(--naranja);line-height:1}.lsi-precio-cifra span{font-size:10.5px;color:var(--gris);white-space:nowrap}
.lsi-frentes{display:grid;gap:10px}.lsi-frente{display:flex;gap:14px;align-items:flex-start;border:1px solid var(--linea);border-radius:14px;padding:12px 14px;break-inside:avoid}.lsi-frente>img,.lsi-frente>.lsi-prod-sin{width:60px;height:60px;object-fit:contain;border-radius:10px;border:1px solid var(--linea);background:#fff;flex-shrink:0}
.lsi-frente-cuerpo{flex:1;min-width:0}.lsi-frente-cifras{display:flex;flex-wrap:wrap;gap:8px;margin-top:8px}.lsi-frente-cifras>div{background:var(--soft);border-radius:10px;padding:7px 11px}.lsi-frente-cifras b{display:block;font-family:Sora,Inter,sans-serif;font-size:16px;color:var(--naranja)}.lsi-frente-cifras span{font-size:11px;color:var(--gris)}
.lsi-firma{margin-top:26px;padding-top:14px;border-top:1px solid var(--linea);font-family:Sora,Inter,sans-serif;font-size:12px;color:var(--gris)}.lsi-firma span{color:var(--naranja)}
@media (max-width:720px){.lsi-cabecera{padding:26px 20px}.lsi-logo{height:22px}.lsi-logo-cliente{top:18px;right:20px;height:52px;padding:8px 10px;max-width:130px}.lsi-logo-cliente img{max-height:36px;max-width:110px}.lsi-cuerpo{padding:4px 18px 30px}.lsi-cab-cifras,.lsi-kpis,.lsi-estrella-cifras{grid-template-columns:1fr 1fr}.lsi-estrella{flex-direction:column}.lsi-dos,.lsi-dos-igual,.lsi-trabajo,.lsi-rivales,.lsi-leyenda,.lsi-seo-titulos{grid-template-columns:1fr}.lsi-embudo-fila{grid-template-columns:110px 1fr 54px}.lsi-tabla{display:block;overflow-x:auto}.lsi-cab-titulo{font-size:27px}}
.lsi-pestanas{max-width:900px;margin:0 auto 12px;display:flex;flex-wrap:wrap;align-items:center;gap:10px}
.lsi-pestanas-tabs{display:inline-flex;flex-wrap:wrap;gap:4px;padding:4px;border-radius:13px;background:rgba(20,20,20,.07)}
.lsi-pestanas-tabs button{display:inline-flex;align-items:center;gap:8px;border:0;background:transparent;border-radius:10px;padding:9px 15px;font:600 13px Inter,system-ui,sans-serif;color:#5E5852;cursor:pointer;transition:background .15s,color .15s}
.lsi-pestanas-tabs button:hover{color:#141414;background:rgba(255,255,255,.55)}
.lsi-pestanas-tabs button[aria-selected='true']{background:#141414;color:#fff;box-shadow:0 4px 14px -6px rgba(20,20,20,.5)}
.lsi-pestanas-tabs button b{font-weight:700;color:#F26212;font-variant-numeric:tabular-nums}
.lsi-pestanas-derecha{margin-left:auto}
@media (max-width:720px){.lsi-pestanas-tabs{display:grid;grid-template-columns:auto 1fr;width:100%}.lsi-pestanas-tabs button{justify-content:center;text-align:center;padding:9px 10px;font-size:12.5px;line-height:1.3}}
.lsi-hoja-acciones{border-radius:2px}.lsi-hoja-acciones .lsi-seccion{padding-top:26px}
button.lsi-boton{border:0;cursor:pointer;font-family:Inter,system-ui,sans-serif}
.lsi-una{margin-top:6px}
.lsi-una-grupos{display:flex;flex-wrap:wrap;gap:6px;margin:4px 0 8px}
.lsi-una-grupos button{display:inline-flex;align-items:center;gap:7px;border:1px solid var(--linea);background:#fff;border-radius:999px;padding:6px 12px;font:500 12px Inter,sans-serif;color:var(--negro);cursor:pointer;transition:background .15s,border-color .15s}
.lsi-una-grupos button:hover{border-color:var(--g,var(--negro))}
.lsi-una-grupos button i{width:9px;height:9px;border-radius:50%;background:var(--g,var(--negro))}
.lsi-una-grupos button b{font-weight:600;color:var(--gris);font-variant-numeric:tabular-nums}
.lsi-una-grupos button[data-activo='true']{background:var(--gf);border-color:var(--g);color:var(--g);font-weight:600}.lsi-una-grupos button[data-activo='true'] b{color:var(--g)}
.lsi-una-grupos .lsi-una-todas[data-activo='true']{background:var(--negro);border-color:var(--negro);color:#fff}.lsi-una-grupos .lsi-una-todas[data-activo='true'] b{color:#B8AE9F}
.lsi-una-explica{font-size:12px;color:var(--gris);margin:0 0 8px;max-width:680px}
.lsi-una-filtros{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:6px 0 10px}
.lsi-una-filtros input,.lsi-una-filtros select{border:1px solid var(--linea);border-radius:10px;padding:8px 11px;font:400 12.5px Inter,sans-serif;background:#fff;color:var(--negro);min-width:0;outline:none}
.lsi-una-filtros input:focus,.lsi-una-filtros select:focus{border-color:var(--naranja)}
.lsi-una-filtros input{flex:1 1 240px}.lsi-una-filtros select{flex:0 1 280px;max-width:100%}
.lsi-una-excel{font-size:12.5px;font-weight:600;color:var(--naranja);text-decoration:none;white-space:nowrap}.lsi-una-filtros .lsi-una-excel{margin-left:auto}.lsi-una-excel:hover{text-decoration:underline}
.lsi-una-cuenta{font-size:11.5px;color:var(--gris);margin:0 0 6px}
.lsi-una-aviso{font-size:12.5px;color:var(--gris);margin:8px 0}
.lsi-una-lista{border-top:2px solid var(--negro)}
.lsi-una-fila{display:grid;grid-template-columns:52px 1fr;gap:12px;padding:10px 8px 10px 12px;border-bottom:1px solid var(--linea);box-shadow:inset 3px 0 0 var(--g)}
.lsi-una-fecha{font-size:12px;color:var(--gris);font-variant-numeric:tabular-nums;padding-top:2px;white-space:nowrap}
.lsi-una-arriba{display:flex;flex-wrap:wrap;align-items:baseline;gap:4px 9px;font-size:12.5px}
.lsi-una-tipo{font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:.06em;color:var(--g);background:var(--gf);border-radius:6px;padding:2px 7px;white-space:nowrap}
.lsi-una-objeto{font-weight:600;color:var(--negro);word-break:break-word}
.lsi-una-cambio{font-size:12px;color:var(--gris);font-variant-numeric:tabular-nums}.lsi-una-cambio b{color:var(--negro);font-weight:600}
.lsi-una-motivo{font-size:12px;color:#3d3833;margin-top:3px;max-width:640px}
.lsi-una-prod{font-size:11.5px;color:var(--gris);margin-top:2px}
.lsi-una-mas{margin:12px 0 0;border:1px solid var(--linea);background:var(--soft);border-radius:10px;padding:9px 14px;font:600 12.5px Inter,sans-serif;cursor:pointer;color:var(--negro);width:100%}.lsi-una-mas:hover{border-color:var(--naranja)}
.lsi-una-hueco{height:46px;border-radius:8px;margin-top:8px;background:linear-gradient(90deg,var(--soft) 25%,#fff 50%,var(--soft) 75%);background-size:200% 100%;animation:lsiHueco 1.2s linear infinite}
@keyframes lsiHueco{from{background-position:200% 0}to{background-position:-200% 0}}
.lsi-solo-papel{display:none}
@media print{.no-imprimir{display:none!important}.lsi-solo-papel{display:block!important}.lsi-tabla-entera,.lsi-junto{break-inside:avoid}.lsi{box-shadow:none;max-width:none;font-size:12px}.lsi-kicker,.lsi-h1,.lsi-regla,.lsi-entradilla,.lsi-h2{break-after:avoid}.lsi-pie{break-before:avoid}.lsi-cierre{padding-top:18px}.lsi-fin,.lsi-embudo,.lsi-kpis,.lsi-leyenda,.lsi-estrella,.lsi-seo,.lsi-frente,.lsi-precio{break-inside:avoid}.lsi-cabeza-seccion{break-inside:avoid}.lsi-cabeza-seccion::after{content:'';display:block;height:160px;margin-bottom:-160px}.lsi-tabla thead{display:table-header-group}.lsi-cabecera{-webkit-print-color-adjust:exact;print-color-adjust:exact}.lsi *{-webkit-print-color-adjust:exact;print-color-adjust:exact}@page{size:A4;margin:0}.lsi-margen{height:12mm}.lsi-fondo{padding:0!important;background:#fff!important;min-height:0!important}}
`
