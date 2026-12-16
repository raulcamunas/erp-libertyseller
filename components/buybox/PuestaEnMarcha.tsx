'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { ArrowRight, CheckCircle2, ChevronDown, CircleAlert, CircleDashed, FlaskConical, Radar, Rocket, Sparkles, Target, Zap } from 'lucide-react'
import { toast } from 'sonner'
import { Boton } from '@/components/ui-ls/Boton'
import { mezcla } from '@/components/ui-ls/utilidades'
import { PERFILES, perfilActual, revisarCuenta, type Paso, type Perfil } from '@/lib/buybox/puesta-en-marcha'
import type { CuentaBB, FilaBB } from '@/lib/buybox/tipos-ui'
import { cx, entero, Interruptor, Pastilla } from './piezas'
import type { PestanaBB } from './BuyBoxApp'
import type { FiltroBB } from '@/lib/buybox/decisiones'

/**
 * PUESTA EN MARCHA DE UNA CUENTA (8 dic 2026). Lo que falta para encender el motor con garantías, paso a paso, y el botón para hacerlo:
 * elegir un perfil (prudente, equilibrado, agresivo o los ajustes de ahora), simular o activar, y encender el dinámico en todo lo que esté listo
 * (con coste de Ventas › Productos, comisiones y nada raro). Lo que una persona apagó a mano no se vuelve a encender.
 * Cuando la cuenta ya está en marcha se pliega en una línea.
 */
