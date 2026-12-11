'use client'

import { useEffect, useMemo, useState, type CSSProperties } from 'react'
import { GRUPOS_ACCION, GRUPO_DE_ACCION, NOMBRE_ACCION, productoCorto, type AccionDelInforme, type IdGrupoAccion } from '@/lib/informes-cliente/acciones'
import { periodoEnTexto, type InformeCliente } from '@/lib/informes-cliente/tipos'

/**
 * TODAS LAS ACCIONES DE PUBLICIDAD, UNA A UNA (Raúl, 11 dic 2026: «el Excel de palabras excluidas… igual ni lo leen»; y luego: «tiene que ser como una
 * pestaña nueva… acciones de marketing desglosado»). Es la pestaña «Acciones de marketing desglosadas» del informe (InformeConPestanas y el editor):
 * PaginaDeAcciones pone la cabecera de marca y las cifras, y AccionesUnaAUna la lista. Solo en pantalla: el PDF es el del informe.
 *
 * Lee las acciones al abrirse (`?formato=json` de la misma ruta que el Excel: el enlace del cliente o /api/informes-clientes/acciones) y las
 * enseña con los cinco colores del Excel (GRUPOS_ACCION): se filtran por color, por producto y con un buscador; de 40 en 40. El Excel se
 * sigue pudiendo descargar desde aquí.
 *
 *   <PaginaDeAcciones d jsonHref excelHref />
 *   <AccionesUnaAUna jsonHref excelHref titulo? />
 */

const POR_PAGINA = 40
const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']
const fecha = (d: string) => `${Number(d.slice(8, 10))} ${MESES[Number(d.slice(5, 7)) - 1] ?? ''}`
const capital = (t: string) => t.charAt(0).toUpperCase() + t.slice(1)
const entero = (n: number) => n.toLocaleString('es-ES')
const sinTildes = (t: string) =>
  t
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
const colores = (id: IdGrupoAccion): CSSProperties => {
  const g = GRUPOS_ACCION.find((x) => x.id === id) ?? GRUPOS_ACCION[0]
  return { '--g': `#${g.color}`, '--gf': `#${g.fondo}` } as CSSProperties
}

