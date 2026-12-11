'use client'

import { useEffect, useId, useState, type ReactNode } from 'react'
import Link from 'next/link'
import { motion } from 'framer-motion'
import { ArrowRight, ArrowUpRight, BookOpenCheck, CheckCircle2, Coins, FileText, PackageOpen, Receipt, Truck, type LucideIcon } from 'lucide-react'
import { ACENTO } from '@/components/ui-ls'
import type { Apartado, ResumenDelInicio } from '@/lib/portal/logica'

type Clave = Apartado | 'remesas'
interface Puerta {
  clave: Clave
  href: string
  titulo: string
  texto: string
  icono: LucideIcon
  acento: 'personas' | 'cuentas' | 'marca' | 'remesas'
}

const PUERTAS: Record<Clave, Puerta> = {
  ventas: { clave: 'ventas', href: '/dashboard/mi-sellerboard', titulo: 'Ventas y beneficio', texto: 'Tus ventas, las tarifas de Amazon, la publicidad y el beneficio que te queda, al día y producto a producto.', icono: Coins, acento: 'cuentas' },
  facturas: { clave: 'facturas', href: '/dashboard/mis-facturas', titulo: 'Facturas', texto: 'Todas tus facturas, con lo pagado, lo pendiente y el PDF de cada una.', icono: Receipt, acento: 'marca' },
  informes: { clave: 'informes', href: '/dashboard/mis-informes', titulo: 'Informes', texto: 'El resumen de cada semana, el informe quincenal y el mensual de tu cuenta de Amazon.', icono: BookOpenCheck, acento: 'personas' },
  remesas: { clave: 'remesas', href: '/dashboard/remesas', titulo: 'Remesas FBA', texto: 'Tus envíos a los almacenes de Amazon: qué ha salido, qué ha llegado y qué falta.', icono: PackageOpen, acento: 'remesas' },
}

const iniciales = (t: string) =>
  t
    .split(/\s+/)
    .filter((p) => /^[\p{L}\p{N}]/u.test(p))
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join('') || 'LS'

const dinero = (v: number, moneda = 'EUR') => {
  try {
    return new Intl.NumberFormat('es-ES', { style: 'currency', currency: moneda, maximumFractionDigits: Math.abs(v) >= 1000 ? 0 : 2 }).format(v)
  } catch {
    return `${Math.round(v).toLocaleString('es-ES')} ${moneda}`
  }
}
const entero = (v: number) => Math.round(v).toLocaleString('es-ES')
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']
const fecha = (iso: string, conAno = false) => {
  const d = new Date(`${iso.slice(0, 10)}T12:00:00Z`)
  return `${d.getUTCDate()} ${MESES[d.getUTCMonth()].slice(0, 3)}${conAno ? ` ${d.getUTCFullYear()}` : ''}`
}
const NOMBRE_INFORME = { semanal: 'Resumen semanal', quincenal: 'Informe quincenal', mensual: 'Informe mensual' } as const
const periodoDeInforme = (tipo: keyof typeof NOMBRE_INFORME, desde: string, hasta: string) => {
  const d = new Date(`${desde}T12:00:00Z`)
  if (tipo === 'mensual') return `${MESES[d.getUTCMonth()].replace(/^./, (c) => c.toUpperCase())} ${d.getUTCFullYear()}`
  return `${fecha(desde)} – ${fecha(hasta, true)}`
}

/**
 * EL INICIO DE UN CLIENTE en el ERP (portal, migración 384). Rediseño del 11 dic 2026 (Raúl: «que los cuadrados ocupen la pantalla completa… veo mucho negro, muy
 * pobre»): ocupa todo el alto y el ancho, en mosaico (el primer apartado grande), y cada panel enseña algo vivo de lo suyo —la curva de ventas de 30 días, lo
 * pendiente de pago, el último informe, lo que va de camino a Amazon— que se lee de /api/portal/inicio después de pintar (la página sale al momento).
 * Remesas FBA sale si tiene algún cliente en fba_accesos (se da en Portal de clientes o en Gestión de usuarios).
 */
