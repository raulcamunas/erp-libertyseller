import { proponerBajadasPorCampana, proponerPausas, proponerPresupuestos, proponerPujas, pujaObjetivo, type SegmentacionParaReglas, type VentanaDeCampana } from './reglas-pujas'
import { UMBRALES_DE_PARTIDA } from './umbrales'

let fallos = 0
const ok = (n: string, bien: boolean, d = '') => {
  if (!bien) fallos++
  console.log(`  ${bien ? 'OK   ' : 'FALLA'} ${n}${bien || !d ? '' : ` -> ${d}`}`)
}

/** PUJAS, PAUSAS Y PRESUPUESTO. Con los umbrales de partida y un CVR del 10 % (1 pedido cada 10 clics) salvo que se diga otra cosa */

const seg = (id: string, puja: number, m: Partial<SegmentacionParaReglas['metricas']>, extra: Partial<SegmentacionParaReglas> = {}): SegmentacionParaReglas => ({
  id,
  tipo: 'keyword',
  texto: `kw ${id}`,
  campaignId: 'c1',
  campaignName: 'B0X | SKU | RES | MANUAL AMPLIA',
  adGroupId: 'g1',
  puja,
  activa: true,
  cvr: 0.1,
  metricas: { impresiones: 1000, clics: 0, gasto: 0, ventas: 0, pedidos: 0, ...m },
  ...extra,
})
const P = { acosObjetivoPct: 30, cpaObjetivo: 9, muestraMinimaClics: 12 }

console.log('\n=== puja objetivo (ventas por clic × ACoS objetivo) ===')
ok('30 € en ventas con 10 clics y objetivo 30 % → 0,90', pujaObjetivo({ clics: 10, ventas: 30 }, 30) === 0.9)
ok('sin ventas → null', pujaObjetivo({ clics: 10, ventas: 0 }, 30) === null)

console.log('\n=== subir ===')
{
  // 60 € en 40 clics → 1,50 por clic × 30 % = 0,45 de puja objetivo; está en 0,30
  const r = proponerPujas([seg('a', 0.3, { clics: 40, gasto: 8, ventas: 60, pedidos: 3 })], P)
  ok('ACoS 13 % < 0,7× objetivo con 3 pedidos → sube un 15 % (0,30 → 0,35)', r.length === 1 && r[0].direccion === 'subir' && r[0].pujaNueva === 0.35, JSON.stringify(r))
  const tope = proponerPujas([seg('a2', 0.42, { clics: 40, gasto: 8, ventas: 60, pedidos: 3 })], P)
  ok('… sin pasar de la puja objetivo (0,42 → 0,45, no 0,48)', tope[0]?.pujaNueva === 0.45, JSON.stringify(tope))
  ok('con 2 pedidos no sube (pide 3)', proponerPujas([seg('a3', 0.3, { clics: 40, gasto: 8, ventas: 60, pedidos: 2 })], P).length === 0)
  ok('si la puja ya pasa la objetivo, subir no gana nada → nada', proponerPujas([seg('a4', 0.6, { clics: 40, gasto: 8, ventas: 60, pedidos: 3 })], P).length === 0)
}

console.log('\n=== bajar con pedidos ===')
{
  // 40 € en 30 clics → 1,33 por clic × 30 % = 0,40; ACoS 50 %
  const r = proponerPujas([seg('b', 0.6, { clics: 30, gasto: 20, ventas: 40, pedidos: 2 })], P)
  ok('ACoS 50 % con 2 pedidos → baja hacia 0,40, pero como mucho un 25 % (0,60 → 0,45)', r.length === 1 && r[0].direccion === 'bajar' && r[0].pujaNueva === 0.45 && r[0].metricas.pujaObjetivo === 0.4, JSON.stringify(r))
  const c = proponerPujas([seg('c', 1, { clics: 30, gasto: 15, ventas: 40, pedidos: 2 })], P)
  ok('ACoS 37,5 % (> 1,2× = 36 %) → B6: escalada por el ACoS real, 1,00 × 30 ÷ 37,5 = 0,80 (dentro del tope del 25 %)', c[0]?.pujaNueva === 0.8, JSON.stringify(c))
  ok('ACoS 33 % (dentro del margen de 1,2×) → nada', proponerPujas([seg('c2', 0.6, { clics: 30, gasto: 12, ventas: 36, pedidos: 2 })], P).length === 0)
  ok('con 1 solo pedido el ACoS es ruido → no se baja por ACoS', proponerPujas([seg('c3', 0.6, { clics: 30, gasto: 20, ventas: 20, pedidos: 1 })], P).length === 0)
}