export function PuestaEnMarcha({ cliente, cuenta, filas, alCambiar, onIr, mostrarNombre }: {
  cliente: string
  cuenta: CuentaBB
  filas: FilaBB[]
  alCambiar: () => void
  onIr: (t: PestanaBB, inicial?: { filtro?: FiltroBB }) => void
  mostrarNombre?: boolean
}) {
  const c = cuenta.config
  const rev = useMemo(() => revisarCuenta(cuenta, filas), [cuenta, filas])
  const actual = perfilActual(c)
  const [perfil, setPerfil] = useState<Perfil | null>(actual)
  const [enviando, setEnviando] = useState<null | string>(null)
  const [confirmar, setConfirmar] = useState(false)
  const frenado = c.frenadoHasta != null && Date.parse(c.frenadoHasta) > Date.now()
  // En marcha = activo con productos en dinámico y sin freno. Antes también pedía 0 «por encender», y en una cuenta grande (Shoplamp: 802 listos
  // sin encender a propósito) el bloque entero ocupaba media pantalla cada día. Ahora se pliega igual y la línea avisa de los que quedan (16 dic 2026).
  const enMarcha = c.vigilar && c.modo === 'activo' && rev.dinamicos > 0 && !frenado
  const [abierta, setAbierta] = useState(!enMarcha)
  const hechos = rev.pasos.filter((p) => p.estado === 'hecho').length

  async function enviar(cuerpo: Record<string, unknown>, clave: string, ok: (j: { encendidos?: number }) => string) {
    setEnviando(clave)
    try {
      const r = await fetch('/api/buybox/puesta-en-marcha', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ cliente, connectionId: cuenta.connectionId, ...cuerpo }) })
      const j = await r.json().catch(() => null)
      if (!r.ok) throw new Error(j?.error ?? `Error ${r.status}`)
      toast.success(ok(j ?? {}))
      setConfirmar(false)
      alCambiar()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'No se ha podido')
    } finally {
      setEnviando(null)
    }
  }
  const conPerfil = perfil ? { perfil } : {}
  const nombrePerfil = perfil ? `el perfil ${PERFILES[perfil].nombre.toLowerCase()}` : 'tus ajustes de ahora'
  const afectados = rev.porEncender + rev.dinamicos

  // ---------- en marcha: una línea ----------
  if (enMarcha && !abierta) {
    return (
      <button type="button" onClick={() => setAbierta(true)} className="ls-aparecer flex w-full min-w-0 items-center gap-3 rounded-[14px] border px-4 py-3 text-left shadow-[var(--ls-sombra-1)] transition-colors hover:bg-[var(--ls-sup2)]" style={{ borderColor: mezcla('var(--ls-e-verde)', 30), background: `linear-gradient(90deg, ${mezcla('var(--ls-e-verde)', 9)}, transparent 60%), var(--ls-sup)` }}>
        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-[10px]" style={{ background: mezcla('var(--ls-e-verde)', 16), color: 'var(--ls-e-verde)' }}><Rocket className="h-4 w-4" /></span>
        <span className="min-w-0 flex-1 text-[13px] text-[var(--ls-t2)]">
          <b className="text-[var(--ls-t1)]">{mostrarNombre ? `${cuenta.nombre} · ` : ''}En marcha</b> · {entero(rev.dinamicos)} productos en dinámico · perfil {actual ? PERFILES[actual].nombre.toLowerCase() : 'a medida'}
          {c.autoDinamico && <> · enciende solo lo que vaya teniendo coste</>}
          {rev.apagadosAMano > 0 && <span className="text-[var(--ls-t4)]"> · {entero(rev.apagadosAMano)} apagados a mano</span>}
        </span>
        {rev.porEncender > 0 && (
          <span className="shrink-0 rounded-full px-2.5 py-1 text-[11.5px] font-medium" style={{ color: 'var(--ls-e-ambar)', background: mezcla('var(--ls-e-ambar)', 12) }} title="Tienen coste y comisiones pero no están en dinámico. Abre para encenderlos.">
            {entero(rev.porEncender)} listos por encender
          </span>
        )}
        <ChevronDown className="h-4 w-4 shrink-0 text-[var(--ls-t4)]" />
      </button>
    )
  }

  const color = frenado ? 'var(--ls-e-rojo)' : rev.listo ? 'var(--ls-mod-marketing)' : 'var(--ls-e-ambar)'
  return (
    <section className="ls-aparecer relative min-w-0 overflow-hidden rounded-[18px] border shadow-[var(--ls-sombra-1)]" style={{ borderColor: mezcla(color, 30), background: `radial-gradient(110% 140% at 0% 0%, ${mezcla(color, 12)} 0%, transparent 55%), var(--ls-sup)` }}>
      {/* ---------- cabecera ---------- */}
      <div className="flex min-w-0 flex-wrap items-start gap-4 px-5 pt-5">
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-[13px] border" style={{ background: mezcla(color, 15), borderColor: mezcla(color, 30), color }}><Rocket className="h-5 w-5" /></span>
        <div className="min-w-0 flex-1">
          <h3 className="text-[16px] font-semibold tracking-[-0.01em] text-[var(--ls-t1)]">Puesta en marcha{mostrarNombre ? ` · ${cuenta.nombre}` : ''}</h3>
          <p className="mt-0.5 text-[12.5px] leading-[1.5] text-[var(--ls-t3)]">
            {rev.bloqueo ?? (c.modo === 'activo' && rev.dinamicos > 0
              ? `Activo en ${entero(rev.dinamicos)} productos.${rev.porEncender ? ` Hay ${entero(rev.porEncender)} listos más sin encender.` : ''}`
              : `Todo listo: ${entero(rev.aptos)} productos con coste y comisiones. Elige cómo quieres competir y actívalo.`)}
          </p>
          <div className="mt-3 flex items-center gap-1.5" aria-label={`${hechos} de ${rev.pasos.length} pasos hechos`}>
            {rev.pasos.map((p) => <span key={p.id} className="h-1.5 flex-1 rounded-full" style={{ background: p.estado === 'hecho' ? 'var(--ls-e-verde)' : p.estado === 'aviso' ? 'var(--ls-e-ambar)' : 'var(--ls-sup3)' }} title={p.titulo} />)}
            <span className="ml-1 text-[11px] tabular-nums text-[var(--ls-t4)]">{hechos}/{rev.pasos.length}</span>
          </div>
        </div>
        {enMarcha && <Boton variante="fantasma" tamano="sm" onClick={() => setAbierta(false)}>Plegar</Boton>}
      </div>

      {/* ---------- cifras ---------- */}
      {c.vigilar && rev.conStock > 0 && (
        <div className="mt-4 grid grid-cols-2 gap-2 px-5 sm:grid-cols-4">
          <Mini etiqueta="Listos" valor={rev.aptos} nota={`de ${entero(rev.conStock)} con stock`} color="var(--ls-e-verde)" />
          <Mini etiqueta="Por encender" valor={rev.porEncender} nota={rev.apagadosAMano ? `${entero(rev.apagadosAMano)} ${rev.apagadosAMano === 1 ? 'apagado a mano no cuenta' : 'apagados a mano no cuentan'}` : 'listos y apagados'} color="var(--ls-mod-marketing)" />
          <Mini etiqueta="Buy Box a ganar" valor={rev.ganablesConMargen} nota="de los listos, la tiene otro y se gana con margen" color="var(--ls-e-cian)" icono={Target} />
          <Mini etiqueta="En dinámico" valor={rev.dinamicos} nota={c.modo === 'activo' ? 'cambiando precios' : 'en simulación'} color={c.modo === 'activo' ? 'var(--ls-e-verde)' : 'var(--ls-e-ambar)'} />
        </div>
      )}

      <div className="mt-4 grid min-w-0 gap-4 border-t border-[var(--ls-linea)] px-5 py-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
        {/* ---------- los pasos ---------- */}
        <ol className="min-w-0 space-y-2">
          {rev.pasos.map((p) => <PasoFila key={p.id} p={p} onIr={onIr} />)}
        </ol>

        {/* ---------- cómo competir y activar ---------- */}
        <div className="min-w-0 space-y-3">
          <p className="text-[11.5px] font-semibold uppercase tracking-[0.06em] text-[var(--ls-t4)]">Cómo competir</p>
          <div className="grid gap-2 sm:grid-cols-3">
            {(['prudente', 'equilibrado', 'agresivo'] as const).map((k) => {
              const on = perfil === k
              return (
                <button key={k} type="button" onClick={() => setPerfil(k)} aria-pressed={on} className={cx('min-w-0 rounded-[12px] border p-3 text-left transition-all', on ? 'shadow-[var(--ls-sombra-2)]' : 'hover:bg-[var(--ls-sup2)]')} style={on ? { borderColor: 'var(--ls-mod-marketing)', background: mezcla('var(--ls-mod-marketing)', 10) } : { borderColor: 'var(--ls-linea)' }}>
                  <span className="flex items-center gap-1.5 text-[13px] font-semibold text-[var(--ls-t1)]">
                    {k === 'agresivo' ? <Zap className="h-3.5 w-3.5 text-[var(--ls-mod-marketing)]" /> : k === 'prudente' ? <CircleDashed className="h-3.5 w-3.5 text-[var(--ls-t3)]" /> : <Sparkles className="h-3.5 w-3.5 text-[var(--ls-e-cian)]" />}
                    {PERFILES[k].nombre}
                    {actual === k && <span className="ml-auto text-[10.5px] font-medium text-[var(--ls-t4)]">ahora</span>}
                  </span>
                  <span className="mt-1 block text-[11.5px] leading-[1.4] text-[var(--ls-t3)]">{PERFILES[k].resumen}</span>
                </button>
              )
            })}
          </div>
          <button type="button" onClick={() => setPerfil(null)} aria-pressed={perfil == null} className={cx('text-[12px]', perfil == null ? 'font-medium text-[var(--ls-t1)]' : 'text-[var(--ls-t3)] hover:text-[var(--ls-t1)]')}>
            {perfil == null ? '● ' : '○ '}Mantener los ajustes de ahora{actual == null ? ' (a medida)' : ''}
          </button>
          {c.margenMinEur != null && perfil && <p className="text-[11.5px] text-[var(--ls-t4)]">La ganancia mínima de {c.margenMinEur} € por unidad se respeta: el perfil no la cambia.</p>}

          <div className="flex items-start justify-between gap-3 rounded-[12px] border border-[var(--ls-linea)] bg-[var(--ls-sup2)] px-3 py-2.5">
            <span className="min-w-0">
              <span className="block text-[12.5px] font-medium text-[var(--ls-t1)]">Encender solo lo que vaya teniendo coste</span>
              <span className="mt-0.5 block text-[11.5px] leading-[1.4] text-[var(--ls-t3)]">Cuando pongas el COGS de un producto en Ventas › Productos, el motor lo pone en dinámico él solo (cada 20 min). Lo apagado a mano se respeta.</span>
            </span>
            <Interruptor valor={c.autoDinamico} etiqueta="Encender solo lo que tenga coste" deshabilitado={enviando != null} onCambio={(v) => void enviar({ autoDinamico: v }, 'auto', () => (v ? 'Se encenderá solo lo que vaya teniendo coste' : 'Ya no se enciende nada solo'))} />
          </div>

          {!c.vigilar ? (
            <Boton variante="primario" icono={Radar} cargando={enviando === 'vigilar'} onClick={() => void enviar({ ...conPerfil, modo: 'simulacion' }, 'vigilar', () => 'Vigilando: en unos minutos llegan las primeras lecturas')}>
              Empezar a vigilar (no cambia precios)
            </Boton>
          ) : confirmar ? (
            <div className="rounded-[12px] border p-3" style={{ borderColor: mezcla('var(--ls-mod-marketing)', 45), background: mezcla('var(--ls-mod-marketing)', 8) }}>
              <p className="text-[13px] font-medium text-[var(--ls-t1)]">Va a cambiar precios de verdad en Amazon en {entero(afectados)} productos, con {nombrePerfil}.</p>
              <p className="mt-1 text-[12px] leading-[1.45] text-[var(--ls-t3)]">Siempre por encima del suelo (coste + comisiones + el margen mínimo), con los frenos del blindaje y el freno de emergencia si Amazon rechaza precios. Se puede volver a simulación en cualquier momento.</p>
              <div className="mt-2.5 flex flex-wrap gap-2">
                <Boton variante="primario" icono={Zap} cargando={enviando === 'activo'} onClick={() => void enviar({ ...conPerfil, modo: 'activo', encender: true }, 'activo', (j) => `Activo${j.encendidos ? `: ${entero(j.encendidos)} productos encendidos` : ''}. El motor actúa en el próximo minuto.`)}>Sí, activar</Boton>
                <Boton variante="fantasma" onClick={() => setConfirmar(false)}>Cancelar</Boton>
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap gap-2">
              <Boton variante="primario" icono={Zap} disabled={!rev.listo || enviando != null} onClick={() => setConfirmar(true)} title={rev.bloqueo ?? undefined}>
                {c.modo === 'activo' && rev.dinamicos > 0 ? (rev.porEncender ? `Encender ${entero(rev.porEncender)} más` : 'Aplicar el perfil') : 'Activar: cambia precios'}
              </Boton>
              {c.modo !== 'activo' && (
                <Boton icono={FlaskConical} disabled={!rev.listo || enviando != null} cargando={enviando === 'simulacion'} onClick={() => void enviar({ ...conPerfil, modo: 'simulacion', encender: true }, 'simulacion', (j) => `Simulando${j.encendidos ? ` en ${entero(j.encendidos)} productos` : ''}: lo que haría queda en el Registro`)}>
                  Simular primero
                </Boton>
              )}
              {c.modo === 'activo' && (
                <Boton variante="fantasma" icono={FlaskConical} disabled={enviando != null} cargando={enviando === 'volver'} onClick={() => void enviar({ modo: 'simulacion' }, 'volver', () => 'En simulación: ya no cambia precios')}>
                  Volver a simulación
                </Boton>
              )}
            </div>
          )}
        </div>
      </div>
    </section>
  )
}

