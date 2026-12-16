'use client'

import { useMemo } from 'react'
import Link from 'next/link'
import { MotionConfig, motion } from 'framer-motion'
import { ArrowRight, CalendarRange, Truck } from 'lucide-react'
import { mezcla } from '@/components/ui-ls/utilidades'
import { COLOR_ESTADO } from '@/lib/estilo/denso'
import { llegadaDeEnvio, nombreDeEnvio, type AgendaRemesas, type LlegadaDeAgenda, type SalidaDeAgenda } from '@/lib/fba/hoy-cliente'
import { diasEntre, entero, fechaCorta, sumarDias } from '../formato'
import { cx } from '../comun/ui'

/**
 * LA AGENDA DE ENVÍOS DE TODOS LOS CLIENTES (arriba del panel de clientes de Remesas). Rehecha la noche del 16 dic 2026: una LÍNEA DE TIEMPO
 * de 4 semanas con una fila por cliente: el punto de cuándo tiene que salir su próximo envío y los camiones de lo que ya va de camino a
 * Amazon. Lo que va tarde se queda en la franja roja de la izquierda. En el móvil, una lista ordenada. Cada fila abre el «Hoy» del cliente.
 * Los datos los calcula `panelRemesas` (lib/fba/panel-clientes.ts) con la memoria de 3 min del resumen global.
 */

const RUTA = '/dashboard/remesas'
const ACENTO = 'var(--ls-mod-remesas)'
const DIAS = 28
const SUAVE = [0.22, 1, 0.36, 1] as const
/** Lo normal de que sale a que Amazon lo tiene (la agenda no lee los plazos de cada cliente): solo para avisar de los que van tarde */
const PLAZO_TIPICO = { transporte: 10, recepcion: 7 }
const DIAS_SEMANA = ['D', 'L', 'M', 'X', 'J', 'V', 'S']

type Tono = 'azul' | 'ambar' | 'rojo' | 'verde'
interface Fila {
  clienteId: string
  nombre: string
  emoji: string | null
  salida: SalidaDeAgenda | null
  llegadas: Array<LlegadaDeAgenda & { pos: number; texto: string; tono: Tono; retraso: number }>
}

const iniciales = (n: string) =>
  n
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join('')

const colorDeSalida = (dias: number) => (dias < 0 ? COLOR_ESTADO.rojo : dias <= 3 ? COLOR_ESTADO.ambar : dias <= 10 ? ACENTO : COLOR_ESTADO.verde)
const diaDeSemana = (iso: string) => new Date(`${iso}T12:00:00Z`).getUTCDay()

/** Posición en % del eje: la franja «tarde» ocupa 0–8 %, los 28 días el resto */
const TARDE = 8
const pos = (d: number) => (d < 0 ? TARDE / 2 : TARDE + 1 + (Math.min(d, DIAS) / DIAS) * (99 - TARDE - 1))

function Avatar({ nombre, emoji, color }: { nombre: string; emoji: string | null; color: string }) {
  return (
    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-[11px] text-[15px] font-semibold" style={{ background: mezcla(color, 14), color, boxShadow: `inset 0 0 0 1px ${mezcla(color, 22)}` }}>
      {emoji || iniciales(nombre)}
    </span>
  )
}