console.log('\n=== bajar una puja baja con ACoS alto (sin umbral nuevo de céntimos) ===')
{
  // 6 € en ventas con 40 clics y 2 pedidos: ACoS 67 %, objetivo 30 %. La bajada máxima (25 %) deja 0,10 → 0,08: un cambio de 0,02 que sí se propone, como antes de A3
  const r = proponerPujas([seg('pb', 0.1, { clics: 40, gasto: 4, ventas: 6, pedidos: 2 })], P)
  ok('puja 0,10 con ACoS alto → baja a 0,08', r.length === 1 && r[0].direccion === 'bajar' && r[0].pujaNueva === 0.08, JSON.stringify(r))
}

console.log('\n=== bajar con el CPC real por encima de la puja (A3) ===')
{
  // Puja 0,60 pero CPC real 1,00 (40 € en 40 clics), 120 € en ventas con 4 pedidos y objetivo 25 %: la puja objetivo (3 € por clic × 25 % = 0,75) queda POR ENCIMA de la puja. Antes salía una
  // «subida» a 0,75 que el agente tiraba; ahora baja en proporción al ACoS (0,60 × 25 ÷ 33,3 = 0,45), con el tope del 25 %
  const r = proponerPujas([seg('h', 0.6, { clics: 40, gasto: 40, ventas: 120, pedidos: 4 })], { ...P, acosObjetivoPct: 25 })
  ok('CPC > puja con ACoS alto → baja a 0,45, nunca sube', r.length === 1 && r[0].direccion === 'bajar' && r[0].pujaNueva === 0.45, JSON.stringify(r))
  // Con el CPC por debajo de la puja el resultado es el de antes (0,60 → 0,45, objetivo 0,40)
  const n = proponerPujas([seg('h2', 0.6, { clics: 30, gasto: 15, ventas: 30, pedidos: 2 })], P)
  ok('CPC < puja → igual que antes (hacia la puja objetivo con tope 25 %)', n.length === 1 && n[0].direccion === 'bajar' && n[0].pujaNueva === 0.45, JSON.stringify(n))
  // La rama de bajar nunca emite una subida aunque el destino quede por encima de la puja
  const nada = proponerPujas([seg('h3', 0.6, { clics: 40, gasto: 40, ventas: 120, pedidos: 4 })], { ...P, acosObjetivoPct: 27 })
  ok('… y nunca devuelve dirección «subir» desde la rama de bajar', nada.every((x) => x.direccion === 'bajar'), JSON.stringify(nada))
}

console.log('\n=== bajar sin pedidos ===')
{
  const r = proponerPujas([seg('d', 0.4, { clics: 15, gasto: 6, ventas: 0, pedidos: 0 })], P)
  ok('15 clics (≥ 1 ÷ CVR y ≥ muestra) sin pedidos → −15 % (0,40 → 0,34)', r.length === 1 && r[0].pujaNueva === 0.34 && /sin ningún pedido/.test(r[0].motivo), JSON.stringify(r))
  ok('11 clics (< muestra mínima 12) → nada', proponerPujas([seg('e', 0.5, { clics: 11, gasto: 10 })], P).length === 0)
  ok('CVR 4 %: 15 clics no bastan (hacen falta 25) → nada', proponerPujas([seg('e2', 0.5, { clics: 15, gasto: 10 }, { cvr: 0.04 })], P).length === 0)
}

console.log('\n=== lo que se deja en paz ===')
ok('pausada → nada', proponerPujas([seg('f', 0.5, { clics: 40, gasto: 10, ventas: 60, pedidos: 3 }, { activa: false })], P).length === 0)
ok('ACoS en objetivo (25 %) → nada', proponerPujas([seg('g', 0.5, { clics: 40, gasto: 10, ventas: 40, pedidos: 2 })], P).length === 0)
ok('cambio de menos de 2 céntimos → nada', proponerPujas([seg('h', 0.1, { clics: 40, gasto: 2, ventas: 70, pedidos: 3 })], { ...P, umbrales: { ...UMBRALES_DE_PARTIDA, subirPujaPct: 10 } }).length === 0)
ok('nunca por debajo de 0,02', proponerPujas([seg('i', 0.02, { clics: 40, gasto: 10, ventas: 0 })], P).every((x) => x.pujaNueva >= 0.02))

