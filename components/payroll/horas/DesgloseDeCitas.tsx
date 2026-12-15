'use client'

import { CalendarCheck } from 'lucide-react'
import { Tarjeta } from '@/components/ui-ls'
import { COLOR_ESTADO } from '@/lib/estilo/denso'
import { CASILLAS_DE_CITA, tasaDeCualificacion, type DesgloseDeCitas } from '@/lib/payroll/citas'

/**
 * EL DESGLOSE DE LAS CITAS DEL CICLO: «de 10 agendadas, 7 cualificadas, 3 no presentadas» (lib/payroll/citas.ts).
 *
 *   · TarjetaDeCitas   en el panel de una persona («Mi ciclo»). La ve ella y quien la supervisa: son números, no dinero.
 *   · DesgloseCompacto en la fila de cada persona de la pestaña «Equipo».
 *
 * La barra reparte las agendadas por resultado con los mismos colores que las insignias de la Agenda (verde cualificada, violeta
 * semi, rojo no cualificada…). Una casilla a cero no se pinta en la barra, pero sí sale en la lista: «0 no presentadas» también dice algo.
 */

const porcentaje = (n: number) => `${Math.round(n * 100)} %`

function Barra({ d, alto = 8 }: { d: DesgloseDeCitas; alto?: number }) {
  if (d.agendadas === 0) return <span aria-hidden className="block w-full rounded-full bg-[var(--ls-sup3)]" style={{ height: alto }} />
  return (
    <span aria-hidden className="flex w-full overflow-hidden rounded-full bg-[var(--ls-sup3)]" style={{ height: alto }}>
      {CASILLAS_DE_CITA.filter((c) => d[c.id] > 0).map((c) => (
        <span key={c.id} className="h-full" style={{ width: `${(d[c.id] / d.agendadas) * 100}%`, background: COLOR_ESTADO[c.tono] }} />
      ))}
    </span>
  )
}

/** La frase que se lee en voz alta (lector de pantalla y `title`): «10 agendadas: 7 cualificadas, 3 no presentadas» */
export function textoDelDesglose(d: DesgloseDeCitas): string {
  if (d.agendadas === 0) return 'Ninguna cita agendada en este ciclo'
  const partes = CASILLAS_DE_CITA.filter((c) => d[c.id] > 0).map((c) => `${d[c.id]} ${c.nombre.toLowerCase()}`)
  return `${d.agendadas} ${d.agendadas === 1 ? 'agendada' : 'agendadas'}: ${partes.join(', ')}`
}

export function TarjetaDeCitas({ desglose: d, deQuien }: { desglose: DesgloseDeCitas; deQuien: string | null }) {
  const tasa = tasaDeCualificacion(d)
  return (
    <Tarjeta
      titulo="Citas del ciclo"
      subtitulo={deQuien ? `Las de ${deQuien}, por cómo salieron` : 'Las tuyas, por cómo salieron'}
      icono={CalendarCheck}
      acento="marca"
      indice={1}
      cuerpoClassName="p-4"
    >
      <div className="mb-3 flex items-end justify-between gap-3">
        <p className="leading-none">
          <span className="text-[30px] font-semibold tabular-nums text-[var(--ls-t1)]">{d.agendadas}</span>{' '}
          <span className="text-[13px] text-[var(--ls-t3)]">{d.agendadas === 1 ? 'agendada' : 'agendadas'}</span>
        </p>
        {tasa !== null && (
          <p className="text-right text-[12px] leading-tight text-[var(--ls-t3)]" title="Cualificadas y semi sobre las que ya tienen resultado (sin canceladas ni pendientes)">
            <span className="block text-[16px] font-semibold tabular-nums" style={{ color: COLOR_ESTADO.verde }}>
              {porcentaje(tasa)}
            </span>
            cualifican
          </p>
        )}
      </div>
      <Barra d={d} />
      <ul className="mt-3 grid grid-cols-2 gap-1.5" aria-label={textoDelDesglose(d)}>
        {CASILLAS_DE_CITA.map((c) => (
          <li key={c.id} title={c.nombre} className="flex items-center gap-1.5 rounded-[10px] border border-[var(--ls-linea)] bg-[var(--ls-sup2)] py-1.5 pl-2 pr-2.5">
            <span aria-hidden className="h-2 w-2 shrink-0 rounded-full" style={{ background: COLOR_ESTADO[c.tono] }} />
            <span className="min-w-0 flex-1 truncate text-[12px] tracking-[-0.005em] text-[var(--ls-t2)]">{c.nombre}</span>
            <span className={`text-[14px] font-semibold tabular-nums ${d[c.id] > 0 ? 'text-[var(--ls-t1)]' : 'text-[var(--ls-t4)]'}`}>{d[c.id]}</span>
          </li>
        ))}
      </ul>
    </Tarjeta>
  )
}

/** En una celda: el total, la barra y los números que no son cero con su color */
export function DesgloseCompacto({ desglose: d }: { desglose: DesgloseDeCitas }) {
  if (d.agendadas === 0) return <span className="text-[12px] text-[var(--ls-t4)]">Sin citas</span>
  return (
    <span className="inline-flex w-full min-w-[150px] max-w-[230px] flex-col gap-1" title={textoDelDesglose(d)}>
      <span className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 text-[12px]">
        <span className="font-semibold tabular-nums text-[var(--ls-t1)]">{d.agendadas}</span>
        {CASILLAS_DE_CITA.filter((c) => d[c.id] > 0).map((c) => (
          <span key={c.id} className="whitespace-nowrap tabular-nums" style={{ color: COLOR_ESTADO[c.tono] }}>
            {d[c.id]} {c.corto}
          </span>
        ))}
      </span>
      <Barra d={d} alto={4} />
      <span className="sr-only">{textoDelDesglose(d)}</span>
    </span>
  )
}
