'use client'

// Flujo de búsquedas como árbol vivo: producto → sus 5 campañas → lo que el agente ha hecho en cada una → cada búsqueda.
// Todo se despliega y se recoge con animación, la savia corre por las ramas y al pasar el ratón se ilumina el camino.
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, animate, motion, motionValue, usePresence, useTransform, type MotionValue } from 'framer-motion'
import { ChevronRight, ChevronsDownUp, ChevronsUpDown, CircleDashed, Plus, Scissors, Search, Sprout, Target, X, type LucideIcon } from 'lucide-react'
import { DIARIOS6, FLUJOS6, LOG6, PRODUCTOS6, QUIEN, ROLES, ROL_CORTO, claseDe, derivadas, eur, eur2, fechasDe, num, pct, serieDe, simbolo, suma, type Rol, type Ventana } from './datos'
import { Foto, colorAcos, cx } from './comun'
import { ACENTO_ROL, Etiqueta, IconoQuien, T } from './tema'
import { useFlujo } from './vivo'

// Lo que devuelve /api/ads/cuenta/flujo sin tipar (nodos, flechas y términos con campos que dependen del tipo)
type Crudo = any // eslint-disable-line @typescript-eslint/no-explicit-any

/* ---------------------------------------------------------------- qué cuelga de cada campaña */
type Tipo = 'excluidas' | 'suben' | 'pujas' | 'pensadas'
const TIPOS: Record<Tipo, { nombre: string; color: string; icono: LucideIcon; signo: string }> = {
  excluidas: { nombre: 'Excluidas', color: '#F87171', icono: Scissors, signo: '−' },
  suben: { nombre: 'Suben a Exacta', color: '#4ADE80', icono: Sprout, signo: '+' },
  pujas: { nombre: 'Pujas', color: '#7DB1FF', icono: Target, signo: '' },
  pensadas: { nombre: 'No aplicadas', color: '#9AA2AE', icono: CircleDashed, signo: '·' },
}
const ORDEN_TIPOS: Tipo[] = ['excluidas', 'suben', 'pujas', 'pensadas']
const ESTADO: Record<string, string> = { descartada: 'Descartada', caducada: 'Caducada', pendiente: 'Pendiente', fallido: 'Amazon la rechazó', hecho: 'Hecha' }

type Antes = { clics: number; pedidos: number; gasto: number; ventas: number; acosPct: number | null }
type Hoja = { id: string; tipo: Tipo; texto: string; fecha: string; quien: string; motivo: string; estado: string; antes: Antes | null; dato: string; de?: string; a?: string; hacia?: Rol | null }
type Rama = { id: string; tipo: Tipo; hojas: Hoja[]; gasto: number; suben: number; bajan: number }
type Camp = { id: string; rol: Rol; gasto: number; ventas: number; acos: number | null; presupuesto: { de: number; a: number } | null; entran: number; ramas: Rama[]; falta?: boolean }

const quienDe = (q: string | null | undefined, persona?: string | null) => persona ?? (q === 'motor' || q === 'agente' ? 'Agente PPC' : q === 'manual' ? 'A mano' : QUIEN[q ?? ''] ?? 'Agente PPC')
const dia = (f: string) => f.slice(0, 10)

function construir(asin: string, v: Ventana, filtro: { desde: string; dia: string | null; q: string; tiposOff: ReadonlySet<Tipo> }): Camp[] {
  const f = FLUJOS6[asin]
  const flechas = new Map<string, { desde: string; hacia: string; tipo: string }>(((f?.flechas ?? []) as Crudo[]).map((x) => [x.id, x]))
  const vale = (fecha: string, texto: string) => dia(fecha) >= filtro.desde && (!filtro.dia || dia(fecha) === filtro.dia) && (!filtro.q || texto.toLowerCase().includes(filtro.q))
  const nodos = ((f?.nodos ?? []) as Crudo[]).filter((n) => n.id !== 'negativizadas')
  const camps: Camp[] = []
  for (const rol of ROLES) {
    const n = nodos.find((x) => x.rol === rol)
    if (!n) { camps.push({ id: `falta-${rol}`, rol, gasto: 0, ventas: 0, acos: null, presupuesto: null, entran: 0, ramas: [], falta: true }); continue }
    const m = suma(serieDe([n.id], v))
    const hojas: Record<Tipo, Hoja[]> = { excluidas: [], suben: [], pujas: [], pensadas: [] }
    for (const t of (f?.terminos ?? []) as Crudo[]) {
      const fl = flechas.get(t.flechaId)
      if (!fl || fl.desde !== n.id || !vale(t.fecha, t.termino)) continue
      const tipo: Tipo = t.estado !== 'hecho' ? 'pensadas' : fl.tipo === 'cosecha' ? 'suben' : 'excluidas'
      const hacia = fl.tipo === 'cosecha' ? (nodos.find((x) => x.id === fl.hacia)?.rol as Rol | undefined) ?? null : null
      const a: Antes | null = t.antes ?? null
      hojas[tipo].push({
        id: t.id, tipo, texto: t.termino, fecha: t.fecha, quien: quienDe(t.quien, t.persona), motivo: t.motivo ?? '', estado: t.estado, antes: a, hacia,
        dato: tipo === 'suben' ? `${num(a?.pedidos ?? 0)} ped. · ${eur(a?.ventas ?? 0)}` : tipo === 'pensadas' ? (ESTADO[t.estado] ?? t.estado) : a?.gasto ? `${num(a.clics)} clics · ${eur2(a.gasto)}` : `${num(a?.clics ?? 0)} clics`,
      })
    }
    for (const e of LOG6) {
      if (e.campaignId !== n.id || e.ok === false || claseDe(e) !== 'puja') continue
      const texto = e.campo.replace(/^puja de «/, '').replace(/»$/, '')
      if (!vale(e.creadoAt, texto)) continue
      hojas.pujas.push({ id: e.id, tipo: 'pujas', texto, fecha: e.creadoAt, quien: QUIEN[e.origen] ?? e.origen, motivo: e.motivo ?? '', estado: 'hecho', antes: null, de: e.valorAnterior ?? '', a: e.valorNuevo ?? '', dato: `${e.valorAnterior} → ${e.valorNuevo} ${simbolo()}` })
    }
    hojas.excluidas.sort((a, b) => (b.antes?.gasto ?? 0) - (a.antes?.gasto ?? 0))
    hojas.suben.sort((a, b) => (b.antes?.ventas ?? 0) - (a.antes?.ventas ?? 0))
    hojas.pensadas.sort((a, b) => (b.antes?.gasto ?? 0) - (a.antes?.gasto ?? 0))
    hojas.pujas.sort((a, b) => b.fecha.localeCompare(a.fecha))
    const num_ = (x?: string) => Number((x ?? '').replace(',', '.'))
    const ramas: Rama[] = ORDEN_TIPOS.filter((t) => hojas[t].length && !filtro.tiposOff.has(t)).map((t) => ({
      id: `c${n.id}|${t}`, tipo: t, hojas: hojas[t], gasto: hojas[t].reduce((s, h) => s + (h.antes?.gasto ?? 0), 0),
      suben: t === 'pujas' ? hojas[t].filter((h) => num_(h.a) > num_(h.de)).length : 0, bajan: t === 'pujas' ? hojas[t].filter((h) => num_(h.a) < num_(h.de)).length : 0,
    }))
    camps.push({ id: `c${n.id}`, rol, gasto: m.gasto, ventas: m.ventas, acos: derivadas(m).acos, presupuesto: n.presupuesto && n.presupuesto.de !== n.presupuesto.a ? n.presupuesto : null, entran: n.entran ?? 0, ramas })
  }
  return camps
}

