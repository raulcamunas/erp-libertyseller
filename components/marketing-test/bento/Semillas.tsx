'use client'

/* MARKETING TEST · BALDOSAS · CON QUÉ SE LLENAN LAS CAMPAÑAS DE UN PRODUCTO: palabras exactas y de frase, productos a atacar y negativas. La misma lógica que PanelDeSemillas (que sigue en la
   vista clásica): el ERP propone con los términos de búsqueda y Brand Analytics; el Cerebro de Helium 10 lo clasifica la IA leyendo la ficha y el ASIN Grabber dice a qué competencia atacar. Los dos se
   guardan por producto y son los mismos que en SEO: se suben una vez, en cualquiera de los dos sitios (lib/ads/helium-guardado.ts). Se
   desmarca lo que no convenza y se aplica en las campañas del producto (POST /api/ads/cuenta/semillas, con confirmación). Lo usan «Lanzar un producto» (paso 4) y el panel de Helium 10 que se
   abre desde cada producto en Campañas. */
import { useEffect, useMemo, useRef, useState, type DragEvent } from 'react'
import { toast } from 'sonner'
import { Check, FileSpreadsheet, ListChecks, Loader2, Minus, Target } from 'lucide-react'
import { leerCerebro, leerGrabber, type FilaCerebro, type FilaGrabber } from '@/lib/ads/helium10'
import { NOMBRE_DESTINO, type DestinoDeSemilla, type Semilla } from '@/lib/ads/semillas'
import type { HeliumDelProducto } from '@/lib/ads/helium-guardado'
import type { ResultadoDeAplicar } from '@/lib/ads/semillas-servidor'
import { llamar } from '../llamar'
import { cx } from './comun'
import { Aviso, T } from './tema'
import { ROL_CORTO, eur2, num, type Rol } from './datos'
import { cargarSubidos, diaCorto, ponerSubido, subidoDe, useSubido } from './heliumGuardado'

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

type Cual = 'cerebro' | 'grabber'
const NOMBRE: Record<Cual, string> = { cerebro: 'Cerebro', grabber: 'ASIN Grabber' }
const cuantos = (cual: Cual, n: number) => `${num(n)} ${cual === 'cerebro' ? (n === 1 ? 'keyword' : 'keywords') : n === 1 ? 'producto' : 'productos'}`