export function AgendaDeEnvios({ agenda, hoy }: { agenda: AgendaRemesas; hoy: string }) {
  const filas = useMemo(() => {
    const porCliente = new Map<string, Fila>()
    const fila = (x: { clienteId: string; nombre: string; emoji: string | null }) => {
      let f = porCliente.get(x.clienteId)
      if (!f) porCliente.set(x.clienteId, (f = { clienteId: x.clienteId, nombre: x.nombre, emoji: x.emoji, salida: null, llegadas: [] }))
      return f
    }
    for (const s of agenda.salidas) {
      const f = fila(s)
      if (!f.salida || s.salirAntesDe < f.salida.salirAntesDe) f.salida = s
    }
    for (const e of agenda.llegadas) {
      const ll = llegadaDeEnvio({ fechaEnvio: e.fechaEnvio ?? null, llegadaPrevista: e.llegadaPrevista, unidades: e.unidades, recibidas: e.recibidas }, hoy, PLAZO_TIPICO)
      const d = e.llegadaPrevista ? Math.max(0, diasEntre(hoy, e.llegadaPrevista)) : 0
      fila(e).llegadas.push({ ...e, pos: pos(d), ...ll })
    }
    const peorRetraso = (f: Fila) => Math.max(0, ...f.llegadas.map((x) => x.retraso))
    return [...porCliente.values()].sort((a, b) => {
      if (a.salida && b.salida) return a.salida.salirAntesDe.localeCompare(b.salida.salirAntesDe) || a.nombre.localeCompare(b.nombre, 'es')
      if (a.salida || b.salida) return a.salida ? -1 : 1
      return peorRetraso(b) - peorRetraso(a) || a.nombre.localeCompare(b.nombre, 'es')
    })
  }, [agenda, hoy])

  if (filas.length === 0) return null

  const tarde = agenda.salidas.filter((s) => s.dias < 0).length
  const enSieteDias = agenda.salidas.filter((s) => s.dias >= 0 && s.dias <= 7)
  const unidadesSemana = enSieteDias.reduce((n, s) => n + s.unidades, 0)
  const deCamino = agenda.llegadas.reduce((n, e) => n + Math.max(0, e.unidades - e.recibidas), 0)
  const llegadasTarde = filas.reduce((n, f) => n + f.llegadas.filter((e) => e.retraso > 2).length, 0)
  // Las guías del eje: cada lunes
  const lunes: number[] = []
  for (let d = 1; d <= DIAS; d++) if (diaDeSemana(sumarDias(hoy, d)) === 1) lunes.push(d)

  return (
    <MotionConfig reducedMotion="user">
      <section
        aria-label="Agenda de envíos"
        className="relative min-w-0 overflow-hidden rounded-[22px] border border-[var(--ls-linea)] shadow-[var(--ls-sombra-1)]"
        style={{ background: `radial-gradient(800px 260px at 0% 0%, ${mezcla(ACENTO, 9)}, transparent 60%), var(--ls-velo), var(--ls-sup)` }}
      >
        <header className="flex flex-wrap items-center justify-between gap-3 px-5 pt-5 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-[12px]" style={{ background: mezcla(ACENTO, 14), color: ACENTO, boxShadow: `inset 0 0 0 1px ${mezcla(ACENTO, 22)}` }}>
              <CalendarRange className="h-[18px] w-[18px]" aria-hidden />
            </span>
            <div className="min-w-0">
              <h2 className="text-[17px] font-semibold tracking-[-0.01em] text-[var(--ls-t1)]">Agenda de envíos</h2>
              <p className="text-[12.5px] text-[var(--ls-t3)]">Cuándo sale el próximo envío de cada cliente y lo que ya va de camino. Pulsa uno para ver su día.</p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {tarde > 0 && <Cifra color={COLOR_ESTADO.rojo} valor={tarde} texto={tarde === 1 ? 'va tarde' : 'van tarde'} vivo />}
            <Cifra color={COLOR_ESTADO.ambar} valor={enSieteDias.length} texto={`sale${enSieteDias.length === 1 ? '' : 'n'} en 7 días${unidadesSemana ? ` · ${entero(unidadesSemana)} uds.` : ''}`} />
            <Cifra color={COLOR_ESTADO.azul} valor={agenda.llegadas.length} texto={`de camino · ${entero(deCamino)} uds.${llegadasTarde ? ` · ${llegadasTarde} con retraso` : ''}`} />
          </div>
        </header>

        {/* ============ ESCRITORIO: la línea de tiempo ============ */}
        <div className="hidden px-6 pb-5 pt-5 md:block">
          <div className="grid grid-cols-[220px_minmax(0,1fr)] gap-x-5">
            <span />
            <div className="relative h-[34px]">
              <div className="absolute inset-y-0 left-0 rounded-[8px]" style={{ width: `${TARDE}%`, background: mezcla(COLOR_ESTADO.rojo, 10) }} />
              <span className="absolute left-0 top-[10px] text-center text-[10px] font-semibold uppercase tracking-[0.08em]" style={{ width: `${TARDE}%`, color: COLOR_ESTADO.rojo }}>
                Tarde
              </span>
              {Array.from({ length: DIAS + 1 }, (_, d) => {
                const fecha = sumarDias(hoy, d)
                const dia = diaDeSemana(fecha)
                const finde = dia === 0 || dia === 6
                return (
                  <span
                    key={d}
                    className={cx('absolute bottom-0 -translate-x-1/2 text-center text-[10px] tabular-nums', d === 0 ? 'font-bold' : 'text-[var(--ls-t4)]', finde && d !== 0 && 'opacity-50')}
                    style={{ left: `${pos(d)}%`, color: d === 0 ? ACENTO : undefined }}
                  >
                    <span className="block leading-none">{d === 0 ? 'HOY' : DIAS_SEMANA[dia]}</span>
                    <span className="mt-[3px] block leading-none">{Number(fecha.slice(8, 10))}</span>
                  </span>
                )
              })}
            </div>
          </div>

          <div className="relative mt-2">
            {/* Las guías verticales: la franja tarde, hoy y cada lunes */}
            <div aria-hidden className="pointer-events-none absolute inset-y-0 left-[240px] right-0">
              <div className="absolute inset-y-0 left-0 rounded-[10px]" style={{ width: `${TARDE}%`, background: mezcla(COLOR_ESTADO.rojo, 5) }} />
              {lunes.map((d) => (
                <span key={d} className="absolute inset-y-0 w-px bg-[var(--ls-linea)]" style={{ left: `${pos(d)}%` }} />
              ))}
              <span className="absolute inset-y-0 w-[2px] -translate-x-1/2 rounded-full" style={{ left: `${pos(0)}%`, background: `linear-gradient(${ACENTO}, ${mezcla(ACENTO, 10)})` }} />
            </div>
            <ul className="relative">
              {filas.map((f, i) => (
                <FilaTiempo key={f.clienteId} f={f} i={i} />
              ))}
            </ul>
          </div>
          <p className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 pl-[240px] text-[11px] text-[var(--ls-t4)]">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full border-2" style={{ borderColor: COLOR_ESTADO.ambar }} /> Tiene que salir
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Truck className="h-3.5 w-3.5" style={{ color: COLOR_ESTADO.azul }} aria-hidden /> Llega a Amazon (rojo si va con retraso)
            </span>
            <span>Las líneas finas son los lunes</span>
          </p>
        </div>

        {/* ============ MÓVIL: lista ============ */}
        <ul className="space-y-2 px-4 pb-4 pt-4 md:hidden">
          {filas.map((f) => (
            <FilaLista key={f.clienteId} f={f} />
          ))}
        </ul>
      </section>
    </MotionConfig>
  )
}