/* ---------------------------------------------------------------- colocación del árbol (de izquierda a derecha) */
const COL = { x: [0, 262, 574, 850], w: [218, 264, 226, 338] }
const ANCHO = COL.x[3] + COL.w[3]
const ALTO = { producto: 132, campana: 98, rama: 62, hoja: 38, hojaAbierta: 168, mas: 34 }
const AIRE = [0, 16, 10, 6]
type Tipo_ = 'producto' | 'campana' | 'rama' | 'hoja' | 'mas'
type Puesto = { id: string; nivel: number; clase: Tipo_; x: number; y: number; w: number; h: number; padre: string | null; color: string; grosor: number; flujo: number; dato?: Crudo }

function colocar(raiz: { id: string; hijos: Arbol[] } & Arbol): Puesto[] {
  const altura = new Map<string, number>()
  const medir = (n: Arbol): number => {
    const hs = n.hijos
    const propia = n.h
    const total = hs.length ? hs.reduce((s, c) => s + medir(c), 0) + AIRE[n.nivel + 1] * (hs.length - 1) : 0
    const h = Math.max(propia, total)
    altura.set(n.id, h)
    return h
  }
  medir(raiz)
  const out: Puesto[] = []
  const poner = (n: Arbol, arriba: number, padre: string | null) => {
    const total = altura.get(n.id)!
    out.push({ id: n.id, nivel: n.nivel, clase: n.clase, x: COL.x[n.nivel], y: arriba + total / 2 - n.h / 2, w: COL.w[n.nivel], h: n.h, padre, color: n.color, grosor: n.grosor, flujo: n.flujo, dato: n.dato })
    const hijos = n.hijos.reduce((s, c) => s + altura.get(c.id)!, 0) + AIRE[n.nivel + 1] * Math.max(0, n.hijos.length - 1)
    let y = arriba + (total - hijos) / 2
    for (const c of n.hijos) { poner(c, y, n.id); y += altura.get(c.id)! + AIRE[n.nivel + 1] }
  }
  poner(raiz, 0, null)
  return out
}
type Arbol = { id: string; nivel: number; clase: Tipo_; h: number; color: string; grosor: number; flujo: number; dato?: Crudo; hijos: Arbol[] }

/* ---------------------------------------------------------------- la pantalla */
export function Flujo({ v, abrirCampana, asinInicial }: { v: Ventana; abrirCampana: (id: string) => void; asinInicial?: string | null }) {
  // Los productos con campañas, del que más gasta al que menos (el flujo de cada uno se pide al elegirlo)
  const conFlujo = PRODUCTOS6.filter((p) => p.campanas6.length > 0).map((p) => ({ asin: p.asin, g: suma(serieDe(p.ids, 30)).gasto })).sort((a, b) => b.g - a.g).map((x) => x.asin)
  if (!conFlujo.length) return <div className={cx(T.tarjeta, 'p-10 text-center text-[13px] text-[var(--ls-t4)]')}>Ningún producto de esta cuenta tiene campañas todavía.</div>
  return <FlujoDe v={v} abrirCampana={abrirCampana} conFlujo={conFlujo} asinInicial={asinInicial && conFlujo.includes(asinInicial) ? asinInicial : conFlujo[0]} />
}