export function InicioDelPortal({ nombre, titulo, apartados, conRemesas, logo }: { nombre: string; titulo: string; apartados: Apartado[]; conRemesas: boolean; logo: string | null }) {
  const puertas = [...apartados.map((a) => PUERTAS[a]), ...(conRemesas ? [PUERTAS.remesas] : [])]
  const nombrePila = nombre.split(/\s+/)[0]
  const [resumen, setResumen] = useState<ResumenDelInicio | null>(null)
  const [cargando, setCargando] = useState(puertas.length > 0)
  useEffect(() => {
    if (!puertas.length) return
    let vivo = true
    fetch('/api/portal/inicio', { cache: 'no-store' })
      .then((r) => (r.ok ? (r.json() as Promise<ResumenDelInicio>) : null))
      .then((j) => {
        if (vivo) setResumen(j)
      })
      .catch(() => undefined)
      .finally(() => {
        if (vivo) setCargando(false)
      })
    return () => {
      vivo = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const hoy = new Date().toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' }).replace(/^./, (c) => c.toUpperCase())
  const n = puertas.length
  // El mosaico: con 3, el primero ocupa dos columnas y las dos filas; con 4, el primero y el último ocupan dos columnas (en diagonal)
  const rejilla = n >= 3 ? 'lg:grid-cols-3 lg:grid-rows-2' : n === 2 ? 'lg:grid-cols-2' : ''
  const sitio = (i: number) => {
    if (n === 3) return i === 0 ? 'lg:col-span-2 lg:row-span-2' : ''
    if (n >= 4) return i === 0 || i === 3 ? 'lg:col-span-2' : ''
    return ''
  }
  const grande = (i: number) => (n === 3 && i === 0) || n <= 2

  return (
    <div className="flex w-full flex-col gap-4 lg:min-h-[calc(100dvh-4rem)]">
      {/* La cabecera: su logo, el saludo y el día */}
      <motion.section
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
        className="relative overflow-hidden rounded-[26px] border border-[var(--ls-linea)] px-6 py-6 sm:px-8 sm:py-7"
        style={{ background: 'linear-gradient(120deg, var(--ls-sup) 0%, var(--ls-sup) 45%, color-mix(in srgb, #F26212 10%, var(--ls-sup)) 100%)' }}
      >
        <span aria-hidden className="pointer-events-none absolute -right-24 -top-40 h-[420px] w-[520px] rounded-full blur-[90px]" style={{ background: 'radial-gradient(circle, rgba(242,98,18,0.32), transparent 70%)' }} />
        <span
          aria-hidden
          className="pointer-events-none absolute inset-0 opacity-[0.55]"
          style={{
            backgroundImage: 'radial-gradient(color-mix(in srgb, var(--ls-t4) 35%, transparent) 1px, transparent 1px)',
            backgroundSize: '18px 18px',
            maskImage: 'linear-gradient(100deg, transparent 30%, black 100%)',
            WebkitMaskImage: 'linear-gradient(100deg, transparent 30%, black 100%)',
          }}
        />
        <div className="relative flex flex-col gap-5 sm:flex-row sm:items-center sm:gap-7">
          {logo ? (
            <span className="flex h-[84px] min-w-[84px] max-w-[240px] shrink-0 items-center justify-center rounded-[20px] bg-white px-4 py-3 shadow-[0_10px_30px_-12px_rgba(0,0,0,0.6)] sm:h-[96px]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={logo} alt={titulo} className="h-full w-auto max-w-[200px] object-contain" />
            </span>
          ) : (
            <span
              className="flex h-[84px] w-[84px] shrink-0 items-center justify-center rounded-[20px] text-[32px] font-bold tracking-[-0.03em] text-white shadow-[0_10px_30px_-12px_rgba(242,98,18,0.7)] sm:h-[96px] sm:w-[96px] sm:text-[36px]"
              style={{ background: 'linear-gradient(135deg, #F26212 0%, #FF8A3D 100%)' }}
              aria-hidden
            >
              {iniciales(titulo)}
            </span>
          )}
          <div className="min-w-0 flex-1">
            <p className="truncate text-[12px] font-semibold uppercase tracking-[0.14em] text-[#FF8A3D]">{titulo}</p>
            <h1 className="mt-1 text-[30px] font-semibold leading-[1.05] tracking-[-0.03em] text-[var(--ls-t1)] sm:text-[40px]">Hola, {nombrePila}</h1>
          </div>
          <div className="relative hidden shrink-0 text-right md:block">
            <p className="text-[13px] font-medium text-[var(--ls-t2)]">{hoy}</p>
            <p className="mt-1 inline-flex items-center gap-1.5 text-[12px] text-[var(--ls-t3)]">
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#22C55E] opacity-60" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-[#22C55E]" />
              </span>
              Tu cuenta, al día
            </p>
          </div>
        </div>
      </motion.section>

      {n === 0 ? (
        <div className="flex flex-1 items-center justify-center rounded-[22px] border border-dashed border-[var(--ls-linea)] bg-[var(--ls-sup)] px-5 py-14 text-center text-[14px] text-[var(--ls-t3)]">
          Todavía no tienes nada activado. Lo pondremos en marcha en breve.
        </div>
      ) : (
        <div className={`grid flex-1 grid-cols-1 gap-4 ${rejilla}`}>
          {puertas.map((p, i) => (
            <Panel
              key={p.clave}
              // Remesas de un cliente que solo mira: ve su stock y sus ventas, no los envíos
              p={p.clave === 'remesas' && resumen?.remesas?.soloMirar ? { ...p, texto: 'Lo que tienes en los almacenes de Amazon y a qué ritmo se vende.' } : p}
              indice={i}
              className={sitio(i)}
              grande={grande(i)}
            >
              <Vivo clave={p.clave} resumen={resumen} cargando={cargando} grande={grande(i)} />
            </Panel>
          ))}
        </div>
      )}
    </div>
  )
}

function Panel({ p, indice, className, grande, children }: { p: Puerta; indice: number; className: string; grande: boolean; children: ReactNode }) {
  const c = ACENTO[p.acento]
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45, delay: 0.08 + indice * 0.06, ease: [0.22, 1, 0.36, 1] }}
      className={`min-h-[260px] ${className}`}
    >
      <Link
        href={p.href}
        aria-label={p.titulo}
        className="group relative flex h-full flex-col overflow-hidden rounded-[24px] border p-6 outline-none transition-all duration-300 hover:-translate-y-[3px] focus-visible:ring-2 focus-visible:ring-[#F26212]/70 sm:p-7"
        style={{
          borderColor: `color-mix(in srgb, ${c} 26%, var(--ls-linea))`,
          background: `radial-gradient(120% 90% at 0% 0%, color-mix(in srgb, ${c} 20%, var(--ls-sup)) 0%, var(--ls-sup) 55%), var(--ls-sup)`,
          ['--acento' as string]: c,
        }}
      >
        {/* La rejilla de puntos y el brillo del color del apartado */}
        <span
          aria-hidden
          className="pointer-events-none absolute inset-0 opacity-40"
          style={{
            backgroundImage: `radial-gradient(color-mix(in srgb, ${c} 30%, transparent) 1px, transparent 1px)`,
            backgroundSize: '20px 20px',
            maskImage: 'radial-gradient(80% 70% at 100% 100%, black, transparent)',
            WebkitMaskImage: 'radial-gradient(80% 70% at 100% 100%, black, transparent)',
          }}
        />
        <span aria-hidden className="pointer-events-none absolute -bottom-24 -right-16 h-[280px] w-[280px] rounded-full opacity-60 blur-[70px] transition-opacity duration-500 group-hover:opacity-100" style={{ background: `radial-gradient(circle, color-mix(in srgb, ${c} 45%, transparent), transparent 70%)` }} />
        <span aria-hidden className="pointer-events-none absolute inset-0 rounded-[24px] opacity-0 transition-opacity duration-300 group-hover:opacity-100" style={{ boxShadow: `inset 0 0 0 1px color-mix(in srgb, ${c} 60%, transparent), 0 24px 60px -30px ${c}` }} />
        <p.icono aria-hidden className={`pointer-events-none absolute -right-8 opacity-[0.06] transition-transform duration-500 group-hover:-rotate-6 group-hover:scale-110 ${grande ? '-top-6 h-[260px] w-[260px]' : '-top-4 h-[180px] w-[180px]'}`} style={{ color: c }} strokeWidth={1.3} />

        {/* Arriba: el icono, el nombre y la flecha */}
        <div className="relative flex items-start gap-4">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[15px] transition-transform duration-300 group-hover:scale-105" style={{ background: `color-mix(in srgb, ${c} 18%, transparent)`, color: c, boxShadow: `inset 0 0 0 1px color-mix(in srgb, ${c} 34%, transparent)` }}>
            <p.icono className="h-[22px] w-[22px]" aria-hidden />
          </span>
          <div className="min-w-0 flex-1">
            <span className={`block font-semibold tracking-[-0.02em] text-[var(--ls-t1)] ${grande ? 'text-[24px]' : 'text-[20px]'}`}>{p.titulo}</span>
            <span className="mt-1 block max-w-[520px] text-[13px] leading-[1.5] text-[var(--ls-t3)]">{p.texto}</span>
          </div>
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border transition-all duration-300" style={{ borderColor: `color-mix(in srgb, ${c} 35%, transparent)`, color: c }}>
            <ArrowUpRight className="h-[18px] w-[18px] transition-transform duration-300 group-hover:rotate-45" aria-hidden />
          </span>
        </div>

        {/* Lo vivo del apartado, abajo */}
        <div className="relative mt-6 flex flex-1 flex-col justify-end">{children}</div>
      </Link>
    </motion.div>
  )
}

