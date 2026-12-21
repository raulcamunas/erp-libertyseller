import { aKg, costeDeFila, envioDeUnPedido, esPorPedido, importeDeTabla, perfilDeLaFila, repartirEnvio, type PerfilEnvio, type TablaEnvio } from './envio'

let fallos = 0
const ok = (n: string, v: unknown, e: unknown) => {
  const bien = JSON.stringify(v) === JSON.stringify(e)
  if (!bien) fallos++
  console.log(`  ${bien ? 'OK   ' : 'FALLA'} ${n}${bien ? '' : ` → ${JSON.stringify(v)} (esperado ${JSON.stringify(e)})`}`)
}

// La de la captura de Sellerboard: una columna sin límite, España 3,60 · Francia 8 · Italia 7 · Alemania 9 · resto 0
const sb: TablaEnvio = { topes: [null], filas: [{ zona: 'ES', importes: [3.6] }, { zona: 'FR', importes: [8] }, { zona: 'IT', importes: [7] }, { zona: 'DE', importes: [9] }, { zona: 'resto', importes: [0] }] }
ok('España', importeDeTabla(sb, 'ES', 25), 3.6)
ok('Francia', importeDeTabla(sb, 'fr', 25), 8)
ok('Países Bajos → resto', importeDeTabla(sb, 'NL', 25), 0)

const tramos: TablaEnvio = { topes: [30, 60, null], filas: [{ zona: 'ES', importes: [3, 4, 5] }, { zona: 'resto', importes: [9, null, 12] }] }
ok('29,99 € → primer tramo', importeDeTabla(tramos, 'ES', 29.99), 3)
ok('30 € justo → primer tramo', importeDeTabla(tramos, 'ES', 30), 3)
ok('45 € → segundo', importeDeTabla(tramos, 'ES', 45), 4)
ok('200 € → sin límite', importeDeTabla(tramos, 'ES', 200), 5)
ok('hueco vacío → null', importeDeTabla(tramos, 'FR', 45), null)

const x = { pedidos: 4, unidades: 6, cobrado: 10, precioUnidad: 20, pais: 'ES', pesoUnidadKg: 0.8 }
ok('por precio: pedido medio 30 € → 3 × 4 pedidos', costeDeFila({ regla: 'precio', importe: 0, tabla: tramos }, x), 12)
ok('por unidades: 1,5 → 2 uds', costeDeFila({ regla: 'unidades', importe: 0, tabla: { topes: [1, 3], filas: [{ zona: 'ES', importes: [2, 3] }] } }, x), 12)
ok('por peso: 1,2 kg', costeDeFila({ regla: 'peso', importe: 0, tabla: { topes: [1, 2], filas: [{ zona: 'ES', importes: [2, 3.5] }] } }, x), 14)
ok('hueco → lo cobrado', costeDeFila({ regla: 'precio', importe: 0, tabla: tramos }, { ...x, pais: 'FR', precioUnidad: 30 }), 10)
ok('sin gastos', costeDeFila({ regla: 'ninguno', importe: 5 }, x), 0)
ok('fijo por pedido', costeDeFila({ regla: 'pedido', importe: 4.95 }, x), 19.8)
ok('en dólares (1,10 por euro)', Math.round(costeDeFila({ regla: 'pedido', importe: 11, porEuro: 1.1 }, x) * 100) / 100, 40)
ok('gramos', aKg(850, 'grams'), 0.85)
ok('libras', Math.round((aKg(2, 'pounds') ?? 0) * 1000) / 1000, 0.907)

console.log('\n=== un paquete con varios productos (ShoesF, 21 dic 2026) ===')
ok('dos pares: a medias', repartirEnvio(3.6, [1, 1]), [1.8, 1.8])
ok('según las unidades', repartirEnvio(9, [2, 1]), [6, 3])
ok('los céntimos sueltos no se pierden', [repartirEnvio(10, [1, 1, 1]), Math.round(repartirEnvio(10, [1, 1, 1]).reduce((a, b) => a + b, 0) * 100)], [[3.33, 3.34, 3.33], 1000])
ok('sin unidades, a partes iguales', repartirEnvio(4, [0, 0]), [2, 2])
ok('un solo producto se lo lleva todo', repartirEnvio(7, [3]), [7])
ok('por pedido y por tabla sí; por unidad, cobrado o sin perfil, no', (['pedido', 'precio', 'unidades', 'peso', 'unidad', 'cobrado', 'ninguno', undefined] as const).map((r) => esPorPedido(r)), [true, true, true, true, false, false, false, false])
const enOtro = { ...x, pedidos: 0, unidades: 2, cobrado: 4.5 }
ok('la línea cuyo pedido cuenta en otra: lo cobrado y lo fijo por unidad son suyos', [costeDeFila({ regla: 'cobrado', importe: 0 }, enOtro), costeDeFila({ regla: 'unidad', importe: 3.88 }, enOtro)], [4.5, 7.76])
ok('y lo que va por pedido, no', [costeDeFila({ regla: 'pedido', importe: 4 }, enOtro), costeDeFila({ regla: 'precio', importe: 0, tabla: tramos }, enOtro)], [0, 0])

