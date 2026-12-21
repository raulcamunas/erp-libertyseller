'use client'

/* MARKETING TEST · BALDOSAS · HELIUM 10 DE UN PRODUCTO: el panel lateral que se abre al soltar el Cerebro o el ASIN Grabber sobre un producto (o al pulsar su icono) en Campañas o en la página
   del producto. Dentro van las mismas semillas que en «Lanzar un producto» (paso 4): proponer solo lee; aplicar escribe en las campañas que ya tiene el producto, con la misma confirmación.
   Vive fuera de la pantalla de Campañas (Bento lo monta una vez), para que releer la cuenta no lo cierre. Al cerrarlo, si se ha aplicado algo, se vuelve a leer la cuenta. */
import { useEffect, useRef, useSyncExternalStore } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { toast } from 'sonner'
import { Check, FileUp, X } from 'lucide-react'
import { Foto, cx } from './comun'
import { PERFIL_ID } from './datos'
import { diaCorto, useSubido } from './heliumGuardado'
import { Semillas, leerHelium, useSoltar, type Helium } from './Semillas'

export interface PedidoHelium { productoId: string; asin: string; nombre: string; pujaBase: number; inicial?: Helium }
let ACTUAL: (PedidoHelium & { n: number }) | null = null
let contador = 0
const subs = new Set<() => void>()
const avisar = () => subs.forEach((s) => s())
const usePedido = () => useSyncExternalStore((cb) => { subs.add(cb); return () => { subs.delete(cb) } }, () => ACTUAL, () => null)

export function abrirHelium(p: PedidoHelium) { ACTUAL = { ...p, n: ++contador }; avisar() }

/** Los CSV soltados sobre un producto: se leen aquí y se abre el panel, que los guarda (con los dos, ya propone; vale que el otro estuviera subido de antes) */
export async function soltarHelium(fs: File[], p: Omit<PedidoHelium, 'inicial'>) {
  const h = await leerHelium(fs, p.asin)
  h.errores.forEach((x) => toast.error(x))
  if (!h.cerebro && !h.grabber) return
  abrirHelium({ ...p, inicial: { cerebro: h.cerebro, grabber: h.grabber } })
}

/**
 * El icono de un producto donde se suelta el Cerebro o el ASIN Grabber (o se pulsa para abrir el panel). `compacto`: solo el icono (en la cabecera de cada producto de Campañas). Dice lo que ya
 * está subido, desde aquí o desde SEO: con uno, un punto verde; con los dos, la marca de hecho.
 */
export function IconoHelium({ pedido, compacto = false }: { pedido: Omit<PedidoHelium, 'inicial'>; compacto?: boolean }) {
  const { encima, props } = useSoltar((fs) => void soltarHelium(fs, pedido))
  const s = useSubido(PERFIL_ID, pedido.asin)
  const n = Number(Boolean(s.cerebro)) + Number(Boolean(s.grabber))
  const que = [s.cerebro ? `Cerebro del ${diaCorto(s.cerebro.subidoAt)}` : 'sin Cerebro', s.grabber ? `ASIN Grabber del ${diaCorto(s.grabber.subidoAt)}` : 'sin ASIN Grabber'].join(' · ')
  return (
    <button {...props} type="button" onClick={(e) => { e.stopPropagation(); abrirHelium(pedido) }}
      title={`Helium 10 de ${pedido.nombre}: ${que}. Suelta aquí un CSV o pulsa para abrirlo`}
      aria-label={`Cargar el Cerebro o el ASIN Grabber de ${pedido.nombre}`}
      className={cx('group/h relative flex shrink-0 items-center gap-2 rounded-xl border transition', n === 2 && !encima ? 'border-solid' : 'border-dashed',
        compacto ? 'h-9 w-9 justify-center' : 'px-3 py-2',
        encima ? 'scale-110 border-[#F26212] bg-[#F26212]/15 text-[#FFB27A]' : 'border-white/[0.2] text-[var(--ls-t3)] hover:border-[#F26212]/70 hover:bg-white/[0.04] hover:text-[#FF8A3D]')}>
      <FileUp size={16} />
      {compacto && n === 1 && <i className="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full bg-[var(--ls-e-verde)] ring-2 ring-[#15171B]" />}
      {compacto && n === 2 && <i className="absolute -right-1.5 -top-1.5 grid h-4 w-4 place-items-center rounded-full bg-[var(--ls-e-verde)] text-[#0E1012] ring-2 ring-[#15171B]"><Check size={10} strokeWidth={4} /></i>}
      {!compacto && <span className="text-left text-[11.5px] font-bold leading-tight">Helium 10<span className="flex gap-2 text-[10px] font-medium text-[var(--ls-t4)] group-hover/h:text-[var(--ls-t3)]">{([['Cerebro', s.cerebro], ['Grabber', s.grabber]] as const).map(([k, x]) => <span key={k} className={cx('flex items-center gap-0.5', x && 'text-[var(--ls-e-verde)]')}>{x && <Check size={10} strokeWidth={3.5} />}{k}</span>)}</span></span>}
    </button>
  )
}