console.log('\n=== pausar ===')
{
  const r = proponerPausas([seg('p', 0.5, { clics: 30, gasto: 12 })], P)
  ok('30 clics sin pedido (3 ÷ CVR) → pausar', r.length === 1 && /se pausa/.test(r[0].motivo), JSON.stringify(r))
  ok('13,50 de gasto (1,5 × CPA 9) con 12 clics → pausar', proponerPausas([seg('p2', 0.5, { clics: 12, gasto: 13.5 })], P).length === 1)
  ok('mucho gasto pero 3 clics (< 1 ÷ CVR y < muestra) → no: dos clics caros no demuestran nada', proponerPausas([seg('p3', 2, { clics: 3, gasto: 30 })], P).length === 0)
  ok('con un pedido → no', proponerPausas([seg('p4', 0.5, { clics: 60, gasto: 30, pedidos: 1, ventas: 20 })], P).length === 0)
  ok('cláusula de la automática → nunca se pausa', proponerPausas([seg('p5', 0.5, { clics: 60, gasto: 30 }, { tipo: 'auto' })], P).length === 0)
  ok('semilla de EXACTA DOMINIO → no se pausa (se baja la puja)', proponerPausas([seg('p6', 0.5, { clics: 60, gasto: 30 }, { esSemilla: true })], P).length === 0)
}

console.log('\n=== presupuesto ===')
{
  const r = proponerPresupuestos([{ campaignId: 'c', campaignName: 'x', presupuesto: 10, activa: true, gasto7: 66.5, diasConDatos: 7, ventas7: 300 }], { acosObjetivoPct: 30, subidaPct: 20 })
  ok('gasta el 95 % con ACoS 22 % → sube un 20 % (10 → 12)', r.length === 1 && r[0].presupuestoNuevo === 12 && r[0].metricas.usoPct === 95, JSON.stringify(r))
}
ok('gasta el 60 % → nada', proponerPresupuestos([{ campaignId: 'c', campaignName: 'x', presupuesto: 10, activa: true, gasto7: 42, diasConDatos: 7, ventas7: 300 }], { acosObjetivoPct: 30, subidaPct: 20 }).length === 0)
ok('se queda corta perdiendo dinero → NO se toca el presupuesto (se arregla con pujas)', proponerPresupuestos([{ campaignId: 'c', campaignName: 'x', presupuesto: 10, activa: true, gasto7: 70, diasConDatos: 7, ventas7: 100 }], { acosObjetivoPct: 30, subidaPct: 20 }).length === 0)
ok('con menos de 5 días de datos → nada', proponerPresupuestos([{ campaignId: 'c', campaignName: 'x', presupuesto: 10, activa: true, gasto7: 40, diasConDatos: 4, ventas7: 300 }], { acosObjetivoPct: 30, subidaPct: 20 }).length === 0)
ok('el corte de «se queda corta» es configurable (80 %)', proponerPresupuestos([{ campaignId: 'c', campaignName: 'x', presupuesto: 10, activa: true, gasto7: 59.5, diasConDatos: 7, ventas7: 300 }], { acosObjetivoPct: 30, subidaPct: 20, umbrales: { ...UMBRALES_DE_PARTIDA, usoPresupuestoCortoPct: 80 } }).length === 1)

