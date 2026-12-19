'use client'

/* MARKETING TEST · BALDOSAS · CON QUÉ SE LLENAN LAS CAMPAÑAS DE UN PRODUCTO: palabras exactas y de frase, productos a atacar y negativas. La misma lógica que PanelDeSemillas (que sigue en la
   vista clásica): el ERP propone con los términos de búsqueda y Brand Analytics; el Cerebro de Helium 10 lo clasifica la IA leyendo la ficha y el ASIN Grabber dice a qué competencia atacar. Se
   desmarca lo que no convenza y se aplica en las campañas del producto (POST /api/ads/cuenta/semillas, con confirmación). Lo usan «Lanzar un producto» (paso 4) y el panel de Helium 10 que se
   abre desde cada producto en Campañas. */
import { useEffect, useMemo, useRef, useState, type DragEvent } from 'react'
import { toast } from 'sonner'
import { Check, FileSpreadsheet, ListChecks, Loader2, Minus, Target } from 'lucide-react'
import { leerCerebro, leerGrabber, type FilaCerebro, type FilaGrabber } from '@/lib/ads/helium10'
import { NOMBRE_DESTINO, type DestinoDeSemilla, type Semilla } from '@/lib/ads/semillas'
import type { ResultadoDeAplicar } from '@/lib/ads/semillas-servidor'
import { llamar } from '../llamar'
import { cx } from './comun'
import { Aviso, T } from './tema'
import { ROL_CORTO, eur2, type Rol } from './datos'

export interface Helium {
  cerebro?: { nombre: string; filas: FilaCerebro[] }
  grabber?: { nombre: string; filas: FilaGrabber[] }
}

/**
 * Lee los CSV que se sueltan o se eligen y reconoce cuál es cuál, sin importar en qué hueco caigan: el Cerebro trae la columna de la frase clave (el ASIN Grabber no la tiene), y el ASIN Grabber
 * la del ASIN. Por eso se prueba primero como Cerebro.
 */
export async function leerHelium(ficheros: File[], asin?: string | null): Promise<Helium & { errores: string[] }> {
  const out: Helium & { errores: string[] } = { errores: [] }
  for (const f of ficheros) {
    if (!/\.csv$/i.test(f.name) && f.type !== 'text/csv') {
      out.errores.push(`«${f.name}» no es un CSV: exporta el Cerebro o el ASIN Grabber de Helium 10 en CSV.`)
      continue
    }
    const texto = await f.text()
    const c = leerCerebro(texto, asin ?? null)
    if (c.ok) { out.cerebro = { nombre: f.name, filas: c.filas as FilaCerebro[] }; continue }
    const g = leerGrabber(texto)
    if (g.ok) { out.grabber = { nombre: f.name, filas: g.filas as FilaGrabber[] }; continue }
    out.errores.push(`«${f.name}» no parece ni un Cerebro ni un ASIN Grabber de Helium 10.`)
  }
  return out
}

/** Arrastrar ficheros encima de algo: `encima` mientras hay ficheros sobre él, y `soltar` recibe los que se sueltan. Lo que no son ficheros (texto, enlaces) se deja pasar */
export function useSoltar(soltar: (fs: File[]) => void) {
  const [encima, setEncima] = useState(false)
  const cuenta = useRef(0)
  const conFicheros = (e: DragEvent) => Array.from(e.dataTransfer.types).includes('Files')
  return {
    encima,
    props: {
      onDragEnter: (e: DragEvent) => { if (!conFicheros(e)) return; e.preventDefault(); cuenta.current++; setEncima(true) },
      onDragOver: (e: DragEvent) => { if (!conFicheros(e)) return; e.preventDefault(); e.dataTransfer.dropEffect = 'copy' },
      onDragLeave: (e: DragEvent) => { if (!conFicheros(e)) return; cuenta.current = Math.max(0, cuenta.current - 1); if (cuenta.current === 0) setEncima(false) },
      // Si lo ha recogido algo de dentro (el icono de Helium dentro del grupo del producto), aquí solo se quita el resaltado
      onDrop: (e: DragEvent) => { if (!conFicheros(e)) return; const recogido = e.defaultPrevented; e.preventDefault(); cuenta.current = 0; setEncima(false); if (!recogido) soltar(Array.from(e.dataTransfer.files)) },
    },
  }
}