export function Semillas({ perfilId, productoId, asin, pujaBase, moneda, alAplicar, inicial, titulo = 'Con qué arrancan las campañas' }: {
  perfilId: string; productoId: string; asin: string; pujaBase: number; moneda: string | null; alAplicar: () => void
  /** Los CSV ya leídos (se han soltado sobre el producto): se guardan al abrir y, si con ellos ya están los dos, se propone sin pedirlo */
  inicial?: Helium
  titulo?: string
}) {
  // Lo ya subido del producto (desde aquí o desde SEO), y lo leído ahora que aún no está guardado (se está guardando, o no se ha podido)
  const subido = useSubido(perfilId, asin)
  const [suelto, setSuelto] = useState<Helium>(inicial ?? {})
  const sueltoRef = useRef<Helium>(inicial ?? {})
  const ponerSuelto = (h: Helium) => { sueltoRef.current = h; setSuelto(h) }
  const [guardando, setGuardando] = useState(0)
  const [propuesta, setPropuesta] = useState<Propuesta | null>(null)
  const [marcadas, setMarcadas] = useState<Set<string>>(new Set())
  const [ocupado, setOcupado] = useState<'proponer' | 'aplicar' | null>(null)
  const [resultado, setResultado] = useState<ResultadoDeAplicar | null>(null)

  async function recibir(fs: File[]) {
    if (fs.length === 0) return
    const h = await leerHelium(fs, asin)
    h.errores.forEach((x) => toast.error(x))
    await guardar({ cerebro: h.cerebro, grabber: h.grabber })
  }

  /** Deja subido lo leído, para PPC y para SEO. Si no se puede, sirve igual para esta propuesta y se dice */
  async function guardar(h: Helium) {
    const cuales = (['cerebro', 'grabber'] as const).filter((c) => h[c])
    if (cuales.length === 0) return
    ponerSuelto({ ...sueltoRef.current, ...Object.fromEntries(cuales.map((c) => [c, h[c]])) })
    setPropuesta(null)
    setGuardando((n) => n + 1)
    try {
      const r = await llamar<{ guardados: Cual[]; errores: string[]; producto: HeliumDelProducto }>('/api/ads/cuenta/semillas', {
        metodo: 'POST',
        cuerpo: { perfilId, productoId, accion: 'guardar', cerebro: h.cerebro?.filas, ficheroCerebro: h.cerebro?.nombre, grabber: h.grabber?.filas, ficheroGrabber: h.grabber?.nombre },
      })
      ponerSubido(perfilId, asin, r.producto)
      const queda = { ...sueltoRef.current }
      for (const c of r.guardados) if (queda[c] === h[c]) delete queda[c]
      ponerSuelto(queda)
      if (r.guardados.length) toast.success(`${r.guardados.map((c) => `${NOMBRE[c]}: ${cuantos(c, h[c]!.filas.length)}`).join(' · ')}. ${r.guardados.length === 1 ? 'Subido' : 'Subidos'}, también en SEO.`)
      r.errores.forEach((x) => toast.error(`No ha quedado subido (${x}). Puedes proponer con él ahora, pero habrá que volver a subirlo.`))
    } catch (e) {
      toast.error(`No ha quedado subido (${e instanceof Error ? e.message : 'error desconocido'}). Puedes proponer con él ahora, pero habrá que volver a subirlo.`)
    } finally {
      setGuardando((n) => n - 1)
    }
  }

  async function quitar(cual: Cual) {
    if (sueltoRef.current[cual]) { const queda = { ...sueltoRef.current }; delete queda[cual]; ponerSuelto(queda); setPropuesta(null); return }
    const g = subido[cual]
    if (!g || !window.confirm(`¿Quitar el ${NOMBRE[cual]} del ${diaCorto(g.subidoAt)}${g.fichero ? ` (${g.fichero})` : ''}?\n\nSe quita también de SEO. Si había uno anterior de este producto, vuelve a ser el que se usa.`)) return
    setGuardando((n) => n + 1)
    try {
      const r = await llamar<{ producto: HeliumDelProducto }>('/api/ads/cuenta/semillas', { metodo: 'POST', cuerpo: { perfilId, productoId, accion: 'quitar', id: g.id } })
      ponerSubido(perfilId, asin, r.producto)
      setPropuesta(null)
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'No se ha podido quitar.')
      void cargarSubidos(perfilId, true)
    } finally {
      setGuardando((n) => n - 1)
    }
  }

  async function proponer() {
    setOcupado('proponer')
    setResultado(null)
    try {
      // Lo subido lo lee el servidor; de aquí solo viaja lo que no se ha podido guardar
      const s = sueltoRef.current
      const r = await llamar<Propuesta>('/api/ads/cuenta/semillas', {
        metodo: 'POST',
        cuerpo: { perfilId, productoId, accion: 'proponer', pujaBase, cerebro: s.cerebro?.filas, ficheroCerebro: s.cerebro?.nombre, grabber: s.grabber?.filas, ficheroGrabber: s.grabber?.nombre },
      })
      setPropuesta(r)
      setMarcadas(new Set(r.semillas.map((s) => s.id)))
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'No se ha podido preparar la propuesta.')
    } finally {
      setOcupado(null)
    }
  }
  // Al abrir se vuelve a mirar lo subido (puede ser de hace un momento, en SEO) y se guarda lo que se haya soltado. Proponer no escribe nada en Amazon
  const abierto = useRef(false)
  useEffect(() => {
    if (abierto.current) return
    abierto.current = true
    void (async () => {
      await cargarSubidos(perfilId, true)
      if (!inicial) return
      await guardar(inicial)
      const s = subidoDe(perfilId, asin)
      if ((sueltoRef.current.cerebro || s.cerebro) && (sueltoRef.current.grabber || s.grabber)) await proponer()
    })()
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const hayCerebro = Boolean(suelto.cerebro || subido.cerebro)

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
        <p className="mt-1 max-w-[880px] text-[12.5px] leading-relaxed text-[var(--ls-t3)]">El ERP propone con tus términos de búsqueda y con Brand Analytics. El Cerebro lo clasifica la IA leyendo la ficha y el ASIN Grabber dice a qué competencia atacar. Se suben una vez: lo que subas aquí queda también en SEO, y lo de SEO sale aquí. Lo que las campañas ya tienen no se vuelve a proponer.</p>
        <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
          <Subir icono={FileSpreadsheet} cual="cerebro" detalle="Las búsquedas de tu producto y de la competencia" suelto={suelto.cerebro} subido={subido.cerebro} guardando={guardando > 0} recibir={(fs) => void recibir(fs)} quitar={() => void quitar('cerebro')} />
          <Subir icono={Target} cual="grabber" detalle="Los productos rivales de la primera página" suelto={suelto.grabber} subido={subido.grabber} guardando={guardando > 0} recibir={(fs) => void recibir(fs)} quitar={() => void quitar('grabber')} />
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <button disabled={ocupado !== null || guardando > 0} onClick={() => void proponer()} className={cx(T.boton, 'px-5 py-2.5 disabled:opacity-60')}>
            {ocupado === 'proponer' ? <><Loader2 size={15} className="mr-2 animate-spin" />{hayCerebro ? 'Leyendo y clasificando (hasta un minuto)…' : 'Leyendo la cuenta…'}</> : <><ListChecks size={15} className="mr-2" />{propuesta ? 'Volver a proponer' : 'Proponer'}</>}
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

/**
 * Un hueco para un CSV de Helium 10: se pulsa para elegirlo o se suelta encima (el que caiga en el hueco equivocado va a su sitio igual). En verde si ya está subido, con quién y cuándo (aquí o en
 * SEO); en ámbar si solo se ha leído en este navegador porque no se ha podido guardar.
 */
function Subir({ icono: Icono, cual, detalle, suelto, subido, guardando, recibir, quitar }: {
  icono: typeof FileSpreadsheet; cual: Cual; detalle: string; suelto?: { nombre: string; filas: unknown[] }; subido?: HeliumDelProducto[Cual]; guardando: boolean; recibir: (fs: File[]) => void; quitar: () => void
}) {
  const { encima, props } = useSoltar(recibir)
  const color = suelto && !guardando ? 'var(--ls-e-ambar)' : 'var(--ls-e-verde)'
  const hay = Boolean(suelto || subido)
  const fichero = suelto?.nombre ?? subido?.fichero ?? null
  const linea = suelto
    ? `${cuantos(cual, suelto.filas.length)} · ${guardando ? 'guardando…' : 'solo para esta vez'}`
    : subido ? `${cuantos(cual, subido.filas)} · subido el ${diaCorto(subido.subidoAt)}${subido.subidoPor ? ` por ${subido.subidoPor.split(' ')[0]}` : ''}` : detalle
  return (
    <label {...props} className={cx('flex min-w-0 cursor-pointer items-center gap-4 rounded-2xl border-2 p-4 transition', encima ? 'border-dashed border-[#F26212] bg-[#F26212]/[0.07]' : hay ? 'border-solid' : 'border-dashed border-white/[0.12] hover:border-white/[0.25] hover:bg-white/[0.02]')}
      style={hay && !encima ? { borderColor: `color-mix(in srgb, ${color} 55%, transparent)`, background: `color-mix(in srgb, ${color} 6%, transparent)` } : undefined}>
      <span className={cx('grid h-11 w-11 shrink-0 place-items-center rounded-xl', !hay && 'bg-white/[0.05] text-[var(--ls-t3)]')} style={hay ? { background: `color-mix(in srgb, ${color} 15%, transparent)`, color } : undefined}>
        {suelto && guardando ? <Loader2 size={20} className="animate-spin" /> : hay ? <Check size={20} /> : <Icono size={20} />}
      </span>
      <div className="min-w-0 flex-1">
        <div className="text-[14px] font-black">{NOMBRE[cual]}</div>
        <div className="text-[12px] leading-snug text-[var(--ls-t3)]">{encima ? 'Suéltalo aquí' : linea}</div>
        {hay && !encima && fichero && <div className="truncate text-[11px] text-[var(--ls-t4)]" title={fichero}>{fichero}</div>}
      </div>
      <span className="flex shrink-0 flex-col items-end gap-1 text-[12px] font-semibold">
        <span className="text-[#FF8A3D]">{hay ? 'Cambiar' : 'Subir CSV'}</span>
        {hay && <button type="button" disabled={guardando} onClick={(e) => { e.preventDefault(); e.stopPropagation(); quitar() }} aria-label={`Quitar el ${NOMBRE[cual]}`} className="text-[var(--ls-t4)] hover:text-[var(--ls-t1)] disabled:opacity-50">Quitar</button>}
      </span>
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
