'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { toast } from 'sonner'
import { CheckCircle2, CircleAlert, Film, ImageIcon, Rocket, Search } from 'lucide-react'
import { AVISO, BOTON, CAMPO, COLOR_ESTADO, TEXTO, TIPO, TITULO } from '@/lib/estilo/denso'
import { CAJA as TARJETA } from './piezas'
import type { ProductoDeAds } from '@/lib/ads/cuenta'
import type { MarcaDeAds, OpcionesDelFormulario, RecursoDeAds, ResultadoSbSd } from '@/lib/ads/sbsd-crear'
import { DIAS_COMPRAS, DIAS_VISTAS, LARGO_MAXIMO_MARCA, LARGO_MAXIMO_TITULAR, MAX_ASINS_COLECCION, type CoincidenciaSb, type FormatoSb } from '@/lib/ads/sbsd-crear-calculo'
import { NOMBRE_DE_ROL_SBSD, ROLES_SB, ROLES_SD, type RolSbSd } from '@/lib/ads/sbsd-calculo'
import { fmt, llamar } from './llamar'

export const QUE_HACE: Record<RolSbSd, string> = {
  'SB VIDEO': 'Vídeo del producto en los resultados de búsqueda, con las keywords que elijas.',
  'SB MARCA': 'Logo, titular y varios productos (o vídeo) arriba de la búsqueda, con las búsquedas de la marca.',
  'SB CATEGORIA': 'Logo, titular y varios productos (o vídeo) en las búsquedas genéricas de la categoría.',
  'SB ATAQUE': 'El anuncio de marca en las fichas de productos de la competencia.',
  'SD REMARKETING': 'A quien vio el producto y no lo compró, dentro y fuera de Amazon.',
  'SD RECOMPRA': 'A quien ya lo compró, para que repita.',
  'SD DEFENSA': 'En las fichas de vuestros otros productos, para que no se cuele la competencia.',
  'SD ATAQUE': 'En las fichas de productos de la competencia.',
}

const num = (s: string): number => {
  const t = s.trim()
  return Number(t.includes(',') ? t.replace(/\./g, '').replace(',', '.') : t)
}
const AREA = `${CAMPO.input} h-auto min-h-[84px] py-1.5 leading-[1.45]`

/**
 * CREAR UNA CAMPAÑA DE BRANDS O DISPLAY DE UN PRODUCTO (Raúl, 7 dic 2026: «desde el erp se podrá elegir el vídeo y los productos a mostrar»). Una campaña por papel,
 * con la nomenclatura de siempre: así el agente PPC sabe de qué producto es y la lleva solo. Nace ACTIVA, como las de Products.
 * Las keywords y los ASIN rivales se proponen de lo que ya vende el producto en Products (sus términos de búsqueda con pedidos).
 */