function FlujoDe({ v, abrirCampana, conFlujo, asinInicial }: { v: Ventana; abrirCampana: (id: string) => void; conFlujo: string[]; asinInicial: string }) {
  const [asin, setAsin] = useState(asinInicial)
  const { listo, error } = useFlujo(asin)
  const [abiertos, setAbiertos] = useState<ReadonlySet<string>>(new Set())
  const [cuantos, setCuantos] = useState<Record<string, number>>({})
  const [hojaAbierta, setHojaAbierta] = useState<string | null>(null)
  const [encima, setEncima] = useState<string | null>(null)
  const [q, setQ] = useState('')
  const [diaSel, setDiaSel] = useState<string | null>(null)
  const [tiposOff, setTiposOff] = useState<ReadonlySet<Tipo>>(new Set())
  const p = PRODUCTOS6.find((x) => x.asin === asin)!
  const desde = v >= 90 ? '' : fechasDe(v)[0]
  const buscar = q.trim().toLowerCase()
  const camps = useMemo(() => (listo ? construir(asin, v, { desde, dia: diaSel, q: buscar, tiposOff }) : []), [listo, asin, v, desde, diaSel, buscar, tiposOff])
  const todas = useMemo(() => (listo ? construir(asin, v, { desde, dia: null, q: '', tiposOff: new Set() }) : []), [listo, asin, v, desde])
  const filtrando = !!buscar || !!diaSel

  // Al cambiar de producto: campañas abiertas y desplegada la rama con más búsquedas, para que se vea el árbol entero de un vistazo
  useEffect(() => {
    if (!listo) return
    const cs = construir(asin, v, { desde, dia: null, q: '', tiposOff: new Set() })
    const mayor = cs.flatMap((c) => c.ramas).sort((a, b) => b.hojas.length - a.hojas.length)[0]
    setAbiertos(new Set([...cs.filter((c) => !c.falta).map((c) => c.id), ...(mayor ? [mayor.id] : [])]))
    setCuantos({}); setHojaAbierta(null); setDiaSel(null); setQ('')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [asin, listo])

  const alternar = (id: string) => setAbiertos((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n })
  const abierto = (id: string) => abiertos.has(id) || (filtrando && id.includes('|'))
  const desplegarTodo = () => setAbiertos(new Set(camps.flatMap((c) => [c.id, ...c.ramas.map((r) => r.id)])))
  const recoger = () => { setAbiertos(new Set(camps.map((c) => c.id))); setHojaAbierta(null) }

  // El árbol de lo que está a la vista
  const maxGasto = Math.max(1, ...camps.map((c) => c.gasto))
  const maxHojas = Math.max(1, ...camps.flatMap((c) => c.ramas.map((r) => r.hojas.length)))
  const arbol: Arbol = {
    id: 'raiz', nivel: 0, clase: 'producto', h: ALTO.producto, color: '#FF8A3D', grosor: 0, flujo: 0,
    hijos: (abiertos.size || filtrando ? camps : []).filter((c) => !filtrando || c.ramas.length).map((c) => ({
      id: c.id, nivel: 1, clase: 'campana' as const, h: ALTO.campana, color: ACENTO_ROL[c.rol], grosor: c.falta ? 1.2 : 1.6 + 6 * Math.sqrt(c.gasto / maxGasto), flujo: c.falta ? 0 : 1 + Math.round(2 * (c.gasto / maxGasto)), dato: c,
      hijos: abierto(c.id) ? c.ramas.map((r) => {
        const n = cuantos[r.id] ?? 6
        const vistas = r.hojas.slice(0, n)
        return {
          id: r.id, nivel: 2, clase: 'rama' as const, h: ALTO.rama, color: TIPOS[r.tipo].color, grosor: 1.4 + 4 * Math.sqrt(r.hojas.length / maxHojas), flujo: 1 + Math.round(2 * (r.hojas.length / maxHojas)), dato: r,
          hijos: abierto(r.id) ? [
            ...vistas.map((hj) => ({ id: `${r.id}|${hj.id}`, nivel: 3, clase: 'hoja' as const, h: hojaAbierta === `${r.id}|${hj.id}` ? ALTO.hojaAbierta : ALTO.hoja, color: TIPOS[r.tipo].color, grosor: 1.1, flujo: 0, dato: hj, hijos: [] })),
            ...(r.hojas.length > n ? [{ id: `${r.id}|+`, nivel: 3, clase: 'mas' as const, h: ALTO.mas, color: '#8E8780', grosor: 1, flujo: 0, dato: { quedan: r.hojas.length - n, rama: r.id }, hijos: [] }] : []),
          ] : [],
        }
      }) : [],
    })),
    dato: p,
  }
  const puestos = colocar(arbol)
  const porId = new Map(puestos.map((x) => [x.id, x]))
  const altoTotal = Math.max(...puestos.map((x) => x.y + x.h)) + 8
  const yRaiz = porId.get('raiz')!
  // Posición viva de cada caja (la que se ve en cada fotograma), para que las ramas salgan siempre de donde está su caja
  const alm = useRef<Almacen>(new Map()).current
  for (const x of puestos) asegurar(alm, x, porId)
  // Puesto de cada caja entre sus hermanas, para la cascada al desplegar
  const orden = new Map<string, number>(), cuenta = new Map<string, number>()
  for (const x of puestos) if (x.padre) { const n = cuenta.get(x.padre) ?? 0; orden.set(x.id, n); cuenta.set(x.padre, n + 1) }

  // Ancho disponible: el árbol se centra; si no cabe, se desliza de lado
  const caja = useRef<HTMLDivElement>(null)
  const [anchoCaja, setAnchoCaja] = useState(1200)
  useLayoutEffect(() => {
    const el = caja.current; if (!el) return
    const ro = new ResizeObserver(() => setAnchoCaja(el.clientWidth)); ro.observe(el); setAnchoCaja(el.clientWidth)
    return () => ro.disconnect()
  }, [])
  // Si no cabe, el árbol entero se encoge (hasta un 62 %) en lugar de obligar a deslizar de lado
  const escala = Math.max(0.62, Math.min(1, anchoCaja / (ANCHO + 48)))
  const margen = escala < 1 ? 24 : Math.max(24, (anchoCaja - ANCHO) / 2)

  // Primer dibujo: el árbol crece desde el producto, nivel a nivel
  const primera = useRef(true)
  useEffect(() => { const t = setTimeout(() => (primera.current = false), 1400); return () => clearTimeout(t) }, [])
  const retraso = (nivel: number) => (primera.current ? 0.06 + nivel * 0.1 : 0)

  // Camino iluminado: lo que hay por encima y por debajo de lo que tienes bajo el ratón
  const enCamino = (id: string) => !encima || id === 'raiz' || id === encima || encima.startsWith(id + '|') || id.startsWith(encima + '|')

  const resumen = useMemo(() => {
    const rs = todas.flatMap((c) => c.ramas)
    const de = (t: Tipo) => rs.filter((r) => r.tipo === t)
    return {
      excluidas: de('excluidas').reduce((s, r) => s + r.hojas.length, 0), cortado: de('excluidas').reduce((s, r) => s + r.gasto, 0),
      suben: de('suben').reduce((s, r) => s + r.hojas.length, 0),
      pujas: de('pujas').reduce((s, r) => s + r.hojas.length, 0), pujasBajan: de('pujas').reduce((s, r) => s + r.bajan, 0), pujasSuben: de('pujas').reduce((s, r) => s + r.suben, 0),
      pensadas: de('pensadas').reduce((s, r) => s + r.hojas.length, 0),
    }
  }, [todas])

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className={T.titulo}>Flujo de búsquedas</div>
          <div className="mt-1 text-[13px] text-[var(--ls-t3)]">Lo que el agente ha hecho en cada campaña del producto{v >= 90 ? ' (el flujo guarda 30 días)' : ` en los últimos ${v} días`}. Pulsa para desplegar, pasa el ratón para seguir el camino.</div>
        </div>
        <div className="flex max-w-full flex-wrap gap-1.5">
          {conFlujo.slice(0, 14).map((a) => {
            const x = PRODUCTOS6.find((y) => y.asin === a)!
            return (
              <button key={a} onClick={() => setAsin(a)} className={cx('flex items-center gap-2 rounded-[10px] border py-1 pl-1 pr-2.5 text-[12.5px] font-semibold transition', a === asin ? 'border-[#F26212]/60 bg-[#F26212]/[0.08] text-[var(--ls-t1)]' : 'border-white/[0.08] bg-white/[0.02] text-[var(--ls-t3)] hover:border-white/20 hover:text-[var(--ls-t1)]')}>
                <Foto asin={a} lado={22} redondo={6} />{x.nombre}
              </button>
            )
          })}
        </div>
      </div>

      <div className={cx(T.tarjeta, 'overflow-hidden')}>
        {/* barra de mando: resumen que filtra, buscador y desplegar */}
        <div className="flex flex-wrap items-center gap-2 border-b border-white/[0.06] px-4 py-3">
          {ORDEN_TIPOS.map((t) => {
            const off = tiposOff.has(t)
            const Icono = TIPOS[t].icono
            const n = t === 'excluidas' ? resumen.excluidas : t === 'suben' ? resumen.suben : t === 'pujas' ? resumen.pujas : resumen.pensadas
            const extra = t === 'excluidas' && resumen.cortado > 0 ? `${eur2(resumen.cortado)} que gastaban` : t === 'pujas' && n ? `${resumen.pujasBajan} bajan · ${resumen.pujasSuben} suben` : ''
            return (
              <button key={t} disabled={!n} onClick={() => setTiposOff((s) => { const x = new Set(s); if (x.has(t)) x.delete(t); else x.add(t); return x })} title={off ? 'Volver a enseñarlas' : 'Quitarlas del árbol'}
                className={cx('flex items-center gap-2 rounded-[10px] border px-2.5 py-1.5 text-left transition disabled:opacity-35', off ? 'border-white/[0.05] opacity-50' : 'border-white/[0.08] bg-white/[0.03] hover:border-white/20')}>
                <Icono size={14} strokeWidth={2.2} style={{ color: off ? 'var(--ls-t4)' : TIPOS[t].color }} />
                <span className={cx('text-[15px] font-semibold tabular-nums', off && 'line-through')}>{num(n)}</span>
                <span className="text-[12px] text-[var(--ls-t3)]">{TIPOS[t].nombre.toLowerCase()}{extra && <span className="text-[var(--ls-t4)]"> · {extra}</span>}</span>
              </button>
            )
          })}
          <div className="ml-auto flex items-center gap-2">
            <label className="flex h-[34px] w-[230px] items-center gap-2 rounded-[10px] border border-white/[0.08] bg-black/20 px-2.5 focus-within:border-[#F26212]/50">
              <Search size={14} className="text-[var(--ls-t4)]" />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar una búsqueda…" className="min-w-0 flex-1 bg-transparent text-[12.5px] outline-none placeholder:text-[var(--ls-t4)]" />
              {q && <button onClick={() => setQ('')}><X size={13} className="text-[var(--ls-t4)]" /></button>}
            </label>
            <BotonIcono onClick={desplegarTodo} icono={ChevronsUpDown}>Desplegar todo</BotonIcono>
            <BotonIcono onClick={recoger} icono={ChevronsDownUp}>Recoger</BotonIcono>
          </div>
        </div>

        {/* el lienzo */}
        <div ref={caja} className="relative overflow-x-auto overflow-y-hidden" style={{ backgroundImage: 'radial-gradient(rgba(255,255,255,.07) 1px, transparent 1.2px)', backgroundSize: '22px 22px' }}>
          {!listo && <div className="pointer-events-none absolute inset-x-0 top-1/2 z-10 -translate-y-1/2 text-center text-[12.5px] text-[var(--ls-t4)]">{error ? `No se ha podido leer el flujo: ${error}` : 'Leyendo lo que el agente ha hecho en sus campañas…'}</div>}
          <motion.div className="relative" style={{ width: escala < 1 ? Math.max(anchoCaja, (ANCHO + 48) * escala) : anchoCaja }} animate={{ height: (altoTotal + 64) * escala }} initial={false} transition={MUELLE}>
            <div className="absolute left-0 top-0 origin-top-left" style={{ width: escala < 1 ? ANCHO + 48 : anchoCaja, height: altoTotal + 64, transform: escala < 1 ? `scale(${escala})` : undefined }}>
            <div className="absolute" style={{ left: margen, top: 32, width: ANCHO, height: altoTotal }}>
              <svg className="absolute inset-0 overflow-visible" width={ANCHO} height={altoTotal}>
                <AnimatePresence initial>
                  {puestos.filter((x) => x.padre).map((x) => {
                    const luz = enCamino(x.id)
                    return (
                      <Enlace key={x.id} id={x.id} padre={x.padre!} alm={alm} color={x.color} grosor={x.grosor} flujo={x.flujo} nivel={x.nivel}
                        hoja={x.clase === 'hoja' || x.clase === 'mas'} falta={!!(x.dato as Camp | undefined)?.falta} luz={luz} brillo={!!encima && luz} />
                    )
                  })}
                </AnimatePresence>
              </svg>

              <AnimatePresence initial>
                {puestos.map((x) => (
                  <Caja key={x.id} id={x.id} alm={alm} x={x.x} y={x.y} h={x.h} w={x.w} z={x.clase === 'hoja' && x.h > ALTO.hoja ? 5 : 2} retraso={retraso(x.nivel)} escalon={Math.min(orden.get(x.id) ?? 0, 12) * (x.nivel === 3 ? 0.028 : 0.04)} luz={enCamino(x.id)}
                    entrar={() => setEncima(x.id)} salir={() => setEncima((e) => (e === x.id ? null : e))}>
                    {x.clase === 'producto' && <NodoProducto p={p} v={v} camps={todas} abierto={camps.some((c) => abiertos.has(c.id))} alternar={() => (camps.some((c) => abiertos.has(c.id)) ? setAbiertos(new Set()) : setAbiertos(new Set(camps.filter((c) => !c.falta).map((c) => c.id))))} />}
                    {x.clase === 'campana' && <NodoCampana c={x.dato as Camp} abierto={abierto(x.id)} alternar={() => alternar(x.id)} abrirCampana={abrirCampana} acosObjetivo={p.acosObjetivo} />}
                    {x.clase === 'rama' && <NodoRama r={x.dato as Rama} abierto={abierto(x.id)} alternar={() => alternar(x.id)} />}
                    {x.clase === 'hoja' && <NodoHoja h={x.dato as Hoja} abierta={hojaAbierta === x.id} alternar={() => setHojaAbierta((s) => (s === x.id ? null : x.id))} q={buscar} />}
                    {x.clase === 'mas' && <button onClick={() => setCuantos((s) => ({ ...s, [x.dato.rama]: (s[x.dato.rama] ?? 6) + 12 }))} className="flex h-full w-full items-center gap-2 rounded-[10px] border border-dashed border-white/15 px-3 text-[12px] font-semibold text-[var(--ls-t3)] transition hover:border-white/30 hover:text-[var(--ls-t1)]"><Plus size={13} />{num(x.dato.quedan)} más{x.dato.quedan > 12 ? ' · ver 12' : ''}</button>}
                  </Caja>
                ))}
              </AnimatePresence>
              {filtrando && camps.every((c) => !c.ramas.length) && <div className="absolute text-[13px] text-[var(--ls-t4)]" style={{ left: COL.x[1], top: yRaiz.y + yRaiz.h / 2 - 10 }}>{buscar ? `Ninguna búsqueda con «${q}»` : 'Ese día no se tocó nada de este producto'}</div>}
            </div>
            </div>
          </motion.div>
        </div>
      </div>

      <Diario asin={asin} v={v} sel={diaSel} elegir={(d) => setDiaSel((s) => (s === d ? null : d))} />
    </div>
  )
}

