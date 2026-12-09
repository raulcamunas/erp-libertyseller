'use client'

import { ivaDeLaCuenta, ivaDeVentas, ivaSinPais, totalizar, type FilaPanel, type Iva } from '@/lib/ventas/panel'
import type { LineaDelPanel } from '@/lib/ventas/panel-servidor'
import { factorDelPanel } from './piezas'

/**
 * EXPORTAR EL DETALLE COMO LOS FICHEROS DE SELLERBOARD («Tablero · Productos» y «Tablero · Artículos del pedido»): las MISMAS columnas, separadas
 * por punto y coma y con coma decimal, para abrirlo en Excel junto al de Sellerboard y comparar celda a celda.
 * Las cifras salen de las mismas cuentas que las tablas de la pantalla (totalizar y la fila de cada pedido).
 */

type Titulos = Record<string, { titulo: string | null; asin: string | null }>

const num = (n: number | null | undefined, dec = 2) => (n == null || !Number.isFinite(n) ? '' : (Math.abs(n) < 0.005 ? 0 : n).toLocaleString('es-ES', { minimumFractionDigits: dec, maximumFractionDigits: dec, useGrouping: false }))
/** El dinero, en la moneda que se ve en el panel (dólares en Portico): las cifras se guardan en euros */
const din = (n: number | null | undefined) => num(n == null ? n : n * factorDelPanel())
const celda = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`
const fila = (vs: unknown[]) => vs.map(celda).join(';')
const fechaEs = (iso: string) => { const [a, m, d] = iso.slice(0, 10).split('-'); return `${d}.${m}.${a}` }

function descargar(nombre: string, lineas: string[]) {
  const blob = new Blob(['﻿' + lineas.join('\r\n')], { type: 'text/csv;charset=utf-8' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = nombre.replace(/[\\/:*?"<>|]+/g, '_')
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(a.href), 2000)
}

const nombreDe = (cuenta: string, que: string, desde: string, hasta: string) => `${cuenta}_Tablero_${que}_${fechaEs(desde).replace(/\./g, '_')}-${fechaEs(hasta).replace(/\./g, '_')}_ERP.csv`

/** «Productos»: una fila por país y SKU, con las columnas de Sellerboard. Devuelve cuántas filas */
export function exportarProductos(o: { filas: readonly FilaPanel[]; iva: Iva; costes: Record<string, number>; titulos: Titulos; cuenta: string; desde: string; hasta: string; buscar?: string }): number {
  const por = new Map<string, FilaPanel[]>()
  for (const f of o.filas) {
    if (!f.sku) continue
    const k = `${f.mkt}|${f.sku}`
    const g = por.get(k)
    if (g) g.push(f)
    else por.set(k, [f])
  }
  const q = (o.buscar ?? '').trim().toLowerCase()
  const productos = [...por.entries()]
    .map(([, fs]) => {
      const sku = fs[0].sku
      const asin = fs.find((f) => f.asin)?.asin ?? o.titulos[sku]?.asin ?? ''
      return { sku, asin, titulo: o.titulos[sku]?.titulo ?? '', t: totalizar(fs, o.iva, o.costes), coste: o.costes[sku] ?? null }
    })
    .filter((p) => !q || p.sku.toLowerCase().includes(q) || p.asin.toLowerCase().includes(q) || p.titulo.toLowerCase().includes(q))
    .sort((a, b) => b.t.ventas - a.t.ventas)
  const cab = ['Product', 'ASIN', 'SKU', 'Units', 'Refunds', 'Sales', 'Promo', 'Ads', 'Sponsored products (PPC)', '% Refunds', 'Refund cost', 'Amazon fees', 'Cost of Goods', 'VAT', 'Shipping', 'Gross profit', 'Net profit', 'Estimated payout', 'Expenses', 'Margin', 'ROI', 'TACOS', 'Average Sales Price']
  const lineas = [fila(cab)]
  for (const p of productos) {
    const t = p.t
    lineas.push(fila([
      `${p.titulo}${p.coste != null ? ` COG: ${din(p.coste)}` : ''} / Price: ${din(t.precioMedio)}`,
      p.asin, p.sku, t.unidades, t.reembolsos || '', din(t.ventas), t.promo ? din(-t.promo) : '', t.publicidad ? din(-t.publicidad) : '', t.publicidad ? din(-t.publicidad) : '',
      t.tasaReembolso != null && t.reembolsos ? num(t.tasaReembolso * 100) : '', t.costeReembolso ? din(t.costeReembolso) : '', din(t.tarifas), t.cogs + t.perdidasEntrada ? din(-(t.cogs + t.perdidasEntrada)) : '', din(-t.iva), t.envio ? din(-t.envio) : '',
      din(t.bruto), din(t.neto), din(t.pago), t.ajustes ? din(t.ajustes) : '', t.margen != null ? num(t.margen * 100) : '', t.roi != null ? num(t.roi * 100) : '', t.tacos != null && t.publicidad ? num(t.tacos * 100) : '', din(t.precioMedio),
    ]))
  }
  // La fila del total: también lo que no es de ningún producto (tarifas de la cuenta, ajustes), como el pie de Sellerboard
  const T = totalizar(o.filas.filter((f) => !q || f.sku), o.iva, o.costes)
  if (!q) lineas.push(fila(['TOTAL (con las tarifas de la cuenta)', '', '', T.unidades, T.reembolsos, din(T.ventas), din(-T.promo), din(-T.publicidad), din(-T.publicidad), T.tasaReembolso != null ? num(T.tasaReembolso * 100) : '', din(T.costeReembolso), din(T.tarifas), din(-(T.cogs + T.perdidasEntrada)), din(-T.iva), din(-T.envio), din(T.bruto), din(T.neto), din(T.pago), din(T.ajustes), T.margen != null ? num(T.margen * 100) : '', T.roi != null ? num(T.roi * 100) : '', T.tacos != null ? num(T.tacos * 100) : '', din(T.precioMedio)]))
  descargar(nombreDe(o.cuenta, 'Productos', o.desde, o.hasta), lineas)
  return productos.length
}

/** «Artículos del pedido»: una fila por pedido y SKU, con las columnas de Sellerboard. Devuelve cuántas filas */
export function exportarPedidos(o: { lineas: readonly LineaDelPanel[]; iva: Iva; costes: Record<string, number>; titulos: Titulos; cuenta: string; desde: string; hasta: string; buscar?: string }): number {
  const q = (o.buscar ?? '').trim().toLowerCase()
  const lista = o.lineas.filter((l) => !q || l.pedido.toLowerCase().includes(q) || l.sku.toLowerCase().includes(q) || (o.titulos[l.sku]?.titulo ?? '').toLowerCase().includes(q))
  const cab = ['Order number', 'Order date', 'Product', 'ASIN', 'SKU', 'Units', 'Refunds', 'Sales', 'Promo', 'Refund cost', 'Amazon fees', 'Cost of Goods', 'VAT', 'Shipping', 'Gross profit', 'Expenses', 'Net profit', 'Margin', 'ROI', 'Coupon', 'Comment']
  const lineas = [fila(cab)]
  for (const l of lista) {
    // Las mismas cuentas que la tabla «Pedidos» de la pantalla
    const ventas = l.ventas ?? 0
    const tarifas = (l.tarifas ?? -0.15 * 1.21 * ventas) / (1 + ivaDeLaCuenta(o.iva) / 100)
    const r = ivaSinPais(o.iva, l) ? 0 : ivaDeVentas(o.iva, l.mkt)
    const iva = l.ivaRetenido ? l.ivaRetenido : Math.max(0, ventas - l.promo) * (r / (100 + r))
    const coste = o.costes[l.sku] ?? null
    const cogs = (coste ?? 0) * l.unidades
    const neto = ventas - l.promo + tarifas - iva - cogs
    const estado = (l.estado ?? '').toLowerCase() === 'shipped' ? 'Shipped' : (l.estado ?? '').toLowerCase() === 'pending' ? 'Pending' : l.estado ?? ''
    lineas.push(fila([
      `${l.pedido} / ${estado}${coste != null ? ` / COG: ${din(coste)}` : ''}`,
      new Date(l.fecha).toLocaleDateString('es-ES', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'Europe/Madrid' }).replace(/\//g, '.'),
      `${o.titulos[l.sku]?.titulo ?? l.sku}${l.ventas != null && l.unidades ? ` / Price: ${din(ventas / l.unidades)}` : ''}`,
      l.asin ?? o.titulos[l.sku]?.asin ?? '', l.sku, l.unidades, '', l.ventas == null ? '' : din(ventas), l.promo ? din(-l.promo) : '', '', din(tarifas), cogs ? din(-cogs) : '', din(-iva), '',
      din(neto), '', din(neto), ventas > 0 ? num((neto / ventas) * 100) : '', cogs > 0 ? num((neto / cogs) * 100) : '', '', l.reales ? '' : 'Tarifas estimadas',
    ]))
  }
  descargar(nombreDe(o.cuenta, 'Articulos_del_pedido', o.desde, o.hasta), lineas)
  return lista.length
}