export function CrearBrandsDisplay({ perfilId, productos, moneda, productoInicial }: { perfilId: string; productos: ProductoDeAds[]; moneda: string | null; productoInicial: string }) {
  const [productoId, setProductoId] = useState(productoInicial)
  const [rol, setRol] = useState<RolSbSd>('SB VIDEO')
  const [presupuesto, setPresupuesto] = useState('10')
  const [puja, setPuja] = useState('')
  const [opciones, setOpciones] = useState<OpcionesDelFormulario | null>(null)
  const [errorOpciones, setErrorOpciones] = useState<string | null>(null)

  // Brands
  const [marcas, setMarcas] = useState<MarcaDeAds[] | null>(null)
  const [errorMarcas, setErrorMarcas] = useState<string | null>(null)
  const [marcaId, setMarcaId] = useState('')
  const [nombreMarca, setNombreMarca] = useState('')
  const [titular, setTitular] = useState('')
  const [formato, setFormato] = useState<FormatoSb>('coleccion')
  const [videos, setVideos] = useState<RecursoDeAds[] | null>(null)
  const [errorVideos, setErrorVideos] = useState<string | null>(null)
  const [buscaVideo, setBuscaVideo] = useState('')
  const [videoId, setVideoId] = useState('')
  const [logos, setLogos] = useState<RecursoDeAds[] | null>(null)
  const [errorLogos, setErrorLogos] = useState<string | null>(null)
  const [logoId, setLogoId] = useState('')
  const [coleccion, setColeccion] = useState<string[]>([])
  const [urlTienda, setUrlTienda] = useState('')
  const [keywords, setKeywords] = useState('')
  const [coincidencia, setCoincidencia] = useState<CoincidenciaSb>('exact')
  // Brands ataque y Display
  const [asins, setAsins] = useState('')
  const [defensa, setDefensa] = useState<string[]>([])
  const [dias, setDias] = useState(30)

  const [creando, setCreando] = useState(false)
  const [resultado, setResultado] = useState<ResultadoSbSd | null>(null)

  const producto = productos.find((p) => p.id === productoId) ?? null
  const esSb = rol.startsWith('SB')
  const formatoReal: FormatoSb = rol === 'SB VIDEO' ? 'video' : formato

  useEffect(() => setProductoId((x) => x || productoInicial), [productoInicial])

  // Al elegir producto: lo que ya vende en Products, sus otros productos y qué papeles tiene ya
  useEffect(() => {
    setOpciones(null)
    setErrorOpciones(null)
    setResultado(null)
    setColeccion([])
    setDefensa([])
    if (!productoId) return
    let vivo = true
    llamar<OpcionesDelFormulario>(`/api/ads/cuenta/sbsd/crear?perfilId=${perfilId}&que=opciones&productoId=${productoId}`)
      .then((o) => vivo && setOpciones(o))
      .catch((e) => vivo && setErrorOpciones(e instanceof Error ? e.message : 'No se han podido leer las sugerencias.'))
    return () => {
      vivo = false
    }
  }, [perfilId, productoId])

  // Brands: las marcas, una vez
  useEffect(() => {
    if (!esSb || marcas || errorMarcas) return
    llamar<{ marcas: MarcaDeAds[] }>(`/api/ads/cuenta/sbsd/crear?perfilId=${perfilId}&que=marcas`)
      .then((r) => {
        setMarcas(r.marcas)
        if (r.marcas.length === 1) {
          setMarcaId(r.marcas[0].brandEntityId)
          setNombreMarca(r.marcas[0].nombre.slice(0, LARGO_MAXIMO_MARCA))
        }
      })
      .catch((e) => setErrorMarcas(e instanceof Error ? e.message : 'No se han podido leer las marcas.'))
  }, [esSb, marcas, errorMarcas, perfilId])

  // Los logos de la marca elegida
  useEffect(() => {
    setLogos(null)
    setErrorLogos(null)
    setLogoId('')
    if (!marcaId) return
    llamar<{ logos: RecursoDeAds[] }>(`/api/ads/cuenta/sbsd/crear?perfilId=${perfilId}&que=logos&marca=${encodeURIComponent(marcaId)}`)
      .then((r) => {
        setLogos(r.logos)
        if (r.logos.length === 1) setLogoId(r.logos[0].id)
      })
      .catch((e) => setErrorLogos(e instanceof Error ? e.message : 'No se han podido leer los logos.'))
  }, [marcaId, perfilId])

  const cargarVideos = useCallback(
    (q: string) => {
      setErrorVideos(null)
      llamar<{ videos: RecursoDeAds[] }>(`/api/ads/cuenta/sbsd/crear?perfilId=${perfilId}&que=videos${q ? `&q=${encodeURIComponent(q)}` : ''}`)
        .then((r) => setVideos(r.videos))
        .catch((e) => setErrorVideos(e instanceof Error ? e.message : 'No se ha podido leer la biblioteca de vídeos.'))
    },
    [perfilId]
  )
  useEffect(() => {
    if (esSb && formatoReal === 'video' && videos === null && !errorVideos) cargarVideos('')
  }, [esSb, formatoReal, videos, errorVideos, cargarVideos])

  useEffect(() => {
    if (rol === 'SD REMARKETING') setDias(30)
    if (rol === 'SD RECOMPRA') setDias(90)
    setResultado(null)
  }, [rol])

  const yaTiene = useMemo(() => new Set((opciones?.yaTiene ?? []).map((r) => r.normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase())), [opciones])
  const sugeridas = opciones?.sugerencias.keywords ?? []
  const rivales = opciones?.sugerencias.asinsCompetencia ?? []

  async function crear() {
    if (!producto) return
    const cuerpo: Record<string, unknown> = { perfilId, productoId, programa: esSb ? 'sb' : 'sd', rol, presupuestoDiario: num(presupuesto), puja: num(puja) }
    if (esSb) {
      Object.assign(cuerpo, {
        formato: formatoReal,
        brandEntityId: marcaId,
        marca: nombreMarca,
        logoAssetId: logoId,
        titular,
        videoAssetId: videoId,
        asinsColeccion: coleccion.join(' '),
        urlTienda,
        keywords,
        coincidencia,
        asinsObjetivo: asins,
      })
    } else Object.assign(cuerpo, { asinsObjetivo: rol === 'SD DEFENSA' ? defensa.join(' ') : asins, dias })
    if (!window.confirm(`Se va a crear la campaña ACTIVA «${NOMBRE_DE_ROL_SBSD[rol]}» de «${producto.resumen}» (${producto.asin}) con ${fmt(num(presupuesto))} ${moneda ?? ''} al día.\n\nEmpieza a gastar en cuanto se crea (Brands, cuando Amazon apruebe el anuncio). ¿Seguimos?`)) return
    setCreando(true)
    setResultado(null)
    try {
      const r = await llamar<{ resultado: ResultadoSbSd }>('/api/ads/cuenta/sbsd/crear', { metodo: 'POST', cuerpo })
      setResultado(r.resultado)
      if (r.resultado.estado === 'creada') toast[r.resultado.activa ? 'success' : 'error'](r.resultado.activa ? 'Campaña creada y activa.' : 'Creada, pero sigue en pausa: mira el detalle.')
      else if (r.resultado.estado === 'ya-existia') toast('Ese producto ya tiene una campaña con ese papel: no se ha creado otra.')
      else toast.error('No se ha podido crear: mira el detalle.')
      if (r.resultado.estado !== 'error') setOpciones((o) => (o ? { ...o, yaTiene: [...o.yaTiene, rol] } : o))
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'No se ha podido crear.')
    } finally {
      setCreando(false)
    }
  }

  const otros = opciones?.propios ?? []
  const listo =
    !!producto &&
    num(presupuesto) > 0 &&
    num(puja) > 0 &&
    !yaTiene.has(rol) &&
    (esSb
      ? !!marcaId && !!nombreMarca.trim() && !!titular.trim() && (formatoReal === 'video' ? !!videoId : !!logoId) && (rol === 'SB ATAQUE' ? asins.trim().length > 0 : keywords.trim().length > 0)
      : rol === 'SD DEFENSA'
        ? defensa.length > 0
        : rol === 'SD ATAQUE'
          ? asins.trim().length > 0
          : true)

  return (
    <section className={TARJETA.base}>
      <header className={TARJETA.cabecera}>
        <h2 className={TITULO.seccion}>Brands y Display</h2>
      </header>
      <div className={`${TARJETA.cuerpo} flex flex-col gap-3`}>
        <div className="grid gap-3 sm:grid-cols-4">
          <div className={CAMPO.contenedor}>
            <label className={CAMPO.etiqueta} htmlFor="sbsd-producto">Producto</label>
            <select id="sbsd-producto" value={productoId} onChange={(e) => setProductoId(e.target.value)} className={CAMPO.input}>
              <option value="">Elige un producto…</option>
              {productos.map((p) => (
                <option key={p.id} value={p.id}>{p.resumen} · {p.asin}</option>
              ))}
            </select>
          </div>
          <div className={CAMPO.contenedor}>
            <label className={CAMPO.etiqueta} htmlFor="sbsd-rol">Campaña</label>
            <select id="sbsd-rol" value={rol} onChange={(e) => setRol(e.target.value as RolSbSd)} className={CAMPO.input}>
              <optgroup label="Sponsored Brands">
                {ROLES_SB.map((r) => (
                  <option key={r} value={r}>{NOMBRE_DE_ROL_SBSD[r]}{yaTiene.has(r) ? ' (ya la tiene)' : ''}</option>
                ))}
              </optgroup>
              <optgroup label="Sponsored Display">
                {ROLES_SD.map((r) => (
                  <option key={r} value={r}>{NOMBRE_DE_ROL_SBSD[r]}{yaTiene.has(r) ? ' (ya la tiene)' : ''}</option>
                ))}
              </optgroup>
            </select>
          </div>
          <div className={CAMPO.contenedor}>
            <label className={CAMPO.etiqueta} htmlFor="sbsd-pres">Presupuesto diario ({moneda ?? '€'})</label>
            <input id="sbsd-pres" inputMode="decimal" value={presupuesto} onChange={(e) => setPresupuesto(e.target.value)} className={`${CAMPO.input} ${CAMPO.numero}`} />
          </div>
          <div className={CAMPO.contenedor}>
            <label className={CAMPO.etiqueta} htmlFor="sbsd-puja">Puja ({moneda ?? '€'})</label>
            <input id="sbsd-puja" inputMode="decimal" value={puja} onChange={(e) => setPuja(e.target.value)} className={`${CAMPO.input} ${CAMPO.numero}`} placeholder="0,80" />
          </div>
        </div>
        <p className={`${TIPO.s} ${TEXTO.t3}`}>
          {QUE_HACE[rol]} Nace activa y, desde ahí, el agente PPC la lleva sola como las de Products: pujas, presupuesto y negativas.
          {yaTiene.has(rol) && <span style={{ color: COLOR_ESTADO.ambar }}> Este producto ya tiene esta campaña.</span>}
        </p>
        {errorOpciones && <p className={`${TIPO.s} ${TEXTO.t3}`}>{errorOpciones}</p>}
        {opciones?.avisos.map((a) => (
          <p key={a} className={`${TIPO.s}`} style={{ color: COLOR_ESTADO.ambar }}>{a}</p>
        ))}

        {producto && esSb && (
          <div className="flex flex-col gap-3">
            <div className="grid gap-3 sm:grid-cols-3">
              <div className={CAMPO.contenedor}>
                <label className={CAMPO.etiqueta} htmlFor="sbsd-marca">Marca (Brand Registry)</label>
                {errorMarcas ? (
                  <p className={`${TIPO.s}`} style={{ color: COLOR_ESTADO.rojo }}>{errorMarcas}</p>
                ) : (
                  <select
                    id="sbsd-marca"
                    value={marcaId}
                    onChange={(e) => {
                      const id = e.target.value
                      setMarcaId(id)
                      const m = marcas?.find((x) => x.brandEntityId === id)
                      if (m) setNombreMarca(m.nombre.slice(0, LARGO_MAXIMO_MARCA))
                    }}
                    className={CAMPO.input}
                  >
                    <option value="">{marcas === null ? 'Leyendo las marcas…' : marcas.length === 0 ? 'La cuenta no tiene marcas registradas' : 'Elige la marca…'}</option>
                    {(marcas ?? []).map((m) => (
                      <option key={m.brandEntityId} value={m.brandEntityId}>{m.nombre}</option>
                    ))}
                  </select>
                )}
              </div>
              <div className={CAMPO.contenedor}>
                <label className={CAMPO.etiqueta} htmlFor="sbsd-nmarca">Nombre en el anuncio ({nombreMarca.length}/{LARGO_MAXIMO_MARCA})</label>
                <input id="sbsd-nmarca" maxLength={LARGO_MAXIMO_MARCA} value={nombreMarca} onChange={(e) => setNombreMarca(e.target.value)} className={CAMPO.input} />
              </div>
              <div className={CAMPO.contenedor}>
                <label className={CAMPO.etiqueta} htmlFor="sbsd-titular">Titular ({titular.length}/{LARGO_MAXIMO_TITULAR})</label>
                <input id="sbsd-titular" maxLength={LARGO_MAXIMO_TITULAR} value={titular} onChange={(e) => setTitular(e.target.value)} className={CAMPO.input} placeholder="Lo que lee el comprador arriba del anuncio" />
              </div>
            </div>

            {rol !== 'SB VIDEO' && (
              <div className="flex flex-wrap items-center gap-3">
                <span className={CAMPO.etiqueta}>Formato</span>
                {(['coleccion', 'video'] as const).map((f) => (
                  <label key={f} className={`${TIPO.m} ${TEXTO.t2} flex items-center gap-1.5`}>
                    <input type="radio" name="sbsd-formato" checked={formato === f} onChange={() => setFormato(f)} />
                    {f === 'coleccion' ? 'Colección de productos' : 'Vídeo'}
                  </label>
                ))}
              </div>
            )}

            {formatoReal === 'video' && (
              <div className="flex flex-col gap-2">
                <div className="flex flex-wrap items-end gap-2">
                  <div className={`${CAMPO.contenedor} flex-1`}>
                    <label className={CAMPO.etiqueta} htmlFor="sbsd-busca-video">Vídeo (biblioteca de recursos de Amazon Ads)</label>
                    <input id="sbsd-busca-video" value={buscaVideo} onChange={(e) => setBuscaVideo(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && cargarVideos(buscaVideo.trim())} className={CAMPO.input} placeholder="Buscar por nombre o ASIN" />
                  </div>
                  <button type="button" onClick={() => cargarVideos(buscaVideo.trim())} className={`${BOTON.base} ${BOTON.secundario}`}>
                    <Search className="h-3 w-3" /> Buscar
                  </button>
                </div>
                {errorVideos && <p className={TIPO.s} style={{ color: COLOR_ESTADO.rojo }}>{errorVideos}</p>}
                {videos === null && !errorVideos && <p className={`${TIPO.s} ${TEXTO.t3}`}>Leyendo la biblioteca de vídeos…</p>}
                {videos?.length === 0 && <p className={`${TIPO.s} ${TEXTO.t3}`}>No hay vídeos en la biblioteca de esta cuenta. Se suben en Amazon Ads › Recursos creativos y aparecen aquí.</p>}
                {videos && videos.length > 0 && <GaleriaDeRecursos recursos={videos} elegido={videoId} elegir={setVideoId} icono="video" />}
              </div>
            )}

            {marcaId && (
              <div className="flex flex-col gap-2">
                <span className={CAMPO.etiqueta}>Logo {formatoReal === 'video' ? '(opcional en vídeo)' : ''}</span>
                {errorLogos && <p className={TIPO.s} style={{ color: COLOR_ESTADO.rojo }}>{errorLogos}</p>}
                {logos === null && !errorLogos && <p className={`${TIPO.s} ${TEXTO.t3}`}>Leyendo los logos de la marca…</p>}
                {logos?.length === 0 && <p className={`${TIPO.s} ${TEXTO.t3}`}>La marca no tiene logos en la biblioteca de Amazon.</p>}
                {logos && logos.length > 0 && <GaleriaDeRecursos recursos={logos} elegido={logoId} elegir={(id) => setLogoId((x) => (x === id ? '' : id))} icono="imagen" />}
              </div>
            )}

            {formatoReal === 'coleccion' && (
              <div className="grid gap-3 sm:grid-cols-2">
                <div className={CAMPO.contenedor}>
                  <span className={CAMPO.etiqueta}>Productos que se enseñan (el elegido va primero; hasta {MAX_ASINS_COLECCION})</span>
                  <div className="flex max-h-[150px] flex-col gap-1 overflow-y-auto">
                    {otros.length === 0 && <p className={`${TIPO.s} ${TEXTO.t3}`}>No hay más productos activos en la cuenta.</p>}
                    {otros.map((o) => (
                      <label key={o.asin} className={`${TIPO.s} ${TEXTO.t2} flex items-center gap-1.5`}>
                        <input
                          type="checkbox"
                          checked={coleccion.includes(o.asin)}
                          disabled={!coleccion.includes(o.asin) && coleccion.length >= MAX_ASINS_COLECCION - 1}
                          onChange={(e) => {
                            const marcado = e.target.checked
                            setColeccion((c) => (marcado ? [...c, o.asin] : c.filter((x) => x !== o.asin)))
                          }}
                        />
                        {o.resumen} <span className={TEXTO.t3}>· {o.asin}</span>
                      </label>
                    ))}
                  </div>
                </div>
                <div className={CAMPO.contenedor}>
                  <label className={CAMPO.etiqueta} htmlFor="sbsd-tienda">Tienda de la marca (opcional)</label>
                  <input id="sbsd-tienda" value={urlTienda} onChange={(e) => setUrlTienda(e.target.value)} className={CAMPO.input} placeholder="https://www.amazon.es/stores/…" />
                  <p className={CAMPO.nota}>Con Tienda, el clic lleva a ella. Sin Tienda, a la lista de los productos, y Amazon pide al menos 3 (el elegido y 2 más).</p>
                </div>
              </div>
            )}

            {rol === 'SB ATAQUE' ? (
              <CampoDeAsins valor={asins} cambiar={setAsins} rivales={rivales} />
            ) : (
              <div className={CAMPO.contenedor}>
                <div className="mb-[3px] flex flex-wrap items-center gap-2">
                  <label className={CAMPO.etiqueta} htmlFor="sbsd-kw" style={{ marginBottom: 0 }}>Keywords (una por línea; «texto | frase» para otra concordancia)</label>
                  <select value={coincidencia} onChange={(e) => setCoincidencia(e.target.value as CoincidenciaSb)} className={`${CAMPO.input} !w-[110px]`} aria-label="Concordancia por defecto">
                    <option value="exact">Exacta</option>
                    <option value="phrase">Frase</option>
                    <option value="broad">Amplia</option>
                  </select>
                  {sugeridas.length > 0 && (
                    <button type="button" className={`${BOTON.base} ${BOTON.secundario}`} onClick={() => setKeywords(sugeridas.map((k) => k.texto).join('\n'))}>
                      Usar las {sugeridas.length} que ya venden en Products
                    </button>
                  )}
                </div>
                <textarea id="sbsd-kw" value={keywords} onChange={(e) => setKeywords(e.target.value)} className={AREA} rows={5} />
                {sugeridas.length > 0 && <p className={CAMPO.nota}>Las que han vendido este producto en Products: {sugeridas.slice(0, 8).map((k) => `${k.texto} (${k.pedidos})`).join(' · ')}{sugeridas.length > 8 ? '…' : ''}</p>}
              </div>
            )}
          </div>
        )}

        {producto && !esSb && (
          <div className="flex flex-col gap-3">
            {(rol === 'SD REMARKETING' || rol === 'SD RECOMPRA') && (
              <div className={`${CAMPO.contenedor} max-w-[260px]`}>
                <label className={CAMPO.etiqueta} htmlFor="sbsd-dias">{rol === 'SD REMARKETING' ? 'Quien lo vio en los últimos' : 'Quien lo compró en los últimos'}</label>
                <select id="sbsd-dias" value={dias} onChange={(e) => setDias(Number(e.target.value))} className={CAMPO.input}>
                  {(rol === 'SD REMARKETING' ? DIAS_VISTAS : DIAS_COMPRAS).map((d) => (
                    <option key={d} value={d}>{d} días</option>
                  ))}
                </select>
              </div>
            )}
            {rol === 'SD DEFENSA' && (
              <div className={CAMPO.contenedor}>
                <span className={CAMPO.etiqueta}>En las fichas de</span>
                <div className="flex max-h-[180px] flex-col gap-1 overflow-y-auto">
                  {otros.length === 0 && <p className={`${TIPO.s} ${TEXTO.t3}`}>No hay más productos activos en la cuenta.</p>}
                  {otros.map((o) => (
                    <label key={o.asin} className={`${TIPO.s} ${TEXTO.t2} flex items-center gap-1.5`}>
                      <input
                        type="checkbox"
                        checked={defensa.includes(o.asin)}
                        onChange={(e) => {
                          const marcado = e.target.checked
                          setDefensa((d) => (marcado ? [...d, o.asin] : d.filter((x) => x !== o.asin)))
                        }}
                      />
                      {o.resumen} <span className={TEXTO.t3}>· {o.asin}</span>
                    </label>
                  ))}
                </div>
                {otros.length > 1 && (
                  <button type="button" className={`${BOTON.base} ${BOTON.secundario} mt-1 self-start`} onClick={() => setDefensa(otros.map((o) => o.asin))}>
                    Todas
                  </button>
                )}
              </div>
            )}
            {rol === 'SD ATAQUE' && <CampoDeAsins valor={asins} cambiar={setAsins} rivales={rivales} />}
          </div>
        )}

        <div>
          <button type="button" disabled={!listo || creando} onClick={crear} className={`${BOTON.base} ${BOTON.alto} ${BOTON.primario}`}>
            <Rocket className="h-3 w-3" /> {creando ? 'Creando en Amazon…' : 'Crear la campaña activa'}
          </button>
        </div>

        {resultado && (
          <div className={`${AVISO.base} ${AVISO.conTono}`} style={{ borderLeftColor: resultado.estado === 'error' ? COLOR_ESTADO.rojo : resultado.activa === false ? COLOR_ESTADO.ambar : COLOR_ESTADO.verde }}>
            {resultado.estado === 'error' ? <CircleAlert className={AVISO.icono} /> : <CheckCircle2 className={AVISO.icono} />}
            <span>
              <span className={AVISO.fuerte}>{resultado.nombre}</span>
              {' · '}
              {resultado.estado === 'creada'
                ? resultado.activa === false
                  ? resultado.error ?? 'Creada, pero sigue en pausa.'
                  : `Creada y activa${resultado.objetivos ? ` con ${resultado.objetivos.creados} ${esSb && rol !== 'SB ATAQUE' ? 'keywords' : 'segmentaciones'}` : ''}.`
                : resultado.estado === 'ya-existia'
                  ? 'Ya existía: no se ha tocado.'
                  : resultado.error}
              {resultado.objetivos && resultado.objetivos.rechazados.length > 0 && <> Amazon no ha aceptado {resultado.objetivos.rechazados.length}: {resultado.objetivos.rechazados.slice(0, 5).join(' · ')}.</>}
            </span>
          </div>
        )}
      </div>
    </section>
  )
}