function BotonIcono({ onClick, icono: Icono, children }: { onClick: () => void; icono: LucideIcon; children: ReactNode }) {
  return <button onClick={onClick} className="flex h-[34px] items-center gap-1.5 rounded-[10px] border border-white/[0.08] bg-white/[0.03] px-2.5 text-[12px] font-semibold text-[var(--ls-t2)] transition hover:border-white/20 hover:text-[var(--ls-t1)]"><Icono size={14} />{children}</button>
}

/** El tirador de la derecha de cada nodo: dice cuántos cuelgan y gira al desplegar */
function Tirador({ abierto, n, color, onClick }: { abierto: boolean; n?: number; color: string; onClick: () => void }) {
  return (
    <button onClick={(e) => { e.stopPropagation(); onClick() }} className="absolute -right-3 top-1/2 z-10 grid h-6 min-w-6 -translate-y-1/2 place-items-center rounded-full border bg-[#15171B] px-1 text-[10.5px] font-bold tabular-nums text-[var(--ls-t1)] shadow-[0_4px_14px_rgba(0,0,0,.5)] transition hover:scale-110" style={{ borderColor: abierto ? color : 'rgba(255,255,255,.18)' }}>
      {abierto || n == null ? <motion.span animate={{ rotate: abierto ? 90 : 0 }} transition={{ type: 'spring', stiffness: 300, damping: 22 }} className="grid place-items-center"><ChevronRight size={13} strokeWidth={2.6} /></motion.span> : num(n)}
    </button>
  )
}
/* ---------------------------------------------------------------- movimiento: muelles, y ramas pegadas a sus cajas */
// Cada caja guarda su posición en valores vivos que se mueven con un muelle: arrancan y frenan suaves, y si pulsas a mitad
// siguen desde donde van, con su velocidad, sin saltar. Cada rama se dibuja en cada fotograma desde la posición VIVA de sus
// dos cajas, así que nunca se despega, se mueva lo que se mueva y a la velocidad que sea.
type Mov = { x: MotionValue<number>; y: MotionValue<number>; h: MotionValue<number>; o: MotionValue<number>; s: MotionValue<number>; w: number; padre: string | null; saliendo?: Promise<void>; parar?: () => void; fuera?: boolean }
type Almacen = Map<string, Mov>
// Casi crítico (amortiguación 0,92): sin rebote visible, arranca y frena suave y se asienta en ~0,6 s
const MUELLE = { type: 'spring' as const, stiffness: 130, damping: 21, mass: 1, restDelta: 0.15, restSpeed: 0.5 }

