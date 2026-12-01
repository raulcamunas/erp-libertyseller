import { cuentaDeArranque, rutaConCuenta } from '@/lib/ventas/cuenta-actual'

/** El cliente de trabajo del «Sellerboard» propio: con cuál arranca cada pestaña y adónde llevan los enlaces de la barra lateral */
let fallos = 0
let comprobaciones = 0
const ok = (n: string, bien: boolean, d = '') => {
  comprobaciones++
  if (!bien) fallos++
  console.log(`  ${bien ? 'OK   ' : 'FALLA'} ${n}${bien || !d ? '' : ` -> ${d}`}`)
}

const CT = '15037e6e-49b0-486f-b64d-fbb83dff4506'
const OP = 'c3cf0590-531c-4b05-bddc-d9e19d043532'
const OTRA = '00000000-0000-4000-8000-000000000000'

console.log('\n=== con qué cliente arranca una pestaña ===')
ok('el de la dirección manda', cuentaDeArranque([OP, CT], CT, OP) === CT)
ok('sin dirección, el de trabajo (el que se miraba en otra pestaña)', cuentaDeArranque([OP, CT], null, CT) === CT)
ok('un cliente que ya no está en el panel no vale: el primero', cuentaDeArranque([OP, CT], OTRA, OTRA) === OP)
ok('sin nada, el primero', cuentaDeArranque([OP, CT], null, null) === OP)
ok('sin cuentas, ninguno', cuentaDeArranque([], CT, CT) === null)

console.log('\n=== los enlaces de la barra lateral ===')
ok('dentro del módulo, «Flujo de caja» lleva al cliente de trabajo', rutaConCuenta('/dashboard/ventas/flujo', '/dashboard/ventas', CT) === `/dashboard/ventas/flujo?cuenta=${CT}`)
ok('y el «Tablero de ventas» abre el suyo (no «Todas las cuentas»)', rutaConCuenta('/dashboard/ventas', '/dashboard/ventas/productos', CT) === `/dashboard/ventas?cuenta=${CT}`)
ok('Productos, Costo de envío y Reseñas también', ['productos', 'envio', 'resenas'].every((p) => rutaConCuenta(`/dashboard/ventas/${p}`, '/dashboard/ventas/flujo', CT) === `/dashboard/ventas/${p}?cuenta=${CT}`))
ok('Accesos y Configuración no (son de todas las cuentas)', rutaConCuenta('/dashboard/ventas/accesos', '/dashboard/ventas', CT) === '/dashboard/ventas/accesos' && rutaConCuenta('/dashboard/ventas/configuracion', '/dashboard/ventas', CT) === '/dashboard/ventas/configuracion')
ok('desde fuera del módulo, el tablero sigue abriendo «Todas las cuentas»', rutaConCuenta('/dashboard/ventas', '/dashboard/remesas', CT) === '/dashboard/ventas')
ok('una ruta que solo empieza igual no cuenta como dentro', rutaConCuenta('/dashboard/ventas', '/dashboard/ventas-test', CT) === '/dashboard/ventas')
ok('sin cliente de trabajo, el enlace de siempre', rutaConCuenta('/dashboard/ventas/flujo', '/dashboard/ventas', null) === '/dashboard/ventas/flujo')
ok('un id que no es de cuenta no se mete en el enlace', rutaConCuenta('/dashboard/ventas/flujo', '/dashboard/ventas', 'x&y=1') === '/dashboard/ventas/flujo')
ok('las demás apps no cambian', rutaConCuenta('/dashboard/remesas', '/dashboard/ventas', CT) === '/dashboard/remesas')

console.log(fallos === 0 ? `\nTODO BIEN (${comprobaciones} comprobaciones)\n` : `\n${fallos} FALLOS de ${comprobaciones} comprobaciones\n`)
if (fallos > 0) process.exit(1)
