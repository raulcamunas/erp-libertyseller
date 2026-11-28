'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { AlertTriangle, ArrowDown, ArrowUp, Crown, FlaskConical, Hand, LogIn, LogOut, Search, UserX } from 'lucide-react'
import { Boton } from '@/components/ui-ls/Boton'
import { Segmentado } from '@/components/ui-ls/Pestanas'
import { ImagenDeProducto } from '@/components/productos/ImagenDeProducto'
import type { EventoBB, FilaBB } from '@/lib/buybox/tipos-ui'
import { AlertOctagon, ArrowDownUp, Crown as Corona, UserX as Perdida } from 'lucide-react'
import { bandera, Cifra, cx, dinero, hace, useTextoMotor } from './piezas'

type FiltroReg = 'todo' | 'buybox' | 'precios' | 'simulados' | 'fallos' | 'rivales' | 'manual'
const TIPOS: Record<FiltroReg, string | null> = {
  todo: null,
  buybox: 'gana,pierde',
  precios: 'precio',
  simulados: 'simulado',
  fallos: 'fallo,aviso',
  rivales: 'competidor_entra,competidor_sale',
  manual: 'manual',
}

const ICONO: Record<EventoBB['tipo'], { i: typeof Crown; c: string; t: string }> = {
  gana: { i: Crown, c: 'var(--ls-e-verde)', t: 'Ganamos la Buy Box' },
  pierde: { i: UserX, c: 'var(--ls-e-rojo)', t: 'Perdemos la Buy Box' },
  precio: { i: ArrowDown, c: 'var(--ls-e-azul)', t: 'Cambio de precio' },
  simulado: { i: FlaskConical, c: 'var(--ls-e-ambar)', t: 'Simulado' },
  fallo: { i: AlertTriangle, c: 'var(--ls-e-rojo)', t: 'Fallo' },
  aviso: { i: AlertTriangle, c: 'var(--ls-e-ambar)', t: 'Aviso' },
  competidor_entra: { i: LogIn, c: 'var(--ls-e-violeta)', t: 'Entra un rival' },
  competidor_sale: { i: LogOut, c: 'var(--ls-t4)', t: 'Sale un rival' },
  manual: { i: Hand, c: 'var(--ls-t3)', t: 'Cambio a mano' },
}

export function FilaEvento({ e, fila, compacta, sinProducto }: { e: EventoBB; fila?: FilaBB; compacta?: boolean; sinProducto?: boolean }) {
  const ic = ICONO[e.tipo] ?? ICONO.manual
  const legible = useTextoMotor()
  const Icono = e.tipo === 'precio' && e.precioDespues != null && e.precioAntes != null && e.precioDespues > e.precioAntes ? ArrowUp : ic.i
  const moneda = fila?.moneda ?? 'EUR'
  return (
    <li className={cx('flex min-w-0 items-start gap-3', compacta ? 'px-3 py-2' : 'px-4 py-3')}>
      <span className="mt-[2px] grid h-7 w-7 shrink-0 place-items-center rounded-full" style={{ background: `color-mix(in srgb, ${ic.c} 14%, transparent)`, color: ic.c }}>
        <Icono className="h-3.5 w-3.5" aria-label={ic.t} />
      </span>
      {!sinProducto && !compacta && <ImagenDeProducto asin={e.asin ?? fila?.asin ?? null} mkt={e.mkt} lado={36} redondeo={7} />}
      <span className="min-w-0 flex-1">
        <span className="flex min-w-0 flex-wrap items-baseline gap-x-2">
          <span className="text-[12.5px] font-medium" style={{ color: ic.c }}>{ic.t}</span>
          {(e.precioAntes != null || e.precioDespues != null) && (e.tipo === 'precio' || e.tipo === 'simulado' || e.tipo === 'fallo') && (
            <span className="text-[12.5px] tabular-nums text-[var(--ls-t1)]">{dinero(e.precioAntes, moneda)} → <b>{dinero(e.precioDespues, moneda)}</b></span>
          )}
          {e.precioBuybox != null && <span className="text-[11.5px] tabular-nums text-[var(--ls-t4)]">Buy Box {dinero(e.precioBuybox, moneda)}</span>}
          <span className="ml-auto shrink-0 text-[11px] text-[var(--ls-t4)]" title={new Date(e.at).toLocaleString('es-ES')}>{hace(e.at)}</span>
        </span>
        {!sinProducto && (
          <span className="block truncate text-[12px] text-[var(--ls-t2)]" title={fila?.titulo ?? undefined}>
            {bandera(e.mkt)} {fila?.titulo ?? e.sku} <span className="font-mono text-[11px] text-[var(--ls-t4)]">{e.asin ?? ''} · {e.sku}</span>
          </span>
        )}
        {e.motivo && <span className={cx('block text-[12px] leading-[1.4] text-[var(--ls-t3)]', compacta && 'line-clamp-2')} title={compacta ? legible(e.motivo) : undefined}>{legible(e.motivo)}</span>}
      </span>
    </li>
  )
}

