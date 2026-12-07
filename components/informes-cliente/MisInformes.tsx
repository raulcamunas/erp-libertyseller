'use client'

import { useEffect, useMemo, useState } from 'react'
import { toast } from 'sonner'
import { ArrowLeft, BookOpenCheck, ChevronRight, Download, Loader2 } from 'lucide-react'
import { Boton, CabeceraDeModulo, EstadoVacio, Insignia, Segmentado } from '@/components/ui-ls'
import { COLOR_ESTADO } from '@/lib/estilo/denso'
import { periodoEnTexto, TITULO, type InformeCliente, type TipoInforme } from '@/lib/informes-cliente/tipos'
import type { FichaInforme } from '@/lib/informes-cliente/servidor'
import { InformeClienteDoc } from './InformeClienteDoc'
import { haceRato, imprimirInforme, NOMBRE_TIPO, pedir, TONO_TIPO } from './comun'

/**
 * «MIS INFORMES»: lo que ve un CLIENTE con su cuenta del ERP (rol 'cliente', migración 375). Sus informes publicados, lo último primero; al abrir uno se
 * ve entero e interactivo, y se descarga en PDF. Qué cuentas ve lo decide Informes Clientes › Accesos de clientes (y el filtro de /api/mis-informes).
 */
export function MisInformes() {
  const [lista, setLista] = useState<{ informes: FichaInforme[]; clientes: Array<{ id: string; nombre: string }> } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [tipo, setTipo] = useState<'todos' | TipoInforme>('todos')
  const [abierto, setAbierto] = useState<{ ficha: FichaInforme; d: InformeCliente | null; url: string } | null>(null)
  const [cargandoUno, setCargandoUno] = useState<string | null>(null)

  useEffect(() => {
    pedir<{ informes: FichaInforme[]; clientes: Array<{ id: string; nombre: string }> }>('/api/mis-informes')
      .then(setLista)
      .catch((e) => setError(e instanceof Error ? e.message : String(e)))
  }, [])

  const abrir = async (f: FichaInforme) => {
    setCargandoUno(f.id)
    try {
      const r = await pedir<{ informe?: InformeCliente; antiguo?: boolean; url: string }>(`/api/mis-informes?id=${f.id}`)
      if (r.antiguo) {
        window.open(r.url, '_blank', 'noopener')
        return
      }
      setAbierto({ ficha: f, d: r.informe ?? null, url: r.url })
      window.scrollTo({ top: 0 })
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'No se ha podido abrir')
    } finally {
      setCargandoUno(null)
    }
  }

  const visibles = useMemo(() => (lista?.informes ?? []).filter((i) => tipo === 'todos' || i.tipo === tipo), [lista, tipo])
  const varias = (lista?.clientes.length ?? 0) > 1

  if (abierto?.d)
    return (
      <div className="mx-auto w-full max-w-[1000px]">
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <Boton variante="fantasma" icono={ArrowLeft} onClick={() => setAbierto(null)}>
            Mis informes
          </Boton>
          <Boton className="ml-auto" icono={Download} onClick={() => !imprimirInforme('mi-informe', `${abierto.ficha.cliente} · ${TITULO[abierto.ficha.tipo]} ${periodoEnTexto(abierto.ficha.desde, abierto.ficha.hasta)}`) && toast.error('El navegador ha bloqueado la ventana del PDF: permite las ventanas emergentes.')}>
            Descargar PDF
          </Boton>
        </div>
        <div className="rounded-[18px] p-2 sm:p-5" style={{ background: '#E7E2DA' }}>
          <div id="mi-informe">
            <InformeClienteDoc d={abierto.d} excelHref={`/api/informes-clientes/acciones?id=${abierto.ficha.id}`} />
          </div>
        </div>
      </div>
    )

  return (
    <div className="mx-auto w-full max-w-[1000px]">
      <CabeceraDeModulo icono={BookOpenCheck} titulo="Mis informes" subtitulo="Los informes de tu cuenta de Amazon que te prepara Liberty Seller: el resumen de cada semana, el informe quincenal y el mensual" acento="marca" />
      {error && <p className="mb-4 text-[13px]" style={{ color: COLOR_ESTADO.rojo }}>{error}</p>}
      {!lista ? (
        <div className="flex items-center gap-2 py-16 text-[13px] text-[var(--ls-t3)]">
          <Loader2 className="h-4 w-4 animate-spin" /> Cargando tus informes…
        </div>
      ) : lista.informes.length === 0 ? (
        <EstadoVacio icono={BookOpenCheck} titulo="Todavía no tienes informes" descripcion="En cuanto tu gestor publique el primero, aparecerá aquí." acento="marca" />
      ) : (
        <div className="flex flex-col gap-3">
          <Segmentado
            etiqueta="Tipo de informe"
            tamano="sm"
            valor={tipo}
            onCambio={setTipo}
            opciones={[
              { id: 'todos', texto: 'Todos', cuenta: lista.informes.length },
              { id: 'mensual', texto: 'Mensuales' },
              { id: 'quincenal', texto: 'Quincenales' },
              { id: 'semanal', texto: 'Semanales' },
            ]}
          />
          <div className="overflow-hidden rounded-[16px] border border-[var(--ls-linea)] bg-[var(--ls-sup)]">
            {visibles.map((i) => (
              <button key={i.id} type="button" onClick={() => void abrir(i)} className="flex w-full items-center gap-3 border-b border-[var(--ls-linea)] px-4 py-4 text-left transition-colors last:border-b-0 hover:bg-[var(--ls-sup2)]">
                <span className="h-10 w-[3px] shrink-0 rounded-full" style={{ background: COLOR_ESTADO[TONO_TIPO[i.tipo]] }} />
                <span className="min-w-0 flex-1">
                  <span className="block text-[14.5px] font-semibold text-[var(--ls-t1)]">{TITULO[i.tipo]}</span>
                  <span className="block text-[12.5px] text-[var(--ls-t3)]">
                    {varias ? `${i.cliente} · ` : ''}
                    {periodoEnTexto(i.desde, i.hasta).replace(/^./, (x) => x.toUpperCase())} · publicado {haceRato(i.publicadoAt)}
                  </span>
                </span>
                <Insignia tono={TONO_TIPO[i.tipo]}>{NOMBRE_TIPO[i.tipo]}</Insignia>
                {cargandoUno === i.id ? <Loader2 className="h-4 w-4 animate-spin text-[var(--ls-t4)]" /> : <ChevronRight className="h-4 w-4 text-[var(--ls-t4)]" />}
              </button>
            ))}
            {visibles.length === 0 && <p className="px-4 py-8 text-center text-[13px] text-[var(--ls-t3)]">Ninguno de ese tipo todavía.</p>}
          </div>
        </div>
      )}
    </div>
  )
}
