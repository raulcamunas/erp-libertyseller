'use client'

import { Fragment, useEffect, useMemo, useState } from 'react'
import { ChevronDown, ExternalLink, Radar, Search, Swords, TrendingDown, UserX } from 'lucide-react'
import { Segmentado } from '@/components/ui-ls/Pestanas'
import type { CompetidorBB, FilaBB } from '@/lib/buybox/tipos-ui'
import { AvatarVendedor, bandera, Cifra, cx, entero, hace, HorasFuertes, Pastilla, pct, urlVendedor, Valoracion } from './piezas'

/** COMPETENCIA: el patrón de cada vendedor rival, de lo que el motor va viendo en cada lectura. El nombre y la valoración salen de Keepa */
type Orden = 'ahora' | 'buybox' | 'productos' | 'baratos'

export function PestanaCompetencia({ cliente, filas }: { cliente: string; filas: FilaBB[] }) {
  const [lista, setLista] = useState<CompetidorBB[] | null>(null)
  const [texto, setTexto] = useState('')
  const [orden, setOrden] = useState<Orden>('ahora')
  const [abierto, setAbierto] = useState<string | null>(null)
  const [cuantos, setCuantos] = useState(60)
  useEffect(() => {
    void fetch(`/api/buybox/competidores?cliente=${cliente}`, { cache: 'no-store' }).then((r) => r.json()).then((j) => setLista(j.competidores ?? [])).catch(() => setLista([]))
  }, [cliente])
  // Quién tiene AHORA la Buy Box en nuestros productos
  const ahora = useMemo(() => {
    const m = new Map<string, number>()
    for (const f of filas) if (f.buybox === 'de_otro' && f.vendedorBuybox) m.set(`${f.mkt}|${f.vendedorBuybox}`, (m.get(`${f.mkt}|${f.vendedorBuybox}`) ?? 0) + 1)
    return m
  }, [filas])
  const t = texto.trim().toLowerCase()
  const visibles = useMemo(() => (lista ?? [])
    .filter((c) => !t || c.vendedor.toLowerCase().includes(t) || (c.nombre ?? '').toLowerCase().includes(t) || c.perfil.toLowerCase().includes(t))
    .sort((a, b) => {
      const ka = ahora.get(`${a.mkt}|${a.vendedor}`) ?? 0, kb = ahora.get(`${b.mkt}|${b.vendedor}`) ?? 0
      if (orden === 'ahora') return kb - ka || b.buyboxVeces - a.buyboxVeces
      if (orden === 'buybox') return b.buyboxPct - a.buyboxPct || b.lecturas - a.lecturas
      if (orden === 'productos') return b.productos - a.productos
      return a.diffMediaPct - b.diffMediaPct
    }), [lista, t, orden, ahora])
  const conRepricer = (lista ?? []).filter((c) => c.reacciones >= 3).length
  const baratos = (lista ?? []).filter((c) => c.diffMediaPct < -1).length
  const titulo = useMemo(() => new Map(filas.map((f) => [f.sku, f.titulo ?? f.sku])), [filas])
  const quitan = [...ahora.values()].reduce((a, b) => a + b, 0)

  return (
    <div className="min-w-0 space-y-4">
      <div className="grid min-w-0 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Cifra i={0} icono={Radar} etiqueta="Rivales vistos" valor={entero(lista?.length ?? 0)} nota={`en ${entero(new Set((lista ?? []).map((c) => c.mkt)).size)} países`} />
        <Cifra i={1} icono={UserX} tono={ahora.size ? 'rojo' : 'verde'} etiqueta="Nos quitan la Buy Box ahora" valor={entero(ahora.size)} nota={ahora.size ? `en ${entero(quitan)} productos` : 'Nadie: es nuestra en todo lo leído'} />
        <Cifra i={2} icono={Swords} tono={conRepricer ? 'ambar' : undefined} etiqueta="Con repricer" valor={entero(conRepricer)} nota="Bajan justo después de que bajemos: no compensa una guerra con ellos" />
        <Cifra i={3} icono={TrendingDown} tono={baratos ? 'naranja' : undefined} etiqueta="Más baratos que nosotros" valor={entero(baratos)} nota="De media, en los productos que compartimos" />
      </div>

      <div className="flex min-w-0 flex-col gap-2 lg:flex-row lg:items-center lg:justify-between">
        <Segmentado etiqueta="Ordenar" tamano="sm" valor={orden} onCambio={setOrden} opciones={[
          { id: 'ahora', texto: 'Nos la quitan ahora' }, { id: 'buybox', texto: 'Más Buy Box' }, { id: 'productos', texto: 'Más productos' }, { id: 'baratos', texto: 'Más baratos' },
        ]} />
        <label className="relative flex w-full max-w-[340px] items-center">
          <Search className="pointer-events-none absolute left-3 h-4 w-4 text-[var(--ls-t4)]" />
          <input value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Buscar tienda, ID o patrón" className="h-9 w-full rounded-[10px] border border-[var(--ls-linea)] bg-[var(--ls-sup)] pl-9 pr-3 text-[13px] text-[var(--ls-t1)] placeholder:text-[var(--ls-t4)]" />
        </label>
      </div>

      <div className="min-w-0 overflow-hidden rounded-[16px] border border-[var(--ls-linea)] bg-[var(--ls-sup)] shadow-[var(--ls-sombra-1)]">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1160px] text-[13px]">
            <thead className="bg-[var(--ls-sup2)] text-[11px] font-semibold uppercase tracking-[0.05em] text-[var(--ls-t4)]">
              <tr className="border-b border-[var(--ls-linea)]">
                <th className="px-4 py-3 text-left">Tienda</th>
                <th className="px-2 py-3 text-right" title="Productos nuestros donde le hemos visto">Productos</th>
                <th className="px-2 py-3 text-center" title="En cuántos nos la quita ahora">Ahora</th>
                <th className="px-2 py-3 text-left" title="% de las lecturas en que tenía la Buy Box">Buy Box</th>
                <th className="px-2 py-3 text-right" title="Su precio puesto en casa frente al nuestro, de media">Precio vs nuestro</th>
                <th className="px-2 py-3 text-left">Canal</th>
                <th className="px-2 py-3 text-right" title="Bajadas · subidas de precio vistas · veces que bajó en la hora siguiente a una bajada nuestra">Movimientos</th>
                <th className="px-3 py-3 text-left" title="A qué horas tiene la Buy Box (hora de España). Pasa el ratón por las barras">Horas fuertes</th>
                <th className="px-4 py-3 text-left">Patrón</th>
              </tr>
            </thead>
            <tbody>
              {lista == null && <tr><td colSpan={9} className="px-4 py-10 text-center text-[var(--ls-t4)]">Cargando…</td></tr>}
              {visibles.slice(0, cuantos).map((c) => {
                const k = `${c.mkt}|${c.vendedor}`
                const n = ahora.get(k) ?? 0
                const abiertoEste = abierto === k
                return (
                  <Fragment key={k}>
                    <tr onClick={() => setAbierto(abiertoEste ? null : k)} className={cx('cursor-pointer border-b border-[var(--ls-linea)] transition-colors hover:bg-[var(--ls-sup3)]', abiertoEste && 'bg-[var(--ls-sup2)]')}>
                      <td className="max-w-[300px] px-4 py-3">
                        <span className="flex min-w-0 items-center gap-3">
                          <AvatarVendedor id={c.vendedor} nombre={c.nombre} />
                          <span className="min-w-0">
                            <span className="flex min-w-0 items-center gap-1.5">
                              <span className="truncate font-semibold text-[var(--ls-t1)]" title={c.nombre ?? c.vendedor}>{c.nombre ?? 'Nombre pendiente'}</span>
                              <a href={urlVendedor(c.mkt, c.vendedor)} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()} aria-label="Ver la tienda en Amazon" className="shrink-0 text-[var(--ls-t4)] hover:text-[var(--ls-acc)]"><ExternalLink className="h-3.5 w-3.5" /></a>
                            </span>
                            <span className="flex flex-wrap items-center gap-x-2 text-[11px] text-[var(--ls-t4)]">
                              <span className="font-mono">{bandera(c.mkt)} {c.vendedor}</span>
                              <Valoracion v={c.nombre || c.valoracion != null ? { nombre: c.nombre, valoracion: c.valoracion, valoraciones: c.valoraciones } : null} />
                            </span>
                          </span>
                        </span>
                      </td>
                      <td className="px-2 py-3 text-right font-medium tabular-nums text-[var(--ls-t1)]">{entero(c.productos)}</td>
                      <td className="px-2 py-3 text-center">{n > 0 ? <Pastilla tono="rojo">{n}</Pastilla> : <span className="text-[var(--ls-t4)]">—</span>}</td>
                      <td className="px-2 py-3">
                        <span className="flex items-center gap-2">
                          <span className="relative h-1.5 w-[64px] overflow-hidden rounded-full bg-[var(--ls-sup3)]"><span className="absolute inset-y-0 left-0 rounded-full" style={{ width: `${Math.max(3, c.buyboxPct)}%`, background: c.buyboxPct >= 50 ? 'var(--ls-e-rojo)' : c.buyboxPct >= 20 ? 'var(--ls-e-ambar)' : 'var(--ls-t4)' }} /></span>
                          <span className="tabular-nums text-[var(--ls-t2)]">{pct(c.buyboxPct, 0)}</span>
                        </span>
                      </td>
                      <td className="px-2 py-3 text-right font-medium tabular-nums" style={{ color: c.diffMediaPct < -1 ? 'var(--ls-e-rojo)' : c.diffMediaPct > 1 ? 'var(--ls-e-verde)' : 'var(--ls-t2)' }}>{c.diffMediaPct > 0 ? '+' : ''}{pct(c.diffMediaPct, 1)}</td>
                      <td className="px-2 py-3"><Pastilla tono={c.canal === 'FBA' ? 'cian' : c.canal === 'FBM' ? 'violeta' : 'gris'}>{c.canal}</Pastilla></td>
                      <td className="px-2 py-3 text-right text-[12px] tabular-nums">
                        <span className="text-[var(--ls-e-azul)]">↓{c.bajadas}</span> <span className="text-[var(--ls-e-verde)]">↑{c.subidas}</span>
                        {c.reacciones > 0 && <span className="mt-0.5 block text-[11px] text-[var(--ls-e-ambar)]">{c.reacciones} reacción{c.reacciones === 1 ? '' : 'es'}</span>}
                      </td>
                      <td className="px-3 py-2" onClick={(e) => e.stopPropagation()}><HorasFuertes horas={c.horas} /></td>
                      <td className="max-w-[280px] px-4 py-3">
                        <span className="flex items-start justify-between gap-2">
                          <span className="text-[12px] leading-[1.4] text-[var(--ls-t2)]">{c.perfil}</span>
                          <ChevronDown className={cx('mt-0.5 h-4 w-4 shrink-0 text-[var(--ls-t4)] transition-transform', abiertoEste && 'rotate-180')} />
                        </span>
                      </td>
                    </tr>
                    {abiertoEste && (
                      <tr className="border-b border-[var(--ls-linea)] bg-[var(--ls-sup2)]">
                        <td colSpan={9} className="px-4 py-3 text-[12px] text-[var(--ls-t3)]">
                          <p className="mb-2 font-semibold text-[var(--ls-t2)]">Dónde compite con nosotros</p>
                          <div className="flex flex-wrap gap-1.5">
                            {c.skus.slice(0, 40).map((s) => <span key={s} className="max-w-[320px] truncate rounded-full border border-[var(--ls-linea2)] bg-[var(--ls-sup)] px-2.5 py-1 text-[var(--ls-t2)]" title={s}>{titulo.get(s) ?? s}</span>)}
                            {c.skus.length > 40 && <span className="px-2 py-1">y {c.skus.length - 40} más</span>}
                          </div>
                          <p className="pt-2">Visto por primera vez {hace(c.primeraVez)} · última {hace(c.ultimaVez)} · {entero(c.lecturas)} lecturas · por debajo de nosotros en el {pct(c.porDebajoPct, 0)} de ellas</p>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                )
              })}
              {lista?.length === 0 && <tr><td colSpan={9} className="px-4 py-10 text-center text-[var(--ls-t4)]">Todavía no se ha visto ningún rival. Salen con las primeras lecturas.</td></tr>}
            </tbody>
          </table>
        </div>
        {visibles.length > cuantos && (
          <div className="border-t border-[var(--ls-linea)] p-3 text-center">
            <button type="button" onClick={() => setCuantos((x) => x + 60)} className="text-[13px] text-[var(--ls-acc)] hover:underline">Ver {Math.min(60, visibles.length - cuantos)} más (quedan {visibles.length - cuantos})</button>
          </div>
        )}
      </div>
      <p className="text-[12px] text-[var(--ls-t4)]">El nombre y la valoración de cada tienda salen de Keepa y se van completando solos, poco a poco, sin gastar los tokens que usan reseñas y análisis.</p>
    </div>
  )
}