function Cifra({ color, valor, texto, vivo = false }: { color: string; valor: number; texto: string; vivo?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-[12px] text-[var(--ls-t2)]" style={{ background: mezcla(color, 10), boxShadow: `inset 0 0 0 1px ${mezcla(color, 24)}` }}>
      <span className="relative flex h-2 w-2">
        {vivo && <span className="absolute inline-flex h-full w-full animate-ping rounded-full opacity-60 motion-reduce:animate-none" style={{ background: color }} />}
        <span className="relative inline-flex h-2 w-2 rounded-full" style={{ background: color }} />
      </span>
      <b className="font-semibold tabular-nums text-[var(--ls-t1)]">{entero(valor)}</b>
      {texto}
    </span>
  )
}

/** Los camiones que caerían casi en el mismo sitio (p. ej. varios con retraso, todos en «hoy») se juntan en uno con el número encima */
const PESO_TONO: Record<Tono, number> = { verde: 0, azul: 1, ambar: 2, rojo: 3 }
function camionesDe(llegadas: Fila['llegadas']) {
  const grupos: Array<{ clave: string; pos: number; tono: Tono; envios: Fila['llegadas'] }> = []
  for (const e of [...llegadas].sort((a, b) => a.pos - b.pos)) {
    const g = grupos[grupos.length - 1]
    if (g && e.pos - g.pos < 2.2) {
      g.envios.push(e)
      if (PESO_TONO[e.tono] > PESO_TONO[g.tono]) g.tono = e.tono
    } else grupos.push({ clave: e.remesaId, pos: e.pos, tono: e.tono, envios: [e] })
  }
  return grupos
}