/** Un trozo gris que late mientras llegan las cifras */
function Hueco({ ancho, alto = 14 }: { ancho: number | string; alto?: number }) {
  return <span className="block animate-pulse rounded-full bg-[color-mix(in_srgb,var(--ls-t4)_22%,transparent)]" style={{ width: ancho, height: alto }} />
}

function Cifra({ valor, etiqueta, grande }: { valor: string; etiqueta: string; grande?: boolean }) {
  return (
    <div className="min-w-0">
      <div className={`font-semibold leading-none tracking-[-0.03em] text-[var(--ls-t1)] ${grande ? 'text-[44px] sm:text-[52px]' : 'text-[34px]'}`}>{valor}</div>
      <div className="mt-2 text-[12.5px] text-[var(--ls-t3)]">{etiqueta}</div>
    </div>
  )
}

function Chip({ children, tono = 'acento' }: { children: ReactNode; tono?: 'acento' | 'verde' | 'ambar' | 'gris' }) {
  const color = tono === 'verde' ? '#22C55E' : tono === 'ambar' ? '#F59E0B' : tono === 'gris' ? 'var(--ls-t2)' : 'var(--acento)'
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[12px] font-semibold" style={{ color, background: `color-mix(in srgb, ${color} 13%, transparent)` }}>
      {children}
    </span>
  )
}