export function PanelHelium({ perfilId, moneda, alCambiar }: { perfilId: string; moneda: string | null; alCambiar: () => void }) {
  const p = usePedido()
  const aplicado = useRef(false)
  const cerrar = () => {
    ACTUAL = null
    avisar()
    if (aplicado.current) { aplicado.current = false; alCambiar() }
  }
  // Otra cuenta: el panel era de un producto de la anterior
  useEffect(() => () => { if (ACTUAL) { ACTUAL = null; avisar() } }, [perfilId])
  // Un CSV soltado fuera de un hueco no debe abrirse en la pestaña (se perdería la pantalla)
  useEffect(() => {
    const no = (e: DragEvent) => { if (e.dataTransfer?.types.includes('Files')) e.preventDefault() }
    window.addEventListener('dragover', no)
    window.addEventListener('drop', no)
    return () => { window.removeEventListener('dragover', no); window.removeEventListener('drop', no) }
  }, [])
  useEffect(() => {
    if (!p) return
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') cerrar() }
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [p]) // eslint-disable-line react-hooks/exhaustive-deps

  if (typeof document === 'undefined') return null
  return createPortal(
    <div className="ppc-bento sin-transiciones">
      <AnimatePresence>
        {p && (
          <>
            <motion.div key="fondo" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-[84] bg-black/45 backdrop-blur-[2px]" onClick={cerrar} />
            <motion.aside key="panel" initial={{ x: 40, opacity: 0 }} animate={{ x: 0, opacity: 1 }} exit={{ x: 40, opacity: 0 }} transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
              className="cristal-fuerte fixed inset-y-0 right-0 z-[85] flex w-full max-w-[880px] flex-col border-l border-white/[0.09] text-[var(--ls-t1)] shadow-[-40px_0_120px_-40px_rgba(0,0,0,.85)]" aria-label={`Helium 10 de ${p.nombre}`}>
              <div className="flex items-center gap-3 border-b border-white/[0.07] px-5 py-4">
                <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-white p-0.5"><Foto asin={p.asin} lado={44} redondo={8} /></span>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[16px] font-black">{p.nombre}</div>
                  <div className="truncate text-[12px] text-[var(--ls-t4)]">{p.asin} · palabras, productos a atacar y negativas para sus campañas</div>
                </div>
                <button onClick={cerrar} className="grid h-8 w-8 place-items-center rounded-full text-[var(--ls-t3)] hover:bg-white/[0.08] hover:text-[var(--ls-t1)]" aria-label="Cerrar"><X size={16} /></button>
              </div>
              <div className="sin-barra flex-1 overflow-y-auto px-5 py-5">
                <Semillas key={p.n} perfilId={perfilId} productoId={p.productoId} asin={p.asin} pujaBase={p.pujaBase} moneda={moneda} inicial={p.inicial}
                  titulo="Qué se carga en sus campañas" alAplicar={() => { aplicado.current = true }} />
              </div>
            </motion.aside>
          </>
        )}
      </AnimatePresence>
    </div>,
    document.body,
  )
}