console.log('\n=== un pedido para Buy Box (Shoplamp, 2 dic 2026: el «Default» de Sellerboard) ===')
{
  const shoplamp: PerfilEnvio = {
    id: 'a', nombre: 'Como Sellerboard', prioridad: 1, desde: null, hasta: null, productos_modo: 'todos', skus: [], regla: 'unidades', importe: 0, moneda: 'EUR',
    tabla: { topes: [null], filas: [{ zona: 'ES', importes: [3.6] }, { zona: 'FR', importes: [13.14] }, { zona: 'IT', importes: [13.14] }, { zona: 'DE', importes: [10.04] }, { zona: 'resto', importes: [0] }] },
  }
  ok('España', envioDeUnPedido([shoplamp], '2026-12-02', 'E7', 'ES', 17.95, null), 3.6)
  ok('Francia', envioDeUnPedido([shoplamp], '2026-12-02', 'E7', 'FR', 24.95, null), 13.14)
  ok('Reino Unido (resto)', envioDeUnPedido([shoplamp], '2026-12-02', 'E7', 'UK', 20, null), 0)
  ok('sin perfiles, no se sabe', envioDeUnPedido([], '2026-12-02', 'E7', 'ES', 17.95, null), null)
  ok('«lo cobrado», no se sabe', envioDeUnPedido([{ ...shoplamp, regla: 'cobrado' }], '2026-12-02', 'E7', 'ES', 17.95, null), null)
  ok('por pedido', envioDeUnPedido([{ ...shoplamp, regla: 'pedido', importe: 4.2 }], '2026-12-02', 'E7', 'ES', 17.95, null), 4.2)
  ok('en dólares, a euros', envioDeUnPedido([{ ...shoplamp, regla: 'pedido', importe: 5, moneda: 'USD' }], '2026-12-02', 'E7', 'ES', 17.95, null, 1.25), 4)
  ok('por peso sin peso, con un solo tramo: el del país (el peso da igual)', envioDeUnPedido([{ ...shoplamp, regla: 'peso' }], '2026-12-02', 'E7', 'ES', 17.95, null), 3.6)
  ok('por peso sin peso, con varios tramos: no se sabe', envioDeUnPedido([{ ...shoplamp, regla: 'peso', tabla: { topes: [1, null], filas: [{ zona: 'ES', importes: [3, 5] }] } }], '2026-12-02', 'E7', 'ES', 17.95, null), null)
  // ShoesF (2 dic 2026): «Default» por precio del pedido con un solo tramo; sin oferta nuestra no hay precio y daba «sin poner»
  const shoesf: PerfilEnvio = { ...shoplamp, regla: 'precio', tabla: { topes: [null], filas: [{ zona: 'ES', importes: [3.6] }, { zona: 'FR', importes: [8] }, { zona: 'resto', importes: [0] }] } }
  ok('por precio y sin precio, con un solo tramo: el del país', envioDeUnPedido([shoesf], '2026-12-02', '779490-39', 'ES', null, null), 3.6)
  ok('por precio y sin precio, con varios tramos: no se sabe', envioDeUnPedido([{ ...shoesf, tabla: { topes: [50, null], filas: [{ zona: 'ES', importes: [3, 5] }] } }], '2026-12-02', 'X', 'ES', null, null), null)
  const solo: PerfilEnvio = { ...shoplamp, id: 'b', productos_modo: 'solo', skus: ['OTRO'], regla: 'pedido', importe: 9 }
  ok('el perfil de otros SKU no cuenta', perfilDeLaFila([solo, shoplamp], '2026-12-02', 'E7')?.id, 'a')
  ok('fuera de su periodo tampoco', envioDeUnPedido([{ ...shoplamp, hasta: '2026-11-30' }], '2026-12-02', 'E7', 'ES', 17.95, null), null)
}

console.log(fallos === 0 ? '\nTODO BIEN' : `\n${fallos} FALLOS`)
if (fallos) process.exit(1)
