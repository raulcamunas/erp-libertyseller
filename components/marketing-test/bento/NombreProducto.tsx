'use client'

/**
 * EL NOMBRE DE UN PRODUCTO, CON UN LÁPIZ PARA CAMBIARLO. Al guardar se cambia en el ERP y en el nombre de TODAS sus campañas de Amazon (Products, Brands y Display):
 * «ASIN | SKU | NOMBRE | TIPO». Antes de tocar nada se enseña cómo quedará una de sus campañas; Intro guarda y Esc cancela.
 */
import { useEffect, useRef, useState } from 'react'
import { Check, Loader2, Pencil, X } from 'lucide-react'
import { LARGO_MAXIMO_RESUMEN, nombreRenombrado } from '@/lib/ads/renombrar-calculo'
import { llamar } from '../llamar'
import { cx } from './comun'
import { PERFIL_ID, type Producto6 } from './datos'
import { T, avisar } from './tema'
import { caducarCuenta } from './vivo'

/** Evento para que el módulo vuelva a leer los datos (lo escucha Bento) */
export const RECARGAR_PPC = 'ppc-recargar'

const enMayusculas = (t: string) => t.replace(/[|\r\n\t]+/g, ' ').toUpperCase()

export function NombreProducto({ p, className, alPulsar, alEditar }: { p: Producto6; className: string; alPulsar?: () => void; alEditar?: (editando: boolean) => void }) {
  const [editando, setEditando] = useState(false)
  const [texto, setTexto] = useState('')
  const [guardando, setGuardando] = useState(false)
  const caja = useRef<HTMLInputElement>(null)
  useEffect(() => { if (editando) caja.current?.select() }, [editando])
  const avisarEdicion = useRef(alEditar)
  avisarEdicion.current = alEditar
  useEffect(() => { avisarEdicion.current?.(editando) }, [editando])

  const limpio = enMayusculas(texto).replace(/\s+/g, ' ').trim()
  const muestra = p.campanas6.find((c) => !c.archivada)?.nombre ?? null
  const asi = muestra && limpio ? nombreRenombrado(muestra, p.asin, limpio) ?? muestra : null
  const igual = limpio === p.resumen
  const vale = limpio.length > 0 && limpio.length <= LARGO_MAXIMO_RESUMEN && !igual

  const abrir = () => { setTexto(p.resumen || p.nombre.toUpperCase()); setEditando(true) }
  const cerrar = () => { if (!guardando) setEditando(false) }
  const guardar = async () => {
    if (!vale || guardando) return
    setGuardando(true)
    try {
      const r = await llamar<{ resumen: string; cambiadas: number; fallidas: Array<{ nombre: string; error: string }>; avisos: string[] }>('/api/ads/cuenta/productos', {
        metodo: 'POST',
        cuerpo: { perfilId: PERFIL_ID, accion: 'renombrar', id: p.id, resumen: limpio },
      })
      if (r.fallidas.length) avisar(`${r.fallidas.length === 1 ? 'Una campaña no ha cambiado' : `${r.fallidas.length} campañas no han cambiado`} de nombre`, `${r.fallidas[0].nombre}: ${r.fallidas[0].error}`, true)
      avisar('Nombre cambiado', r.cambiadas ? `y en ${r.cambiadas === 1 ? 'su campaña' : `sus ${r.cambiadas} campañas`} de Amazon` : 'No tenía campañas que cambiar en Amazon')
      if (r.avisos.length) avisar('No se han podido revisar todas las campañas', r.avisos.join(' · '), true)
      setEditando(false)
      caducarCuenta(PERFIL_ID)
      window.dispatchEvent(new Event(RECARGAR_PPC))
    } catch (e) {
      avisar('No se ha podido cambiar el nombre', e instanceof Error ? e.message : String(e), true)
    } finally {
      setGuardando(false)
    }
  }

  if (!editando)
    return (
      <div className="group/nombre flex min-w-0 max-w-full items-center gap-1.5">
        {alPulsar
          ? <button onClick={alPulsar} className={cx('block min-w-0 truncate text-left hover:text-[#FFB27A]', className)} title={p.nombre}>{p.nombre}</button>
          : <div className={cx('min-w-0 truncate', className)} title={p.nombre}>{p.nombre}</div>}
        <button onClick={abrir} title="Cambiar el nombre (también en el nombre de sus campañas de Amazon)" aria-label="Cambiar el nombre del producto" className="grid h-7 w-7 shrink-0 place-items-center rounded-lg text-[var(--ls-t4)] opacity-60 transition hover:bg-white/[0.08] hover:text-white hover:opacity-100 group-hover/nombre:opacity-100">
          <Pencil size={13} />
        </button>
      </div>
    )

  return (
    <div className="w-full max-w-[640px]" onClick={(e) => e.stopPropagation()}>
      <div className="flex items-center gap-1.5">
        <input
          ref={caja}
          value={texto}
          onChange={(e) => setTexto(enMayusculas(e.target.value))}
          onKeyDown={(e) => { if (e.key === 'Enter') void guardar(); if (e.key === 'Escape') cerrar() }}
          maxLength={LARGO_MAXIMO_RESUMEN + 10}
          disabled={guardando}
          aria-label="Nombre del producto"
          className="h-9 min-w-0 flex-1 rounded-[10px] border border-white/15 bg-black/30 px-3 text-[14px] font-bold tracking-tight text-white outline-none focus:border-[#FF8A3D]/70"
        />
        <button onClick={() => void guardar()} disabled={!vale || guardando} className={cx(T.boton, 'h-9 gap-1.5 whitespace-nowrap px-3 disabled:opacity-40')}>
          {guardando ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />}Cambiar
        </button>
        <button onClick={cerrar} disabled={guardando} title="Cancelar (Esc)" className="grid h-9 w-9 place-items-center rounded-[10px] text-[var(--ls-t3)] hover:bg-white/[0.08] hover:text-white"><X size={15} /></button>
      </div>
      <div className="mt-1.5 text-[11.5px] leading-snug text-[var(--ls-t4)]">
        {limpio.length > LARGO_MAXIMO_RESUMEN
          ? <span className="text-[#F5B942]">Demasiado largo: {LARGO_MAXIMO_RESUMEN} caracteres como mucho.</span>
          : <>Se cambia también en el nombre de sus campañas de Amazon (Products, Brands y Display), sin tocar el ASIN, el SKU ni el tipo.{asi && !igual && <><br />Así quedará: <span className="text-[var(--ls-t2)]">{asi}</span></>}</>}
      </div>
    </div>
  )
}