const enlaceHoy = (clienteId: string) => `${RUTA}?vista=cliente&cliente=${encodeURIComponent(clienteId)}&seccion=hoy`

function FilaTiempo({ f, i }: { f: Fila; i: number }) {
  const s = f.salida
  const color = s ? colorDeSalida(s.dias) : COLOR_ESTADO.azul
  const p = s ? pos(s.dias) : null
  const lejos = s ? s.dias > DIAS : false
  // La etiqueta del punto va a la derecha salvo cerca del final
  const etiquetaIzq = p != null && p > 80
  const retraso = Math.min(i, 14) * 0.035
  return (
    <motion.li
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, delay: retraso, ease: SUAVE }}
      className="group relative grid grid-cols-[220px_minmax(0,1fr)] items-center gap-x-5"
    >
      <Link href={enlaceHoy(f.clienteId)} className="absolute inset-0 rounded-[12px] transition-colors hover:bg-[var(--ls-sup2)]" aria-label={`Ver el día de ${f.nombre}`} />
      <div className="pointer-events-none relative flex min-w-0 items-center gap-3 py-2 pl-2">
        <Avatar nombre={f.nombre} emoji={f.emoji} color={color} />
        <span className="min-w-0">
          <span className="block truncate text-[13.5px] font-semibold text-[var(--ls-t1)]">{f.nombre}</span>
          <span className="block truncate text-[11.5px] text-[var(--ls-t3)]">
            {s ? `${entero(s.unidades)} uds. · antes del ${fechaCorta(s.salirAntesDe)}` : 'Sin envío pendiente'}
          </span>
        </span>
      </div>
      <div className="pointer-events-none relative h-[52px]">
        <div className="absolute inset-x-0 top-1/2 h-px -translate-y-1/2 bg-[var(--ls-linea)]" />
        {/* De hoy a la salida: la cuenta atrás */}
        {s && p != null && s.dias > 0 && (
          <motion.span
            className="absolute top-1/2 h-[4px] rounded-full"
            style={{ left: `${pos(0)}%`, y: '-50%', width: `${p - pos(0)}%`, background: `linear-gradient(90deg, ${mezcla(color, 10)}, ${mezcla(color, 75)})`, transformOrigin: 'left' }}
            initial={{ scaleX: 0 }}
            animate={{ scaleX: 1 }}
            transition={{ duration: 0.7, delay: 0.15 + retraso, ease: SUAVE }}
          />
        )}
        {camionesDe(f.llegadas).map((g) => {
          const c = COLOR_ESTADO[g.tono]
          return (
            <span
              key={g.clave}
              className="pointer-events-auto absolute top-1/2 grid h-[26px] w-[26px] -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full"
              style={{ left: `${g.pos}%`, background: 'var(--ls-sup)', boxShadow: `inset 0 0 0 1.5px ${mezcla(c, 60)}, 0 0 0 3px ${mezcla(c, 12)}` }}
              title={g.envios.map((e) => `${nombreDeEnvio(e.envio, e.fechaEnvio ?? null).titulo} · ${e.texto} · ${entero(e.recibidas)} de ${entero(e.unidades)} recibidas`).join('\n')}
            >
              <Truck className="h-[13px] w-[13px]" style={{ color: c }} aria-hidden />
              {g.envios.length > 1 && (
                <span className="absolute -right-1.5 -top-1.5 grid h-[15px] min-w-[15px] place-items-center rounded-full px-[3px] text-[9.5px] font-bold tabular-nums text-white" style={{ background: c }}>
                  {g.envios.length}
                </span>
              )}
            </span>
          )
        })}
        {s && p != null && (
          <motion.span
            className="absolute top-1/2 flex items-center gap-2"
            style={etiquetaIzq ? { right: `${100 - p}%`, y: '-50%', flexDirection: 'row-reverse', marginRight: -9 } : { left: `${p}%`, y: '-50%', marginLeft: -9 }}
            initial={{ opacity: 0, scale: 0.6 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ type: 'spring', stiffness: 380, damping: 22, delay: 0.35 + retraso }}
          >
            <span className="relative flex h-[18px] w-[18px] shrink-0">
              {s.dias <= 0 && <span className="absolute inline-flex h-full w-full animate-ping rounded-full opacity-50 motion-reduce:animate-none" style={{ background: color }} />}
              <span className="relative inline-flex h-[18px] w-[18px] rounded-full border-[3px]" style={{ borderColor: color, background: 'var(--ls-sup)', boxShadow: `0 0 12px ${mezcla(color, 55)}` }} />
            </span>
            <span className="whitespace-nowrap rounded-full px-2 py-[2px] text-[11px] font-semibold tabular-nums" style={{ color, background: mezcla(color, 13) }}>
              {s.dias < 0 ? `${-s.dias} d tarde` : s.dias === 0 ? 'Sale hoy' : lejos ? `el ${fechaCorta(s.salirAntesDe)} →` : `sale en ${s.dias} d`}
            </span>
          </motion.span>
        )}
      </div>
    </motion.li>
  )
}