console.log('\n=== bajar por campaña entera (Ham Master ES: jamón de 130 €, objetivo 25 % → CPA 32,50) ===')
{
  const HM = { acosObjetivoPct: 25, cpaObjetivo: 32.5, muestraMinimaClics: 12 }
  const v = (dias: number, gasto: number, ventas = 0, pedidos = 0, clics = 100): VentanaDeCampana => ({ dias, clics, gasto, ventas, pedidos })
  // 6 keywords de ~5 clics cada una: ninguna llega sola a la muestra (ni a 12 clics)
  const segs = ['a', 'b', 'c', 'd', 'e', 'f'].map((id) => seg(id, 0.8, { clics: 5, gasto: 4.5 }, { cvr: 0.0096 }))
  ok('por keyword no sale nada (cada una con 5 clics)', proponerPujas(segs, { ...HM, cpaObjetivo: 32.5 }).length === 0)
  const sinVentas = new Map([['c1', [v(14, 28), v(30, 96), v(60, 180)]]])
  const r = proponerBajadasPorCampana(segs, sinVentas, HM)
  ok('la campaña: 14 días no llega (28 < 65), 30 días sí (96 ≥ 2 × 32,50) y sin ventas → las 6 bajan un 25 % (0,80 → 0,60)', r.length === 6 && r.every((x) => x.pujaNueva === 0.6 && x.metricas.campana.dias === 30 && x.metricas.origen === 'campana'), JSON.stringify(r[0]))
  ok('el motivo dice la ventana, el gasto y lo que llevaría en el objetivo', /96,00 gastados en 30 días con 0 pedidos y ninguna venta/.test(r[0]?.motivo ?? '') && /ya llevaría 3,0 pedidos/.test(r[0]?.motivo ?? ''), r[0]?.motivo)
  const conUna = new Map([['c1', [v(14, 40), v(30, 96, 130, 1)]]])
  const r2 = proponerBajadasPorCampana(segs, conUna, HM)
  ok('con 1 pedido (ACoS 73,8 %): hacia 0,80 × 25 ÷ 73,8 = 0,27, pero como mucho un 25 % → 0,60', r2.length === 6 && r2[0].pujaNueva === 0.6 && r2[0].metricas.campana.acosPct === 73.8, JSON.stringify(r2[0]?.metricas))
  const poco = new Map([['c1', [v(14, 30, 0, 0, 10), v(30, 31, 0, 0, 11), v(60, 60, 0, 0, 20)]]])
  ok('sin ninguna ventana con 2 × CPA de gasto (60 < 65) → nada', proponerBajadasPorCampana(segs, poco, HM).length === 0)
  const cercaDelObjetivo = new Map([['c1', [v(14, 70, 260, 2)]]])
  ok('ACoS de la campaña 26,9 % (≤ 1,2 × 25) → no se toca', proponerBajadasPorCampana(segs, cercaDelObjetivo, HM).length === 0)
  const pocoPorEncima = new Map([['c1', [v(14, 70, 218.75, 2)]]])
  const r3 = proponerBajadasPorCampana(segs, pocoPorEncima, HM)
  ok('ACoS 32 % → baja en proporción, sin llegar al tope: 0,80 × 25 ÷ 32 = 0,63', r3.length === 6 && r3[0].pujaNueva === 0.63, JSON.stringify(r3[0]?.pujaNueva))
  const conGanadora = [...segs, seg('g', 0.8, { clics: 6, gasto: 5, pedidos: 1, ventas: 130 }), seg('h', 0.8, { clics: 0, gasto: 0 })]
  const r4 = proponerBajadasPorCampana(conGanadora, sinVentas, HM)
  ok('la que vende dentro del objetivo (ACoS 3,8 %) y la que no tiene clics no se tocan', r4.length === 6 && !r4.some((x) => x.objetivoId === 'g' || x.objetivoId === 'h'))
  ok('las que ya tienen propuesta de otra regla, tampoco', proponerBajadasPorCampana(segs, sinVentas, { ...HM, excluir: new Set(['a', 'b']) }).length === 4)
  ok('con el umbral a 0 la regla está apagada en la cuenta', proponerBajadasPorCampana(segs, sinVentas, { ...HM, umbrales: { ...UMBRALES_DE_PARTIDA, bajarCampanaGastoXCpa: 0 } }).length === 0)
  ok('en lanzamiento pide el doble de muestra (30 días: 96 < 130; 60 días: 180 ≥ 130)', proponerBajadasPorCampana(segs, sinVentas, { ...HM, muestraX: 2 })[0]?.metricas.campana.dias === 60)
  ok('cada campaña con lo suyo: otra campaña sin datos no baja', proponerBajadasPorCampana([...segs, seg('z', 0.8, { clics: 5, gasto: 4 }, { campaignId: 'c2' })], sinVentas, HM).every((x) => x.campaignId === 'c1'))
  ok('una cláusula de la automática también baja (no se pausa nunca, pero se baja)', proponerBajadasPorCampana([seg('au', 0.8, { clics: 5, gasto: 4 }, { tipo: 'auto' })], sinVentas, HM).length === 1)
}

console.log(fallos === 0 ? '\nTODO OK' : `\n${fallos} FALLOS`)
process.exit(fallos === 0 ? 0 : 1)