function Entrar() {
  return (
    <span className="inline-flex items-center gap-1.5 text-[13px] font-semibold" style={{ color: 'var(--acento)' }}>
      Entrar <ArrowRight className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-1" aria-hidden />
    </span>
  )
}

function Vivo({ clave, resumen, cargando, grande }: { clave: Clave; resumen: ResumenDelInicio | null; cargando: boolean; grande: boolean }) {
  if (cargando)
    return (
      <div className="space-y-3">
        <Hueco ancho="42%" alto={grande ? 40 : 30} />
        <Hueco ancho="60%" />
        {grande && <div className="mt-4 h-[120px] animate-pulse rounded-[14px] bg-[color-mix(in_srgb,var(--ls-t4)_10%,transparent)]" />}
      </div>
    )

  if (clave === 'ventas') {
    const v = resumen?.ventas
    if (!v) return <Entrar />
    const cambio = v.antes > 0 ? v.total / v.antes - 1 : null
    const mejor = v.serie.reduce((m, x, i) => (x > v.serie[m] ? i : m), 0)
    const diaMejor = new Date(Date.parse(`${v.desde}T12:00:00Z`) + mejor * 86_400_000).toISOString().slice(0, 10)
    return (
      <div className="flex flex-1 flex-col justify-end gap-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="flex flex-wrap items-end gap-x-10 gap-y-3">
            <Cifra valor={dinero(v.total, v.moneda)} etiqueta={`Vendido en los últimos 30 días · ${entero(v.unidades)} ${v.unidades === 1 ? 'unidad' : 'unidades'}`} grande={grande} />
            {grande && v.total > 0 && (
              <>
                <Cifra valor={dinero(v.total / v.serie.length, v.moneda)} etiqueta="De media al día" />
                <Cifra valor={dinero(v.serie[mejor], v.moneda)} etiqueta={`El mejor día, el ${fecha(diaMejor)}`} />
              </>
            )}
          </div>
          {cambio != null && cambio >= 0.01 && <Chip tono="verde">▲ {Math.round(cambio * 100).toLocaleString('es-ES')} % frente a los 30 días anteriores</Chip>}
        </div>
        <Curva serie={v.serie} alto={grande ? 170 : 90} />
        <div className="flex items-center justify-between text-[11.5px] text-[var(--ls-t3)]">
          <span>{fecha(v.desde)}</span>
          <Entrar />
          <span>{fecha(v.hasta)}</span>
        </div>
      </div>
    )
  }

  if (clave === 'facturas') {
    const f = resumen?.facturas
    if (!f) return <Entrar />
    return (
      <div className="flex flex-col gap-4">
        {f.pendiente > 0.004 ? (
          <Cifra valor={dinero(f.pendiente, f.moneda)} etiqueta={`Pendiente de pago · ${f.porPagar} ${f.porPagar === 1 ? 'factura' : 'facturas'}`} grande={grande} />
        ) : (
          <div className="flex items-center gap-3">
            <CheckCircle2 className="h-9 w-9 shrink-0 text-[#22C55E]" aria-hidden />
            <Cifra valor="Todo pagado" etiqueta={`${f.total} ${f.total === 1 ? 'factura' : 'facturas'} en total`} />
          </div>
        )}
        <div className="flex flex-wrap items-center gap-2">
          {f.vencidas > 0 && <Chip tono="ambar">{f.vencidas === 1 ? '1 vencida' : `${f.vencidas} vencidas`}</Chip>}
          {f.ultima && (
            <Chip tono="gris">
              <FileText className="h-3.5 w-3.5" aria-hidden /> Última: {f.ultima.numero} · {fecha(f.ultima.fecha)} · {dinero(f.ultima.importe, f.ultima.moneda)}
            </Chip>
          )}
        </div>
        <Entrar />
      </div>
    )
  }

  if (clave === 'informes') {
    const x = resumen?.informes
    const u = x?.ultimo
    if (!x || !u) return <Entrar />
    return (
      <div className="flex flex-col gap-4">
        <div className="flex items-center gap-4">
          {/* Una hoja con el color del apartado */}
          <span aria-hidden className="relative flex h-[74px] w-[58px] shrink-0 flex-col gap-1.5 rounded-[8px] border bg-[var(--ls-sup2)] p-2 shadow-[0_12px_24px_-14px_rgba(0,0,0,0.6)]" style={{ borderColor: 'color-mix(in srgb, var(--acento) 40%, var(--ls-linea))' }}>
            <span className="h-1.5 w-full rounded-full" style={{ background: 'var(--acento)' }} />
            <span className="h-1 w-4/5 rounded-full bg-[color-mix(in_srgb,var(--ls-t4)_40%,transparent)]" />
            <span className="h-1 w-3/5 rounded-full bg-[color-mix(in_srgb,var(--ls-t4)_40%,transparent)]" />
            <span className="mt-auto flex items-end gap-[3px]">
              {[40, 65, 50, 85].map((h, i) => (
                <span key={i} className="w-2 rounded-[2px]" style={{ height: h / 5, background: i === 3 ? 'var(--acento)' : 'color-mix(in srgb, var(--ls-t4) 50%, transparent)' }} />
              ))}
            </span>
          </span>
          <div className="min-w-0">
            <p className="text-[11.5px] font-semibold uppercase tracking-[0.1em]" style={{ color: 'var(--acento)' }}>
              El último
            </p>
            <p className="mt-0.5 truncate text-[20px] font-semibold tracking-[-0.02em] text-[var(--ls-t1)]">{NOMBRE_INFORME[u.tipo]}</p>
            <p className="text-[13px] text-[var(--ls-t2)]">{periodoDeInforme(u.tipo, u.desde, u.hasta)}</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {u.publicado && <Chip tono="gris">Publicado el {fecha(u.publicado)}</Chip>}
          <Chip tono="gris">
            {x.total} {x.total === 1 ? 'informe' : 'informes'} en total
          </Chip>
        </div>
        <Entrar />
      </div>
    )
  }

  const r = resumen?.remesas
  if (!r) return <Entrar />
  if (r.soloMirar) {
    const st = r.stock
    if (!st) return <Entrar />
    return (
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-end gap-x-8 gap-y-3">
          <Cifra valor={entero(st.vendibles)} etiqueta={`Unidades listas para vender en Amazon · ${entero(st.referencias)} ${st.referencias === 1 ? 'referencia' : 'referencias'}`} grande={grande} />
          {st.vendidas30 > 0 && <Cifra valor={entero(st.vendidas30)} etiqueta="Vendidas en los últimos 30 días" />}
          {st.entrante > 0 && <Cifra valor={entero(st.entrante)} etiqueta="De camino a Amazon" />}
        </div>
        <Entrar />
      </div>
    )
  }
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end gap-x-8 gap-y-3">
        {r.enCamino > 0 ? (
          <Cifra valor={entero(r.enCamino)} etiqueta={`${r.enCamino === 1 ? 'Remesa de camino' : 'Remesas de camino'} a Amazon${r.unidadesEnCamino ? ` · ${entero(r.unidadesEnCamino)} unidades` : ''}`} grande={grande} />
        ) : (
          <Cifra valor={entero(r.enElAno)} etiqueta={`${r.enElAno === 1 ? 'Remesa enviada' : 'Remesas enviadas'} en el último año`} grande={grande} />
        )}
        {r.preparando > 0 && <Cifra valor={entero(r.preparando)} etiqueta="En preparación" />}
      </div>
      {r.ultima && (
        <div className="flex items-center gap-3 rounded-[14px] border border-[var(--ls-linea)] bg-[color-mix(in_srgb,var(--ls-sup2)_70%,transparent)] px-3.5 py-2.5">
          <Truck className="h-5 w-5 shrink-0" style={{ color: 'var(--acento)' }} aria-hidden />
          <div className="min-w-0 flex-1">
            <p className="truncate text-[13px] font-semibold text-[var(--ls-t1)]">{r.ultima.nombre || 'La última remesa'}</p>
            <p className="text-[12px] text-[var(--ls-t3)]">Salió el {fecha(r.ultima.fecha, true)}</p>
          </div>
          <Chip tono={r.ultima.estado === 'Recibida' ? 'verde' : 'acento'}>{r.ultima.estado}</Chip>
        </div>
      )}
      <Entrar />
    </div>
  )
}