function GaleriaDeRecursos({ recursos, elegido, elegir, icono }: { recursos: RecursoDeAds[]; elegido: string; elegir: (id: string) => void; icono: 'video' | 'imagen' }) {
  const Icono = icono === 'video' ? Film : ImageIcon
  return (
    <div className="grid max-h-[260px] grid-cols-2 gap-2 overflow-y-auto sm:grid-cols-4 lg:grid-cols-6">
      {recursos.map((r) => {
        const si = r.id === elegido
        return (
          <button
            key={r.id}
            type="button"
            onClick={() => elegir(r.id)}
            title={r.nombre}
            className="flex flex-col overflow-hidden rounded-[8px] border text-left"
            style={{ borderColor: si ? 'var(--ls-acc-graf)' : 'var(--ls-linea)', boxShadow: si ? 'inset 0 0 0 1px var(--ls-acc-graf)' : undefined }}
          >
            <div className="flex h-[72px] items-center justify-center bg-[var(--ls-sup2)]">
              {r.url && icono === 'imagen' ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={r.url} alt={r.nombre} className="max-h-full max-w-full object-contain" />
              ) : r.url && icono === 'video' && /\.(mp4|mov|webm)(\?|$)/i.test(r.url) ? (
                <video src={r.url} className="max-h-full max-w-full" muted preload="metadata" />
              ) : (
                <Icono className="h-5 w-5 text-[var(--ls-t4)]" />
              )}
            </div>
            <div className="px-1.5 py-1">
              <div className={`${TIPO.s} ${TEXTO.t1} truncate`}>{r.nombre}</div>
              {r.estado && <div className={`text-[10.5px] ${TEXTO.t3} truncate`}>{r.estado}</div>}
            </div>
          </button>
        )
      })}
    </div>
  )
}

function CampoDeAsins({ valor, cambiar, rivales }: { valor: string; cambiar: (v: string) => void; rivales: Array<{ asin: string; pedidos: number; clics: number }> }) {
  return (
    <div className={CAMPO.contenedor}>
      <div className="mb-[3px] flex flex-wrap items-center gap-2">
        <label className={CAMPO.etiqueta} htmlFor="sbsd-asins" style={{ marginBottom: 0 }}>ASIN de la competencia (uno por línea)</label>
        {rivales.length > 0 && (
          <button type="button" className={`${BOTON.base} ${BOTON.secundario}`} onClick={() => cambiar(rivales.map((r) => r.asin).join('\n'))}>
            Usar los {rivales.length} donde ya vende en Products
          </button>
        )}
      </div>
      <textarea id="sbsd-asins" value={valor} onChange={(e) => cambiar(e.target.value)} className={AREA} rows={4} />
      {rivales.length > 0 && <p className={CAMPO.nota}>Fichas donde ya se ha vendido o clicado este producto en Products: {rivales.slice(0, 6).map((r) => `${r.asin} (${r.pedidos} ped.)`).join(' · ')}{rivales.length > 6 ? '…' : ''}</p>}
    </div>
  )
}