/** Crea (o recoloca, si ya había salido) la posición viva de una caja. Nace pegada al borde derecho de su padre. */
function asegurar(alm: Almacen, x: Puesto, porId: Map<string, Puesto>) {
  const pa = x.padre ? porId.get(x.padre) : undefined
  const dx = pa ? pa.x + pa.w - x.w * 0.4 : x.x, dy = pa ? pa.y + pa.h / 2 - x.h / 2 : x.y
  const m = alm.get(x.id)
  if (!m) { alm.set(x.id, { x: motionValue(dx), y: motionValue(dy), h: motionValue(x.h), o: motionValue(0), s: motionValue(0.92), w: x.w, padre: x.padre }); return }
  m.w = x.w; m.padre = x.padre
  if (m.fuera) { m.fuera = false; m.saliendo = undefined; m.x.jump(dx); m.y.jump(dy); m.h.jump(x.h); m.o.jump(0); m.s.jump(0.92) }
}

/** Recoger una caja: se mete en su padre siguiéndolo aunque él también se mueva. Caja y rama esperan a la misma salida. */
function salirDe(alm: Almacen, id: string): Promise<void> {
  const m = alm.get(id)
  if (!m || m.fuera) return Promise.resolve()
  if (m.saliendo) return m.saliendo
  for (const v of [m.x, m.y, m.h, m.o, m.s]) v.stop()
  const x0 = m.x.get(), y0 = m.y.get(), o0 = m.o.get(), s0 = m.s.get()
  m.saliendo = new Promise<void>((fin) => {
    const c = animate(0, 1, {
      duration: 0.36, ease: [0.4, 0, 0.2, 1],
      onUpdate: (t) => {
        const pa = m.padre ? alm.get(m.padre) : undefined
        const tx = pa ? pa.x.get() + pa.w * pa.s.get() - m.w * 0.4 : x0
        const ty = pa ? pa.y.get() + pa.h.get() / 2 - m.h.get() / 2 : y0
        m.x.set(x0 + (tx - x0) * t); m.y.set(y0 + (ty - y0) * t); m.o.set(o0 * (1 - t) * (1 - t)); m.s.set(s0 + (0.9 - s0) * t)
      },
      onComplete: () => { m.fuera = true; fin() },
    })
    m.parar = () => c.stop()
  })
  return m.saliendo
}