function Mini({ etiqueta, valor, nota, color, icono: Icono }: { etiqueta: string; valor: number; nota: string; color: string; icono?: typeof Target }) {
  return (
    <div className="min-w-0 rounded-[12px] border px-3 py-2.5" style={{ borderColor: mezcla(color, 22), background: mezcla(color, 6) }}>
      <p className="flex items-center gap-1 text-[10.5px] font-semibold uppercase tracking-[0.06em] text-[var(--ls-t4)]">{Icono && <Icono className="h-3 w-3" style={{ color }} />}{etiqueta}</p>
      <p className="mt-0.5 text-[22px] font-semibold leading-tight tracking-[-0.02em] tabular-nums" style={{ color }}>{entero(valor)}</p>
      <p className="truncate text-[11px] text-[var(--ls-t4)]" title={nota}>{nota}</p>
    </div>
  )
}

function PasoFila({ p, onIr }: { p: Paso; onIr: (t: PestanaBB, inicial?: { filtro?: FiltroBB }) => void }) {
  const Icono = p.estado === 'hecho' ? CheckCircle2 : CircleAlert
  const color = p.estado === 'hecho' ? 'var(--ls-e-verde)' : p.estado === 'aviso' ? 'var(--ls-e-ambar)' : 'var(--ls-e-rojo)'
  const ir = p.estado !== 'hecho' && p.ir
  return (
    <li className="flex min-w-0 items-start gap-2.5">
      <Icono className="mt-[1px] h-4 w-4 shrink-0" style={{ color }} />
      <span className="min-w-0 flex-1">
        <span className="block text-[13px] font-medium text-[var(--ls-t1)]">{p.titulo}</span>
        <span className="block text-[11.5px] leading-[1.4] text-[var(--ls-t3)]">{p.detalle}</span>
      </span>
      {ir === 'ventas' ? (
        <Link href="/dashboard/ventas/productos" className="inline-flex shrink-0 items-center gap-1 text-[12px] text-[var(--ls-acc)] hover:underline">Ventas › Productos<ArrowRight className="h-3 w-3" /></Link>
      ) : ir ? (
        <button type="button" onClick={() => onIr(ir, ir === 'productos' && p.id === 'dudosos' ? { filtro: 'revisar' } : ir === 'productos' && p.id === 'amazon' ? { filtro: 'amazon' } : undefined)} className="inline-flex shrink-0 items-center gap-1 text-[12px] text-[var(--ls-acc)] hover:underline">{ir === 'ajustes' ? 'Ajustes' : 'Productos'}<ArrowRight className="h-3 w-3" /></button>
      ) : p.estado !== 'hecho' && p.id === 'modo' ? (
        <Pastilla tono="ambar">Simulación</Pastilla>
      ) : null}
    </li>
  )
}