export function PestanaRegistro({ cliente, filas }: { cliente: string; filas: FilaBB[] }) {
  const [filtro, setFiltro] = useState<FiltroReg>('todo')
  const [texto, setTexto] = useState('')
  const [eventos, setEventos] = useState<EventoBB[]>([])
  const [cargando, setCargando] = useState(true)
  const [hayMas, setHayMas] = useState(false)
  const filaDe = useMemo(() => new Map(filas.map((f) => [`${f.mkt}|${f.sku}`, f])), [filas])

  const cargar = useCallback(async (antes?: number) => {
    setCargando(true)
    try {
      const tipo = TIPOS[filtro]
      const r = await fetch(`/api/buybox/eventos?cliente=${cliente}${tipo ? `&tipo=${tipo}` : ''}${antes ? `&antes=${antes}` : ''}`, { cache: 'no-store' })
      const j = await r.json()
      const nuevos = (j.eventos ?? []) as EventoBB[]
      setEventos((prev) => (antes ? [...prev, ...nuevos] : nuevos))
      setHayMas(nuevos.length >= 300)
    } finally {
      setCargando(false)
    }
  }, [cliente, filtro])
  useEffect(() => { void cargar() }, [cargar])

  const t = texto.trim().toLowerCase()
  const visibles = eventos.filter((e) => !t || [e.sku, e.asin, e.vendedor, e.motivo, filaDe.get(`${e.mkt}|${e.sku}`)?.titulo].some((x) => x?.toLowerCase().includes(t)))
  const resumen = useMemo(() => {
    const desde = Date.now() - 86_400_000
    const ult = eventos.filter((e) => Date.parse(e.at) >= desde)
    return { gana: ult.filter((e) => e.tipo === 'gana').length, pierde: ult.filter((e) => e.tipo === 'pierde').length, precio: ult.filter((e) => e.tipo === 'precio').length, fallo: ult.filter((e) => e.tipo === 'fallo').length }
  }, [eventos])

  // Por qué perdemos: los motivos más repetidos de las últimas pérdidas
  const motivos = useMemo(() => {
    const m = new Map<string, number>()
    for (const e of eventos.filter((x) => x.tipo === 'pierde')) {
      const k = /más barato/.test(e.motivo ?? '') ? 'Un rival más barato' : /Prime/.test(e.motivo ?? '') ? 'Rival con Prime (nosotros sin)' : /ya no está activa/.test(e.motivo ?? '') ? 'Nuestra oferta dejó de estar activa' : /subir/.test(e.motivo ?? '') ? 'Tras subir nuestro precio' : 'Igual o más caro (rotación de Amazon)'
      m.set(k, (m.get(k) ?? 0) + 1)
    }
    return [...m.entries()].sort((a, b) => b[1] - a[1])
  }, [eventos])

  return (
    <div className="min-w-0 space-y-3">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Cifra i={0} icono={Corona} tono="verde" etiqueta="Ganadas · 24 h" valor={resumen.gana.toLocaleString('es-ES')} />
        <Cifra i={1} icono={Perdida} tono="rojo" etiqueta="Perdidas · 24 h" valor={resumen.pierde.toLocaleString('es-ES')} />
        <Cifra i={2} icono={ArrowDownUp} tono="azul" etiqueta="Cambios de precio · 24 h" valor={resumen.precio.toLocaleString('es-ES')} />
        <Cifra i={3} icono={AlertOctagon} tono={resumen.fallo ? 'rojo' : 'verde'} etiqueta="Fallos · 24 h" valor={resumen.fallo.toLocaleString('es-ES')} />
      </div>
      {motivos.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded-[12px] border border-[var(--ls-linea)] bg-[var(--ls-sup2)] px-3 py-2 text-[12.5px]">
          <span className="text-[var(--ls-t3)]">Por qué perdemos (lo cargado):</span>
          {motivos.map(([k, n]) => <span key={k} className="rounded-full border border-[var(--ls-linea2)] px-2 py-[2px] text-[var(--ls-t2)]">{k} <b className="tabular-nums text-[var(--ls-t1)]">{n}</b></span>)}
        </div>
      )}
      <div className="flex min-w-0 flex-col gap-2 lg:flex-row lg:items-center lg:justify-between">
        <Segmentado
          etiqueta="Qué ver"
          tamano="sm"
          opciones={[{ id: 'todo', texto: 'Todo' }, { id: 'buybox', texto: 'Gana / pierde' }, { id: 'precios', texto: 'Precios' }, { id: 'simulados', texto: 'Simulados' }, { id: 'fallos', texto: 'Fallos' }, { id: 'rivales', texto: 'Rivales' }, { id: 'manual', texto: 'A mano' }]}
          valor={filtro}
          onCambio={setFiltro}
        />
        <label className="relative flex items-center">
          <Search className="pointer-events-none absolute left-3 h-4 w-4 text-[var(--ls-t4)]" />
          <input value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="SKU, ASIN, producto, vendedor, motivo" className="h-9 w-[280px] rounded-[10px] border border-[var(--ls-linea)] bg-[var(--ls-sup)] pl-9 pr-3 text-[13px] text-[var(--ls-t1)] placeholder:text-[var(--ls-t4)]" />
        </label>
      </div>
      <div className="min-w-0 overflow-hidden rounded-[14px] border border-[var(--ls-linea)] bg-[var(--ls-sup)] shadow-[var(--ls-sombra-1)]">
        <ul className="divide-y divide-[var(--ls-linea)]">
          {visibles.map((e) => <FilaEvento key={e.id} e={e} fila={filaDe.get(`${e.mkt}|${e.sku}`)} />)}
          {!cargando && visibles.length === 0 && <li className="px-4 py-10 text-center text-[13px] text-[var(--ls-t4)]">Nada todavía. Cada vez que se gane o se pierda la Buy Box, o el motor cambie un precio, saldrá aquí con su porqué.</li>}
          {cargando && <li className="px-4 py-6 text-center text-[13px] text-[var(--ls-t4)]">Cargando…</li>}
        </ul>
        {hayMas && !cargando && (
          <div className="border-t border-[var(--ls-linea)] p-3 text-center">
            <Boton variante="fantasma" onClick={() => void cargar(eventos[eventos.length - 1]?.id)}>Cargar más antiguos</Boton>
          </div>
        )}
      </div>
    </div>
  )
}