function FilaLista({ f }: { f: Fila }) {
  const s = f.salida
  const color = s ? colorDeSalida(s.dias) : COLOR_ESTADO.azul
  const peor = [...f.llegadas].sort((a, b) => b.retraso - a.retraso)[0]
  return (
    <li>
      <Link href={enlaceHoy(f.clienteId)} className="flex min-w-0 items-center gap-3 rounded-[14px] border border-[var(--ls-linea)] bg-[var(--ls-sup2)] px-3 py-2.5">
        <Avatar nombre={f.nombre} emoji={f.emoji} color={color} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[13.5px] font-semibold text-[var(--ls-t1)]">{f.nombre}</span>
          <span className="block truncate text-[11.5px] text-[var(--ls-t3)]">
            {s ? `${entero(s.unidades)} uds. · antes del ${fechaCorta(s.salirAntesDe)}` : `${f.llegadas.length} envío${f.llegadas.length === 1 ? '' : 's'} de camino`}
          </span>
          {peor && (
            <span className="mt-0.5 flex items-center gap-1 text-[11px]" style={{ color: COLOR_ESTADO[peor.tono] }}>
              <Truck className="h-3 w-3" aria-hidden /> {peor.texto}
              {f.llegadas.length > 1 && <span className="text-[var(--ls-t4)]"> · +{f.llegadas.length - 1}</span>}
            </span>
          )}
        </span>
        {s ? (
          <span className="shrink-0 rounded-full px-2 py-[3px] text-[11px] font-semibold tabular-nums" style={{ color, background: mezcla(color, 13) }}>
            {s.dias < 0 ? `${-s.dias} d tarde` : s.dias === 0 ? 'Hoy' : `${s.dias} d`}
          </span>
        ) : (
          <ArrowRight className="h-4 w-4 shrink-0 text-[var(--ls-t4)]" aria-hidden />
        )}
      </Link>
    </li>
  )
}
