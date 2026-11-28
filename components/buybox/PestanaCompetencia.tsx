'use client'

import { Fragment, useEffect, useMemo, useState } from 'react'
import { ExternalLink, Search } from 'lucide-react'
import type { CompetidorBB, FilaBB } from '@/lib/buybox/tipos-ui'
import { bandera, Cifra, entero, hace, Pastilla, pct, urlVendedor } from './piezas'

/** COMPETENCIA: el patrón de cada vendedor rival, de lo que el motor va viendo en cada lectura */
export function PestanaCompetencia({ cliente, filas }: { cliente: string; filas: FilaBB[] }) {
  const [lista, setLista] = useState<CompetidorBB[] | null>(null)
  const [texto, setTexto] = useState('')
  const [abierto, setAbierto] = useState<string | null>(null)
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
  const visibles = (lista ?? []).filter((c) => !t || c.vendedor.toLowerCase().includes(t) || c.perfil.toLowerCase().includes(t))
    .sort((a, b) => (ahora.get(`${b.mkt}|${b.vendedor}`) ?? 0) - (ahora.get(`${a.mkt}|${a.vendedor}`) ?? 0) || b.buyboxVeces - a.buyboxVeces)
  const conRepricer = (lista ?? []).filter((c) => c.reacciones >= 3).length
  const titulo = useMemo(() => new Map(filas.map((f) => [f.sku, f.titulo ?? f.sku])), [filas])

  return (
    <div className="min-w-0 space-y-4">
      <div className="grid min-w-0 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Cifra etiqueta="Rivales vistos" valor={entero(lista?.length ?? 0)} />
        <Cifra etiqueta="Nos quitan la Buy Box ahora" valor={entero(new Set([...ahora.keys()]).size)} nota={`en ${entero([...ahora.values()].reduce((a, b) => a + b, 0))} productos`} tono={ahora.size ? 'rojo' : undefined} />
        <Cifra etiqueta="Con repricer (reaccionan)" valor={entero(conRepricer)} nota="Bajan poco después de que bajemos: no compensa una guerra" />
        <Cifra etiqueta="Más baratos que nosotros" valor={entero((lista ?? []).filter((c) => c.diffMediaPct < -1).length)} nota="De media, en lo que coincidimos" />
      </div>
      <label className="relative flex max-w-[320px] items-center">
        <Search className="pointer-events-none absolute left-3 h-4 w-4 text-[var(--ls-t4)]" />
        <input value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Buscar vendedor o patrón" className="h-9 w-full rounded-[10px] border border-[var(--ls-linea)] bg-[var(--ls-sup)] pl-9 pr-3 text-[13px] text-[var(--ls-t1)] placeholder:text-[var(--ls-t4)]" />
      </label>
      <div className="min-w-0 overflow-hidden rounded-[14px] border border-[var(--ls-linea)] bg-[var(--ls-sup)] shadow-[var(--ls-sombra-1)]">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1100px] text-[13px]">
            <thead className="bg-[var(--ls-sup2)] text-[11.5px] text-[var(--ls-t4)]">
              <tr className="border-b border-[var(--ls-linea)]">
                <th className="px-3 py-3 text-left font-medium">Vendedor</th>
                <th className="px-2 py-3 text-right font-medium" title="Productos nuestros donde le hemos visto">Productos</th>
                <th className="px-2 py-3 text-right font-medium" title="En cuántos nos la quita ahora">Ahora</th>
                <th className="px-2 py-3 text-right font-medium" title="% de las lecturas en que tenía la Buy Box">Buy Box</th>
                <th className="px-2 py-3 text-right font-medium" title="Su precio puesto en casa frente al nuestro, de media">Precio vs nuestro</th>
                <th className="px-2 py-3 text-left font-medium">Canal</th>
                <th className="px-2 py-3 text-right font-medium" title="Bajadas / subidas de precio vistas · veces que bajó en la hora siguiente a una bajada nuestra">Movimientos</th>
                <th className="px-2 py-3 text-left font-medium" title="A qué horas tiene la Buy Box (hora de España)">Horas fuertes</th>
                <th className="px-3 py-3 text-left font-medium">Patrón</th>
              </tr>
            </thead>
            <tbody>
              {lista == null && <tr><td colSpan={9} className="px-4 py-8 text-center text-[var(--ls-t4)]">Cargando…</td></tr>}
              {visibles.map((c) => {
                const k = `${c.mkt}|${c.vendedor}`
                const n = ahora.get(k) ?? 0
                const max = Math.max(1, ...c.horas)
                return (
                  <Fragment key={k}>
                    <tr onClick={() => setAbierto(abierto === k ? null : k)} className="cursor-pointer border-b border-[var(--ls-linea)] hover:bg-[var(--ls-sup3)]">
                      <td className="px-3 py-2">
                        <span className="flex items-center gap-2">
                          <span aria-hidden>{bandera(c.mkt)}</span>
                          <a href={urlVendedor(c.mkt, c.vendedor)} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()} className="inline-flex items-center gap-1 font-mono text-[12px] text-[var(--ls-acc)] hover:underline">{c.vendedor}<ExternalLink className="h-3 w-3" /></a>
                        </span>
                        <span className="block text-[11px] text-[var(--ls-t4)]">visto por última vez {hace(c.ultimaVez)}</span>
                      </td>
                      <td className="px-2 py-2 text-right tabular-nums">{entero(c.productos)}</td>
                      <td className="px-2 py-2 text-right">{n > 0 ? <Pastilla tono="rojo">{n}</Pastilla> : <span className="text-[var(--ls-t4)]">—</span>}</td>
                      <td className="px-2 py-2 text-right tabular-nums">{pct(c.buyboxPct, 0)}</td>
                      <td className="px-2 py-2 text-right tabular-nums" style={{ color: c.diffMediaPct < -1 ? 'var(--ls-e-rojo)' : c.diffMediaPct > 1 ? 'var(--ls-e-verde)' : undefined }}>{c.diffMediaPct > 0 ? '+' : ''}{pct(c.diffMediaPct, 1)}</td>
                      <td className="px-2 py-2"><Pastilla tono={c.canal === 'FBA' ? 'cian' : c.canal === 'FBM' ? 'violeta' : 'gris'}>{c.canal}</Pastilla></td>
                      <td className="px-2 py-2 text-right text-[12px] tabular-nums text-[var(--ls-t3)]">↓{c.bajadas} ↑{c.subidas}{c.reacciones ? <span className="ml-1 text-[var(--ls-e-ambar)]">· {c.reacciones} reacc.</span> : null}</td>
                      <td className="px-2 py-2">
                        <span className="flex h-6 items-end gap-[1px]" aria-label="Horas con la Buy Box">
                          {Array.from({ length: 24 }, (_, h) => (
                            <span key={h} title={`${h}:00 · ${c.horas[h] ?? 0}`} className="w-[3px] rounded-[1px]" style={{ height: `${Math.max(8, ((c.horas[h] ?? 0) / max) * 100)}%`, background: (c.horas[h] ?? 0) ? 'var(--ls-mod-marketing)' : 'var(--ls-linea2)' }} />
                          ))}
                        </span>
                      </td>
                      <td className="max-w-[260px] px-3 py-2 text-[12px] leading-[1.35] text-[var(--ls-t2)]">{c.perfil}</td>
                    </tr>
                    {abierto === k && (
                      <tr className="border-b border-[var(--ls-linea)] bg-[var(--ls-sup2)]">
                        <td colSpan={9} className="px-4 py-3 text-[12px] text-[var(--ls-t3)]">
                          <b className="text-[var(--ls-t2)]">Dónde compite:</b> {c.skus.slice(0, 30).map((s) => titulo.get(s) ?? s).join(' · ')}{c.skus.length > 30 ? ` y ${c.skus.length - 30} más` : ''}
                          <span className="block pt-1">Primera vez visto {hace(c.primeraVez)} · {entero(c.lecturas)} lecturas · por debajo de nosotros en el {pct(c.porDebajoPct, 0)} de ellas</span>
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
      </div>
    </div>
  )
}
