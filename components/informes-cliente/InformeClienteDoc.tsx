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
  mesCorto,
  mesLargo,
  periodoEnTexto,
  porcentaje,
  variacion,
  type InformeCliente,
  type Seccion,
  type BusquedaMercado,
} from '@/lib/informes-cliente/tipos'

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

function Seccion({ n, kicker, titulo, entradilla, children, salto }: { n: string; kicker: string; titulo: string; entradilla?: ReactNode; children: ReactNode; salto?: boolean }) {
  return (
    <section className={`lsi-seccion ${salto ? 'lsi-salto' : ''}`}>
      {/* La cabecera de la sección no se queda sola al pie de una página: reserva sitio para lo que la sigue */}
      <div className="lsi-cabeza-seccion">
        <div className="lsi-kicker">
          <span className="lsi-kicker-n">{n}</span> · {kicker}
        </div>
        <h2 className="lsi-h1">{titulo}</h2>
        <div className="lsi-regla" />
        {entradilla && <p className="lsi-entradilla">{entradilla}</p>}
      </div>
      {children}
    </section>
  )
}

/** Barras de ventas por mes: el mes del informe en naranja, los demás en gris */
function SerieMeses({ serie, mesActual }: { serie: InformeCliente['negocio']['serie']; mesActual: string }) {
  const datos = serie.filter((s) => s.ventas > 0).slice(-12)
  if (datos.length < 2) return null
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
            <rect x={x + w * 0.3} y={H - Math.max(1, (d.publicidad / max) * (H - 26))} width={w * 0.4} height={Math.max(1, (d.publicidad / max) * (H - 26))} rx="2" fill={actual ? '#141414' : '#9C9289'} opacity="0.55" />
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
      {[0, Math.floor(diario.length / 2), diario.length - 1].map((i) => (
        <text key={i} x={i * ancho + ancho / 2} y={H + 16} textAnchor="middle" className="lsi-g-eje">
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

export function InformeClienteDoc({ d }: { d: InformeCliente }) {
  const a = d.negocio.actual
  const b = d.negocio.anterior
  const pa = d.publicidad.actual
  const pb = d.publicidad.anterior
  const mensual = d.tipo === 'mensual'
  // El mensual del ciclo S1–S4 son 30 días que acaban un domingo: se titula con sus fechas y se compara con los 30 días de antes
  const mesNatural = d.mesNatural ?? mensual
  const etiquetaAnterior = mesNatural ? mesLargo(d.anterior.hasta.slice(0, 7)).split(' ')[0] : `${d.dias} días antes`
  const titulo = mesNatural ? capital(mesLargo(d.hasta.slice(0, 7))) : capital(periodoEnTexto(d.desde, d.hasta))
  // Lo que el gestor ha quitado al editar (lib/informes-cliente/tipos.ts · aplicarEdiciones)
  const ve = (s: Seccion) => !d.ocultas?.includes(s)
  // El ranking (BSR) es el termómetro de una marca propia; en reventa el producto no es suyo y no se enseña
  const conBsr = d.enfoque !== 'reventa' && d.negocio.productos.some((p) => p.bsr)
  const bb = d.reventa?.buybox ?? null
  const st = d.reventa?.stock ?? null
  const mercadosTxt = d.negocio.mercados.filter((m) => m.actual.ventas > 0).map((m) => m.nombre).join(', ').replace(/, ([^,]*)$/, ' y $1')
  let n = 0
  const sig = () => String(++n).padStart(2, '0')

  return (
    <div className="lsi">
      <style>{CSS}</style>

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
          <div>
            <b>{euros(a.ventas)}</b>
            <span>vendido</span>
          </div>
          <div>
            <b>{entero(a.unidades)}</b>
            <span>unidades</span>
          </div>
          <div>
            <b>{euros(a.publicidad)}</b>
            <span>en publicidad</span>
          </div>
          <div>
            <b>{d.trabajo.total}</b>
            <span>optimizaciones</span>
          </div>
        </div>
      </header>

      <main className="lsi-cuerpo">
        {/* ---------------- 01 · El periodo en una página ---------------- */}
        <Seccion n={sig()} kicker={mesNatural ? 'El mes en una página' : 'El periodo en una página'} titulo={d.lectura.titular}>
          <div className="lsi-kpis">
            <Kpi hero etiqueta="Ventas totales" valor={euros(a.ventas)} nota={<Delta actual={a.ventas} anterior={b.ventas} etiqueta={etiquetaAnterior} formato={(x) => euros(x)} alternativa={d.lectura.destacadoMes ? capital(d.lectura.destacadoMes.replace(/^el /, '')) : null} />} />
            <Kpi etiqueta="Unidades" valor={entero(a.unidades)} nota={<Delta actual={a.unidades} anterior={b.unidades} etiqueta={etiquetaAnterior} formato={entero} />} />
            <Kpi etiqueta="Pedidos" valor={entero(a.pedidos)} nota={<Delta actual={a.pedidos} anterior={b.pedidos} etiqueta={etiquetaAnterior} formato={entero} />} />
            <Kpi etiqueta="Ticket medio" valor={euros(a.ticketMedio, 2)} nota={<Delta actual={a.ticketMedio} anterior={b.ticketMedio} etiqueta={etiquetaAnterior} formato={(x) => euros(x, 2)} />} />
            <Kpi etiqueta="Inversión en publicidad" valor={euros(a.publicidad)} nota={<Delta actual={a.publicidad} anterior={b.publicidad} etiqueta={etiquetaAnterior} formato={(x) => euros(x)} menorEsMejor />} />
            <Kpi etiqueta="Vendido con anuncio" valor={euros(pa.ventas)} nota={<Delta actual={pa.ventas} anterior={pb.ventas} etiqueta={etiquetaAnterior} formato={(x) => euros(x)} />} />
            <Kpi
              etiqueta="Venta orgánica, sin anuncio"
              valor={a.tacos != null ? porcentaje(1 - a.tacos) : '—'}
              nota={<Delta actual={a.tacos != null ? 1 - a.tacos : null} anterior={b.tacos != null ? 1 - b.tacos : null} etiqueta={etiquetaAnterior} formato={(x) => porcentaje(x)} />}
            />
            <Kpi etiqueta="Unidades devueltas" valor={porcentaje(a.tasaDevolucion)} nota={<Delta actual={a.tasaDevolucion} anterior={b.tasaDevolucion} etiqueta={etiquetaAnterior} formato={(x) => porcentaje(x)} menorEsMejor />} />
          </div>
          <h3 className="lsi-h2">Cómo ha ido</h3>
          <ul className="lsi-lista lsi-lista-ancha">
            {d.lectura.puntos.map((p, i) => (
              <li key={i}>{p}</li>
            ))}
          </ul>
        </Seccion>

        {/* ---------------- Serie y día a día ---------------- */}
        {mensual && ve('serie') && d.negocio.serie.filter((s) => s.ventas > 0).length >= 2 && (
          <Seccion n={sig()} kicker="La serie" titulo="Cómo viene la cuenta mes a mes" entradilla="Ventas totales de cada mes; la marca oscura de dentro es lo invertido en publicidad ese mes.">
            <SerieMeses serie={d.negocio.serie} mesActual={d.hasta.slice(0, 7)} />
            <h3 className="lsi-h2">Día a día</h3>
            <Diario diario={d.negocio.diario} />
          </Seccion>
        )}

        {/* ---------------- Países y productos ---------------- */}
        {d.tipo !== 'semanal' && ve('productos') && (
          <Seccion n={sig()} kicker="Producto a producto" titulo="Qué ha vendido cada referencia" salto={mensual}>
            {d.negocio.mercados.length > 1 && (
              <table className="lsi-tabla lsi-tabla-corta">
                <thead>
                  <tr>
                    <th>País</th>
                    <th className="lsi-num">Ventas</th>
                    <th className="lsi-num">Unidades</th>
                    <th className="lsi-num">Publicidad</th>
                    <th className="lsi-num">Peso</th>
                  </tr>
                </thead>
                <tbody>
                  {d.negocio.mercados.filter((m) => m.actual.ventas > 0).map((m) => (
                    <tr key={m.codigo}>
                      <td className="lsi-fuerte">{m.nombre}</td>
                      <td className="lsi-num lsi-fuerte">{euros(m.actual.ventas)}</td>
                      <td className="lsi-num">{entero(m.actual.unidades)}</td>
                      <td className="lsi-num">{euros(m.actual.publicidad)}</td>
                      <td className="lsi-num">{porcentaje(a.ventas ? m.actual.ventas / a.ventas : null, 0)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            <table className="lsi-tabla">
              <thead>
                <tr>
                  <th>Referencia</th>
                  <th className="lsi-num">Ventas</th>
                  <th className="lsi-num">Uds.</th>
                  <th className="lsi-num">Con anuncio</th>
                  <th className="lsi-num" title="Lo invertido en publicidad de cada 100 € que se venden con anuncio">Coste del anuncio</th>
                  {conBsr && <th className="lsi-num" title="Puesto del producto en su categoría de Amazon (cuanto más bajo, mejor)">Ranking</th>}
                </tr>
              </thead>
              <tbody>
                {d.negocio.productos.filter((p) => p.ventas > 0).slice(0, mensual ? 10 : 6).map((p) => (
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
                    <td className="lsi-num">{p.ventasPublicidad > 0 ? porcentaje(p.pesoPublicidad, 0) : '—'}</td>
                    <td className="lsi-num">{p.acos != null ? `${euros(p.acos * 100)} / 100 €` : '—'}</td>
                    {conBsr && (
                      <td className="lsi-num">
                        {p.bsr ? `n.º ${entero(p.bsr)}` : '—'}
                        {p.bsr && p.bsrAntes && p.bsr < p.bsrAntes ? <div className="lsi-prod-sub" style={{ color: '#F26212' }}>▲ sube {entero(p.bsrAntes - p.bsr)} puestos</div> : null}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="lsi-pie">«Con anuncio»: parte de las ventas de la referencia que llegó tras un clic en un anuncio. «Coste del anuncio»: lo invertido en publicidad por cada 100 € vendidos con anuncio.</p>
          </Seccion>
        )}

        {/* ---------------- Lo que se ha hecho ---------------- */}
        {ve('trabajo') && (
        <Seccion
          n={sig()}
          kicker="El trabajo del periodo"
          titulo={d.trabajo.total ? `${d.trabajo.total} optimizaciones en la publicidad${d.trabajo.fichas.length ? ` y ${d.trabajo.fichas.length} fichas actualizadas` : ''}` : 'Cuenta revisada a diario'}
          entradilla="Liberty Seller analiza la cuenta todos los días con su sistema de optimización y su equipo. Este es el trabajo del periodo, agrupado, con el motivo de cada acción y, cuando ya se puede medir, su resultado."
          salto={mensual}
        >
          <div className="lsi-trabajo">
            {d.trabajo.hecho.map((h) => (
              <div key={h.clave} className="lsi-trabajo-item">
                <div className="lsi-trabajo-cab">
                  <span className="lsi-trabajo-n">{h.cantidad}</span>
                  <div>
                    <div className="lsi-trabajo-titulo">{h.cantidad === 1 ? capital(h.singular) : h.titulo}</div>
                    <div className="lsi-trabajo-porque">{h.porque}</div>
                  </div>
                </div>
                {h.ejemplos.length > 0 && (
                  <div className="lsi-trabajo-ej">
                    {h.ejemplos.slice(0, 3).map((e, i) => (
                      <span key={i}>{e}</span>
                    ))}
                    {h.cantidad > h.ejemplos.length && <span className="lsi-gris">y {h.cantidad - Math.min(3, h.ejemplos.length)} más</span>}
                  </div>
                )}
                {h.resultado && <div className="lsi-trabajo-res">{h.resultado}</div>}
              </div>
            ))}
            {d.trabajo.fichas.length > 0 && (
              <div className="lsi-trabajo-item">
                <div className="lsi-trabajo-cab">
                  <span className="lsi-trabajo-n">{d.trabajo.fichas.length}</span>
                  <div>
                    <div className="lsi-trabajo-titulo">Fichas actualizadas</div>
                    <div className="lsi-trabajo-porque">Textos trabajados para aparecer en las búsquedas que compran este producto.</div>
                  </div>
                </div>
                <div className="lsi-trabajo-ej">
                  {d.trabajo.fichas.map((f, i) => (
                    <span key={i}>
                      {corto(f.producto, 50)}: {f.campos.join(', ')}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        </Seccion>
        )}

        {/* ---------------- Buy Box y precios (reventa y mixto) ---------------- */}
        {bb && ve('buybox') && (
          <Seccion n={sig()} kicker="Buy Box" titulo="La Buy Box y los precios" entradilla="En una cuenta que vende productos de otras marcas, lo que decide la venta es tener la Buy Box. El motor de precios la vigila y ajusta el precio de cada oferta, sin bajar nunca del mínimo rentable.">
            <div className="lsi-kpis">
              <Kpi hero etiqueta="Buy Box ahora" valor={bb.pct != null ? porcentaje(bb.pct, 0) : '—'} nota={`${entero(bb.nuestras)} de ${entero(bb.ofertas)} ofertas`} />
              <Kpi etiqueta="Veces recuperada" valor={entero(bb.ganadas)} nota="en el periodo" />
              <Kpi etiqueta="Precios ajustados" valor={entero(bb.cambiosPrecio)} nota={`${entero(bb.subidas)} subidas · ${entero(bb.bajadas)} bajadas`} />
              <Kpi etiqueta="Subidas de precio" valor={entero(bb.subidas)} nota="donde había margen para ganar más" />
            </div>
            {bb.ejemplos.length > 0 && (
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
            )}
          </Seccion>
        )}

        {/* ---------------- Stock y reposición (reventa y mixto) ---------------- */}
        {st && ve('stock') && (
          <Seccion n={sig()} kicker="Stock" titulo="Stock y reposición" entradilla="Lo que hay en los almacenes de Amazon y lo que va de camino, según el último plan de reposición de la cuenta.">
            <div className="lsi-kpis">
              <Kpi hero etiqueta="Unidades en Amazon" valor={entero(st.vendibles)} nota="listas para vender" />
              <Kpi etiqueta="De camino" valor={entero(st.deCamino)} nota="unidades hacia Amazon" />
              <Kpi etiqueta="Cobertura" valor={st.coberturaDias != null ? `${entero(st.coberturaDias)} días` : '—'} nota="de venta, la mitad de las referencias" />
              <Kpi etiqueta="Referencias vigiladas" valor={entero(st.referencias)} nota="con su ritmo de venta" />
            </div>
          </Seccion>
        )}

        {/* ---------------- Publicidad ---------------- */}
        {pa.gasto > 0 && d.tipo !== 'semanal' && ve('publicidad') && (
          <Seccion n={sig()} kicker="Publicidad" titulo="Lo invertido y lo que ha traído">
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
                {d.publicidad.porTipo.map((t) => (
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
            {d.publicidad.queVenden.length > 0 && (
              <>
                <h3 className="lsi-h2">Las búsquedas que más venden con anuncio</h3>
                <p className="lsi-pie">
                  Últimos 30 días disponibles ({d.publicidad.busquedasPeriodo ? periodoEnTexto(d.publicidad.busquedasPeriodo.split('|')[0], d.publicidad.busquedasPeriodo.split('|')[1]) : ''}): {d.publicidad.busquedasConVenta} búsquedas distintas han traído ventas.
                  Las nuevas se ponen a prueba y el sistema excluye a diario las que no convierten.
                </p>
                <div className="lsi-caja lsi-caja-terminos">
                  {d.publicidad.queVenden.slice(0, 8).map((x) => (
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
        )}

        {/* ---------------- Mercado ---------------- */}
        {d.mercado && ve('mercado') && (
          <Seccion
            n={sig()}
            kicker="Mercado"
            titulo="La posición en el mercado"
            entradilla={`Las búsquedas de Amazon donde compiten estos productos (${periodoEnTexto(d.mercado.periodo.split('|')[0], d.mercado.periodo.split('|')[1])}). Se cuentan solo las que buscan este tipo de producto: las de otros productos no entran.`}
            salto={mensual}
          >
            <Embudo e={d.mercado.embudo} />
            <table className="lsi-tabla lsi-tabla-mercado">
              <thead>
                <tr>
                  <th>Búsqueda</th>
                  <th className="lsi-num">Compras</th>
                  <th className="lsi-num">Nos ven</th>
                  <th className="lsi-num">Nos clican</th>
                  <th className="lsi-num">Nos compran</th>
                  <th className="lsi-num">Precio</th>
                  <th>Qué pasa</th>
                </tr>
              </thead>
              <tbody>
                {d.mercado.busquedas.slice(0, mensual ? 12 : 8).map((x: BusquedaMercado) => (
                  <tr key={x.consulta}>
                    <td className="lsi-fuerte">{x.consulta}</td>
                    <td className="lsi-num">{entero(x.comprasSector)}</td>
                    <td className="lsi-num">{pctCuota(x.cuotaImpresiones)}</td>
                    <td className="lsi-num">{pctCuota(x.cuotaClics)}</td>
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
            <div className="lsi-leyenda">
              {Object.entries(ETIQUETAS)
                .filter(([k]) => d.mercado!.busquedas.some((x) => x.etiqueta === k))
                .map(([k, v]) => (
                  <div key={k}>
                    <Etiqueta texto={k} /> {v.explica}
                  </div>
                ))}
            </div>
          </Seccion>
        )}

        {/* ---------------- Competencia ---------------- */}
        {d.competencia && d.competencia.rivales.length > 0 && ve('competencia') && (
          <Seccion n={sig()} kicker="Competencia" titulo="Cómo están los competidores" entradilla={`Se siguen ${d.competencia.seguidos} productos de la competencia: precio, posición en su categoría y cambios en sus fichas, todos los días.`}>
            <div className="lsi-rivales">
              {d.competencia.rivales.slice(0, mensual ? 8 : 4).map((r, i) => (
                <div key={i} className="lsi-rival">
                  {r.imagen ? <img src={r.imagen} alt="" /> : <span className="lsi-prod-sin" />}
                  <div>
                    <div className="lsi-rival-marca">{r.marca ?? 'Sin marca'}</div>
                    <div className="lsi-prod-sub">{corto(r.nombre, 60)}</div>
                    <div className="lsi-rival-cifras">
                      <span>{euros(r.precio, 2)}</span>
                      {r.ranking != null && <span>n.º {entero(r.ranking)} en su categoría</span>}
                    </div>
                  </div>
                </div>
              ))}
            </div>
            {d.competencia.movimientos.length > 0 && (
              <>
                <h3 className="lsi-h2">Movimientos detectados</h3>
                <ul className="lsi-lista lsi-lista-fechas">
                  {d.competencia.movimientos.map((m, i) => (
                    <li key={i}>
                      <b>{Number(m.fecha.slice(8, 10))}/{Number(m.fecha.slice(5, 7))}</b> · {m.quien}: {m.que}
                    </li>
                  ))}
                </ul>
              </>
            )}
          </Seccion>
        )}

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
          {d.fichas && (
            <p className="lsi-pie">
              Liberty Seller revisa cada día las {d.fichas.revisadas} fichas de la cuenta frente a las normas de Amazon.
            </p>
          )}
          <div className="lsi-fin">
          <div className="lsi-fuentes">
            <div className="lsi-caja-titulo">De dónde sale cada dato</div>
            {d.fuentes.map((f) => (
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
    </div>
  )
}

const capital = (t: string) => t.charAt(0).toUpperCase() + t.slice(1)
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
.lsi-nota{background:var(--soft);border-left:3px solid var(--naranja);border-radius:12px;padding:16px 18px;max-width:760px;break-inside:avoid}.lsi-nota p{margin:6px 0 0;white-space:pre-line}
.lsi-fuentes{margin-top:18px;font-size:11.5px;color:var(--gris);display:grid;gap:4px}.lsi-fuentes .lsi-caja-titulo{margin-bottom:4px}.lsi-fuentes b{color:var(--negro);font-weight:600}
.lsi-firma{margin-top:26px;padding-top:14px;border-top:1px solid var(--linea);font-family:Sora,Inter,sans-serif;font-size:12px;color:var(--gris)}.lsi-firma span{color:var(--naranja)}
@media (max-width:720px){.lsi-cabecera{padding:26px 20px}.lsi-cuerpo{padding:4px 18px 30px}.lsi-cab-cifras,.lsi-kpis{grid-template-columns:1fr 1fr}.lsi-dos,.lsi-dos-igual,.lsi-trabajo,.lsi-rivales,.lsi-leyenda{grid-template-columns:1fr}.lsi-embudo-fila{grid-template-columns:110px 1fr 54px}.lsi-tabla{display:block;overflow-x:auto}.lsi-cab-titulo{font-size:27px}}
@media print{.no-imprimir{display:none!important}.lsi{box-shadow:none;max-width:none;font-size:12px}.lsi-kicker,.lsi-h1,.lsi-regla,.lsi-entradilla,.lsi-h2{break-after:avoid}.lsi-pie{break-before:avoid}.lsi-cierre{padding-top:18px}.lsi-fin,.lsi-embudo,.lsi-kpis,.lsi-leyenda{break-inside:avoid}.lsi-cabeza-seccion{break-inside:avoid}.lsi-cabeza-seccion::after{content:'';display:block;height:160px;margin-bottom:-160px}.lsi-tabla thead{display:table-header-group}.lsi-cabecera{-webkit-print-color-adjust:exact;print-color-adjust:exact}.lsi *{-webkit-print-color-adjust:exact;print-color-adjust:exact}@page{size:A4;margin:12mm 0}}
`