const ORDEN: DestinoDeSemilla[] = ['exacta', 'frase', 'asin', 'negativa', 'negativa-asin']
const FUENTE: Record<Semilla['fuente'], string> = { terminos: 'Tus términos', busquedas: 'Brand Analytics', competencia: 'Competencia', cerebro: 'Cerebro', grabber: 'ASIN Grabber' }
const COLOR_DESTINO: Record<DestinoDeSemilla, string> = { exacta: 'var(--rol-dominio)', frase: 'var(--rol-amplia)', asin: 'var(--rol-ataque)', negativa: 'var(--ls-e-rojo)', 'negativa-asin': 'var(--ls-e-rojo)' }
const nombreRol = (r: string) => ROL_CORTO[r as Rol] ?? r
type Propuesta = { semillas: Semilla[]; fuentes: Array<{ fuente: string; estado: string; detalle: string }> }

export function Semillas({ perfilId, productoId, asin, pujaBase, moneda, alAplicar, inicial, proponerYa = false, titulo = 'Con qué arrancan las campañas' }: {
  perfilId: string; productoId: string; asin?: string | null; pujaBase: number; moneda: string | null; alAplicar: () => void
  /** Los CSV ya leídos (se han soltado sobre el producto) */
  inicial?: Helium
  /** Proponer nada más abrir (cuando llegan el Cerebro y el ASIN Grabber juntos) */
  proponerYa?: boolean
  titulo?: string
}) {
  const [cerebro, setCerebro] = useState(inicial?.cerebro ?? null)
  const [grabber, setGrabber] = useState(inicial?.grabber ?? null)
  const [propuesta, setPropuesta] = useState<Propuesta | null>(null)
  const [marcadas, setMarcadas] = useState<Set<string>>(new Set())
  const [ocupado, setOcupado] = useState<'proponer' | 'aplicar' | null>(null)
  const [resultado, setResultado] = useState<ResultadoDeAplicar | null>(null)

  async function recibir(fs: File[]) {
    if (fs.length === 0) return
    const h = await leerHelium(fs, asin)
    h.errores.forEach((x) => toast.error(x))
    if (h.cerebro) { setCerebro(h.cerebro); toast.success(`${h.cerebro.nombre}: ${h.cerebro.filas.length} keywords leídas (Cerebro).`) }
    if (h.grabber) { setGrabber(h.grabber); toast.success(`${h.grabber.nombre}: ${h.grabber.filas.length} productos leídos (ASIN Grabber).`) }
    if (h.cerebro || h.grabber) setPropuesta(null)
  }

  async function proponer(c = cerebro, g = grabber) {
    setOcupado('proponer')
    setResultado(null)
    try {
      const r = await llamar<Propuesta>('/api/ads/cuenta/semillas', {
        metodo: 'POST',
        cuerpo: { perfilId, productoId, accion: 'proponer', pujaBase, cerebro: c?.filas, ficheroCerebro: c?.nombre, grabber: g?.filas },
      })
      setPropuesta(r)
      setMarcadas(new Set(r.semillas.map((s) => s.id)))
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'No se ha podido preparar la propuesta.')
    } finally {
      setOcupado(null)
    }
  }
  // Solo leer: proponer no escribe nada en Amazon
  const yaPropuesto = useRef(false)
  useEffect(() => {
    if (!proponerYa || yaPropuesto.current) return
    yaPropuesto.current = true
    void proponer(inicial?.cerebro ?? null, inicial?.grabber ?? null)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const elegidas = useMemo(() => (propuesta?.semillas ?? []).filter((s) => marcadas.has(s.id)), [propuesta, marcadas])

  async function aplicar() {
    if (elegidas.length === 0) return
    const n = (d: DestinoDeSemilla) => elegidas.filter((s) => s.destino === d).length
    const ok = window.confirm(
      `Se van a crear en la cuenta de Amazon Ads del cliente: ${n('exacta')} exactas, ${n('frase')} de frase, ${n('asin')} productos a atacar, ${n('negativa')} negativas y ${n('negativa-asin')} productos excluidos, en las campañas de este producto.\n\nSi las campañas están pausadas, no gastan hasta que las actives. ¿Seguimos?`
    )
    if (!ok) return
    setOcupado('aplicar')
    try {
      const r = await llamar<ResultadoDeAplicar>('/api/ads/cuenta/semillas', { metodo: 'POST', cuerpo: { perfilId, productoId, accion: 'aplicar', semillas: elegidas } })
      setResultado(r)
      alAplicar()
      if (r.fallos.length === 0) toast.success(`${r.hechas} cambios hechos en Amazon${r.pendientes ? `; faltan ${r.pendientes}: vuelve a aplicar` : ''}.`)
      else toast.error(`${r.hechas} hechos y ${r.fallos.length} con error: mira el detalle.`)
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'No se ha podido aplicar.')
    } finally {
      setOcupado(null)
    }
  }

  const alternar = (id: string) => setMarcadas((m) => { const x = new Set(m); if (x.has(id)) x.delete(id); else x.add(id); return x })
  const alternarGrupo = (d: DestinoDeSemilla, si: boolean) => setMarcadas((m) => { const x = new Set(m); for (const s of propuesta?.semillas ?? []) { if (s.destino !== d) continue; if (si) x.add(s.id); else x.delete(s.id) } return x })

  return (
    <div className="space-y-4">
      <div className={cx(T.tarjeta, 'p-5 sm:p-6')}>
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[16px] font-black">{titulo}</span>
          <span className="text-[12px] text-[var(--ls-t4)]">Helium 10 es opcional</span>
        </div>
        <p className="mt-1 max-w-[880px] text-[12.5px] leading-relaxed text-[var(--ls-t3)]">El ERP propone con tus términos de búsqueda y con Brand Analytics. Si subes el Cerebro, la IA lo clasifica leyendo la ficha (y se guarda también para SEO); el ASIN Grabber dice a qué competencia atacar. Lo que las campañas ya tienen no se vuelve a proponer.</p>
        <div className="mt-4 grid gap-3 md:grid-cols-2">
          <Subir icono={FileSpreadsheet} nombre="Cerebro" detalle="Las búsquedas de tu producto y de la competencia" hecho={cerebro ? `${cerebro.filas.length} keywords · ${cerebro.nombre}` : null} recibir={(fs) => void recibir(fs)} />
          <Subir icono={Target} nombre="ASIN Grabber" detalle="Los productos rivales de la primera página" hecho={grabber ? `${grabber.filas.length} productos · ${grabber.nombre}` : null} recibir={(fs) => void recibir(fs)} />
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <button disabled={ocupado !== null} onClick={() => void proponer()} className={cx(T.boton, 'px-5 py-2.5 disabled:opacity-60')}>
            {ocupado === 'proponer' ? <><Loader2 size={15} className="mr-2 animate-spin" />{cerebro ? 'Leyendo y clasificando (hasta un minuto)…' : 'Leyendo la cuenta…'}</> : <><ListChecks size={15} className="mr-2" />{propuesta ? 'Volver a proponer' : 'Proponer'}</>}
          </button>
          <span className="text-[12px] text-[var(--ls-t4)]">Puja de partida {eur2(pujaBase)}{moneda && moneda !== 'EUR' ? ` ${moneda}` : ''} (la del Cerebro, si la trae)</span>
        </div>
        {propuesta && (
          <div className="mt-4 space-y-1">
            {propuesta.fuentes.map((f) => (
              <div key={f.fuente} className="flex items-start gap-2 text-[12px] text-[var(--ls-t3)]">
                <i className="mt-[5px] h-2 w-2 shrink-0 rounded-full" style={{ background: f.estado === 'ok' ? 'var(--ls-e-verde)' : f.estado === 'error' ? 'var(--ls-e-rojo)' : 'var(--ls-e-ambar)' }} />
                <span><b className="text-[var(--ls-t2)]">{f.fuente}</b> · {f.detalle}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      {propuesta && (propuesta.semillas.length === 0 ? (
        <Aviso tono="ambar">No sale nada con los datos que hay. Para un producto nuevo, sube el Cerebro y el ASIN Grabber de Helium 10.</Aviso>
      ) : (
        <>
          <div className="grid gap-4 lg:grid-cols-2">
            {ORDEN.map((d) => {
              const xs = propuesta.semillas.filter((s) => s.destino === d)
              if (xs.length === 0) return null
              const marc = xs.filter((s) => marcadas.has(s.id)).length
              return (
                <div key={d} className={cx(T.tarjeta, 'min-w-0 overflow-hidden')}>
                  <div className="flex items-center gap-3 border-b border-white/[0.06] px-4 py-3">
                    <Casilla marcada={marc === xs.length} media={marc > 0 && marc < xs.length} cambiar={(si) => alternarGrupo(d, si)} etiqueta={`Marcar todas: ${NOMBRE_DESTINO[d].titulo}`} />
                    <i className="h-2.5 w-2.5 rounded-[3px]" style={{ background: COLOR_DESTINO[d] }} />
                    <div className="min-w-0 flex-1">
                      <div className="text-[14px] font-black">{NOMBRE_DESTINO[d].titulo} <span className="font-semibold text-[var(--ls-t4)]">{marc} de {xs.length}</span></div>
                      <div className="truncate text-[11px] text-[var(--ls-t4)]" title={NOMBRE_DESTINO[d].donde}>Van a {NOMBRE_DESTINO[d].donde}</div>
                    </div>
                  </div>
                  <div className="sin-barra max-h-[340px] overflow-y-auto py-1">
                    {xs.map((s) => (
                      <label key={s.id} className={cx('flex cursor-pointer items-start gap-3 px-4 py-1.5 transition-colors hover:bg-white/[0.03]', !marcadas.has(s.id) && 'opacity-50')}>
                        <Casilla marcada={marcadas.has(s.id)} cambiar={() => alternar(s.id)} etiqueta={s.texto} />
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-[13px] font-semibold">{d === 'asin' || d === 'negativa-asin' ? s.texto.toUpperCase() : s.texto}</div>
                          <div className="truncate text-[11px] text-[var(--ls-t4)]">{FUENTE[s.fuente]} · {s.motivo}</div>
                        </div>
                        {s.puja != null && <span className="shrink-0 text-[12px] font-semibold tabular-nums text-[var(--ls-t3)]">{eur2(s.puja)}</span>}
                      </label>
                    ))}
                  </div>
                </div>
              )
            })}
          </div>
          <div className={cx(T.tarjeta, 'flex flex-wrap items-center gap-3 px-5 py-4')}>
            <div className="min-w-[min(100%,260px)] flex-1 text-[12px] text-[var(--ls-t4)]">Cada frase se excluye en la automática, y cada exacta en la automática y la amplia, para que no compitan entre ellas. Todo queda en el log.</div>
            <button disabled={ocupado !== null || elegidas.length === 0} onClick={() => void aplicar()} className={cx(T.boton, 'px-5 py-2.5 disabled:opacity-50')}>
              {ocupado === 'aplicar' ? <><Loader2 size={15} className="mr-2 animate-spin" />Aplicando en Amazon…</> : `Aplicar ${elegidas.length} en las campañas del producto`}
            </button>
          </div>
        </>
      ))}

      {resultado && (
        <Aviso tono={resultado.fallos.length || resultado.faltan.length ? 'ambar' : 'verde'}>
          <b>{resultado.hechas} cambios hechos.</b>
          {resultado.yaEstaban > 0 && ` ${resultado.yaEstaban} ya estaban en las campañas y no se han repetido.`}
          {resultado.pendientes > 0 && ` Faltan ${resultado.pendientes} por el tope de cada pasada: vuelve a pulsar «Aplicar» (no repite lo hecho).`}
          {resultado.faltan.length > 0 && ` Faltan campañas de la estructura (${resultado.faltan.map(nombreRol).join(', ')}): lo que iba ahí no se ha aplicado. Créalas en «Lanzar un producto» y vuelve a aplicar.`}
          {resultado.fallos.slice(0, 8).map((f, i) => <div key={i} className="text-[12px] text-[var(--ls-t3)]">{f.texto} ({f.destino}): {f.error}</div>)}
        </Aviso>
      )}
    </div>
  )
}

/** Un hueco para un CSV de Helium 10: se pulsa para elegirlo o se suelta encima (el que caiga en el hueco equivocado va a su sitio igual) */
function Subir({ icono: Icono, nombre, detalle, hecho, recibir }: { icono: typeof FileSpreadsheet; nombre: string; detalle: string; hecho: string | null; recibir: (fs: File[]) => void }) {
  const { encima, props } = useSoltar(recibir)
  return (
    <label {...props} className={cx('flex cursor-pointer items-center gap-4 rounded-2xl border-2 p-4 transition', encima ? 'border-dashed border-[#F26212] bg-[#F26212]/[0.07]' : hecho ? 'border-solid border-[color-mix(in_srgb,var(--ls-e-verde)_55%,transparent)] bg-[color-mix(in_srgb,var(--ls-e-verde)_6%,transparent)]' : 'border-dashed border-white/[0.12] hover:border-white/[0.25] hover:bg-white/[0.02]')}>
      <span className={cx('grid h-11 w-11 shrink-0 place-items-center rounded-xl', hecho ? 'bg-[color-mix(in_srgb,var(--ls-e-verde)_15%,transparent)] text-[var(--ls-e-verde)]' : 'bg-white/[0.05] text-[var(--ls-t3)]')}>{hecho ? <Check size={20} /> : <Icono size={20} />}</span>
      <div className="min-w-0 flex-1">
        <div className="text-[14px] font-black">{nombre}</div>
        <div className="truncate text-[12px] text-[var(--ls-t3)]">{encima ? 'Suéltalo aquí' : (hecho ?? detalle)}</div>
      </div>
      <span className="shrink-0 text-[12px] font-semibold text-[#FF8A3D]">{hecho ? 'Cambiar' : 'Subir o soltar el CSV'}</span>
      <input type="file" accept=".csv,text/csv" multiple className="hidden" onChange={(e) => { recibir(Array.from(e.target.files ?? [])); e.target.value = '' }} />
    </label>
  )
}

/** Una casilla cuadrada (la del navegador no se ve sobre el cristal) */
function Casilla({ marcada, media = false, cambiar, etiqueta }: { marcada: boolean; media?: boolean; cambiar: (si: boolean) => void; etiqueta: string }) {
  return (
    <button type="button" role="checkbox" aria-checked={media ? 'mixed' : marcada} aria-label={etiqueta} onClick={(e) => { e.preventDefault(); cambiar(!marcada) }}
      className={cx('mt-px grid h-[18px] w-[18px] shrink-0 place-items-center rounded-[5px] border transition-colors', marcada || media ? 'border-[#F26212] bg-[#F26212] text-[#FFFFFF]' : 'border-white/25 bg-white/[0.03] hover:border-white/50')}>
      {marcada ? <Check size={12} strokeWidth={3.2} /> : media ? <Minus size={12} strokeWidth={3.2} /> : null}
    </button>
  )
}