/** La curva de ventas de 30 días: área con degradado del color del apartado y el último día marcado */
function Curva({ serie, alto }: { serie: number[]; alto: number }) {
  const id = useId().replace(/:/g, '')
  if (serie.length < 2 || !serie.some((v) => v > 0)) return <div className="flex-1" style={{ minHeight: alto }} />
  const W = 600
  const H = 100
  const max = Math.max(...serie) * 1.1 || 1
  const x = (i: number) => (i / (serie.length - 1)) * W
  const y = (v: number) => H - (v / max) * H
  const linea = serie.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ')
  const area = `${linea} L${W},${H} L0,${H} Z`
  const ultimo = serie.length - 1
  return (
    // Crece con el panel (en el mosaico de tres, el de ventas ocupa las dos filas): como poco `alto`
    <div className="relative flex-1" style={{ minHeight: alto }}>
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="absolute inset-0 h-full w-full overflow-visible" aria-hidden>
        <defs>
          <linearGradient id={`g${id}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--acento)" stopOpacity="0.45" />
            <stop offset="100%" stopColor="var(--acento)" stopOpacity="0" />
          </linearGradient>
        </defs>
        {[0.25, 0.5, 0.75].map((f) => (
          <line key={f} x1="0" x2={W} y1={H * f} y2={H * f} stroke="var(--ls-linea)" strokeDasharray="3 5" vectorEffect="non-scaling-stroke" />
        ))}
        <path d={area} fill={`url(#g${id})`} />
        <path d={linea} fill="none" stroke="var(--acento)" strokeWidth="2.25" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
      </svg>
      {/* El último día, fuera del SVG para que no se deforme */}
      <span
        className="absolute h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-[var(--ls-sup)]"
        style={{ left: `${(x(ultimo) / W) * 100}%`, top: `${(y(serie[ultimo]) / H) * 100}%`, background: 'var(--acento)', boxShadow: '0 0 0 4px color-mix(in srgb, var(--acento) 25%, transparent)' }}
      />
    </div>
  )
}