function Caja({ id, alm, x, y, h, w, z, retraso, escalon, luz, entrar, salir, children }: { id: string; alm: Almacen; x: number; y: number; h: number; w: number; z: number; retraso: number; escalon: number; luz: boolean; entrar: () => void; salir: () => void; children: ReactNode }) {
  const [m] = useState(() => alm.get(id)!)
  const [presente, quitar] = usePresence()
  useEffect(() => {
    if (!presente) { let vivo = true; salirDe(alm, id).then(() => vivo && quitar?.()); return () => { vivo = false } }
    // vuelve a desplegarse a mitad de recogerse: sigue desde donde va
    if (m.saliendo) { m.parar?.(); m.parar = undefined; m.saliendo = undefined }
    // al nacer, las hermanas salen una detrás de otra (en cascada); al recolocarse, todas a la vez
    const espera = retraso + (m.o.get() < 0.05 ? escalon : 0)
    const t = { ...MUELLE, delay: espera }
    animate(m.x, x, t); animate(m.y, y, t); animate(m.s, 1, t); animate(m.h, h, MUELLE)
    animate(m.o, 1, { duration: 0.45, delay: espera, ease: [0.25, 0.1, 0.25, 1] })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [presente, x, y, h])
  return (
    <motion.div className="absolute left-0 top-0" style={{ x: m.x, y: m.y, height: m.h, opacity: m.o, scale: m.s, originX: 0, originY: 0.5, width: w, zIndex: z }}
      onMouseEnter={entrar} onMouseLeave={salir}>
      <div className="h-full transition-opacity duration-300" style={{ opacity: luz ? 1 : 0.42 }}>{children}</div>
    </motion.div>
  )
}

function Enlace({ id, padre, alm, color, grosor, flujo, nivel, hoja, falta, luz, brillo }: { id: string; padre: string; alm: Almacen; color: string; grosor: number; flujo: number; nivel: number; hoja: boolean; falta: boolean; luz: boolean; brillo: boolean }) {
  const [pm] = useState(() => alm.get(padre)!)
  const [cm] = useState(() => alm.get(id)!)
  const [presente, quitar] = usePresence()
  useEffect(() => {
    if (presente) return
    let vivo = true; salirDe(alm, id).then(() => vivo && quitar?.()); return () => { vivo = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [presente])
  const d = useTransform(() => {
    const x1 = pm.x.get() + pm.w * pm.s.get(), y1 = pm.y.get() + pm.h.get() / 2
    const x2 = cm.x.get(), y2 = cm.y.get() + (hoja ? Math.min(cm.h.get(), ALTO.hoja) / 2 : cm.h.get() / 2)
    const c = Math.max(18, (x2 - x1) * 0.55)
    return `M ${x1.toFixed(1)} ${y1.toFixed(1)} C ${(x1 + c).toFixed(1)} ${y1.toFixed(1)} ${(x2 - c).toFixed(1)} ${y2.toFixed(1)} ${x2.toFixed(1)} ${y2.toFixed(1)}`
  })
  const idPath = `rama-${id.replace(/[^a-zA-Z0-9]/g, '_')}`
  const dur = nivel === 1 ? 2.8 : 2.2
  return (
    <g style={{ opacity: luz ? 1 : 0.18, transition: 'opacity .3s ease' }}>
      <motion.g style={{ opacity: cm.o }}>
        {brillo && <motion.path d={d} stroke={color} strokeWidth={grosor + 6} strokeOpacity={0.14} fill="none" strokeLinecap="round" />}
        <motion.path id={idPath} d={d} stroke={color} strokeOpacity={hoja ? 0.42 : 0.6} strokeWidth={grosor} fill="none" strokeLinecap="round" strokeDasharray={falta ? '3 5' : undefined} />
        {flujo > 0 && Array.from({ length: flujo }, (_, i) => (
          <circle key={i} r={nivel === 1 ? 2.6 : 2.1} fill={color} opacity={0.95}>
            <animateMotion dur={`${dur}s`} begin={`${(-i * dur) / flujo}s`} repeatCount="indefinite" calcMode="spline" keyTimes="0;1" keySplines="0.4 0 0.6 1"><mpath href={`#${idPath}`} /></animateMotion>
          </circle>
        ))}
      </motion.g>
    </g>
  )
}

const caparazon = 'relative h-full rounded-[14px] border border-white/[0.09] bg-[#14161A]/[0.92] shadow-[0_10px_30px_-12px_rgba(0,0,0,.8),inset_0_1px_0_rgba(255,255,255,.05)] transition-colors hover:border-white/[0.2]'

function NodoProducto({ p, v, camps, abierto, alternar }: { p: (typeof PRODUCTOS6)[number]; v: Ventana; camps: Camp[]; abierto: boolean; alternar: () => void }) {
  const gasto = camps.reduce((s, c) => s + c.gasto, 0), ventas = camps.reduce((s, c) => s + c.ventas, 0)
  const acos = ventas > 0 ? (gasto / ventas) * 100 : null
  const cambios = camps.reduce((s, c) => s + c.ramas.reduce((t, r) => t + (r.tipo === 'pensadas' ? 0 : r.hojas.length), 0), 0)
  return (
    <div onClick={alternar} className={cx(caparazon, 'cursor-pointer p-3')} style={{ borderColor: 'rgba(242,98,18,.45)' }}>
      <div className="flex items-center gap-2.5">
        <div className="grid h-11 w-11 shrink-0 place-items-center overflow-hidden rounded-[10px] bg-white"><Foto asin={p.asin} lado={40} redondo={0} /></div>
        <div className="min-w-0"><div className="truncate text-[14px] font-semibold">{p.nombre}</div><div className="text-[11px] text-[var(--ls-t4)]">{p.asin}</div></div>
      </div>
      <div className="mt-2.5 grid grid-cols-3 gap-1 text-[11px]">
        <div><div className="text-[var(--ls-t4)]">Ventas</div><div className="font-semibold tabular-nums">{eur(ventas)}</div></div>
        <div><div className="text-[var(--ls-t4)]">ACoS</div><div className="font-semibold tabular-nums" style={{ color: colorAcos(acos, p.acosObjetivo) }}>{acos == null ? '—' : pct(acos, 0)}</div></div>
        <div><div className="text-[var(--ls-t4)]">Cambios</div><div className="font-semibold tabular-nums">{num(cambios)}</div></div>
      </div>
      <div className="mt-1 text-[10.5px] text-[var(--ls-t4)]">{v >= 90 ? '30' : v} días</div>
      <Tirador abierto={abierto} color="#F26212" onClick={alternar} />
    </div>
  )
}

function NodoCampana({ c, abierto, alternar, abrirCampana, acosObjetivo }: { c: Camp; abierto: boolean; alternar: () => void; abrirCampana: (id: string) => void; acosObjetivo: number }) {
  const color = ACENTO_ROL[c.rol]
  if (c.falta) return (
    <div className="flex h-full items-center gap-3 rounded-[14px] border border-dashed border-white/15 px-3 text-[12px] text-[var(--ls-t4)]">
      <i className="h-8 w-[3px] rounded-full opacity-50" style={{ background: color }} /><div><div className="text-[13px] font-semibold text-[var(--ls-t3)]">{ROL_CORTO[c.rol]}</div>Este producto no la tiene</div>
    </div>
  )
  const n = c.ramas.reduce((s, r) => s + r.hojas.length, 0)
  return (
    <div onClick={() => c.ramas.length && alternar()} className={cx(caparazon, 'overflow-visible py-2.5 pl-4 pr-4', c.ramas.length > 0 && 'cursor-pointer')}>
      <i className="absolute bottom-3 left-0 top-3 w-[3px] rounded-r-full" style={{ background: color, boxShadow: `0 0 12px ${color}` }} />
      <div className="flex items-center justify-between gap-2">
        <span className="truncate text-[14px] font-semibold">{ROL_CORTO[c.rol]}</span>
        <button onClick={(e) => { e.stopPropagation(); abrirCampana(c.id.slice(1)) }} className="shrink-0 text-[11px] font-semibold text-[var(--ls-t4)] transition hover:text-[#FF8A3D]">Abrir ↗</button>
      </div>
      <div className="mt-1.5 grid grid-cols-3 gap-1 text-[11px]">
        <div><div className="text-[var(--ls-t4)]">Gasto</div><div className="font-semibold tabular-nums">{eur(c.gasto)}</div></div>
        <div><div className="text-[var(--ls-t4)]">Ventas</div><div className="font-semibold tabular-nums">{eur(c.ventas)}</div></div>
        <div><div className="text-[var(--ls-t4)]">ACoS</div><div className="font-semibold tabular-nums" style={{ color: colorAcos(c.acos, acosObjetivo) }}>{c.acos == null ? '—' : pct(c.acos, 0)}</div></div>
      </div>
      <div className="mt-1.5 flex items-center gap-2 truncate text-[10.5px] text-[var(--ls-t4)]">
        {c.presupuesto ? <span>presupuesto {num(c.presupuesto.de, 1)} → {num(c.presupuesto.a, 1)} {simbolo()}</span> : <span>{n ? `${num(n)} cambios` : 'sin cambios'}</span>}
        {c.entran > 0 && <span className="inline-flex items-center gap-0.5"><Sprout size={10} className="text-[#4ADE80]" />{c.entran} llega{c.entran > 1 ? 'n' : ''}</span>}
      </div>
      {c.ramas.length > 0 && <Tirador abierto={abierto} n={c.ramas.length} color={color} onClick={alternar} />}
    </div>
  )
}

function NodoRama({ r, abierto, alternar }: { r: Rama; abierto: boolean; alternar: () => void }) {
  const t = TIPOS[r.tipo]
  const sub = r.tipo === 'excluidas' ? (r.gasto > 0 ? `${eur2(r.gasto)} que gastaban` : 'sin gasto previo') : r.tipo === 'suben' ? `${eur(r.hojas.reduce((s, h) => s + (h.antes?.ventas ?? 0), 0))} que vendían` : r.tipo === 'pujas' ? `${r.bajan} bajan · ${r.suben} suben` : 'descartadas o caducadas'
  return (
    <div onClick={alternar} className={cx(caparazon, 'flex cursor-pointer items-center gap-2.5 pl-3 pr-6')}>
      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-[9px] border border-white/[0.08] bg-white/[0.04]"><t.icono size={15} strokeWidth={2.2} style={{ color: t.color }} /></span>
      <div className="min-w-0 flex-1"><div className="flex items-baseline justify-between gap-2"><span className="truncate text-[13px] font-semibold">{t.nombre}</span><span className="text-[15px] font-semibold tabular-nums">{num(r.hojas.length)}</span></div><div className="truncate text-[11px] text-[var(--ls-t4)]">{sub}</div></div>
      <Tirador abierto={abierto} color={t.color} onClick={alternar} />
    </div>
  )
}

function Resaltar({ texto, q }: { texto: string; q: string }) {
  const i = q ? texto.toLowerCase().indexOf(q) : -1
  if (i < 0) return <>{texto}</>
  return <>{texto.slice(0, i)}<mark className="rounded-[3px] bg-[#F26212]/30 px-[1px] text-[var(--ls-t1)]">{texto.slice(i, i + q.length)}</mark>{texto.slice(i + q.length)}</>
}

function NodoHoja({ h, abierta, alternar, q }: { h: Hoja; abierta: boolean; alternar: () => void; q: string }) {
  const t = TIPOS[h.tipo]
  const num_ = (x?: string) => Number((x ?? '').replace(',', '.'))
  const signo = h.tipo === 'pujas' ? (num_(h.a) < num_(h.de) ? '↓' : '↑') : t.signo
  return (
    <div onClick={alternar} className={cx('relative h-full cursor-pointer overflow-hidden rounded-[10px] border bg-[#14161A]/[0.88] transition-colors', abierta ? 'border-white/[0.22] shadow-[0_18px_40px_-14px_rgba(0,0,0,.9)]' : 'border-white/[0.07] hover:border-white/[0.18]')}>
      <div className="flex h-[36px] items-center gap-2 px-2.5 text-[12.5px]">
        <span className="w-3 shrink-0 text-center font-mono text-[13px] font-semibold" style={{ color: t.color }}>{signo}</span>
        <span className={cx('min-w-0 flex-1 truncate', h.tipo === 'pensadas' ? 'text-[var(--ls-t3)]' : 'text-[var(--ls-t1)]')}><Resaltar texto={h.texto} q={q} /></span>
        <span className="shrink-0 text-[11px] tabular-nums text-[var(--ls-t4)]">{h.dato}</span>
      </div>
      <AnimatePresence>
        {abierta && (
          <motion.div initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.2, delay: 0.08 }} className="border-t border-white/[0.06] px-3 pb-2.5 pt-2 text-[11.5px]">
            <div className="flex flex-wrap items-center gap-1.5 text-[var(--ls-t3)]">
              <Etiqueta color={t.color}>{h.tipo === 'pensadas' ? ESTADO[h.estado] ?? h.estado : t.nombre}</Etiqueta>
              {h.hacia && <Etiqueta color={ACENTO_ROL[h.hacia]}>a {ROL_CORTO[h.hacia]}</Etiqueta>}
              <span className="inline-flex items-center gap-1"><IconoQuien origen={h.quien} size={11} />{h.quien}</span>
              <span>· {new Date(h.fecha).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })}</span>
            </div>
            {h.antes ? (
              <div className="mt-2 grid grid-cols-4 gap-1 tabular-nums">
                {[['Clics', num(h.antes.clics)], ['Pedidos', num(h.antes.pedidos)], ['Gasto', eur2(h.antes.gasto)], ['Ventas', eur(h.antes.ventas)]].map(([k, val]) => <div key={k}><div className="text-[10px] text-[var(--ls-t4)]">{k}</div><div className="font-semibold text-[var(--ls-t1)]">{val}</div></div>)}
              </div>
            ) : h.tipo === 'pujas' && <div className="mt-2 text-[13px] font-semibold tabular-nums">{h.de} {simbolo()} → {h.a} {simbolo()}</div>}
            <div className="mt-2 line-clamp-2 leading-snug text-[var(--ls-t3)]" title={h.motivo}>{h.motivo}</div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

/* ---------------------------------------------------------------- el diario: qué se hizo cada día (pulsa un día para verlo en el árbol) */
function Diario({ asin, v, sel, elegir }: { asin: string; v: Ventana; sel: string | null; elegir: (d: string) => void }) {
  const porDia = new Map((DIARIOS6[asin] ?? []).map((d) => [d.dia, d]))
  const dias = fechasDe(Math.min(v, 30))
  const filas = dias.map((f) => {
    const r = porDia.get(f)?.resumen ?? {}
    return { f, partes: [
      { k: 'Excluidas', n: r.negativas ?? 0, color: TIPOS.excluidas.color },
      { k: 'Cosechas', n: r.cosechas ?? 0, color: TIPOS.suben.color },
      { k: 'Pujas', n: (r.pujasSuben ?? 0) + (r.pujasBajan ?? 0), color: TIPOS.pujas.color },
      { k: 'Presupuestos', n: (r.presupuestosSuben ?? 0) + (r.presupuestosBajan ?? 0), color: '#E0B341' },
    ] }
  })
  const max = Math.max(1, ...filas.map((x) => x.partes.reduce((s, y) => s + y.n, 0)))
  return (
    <div className={cx(T.tarjeta, 'p-4')}>
      <div className="flex items-center justify-between">
        <div><div className="text-[15px] font-semibold">Lo que hizo cada día</div><div className="text-[12px] text-[var(--ls-t4)]">Pulsa un día para ver en el árbol solo lo de ese día</div></div>
        <div className="flex items-center gap-3 text-[11px] text-[var(--ls-t3)]">
          {filas[0].partes.map((x) => <span key={x.k} className="flex items-center gap-1.5"><i className="h-2 w-2 rounded-[2px]" style={{ background: x.color }} />{x.k}</span>)}
          {sel && <button onClick={() => elegir(sel)} className="ml-2 flex items-center gap-1 rounded-[8px] border border-[#F26212]/50 px-2 py-0.5 font-semibold text-[var(--ls-t1)]">{new Date(`${sel}T12:00:00`).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })}<X size={12} /></button>}
        </div>
      </div>
      <div className="mt-3 flex h-[92px] items-end gap-[5px]">
        {filas.map((x, i) => {
          const total = x.partes.reduce((s, y) => s + y.n, 0)
          const elegido = sel === x.f
          return (
            <button key={x.f} disabled={!total} onClick={() => elegir(x.f)} title={`${new Date(`${x.f}T12:00:00`).toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' })}\n${x.partes.filter((y) => y.n).map((y) => `${y.k}: ${y.n}`).join('\n') || 'Sin cambios'}`}
              className={cx('group relative flex h-full flex-1 flex-col items-stretch justify-end rounded-[6px] px-[2px] transition', elegido ? 'bg-white/[0.07]' : 'hover:bg-white/[0.04]', sel && !elegido && 'opacity-40')}>
              <motion.div className="flex flex-col-reverse gap-[2px]" initial={{ height: 0 }} animate={{ height: `${(total / max) * 100}%` }} transition={{ duration: 0.5, delay: i * 0.012, ease: [0.16, 1, 0.3, 1] }}>
                {x.partes.filter((y) => y.n).map((y) => <i key={y.k} className="block w-full rounded-[3px]" style={{ background: y.color, flexGrow: y.n, minHeight: 3 }} />)}
              </motion.div>
              {!total && <i className="block h-[3px] w-full rounded-full bg-white/[0.08]" />}
            </button>
          )
        })}
      </div>
      <div className="mt-1.5 flex gap-[5px] text-[10px] text-[var(--ls-t4)]">
        {filas.map((x, i) => <span key={x.f} className="flex-1 text-center">{i % Math.ceil(filas.length / 10) === 0 || i === filas.length - 1 ? new Date(`${x.f}T12:00:00`).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' }) : ''}</span>)}
      </div>
    </div>
  )
}
