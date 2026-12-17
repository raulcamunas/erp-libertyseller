'use client'

import type { ReactNode } from 'react'
import { motion } from 'framer-motion'
import { Camera, Clock3, Globe2, ImageOff, MonitorOff, UserX } from 'lucide-react'
import { Avatar } from '@/components/ui-ls'
import { haceCuanto, mezcla } from '@/components/ui-ls/utilidades'
import { horaDeMs } from '@/lib/actividad/dia'
import type { PersonaDelEquipo, RespuestaEquipo } from '@/lib/tracker/lectura'
import { ORDEN_DE_ESTADO } from '@/lib/tracker/panel'
import { ACENTO, AnilloActividad, CAJA, colorActividad, dur, ESTADO, FONDO_CAJA, PildoraEstado } from './piezas'

/**
 * TRACKER · «EN DIRECTO»: una tarjeta por persona con su última captura, cómo está ahora, lo que tiene delante y su día
 * (trabajado, actividad y capturas). Arriba, el equipo entero de un vistazo. Pulsar una tarjeta abre su día.
 */

const entra = (i: number) => ({
  initial: { opacity: 0, y: 12 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: 0.45, delay: Math.min(i, 12) * 0.04, ease: [0.22, 1, 0.36, 1] as const },
})

export function EnDirecto({ datos, zona, esHoy, onPersona }: { datos: RespuestaEquipo; zona: string; esHoy: boolean; onPersona: (id: string) => void }) {
  const personas = [...datos.personas].sort((a, b) => ORDEN_DE_ESTADO[a.presencia.estado] - ORDEN_DE_ESTADO[b.presencia.estado] || b.resumen.trabajadoSeg - a.resumen.trabajadoSeg || a.nombre.localeCompare(b.nombre, 'es'))
  const cuenta = (e: keyof typeof ESTADO) => personas.filter((p) => p.presencia.estado === e).length
  const trabajadoTotal = personas.reduce((s, p) => s + p.resumen.trabajadoSeg, 0)
  const activos = personas.reduce((s, p) => s + p.resumen.activosSeg, 0)
  const pctEquipo = trabajadoTotal > 0 ? Math.round((100 * activos) / trabajadoTotal) : null

  return (
    <div className="space-y-4">
      <motion.section {...entra(0)} className={`${CAJA} p-5`} style={FONDO_CAJA}>
        <div aria-hidden className="pointer-events-none absolute -right-24 -top-24 h-64 w-64 rounded-full blur-3xl" style={{ background: mezcla(ACENTO, 16) }} />
        <div className="relative flex flex-wrap items-center gap-6">
          <AnilloActividad pct={pctEquipo} lado={96} grosor={8} etiqueta="actividad" />
          <div className="min-w-0 flex-1">
            <p className="text-[12px] font-semibold uppercase tracking-[0.08em]" style={{ color: ACENTO }}>
              {esHoy ? 'Ahora mismo' : 'Ese día'}
            </p>
            <h2 className="mt-1 text-[24px] font-semibold leading-tight tracking-[-0.02em] text-[var(--ls-t1)]">
              {esHoy ? (
                <>
                  {cuenta('trabajando')} {cuenta('trabajando') === 1 ? 'persona trabajando' : 'personas trabajando'}
                  <span className="text-[var(--ls-t3)]"> de {personas.length}</span>
                </>
              ) : (
                <>
                  {personas.filter((p) => p.resumen.conectadoSeg > 0).length} con horas<span className="text-[var(--ls-t3)]"> de {personas.length}</span>
                </>
              )}
            </h2>
            <p className="mt-1 text-[13px] text-[var(--ls-t3)]">
              {dur(trabajadoTotal)} trabajadas entre todos{esHoy && cuenta('inactivo') > 0 ? ` · ${cuenta('inactivo')} inactiv${cuenta('inactivo') === 1 ? 'a' : 'as'} ahora` : ''}
            </p>
          </div>
          {esHoy && (
            <div className="grid w-full grid-cols-4 gap-2 lg:w-auto">
              {(['trabajando', 'inactivo', 'parado', 'desconectado'] as const).map((e) => (
                <div key={e} className="min-w-0 rounded-[14px] border border-[var(--ls-linea)] bg-[var(--ls-sup2)] px-2.5 py-2 lg:min-w-[96px] lg:px-3">
                  <p className="text-[22px] font-semibold tabular-nums leading-none" style={{ color: cuenta(e) > 0 ? ESTADO[e].color : 'var(--ls-t4)' }}>
                    {cuenta(e)}
                  </p>
                  <p className="mt-1 truncate text-[11.5px] text-[var(--ls-t3)]">{ESTADO[e].texto}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </motion.section>

      {personas.length === 0 ? (
        <section className={`${CAJA} flex flex-col items-center gap-2 px-6 py-12 text-center`} style={FONDO_CAJA}>
          <MonitorOff className="h-8 w-8 text-[var(--ls-t4)]" />
          <p className="text-[15px] font-semibold text-[var(--ls-t1)]">Nadie ha entrado todavía en la app de Windows</p>
          <p className="max-w-md text-[13px] text-[var(--ls-t3)]">Cuando cada empleado la instale y entre con su correo y su contraseña del ERP, aparecerá aquí con su estado, sus horas y sus capturas.</p>
        </section>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
          {personas.map((p, i) => (
            <TarjetaPersona key={p.id} p={p} i={i + 1} zona={zona} ahora={datos.ahora} esHoy={esHoy} onClick={() => onPersona(p.id)} />
          ))}
        </div>
      )}

      {datos.sinApp.length > 0 && (
        <section className={`${CAJA} p-4`} style={FONDO_CAJA}>
          <div className="flex flex-wrap items-center gap-2">
            <span className="mr-1 inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-[var(--ls-t2)]">
              <UserX className="h-4 w-4 text-[var(--ls-t4)]" />
              Sin la app todavía
            </span>
            {datos.sinApp.map((p) => (
              <span key={p.id} className="inline-flex items-center gap-1.5 rounded-full border border-dashed border-[var(--ls-linea)] py-0.5 pl-0.5 pr-2.5 text-[12px] text-[var(--ls-t3)]">
                <Avatar nombre={p.nombre} tamano={20} />
                {p.nombre}
              </span>
            ))}
          </div>
        </section>
      )}
    </div>
  )
}

function TarjetaPersona({ p, i, zona, ahora, esHoy, onClick }: { p: PersonaDelEquipo; i: number; zona: string; ahora: number; esHoy: boolean; onClick: () => void }) {
  const { presencia, resumen } = p
  const color = esHoy ? ESTADO[presencia.estado].color : 'var(--ls-t3)'
  const ahoraDelante = presencia.dominio ?? presencia.app
  let linea: string
  if (!esHoy) linea = resumen.primeroMs ? `De ${horaDeMs(resumen.primeroMs, zona)} a ${horaDeMs(resumen.ultimoMs ?? resumen.primeroMs, zona)}` : 'Sin horas ese día'
  else if (presencia.estado === 'trabajando') linea = presencia.desdeMs ? `Desde las ${horaDeMs(presencia.desdeMs, zona)}` : 'Trabajando'
  else if (presencia.estado === 'inactivo') linea = presencia.desdeMs ? `Sin tocar nada desde las ${horaDeMs(presencia.desdeMs, zona)}` : 'Inactivo'
  else if (presencia.estado === 'parado') linea = 'Con la app abierta y el contador parado'
  else if (presencia.estado === 'desconectado') linea = presencia.ultimoContactoMs ? `Última señal ${haceCuanto(presencia.ultimoContactoMs, ahora)}` : 'Sin señal'
  else linea = 'Cerró la sesión de la app'

  return (
    // La entrada la mueve framer en el envoltorio; el botón de dentro sube al pasar por encima con CSS (si framer moviera el
    // botón, su transform pisaría el de la clase hover y la transición global de los botones lo retrasaría)
    <motion.div {...entra(i)} className="min-w-0">
    <button
      type="button"
      onClick={onClick}
      className={`${CAJA} group flex h-full w-full flex-col text-left transition-transform duration-200 hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ls-mod-personas)]`}
      style={FONDO_CAJA}
    >
      <div className="relative aspect-video w-full overflow-hidden border-b border-[var(--ls-linea)] bg-[var(--ls-sup3)]">
        {p.ultimaCaptura?.mini ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={p.ultimaCaptura.mini} alt={`Última captura de ${p.nombre}`} className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]" loading="lazy" />
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center gap-1.5 text-[var(--ls-t4)]">
            <ImageOff className="h-6 w-6" />
            <span className="text-[11.5px]">Sin capturas {esHoy ? 'hoy' : 'ese día'}</span>
          </div>
        )}
        <div className="absolute inset-x-0 top-0 flex items-start justify-between p-2.5">
          {esHoy ? <PildoraEstado estado={presencia.estado} pequena /> : <span />}
          {p.capturas > 0 && (
            <span className="inline-flex items-center gap-1 rounded-full bg-black/55 px-2 py-0.5 text-[10.5px] font-semibold text-white backdrop-blur">
              <Camera className="h-3 w-3" />
              {p.capturas}
            </span>
          )}
        </div>
        {p.ultimaCaptura && (
          <span className="absolute bottom-2 right-2.5 rounded-full bg-black/55 px-2 py-0.5 text-[10.5px] font-medium text-white backdrop-blur">{horaDeMs(p.ultimaCaptura.ms, zona)}</span>
        )}
      </div>

      <div className="flex flex-1 flex-col gap-3 p-4">
        <div className="flex min-w-0 items-center gap-2.5">
          <Avatar nombre={p.nombre} tamano={34} />
          <div className="min-w-0 flex-1">
            <p className="truncate text-[14px] font-semibold text-[var(--ls-t1)]">{p.nombre}</p>
            <p className="truncate text-[12px]" style={{ color }}>
              {linea}
            </p>
          </div>
        </div>

        {esHoy && (presencia.estado === 'trabajando' || presencia.estado === 'inactivo') && ahoraDelante && (
          <div className="flex min-w-0 items-center gap-2 rounded-[10px] bg-[var(--ls-sup2)] px-2.5 py-1.5 text-[12px] text-[var(--ls-t2)]">
            <Globe2 className="h-3.5 w-3.5 shrink-0 text-[var(--ls-t4)]" />
            <span className="truncate" title={presencia.titulo ?? undefined}>
              <b className="font-semibold text-[var(--ls-t1)]">{ahoraDelante}</b>
              {presencia.titulo ? <span className="text-[var(--ls-t3)]"> · {presencia.titulo}</span> : null}
            </span>
          </div>
        )}

        <div className="mt-auto grid grid-cols-3 gap-2">
          <Mini etiqueta="Trabajado" valor={dur(resumen.trabajadoSeg)} icono={<Clock3 className="h-3 w-3" />} />
          <Mini etiqueta="Actividad" valor={resumen.pct == null ? '—' : `${resumen.pct} %`} color={colorActividad(resumen.pct)} />
          <Mini etiqueta="Inactivo" valor={dur(resumen.inactivoSeg)} color={resumen.inactivoSeg >= 1800 ? 'var(--ls-e-ambar)' : undefined} />
        </div>
      </div>
    </button>
    </motion.div>
  )
}

function Mini({ etiqueta, valor, color, icono }: { etiqueta: string; valor: string; color?: string; icono?: ReactNode }) {
  return (
    <div className="min-w-0 rounded-[10px] bg-[var(--ls-sup2)] px-2 py-1.5">
      <p className="flex items-center gap-1 truncate text-[10.5px] text-[var(--ls-t4)]">
        {icono}
        {etiqueta}
      </p>
      <p className="truncate text-[13.5px] font-semibold tabular-nums" style={{ color: color ?? 'var(--ls-t1)' }}>
        {valor}
      </p>
    </div>
  )
}