export function AccionesUnaAUna({ jsonHref, excelHref, titulo = 'Todas, una a una' }: { jsonHref: string; excelHref: string; titulo?: string | null }) {
  const [acciones, setAcciones] = useState<AccionDelInforme[] | null>(null)
  const [error, setError] = useState(false)
  const [grupo, setGrupo] = useState<IdGrupoAccion | null>(null)
  const [producto, setProducto] = useState('')
  const [texto, setTexto] = useState('')
  const [cuantas, setCuantas] = useState(POR_PAGINA)

  useEffect(() => {
    let vivo = true
    setAcciones(null)
    setError(false)
    fetch(jsonHref, { cache: 'no-store' })
      .then((r) => (r.ok ? (r.json() as Promise<{ acciones?: AccionDelInforme[] }>) : Promise.reject(new Error(String(r.status)))))
      .then((j) => {
        if (vivo) setAcciones(j.acciones ?? [])
      })
      .catch(() => {
        if (vivo) setError(true)
      })
    return () => {
      vivo = false
    }
  }, [jsonHref])

  // Al cambiar un filtro se vuelve a las primeras
  useEffect(() => setCuantas(POR_PAGINA), [grupo, producto, texto])

  const todas = useMemo(() => (acciones ?? []).map((a) => ({ ...a, corto: productoCorto(a.producto), grupo: GRUPO_DE_ACCION[a.tipo] })), [acciones])
  const porGrupo = useMemo(() => {
    const m = new Map<IdGrupoAccion, number>()
    for (const a of todas) m.set(a.grupo, (m.get(a.grupo) ?? 0) + 1)
    return m
  }, [todas])
  const productos = useMemo(() => {
    const m = new Map<string, number>()
    for (const a of todas) if (a.corto && a.corto !== '—') m.set(a.corto, (m.get(a.corto) ?? 0) + 1)
    return [...m.entries()].sort((x, y) => y[1] - x[1])
  }, [todas])
  const variosPaises = useMemo(() => new Set(todas.map((a) => a.pais).filter(Boolean)).size > 1, [todas])
  const filtradas = useMemo(() => {
    const q = sinTildes(texto.trim())
    return todas.filter(
      (a) => (!grupo || a.grupo === grupo) && (!producto || a.corto === producto) && (!q || sinTildes(`${a.objeto} ${a.producto} ${a.campana} ${a.motivo} ${NOMBRE_ACCION[a.tipo][0]}`).includes(q)),
    )
  }, [todas, grupo, producto, texto])
  const elegido = grupo ? GRUPOS_ACCION.find((g) => g.id === grupo) : null

  return (
    <div className="lsi-una no-imprimir">
      {titulo && <h3 className="lsi-h2">{titulo}</h3>}
      {error ? (
        <p className="lsi-una-aviso">
          Ahora mismo no se pueden cargar aquí. Están todas en el{' '}
          <a href={excelHref} className="lsi-una-excel">
            Excel
          </a>
          .
        </p>
      ) : !acciones ? (
        <div aria-busy="true" aria-label="Cargando las acciones">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="lsi-una-hueco" />
          ))}
        </div>
      ) : (
        <>
          <div className="lsi-una-grupos" role="group" aria-label="Tipo de trabajo">
            <button type="button" className="lsi-una-todas" data-activo={!grupo ? 'true' : undefined} onClick={() => setGrupo(null)}>
              Todas <b>{entero(todas.length)}</b>
            </button>
            {GRUPOS_ACCION.filter((g) => (porGrupo.get(g.id) ?? 0) > 0).map((g) => (
              <button key={g.id} type="button" style={colores(g.id)} data-activo={grupo === g.id ? 'true' : undefined} aria-pressed={grupo === g.id} onClick={() => setGrupo(grupo === g.id ? null : g.id)}>
                <i aria-hidden />
                {g.nombre} <b>{entero(porGrupo.get(g.id) ?? 0)}</b>
              </button>
            ))}
          </div>
          {elegido && <p className="lsi-una-explica">{elegido.explica}</p>}

          <div className="lsi-una-filtros">
            <input type="search" value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Busca una palabra, una búsqueda o un producto" aria-label="Buscar en las acciones" />
            {productos.length > 1 && (
              <select value={producto} onChange={(e) => setProducto(e.target.value)} aria-label="Producto">
                <option value="">Todos los productos</option>
                {productos.map(([p, n]) => (
                  <option key={p} value={p}>
                    {`${p.length > 60 ? `${p.slice(0, 59)}…` : p} (${entero(n)})`}
                  </option>
                ))}
              </select>
            )}
            <a href={excelHref} className="lsi-una-excel">
              Descargar en Excel
            </a>
          </div>

          <p className="lsi-una-cuenta">
            {filtradas.length === todas.length ? `Las ${entero(todas.length)} acciones, de la más reciente a la más antigua` : `${entero(filtradas.length)} de ${entero(todas.length)} acciones`}
          </p>

          {filtradas.length === 0 ? (
            <p className="lsi-una-aviso">Ninguna acción con ese filtro.</p>
          ) : (
            <div className="lsi-una-lista">
              {filtradas.slice(0, cuantas).map((a, i) => (
                <div key={i} className="lsi-una-fila" style={colores(a.grupo)}>
                  <div className="lsi-una-fecha">{fecha(a.fecha)}</div>
                  <div className="lsi-una-cuerpo">
                    <div className="lsi-una-arriba">
                      <span className="lsi-una-tipo">{capital(NOMBRE_ACCION[a.tipo][0])}</span>
                      <span className="lsi-una-objeto">{a.objeto}</span>
                      {a.antes && a.despues ? (
                        <span className="lsi-una-cambio">
                          {a.antes} → <b>{a.despues}</b>
                        </span>
                      ) : a.despues ? (
                        <span className="lsi-una-cambio">
                          <b>{a.despues}</b>
                        </span>
                      ) : null}
                    </div>
                    {a.motivo && <div className="lsi-una-motivo">{a.motivo}</div>}
                    <div className="lsi-una-prod">
                      {a.corto}
                      {a.campana && a.campana !== '—' ? ` · ${a.campana}` : ''}
                      {variosPaises && a.pais ? ` · ${a.pais}` : ''}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
          {filtradas.length > cuantas && (
            <button type="button" className="lsi-una-mas" onClick={() => setCuantas((c) => c + POR_PAGINA * 2)}>
              Ver {entero(Math.min(POR_PAGINA * 2, filtradas.length - cuantas))} más · quedan {entero(filtradas.length - cuantas)}
            </button>
          )}
        </>
      )}
    </div>
  )
}

/** La URL de las acciones en JSON: la misma ruta que el Excel con `formato=json` */
export const jsonDeAcciones = (excelHref: string): string => `${excelHref}${excelHref.includes('?') ? '&' : '?'}formato=json`

/**
 * LA PESTAÑA «ACCIONES DE MARKETING DESGLOSADAS»: la hoja con la cabecera del informe (logos, cliente, periodo) y cuatro cifras sacadas del resumen que
 * ya trae el informe (las mismas que suma la lista: total y los tres grupos que más pesan), y debajo la lista entera.
 */
export function PaginaDeAcciones({ d, excelHref }: { d: InformeCliente; excelHref: string }) {
  const ac = d.acciones
  const logoCliente = (d as InformeCliente & { logoCliente?: string | null }).logoCliente ?? null
  const porGrupo = new Map<IdGrupoAccion, number>()
  for (const t of [...(ac?.porTipo ?? []), ...(ac?.montaje?.porTipo ?? [])]) porGrupo.set(GRUPO_DE_ACCION[t.tipo], (porGrupo.get(GRUPO_DE_ACCION[t.tipo]) ?? 0) + t.cantidad)
  const grupos = GRUPOS_ACCION.filter((g) => (porGrupo.get(g.id) ?? 0) > 0)
    .sort((x, y) => (porGrupo.get(y.id) ?? 0) - (porGrupo.get(x.id) ?? 0))
    .slice(0, 3)
  const periodo = periodoEnTexto(d.desde, d.hasta)
  return (
    <div className="lsi lsi-hoja-acciones no-imprimir">
      <header className="lsi-cabecera">
        {/* eslint-disable-next-line @next/next/no-img-element -- el mismo logo que el informe, sin pasar por el optimizador */}
        <img className="lsi-logo" src="/logos/logo.png" alt="Liberty Seller" width={1024} height={162} />
        {logoCliente && (
          <div className="lsi-logo-cliente">
            {/* eslint-disable-next-line @next/next/no-img-element -- logo del cliente (https), como en el informe */}
            <img src={logoCliente} alt={d.cliente} />
          </div>
        )}
        <div className="lsi-cab-kicker">Acciones de marketing desglosadas</div>
        <h1 className="lsi-cab-titulo">
          {d.cliente}
          <span>Cada acción en la publicidad, una a una</span>
        </h1>
        <div className="lsi-cab-periodo">{capital(periodo)}</div>
        <div className="lsi-cab-cifras">
          <div>
            <b>{entero(ac?.total ?? 0)}</b>
            <span>acciones en las campañas</span>
          </div>
          {grupos.map((g) => (
            <div key={g.id}>
              <b>{entero(porGrupo.get(g.id) ?? 0)}</b>
              <span>{`para ${g.nombre.charAt(0).toLowerCase()}${g.nombre.slice(1)}`}</span>
            </div>
          ))}
        </div>
      </header>
      <main className="lsi-cuerpo">
        <section className="lsi-seccion">
          <p className="lsi-entradilla">
            {`Todo lo que hemos cambiado en las campañas ${periodo}: qué búsqueda o qué ficha, cómo estaba, cómo queda y por qué. Cada color es un tipo de trabajo; pulsa uno para ver solo ese, o busca una palabra.`}
          </p>
          <AccionesUnaAUna jsonHref={jsonDeAcciones(excelHref)} excelHref={excelHref} titulo={null} />
        </section>
      </main>
    </div>
  )
}
