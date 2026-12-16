/**
 * Pruebas de lib/usuarios/acceso-por-casilla.ts y de que el panel de usuarios no enseñe casillas que no hacen nada (16 dic 2026: Daniella tenía marcadas
 * Contabilidad Amazon y Entrais y no le salían).
 *   NODE_PATH=… tsx --tsconfig tsconfig.json lib/usuarios/acceso-por-casilla.prueba.ts
 */
import { APPS_DE_VENTAS, APP_ENTRAIS, APP_ENTRAIS_PCC, entraPorCasilla } from './acceso-por-casilla'
import { APPS_SOLO_ADMIN, GRUPOS_DEL_MENU, apps } from '@/lib/config/apps'
import { CASILLA_POR_ID, motivoSinEfecto } from './casillas'
import { armarMenu } from '@/lib/layout/menu'

let ok = 0
const fallos: string[] = []
const es = (nombre: string, cond: boolean) => (cond ? ok++ : fallos.push(nombre))

console.log('=== quién entra ===')
es('admin sin casilla', entraPorCasilla('admin', null, 0))
es('CEO sin casilla, no', !entraPorCasilla('admin', 'ceo', 0))
es('CEO con casilla', entraPorCasilla('admin', 'ceo', 1))
es('empleado sin casilla, no', !entraPorCasilla('employee', 'gestion_administrativa', 0))
es('empleado con casilla', entraPorCasilla('employee', 'gestion_administrativa', 1))
es('partner con casilla, no', !entraPorCasilla('partner', null, 3))
es('cliente con casilla, no', !entraPorCasilla('cliente', null, 3))

console.log('=== las apps abiertas existen y ya no son solo admin ===')
for (const id of [...APPS_DE_VENTAS, APP_ENTRAIS, APP_ENTRAIS_PCC]) {
  es(`${id} existe`, apps.some((a) => a.id === id))
  es(`${id} fuera de APPS_SOLO_ADMIN`, !APPS_SOLO_ADMIN.has(id))
  es(`${id} con casilla útil para un empleado`, !motivoSinEfecto(CASILLA_POR_ID.get(id)!, 'gestion_administrativa'))
}
es('las seis están en Contabilidad Amazon', APPS_DE_VENTAS.every((id) => GRUPOS_DEL_MENU.find((g) => g.id === 'sellerboard')!.apps.includes(id)))

console.log('=== casillas de solo admin: apagadas para un empleado, útiles para un CEO ===')
for (const id of APPS_SOLO_ADMIN) {
  const c = CASILLA_POR_ID.get(id)
  if (!c) continue
  es(`${id} apagada para un empleado`, Boolean(motivoSinEfecto(c, 'gestion_administrativa')))
  es(`${id} útil para un CEO`, !motivoSinEfecto(c, 'ceo') || Boolean(c.sinEfecto))
}

console.log('=== el menú de Daniella con sus casillas reales ===')
const suyas = new Set(['buybox', 'chat', 'correo', 'cumplimiento', 'entrais-pccomponentes', 'entrais-test', 'growth', 'imagenes-listing', 'informes-clientes', 'marketing-test', 'remesas', 'seo-test', 'stock-sync', 'tareas-clientes', 'tax-reports', 'vacaciones', 'ventas', 'ventas-envio', 'ventas-productos', 'ventas-resenas'])
// La regla de la barra para un empleado (components/layout/AppSidebar.tsx): fuera lo de solo admin; Growth con 'stock-sync'; lo demás, su casilla
const visibles = apps.filter((a) => a.id === 'home' || (!APPS_SOLO_ADMIN.has(a.id) && (a.id === 'growth' ? suyas.has('stock-sync') : suyas.has(a.id))))
const menu = armarMenu(visibles, GRUPOS_DEL_MENU)
const grupos = menu.flatMap((e) => (e.tipo === 'grupo' ? [e.grupo.id] : []))
es('sale Contabilidad Amazon', grupos.includes('sellerboard'))
es('sale Herramientas Entrais', grupos.includes('herramientas-entrais'))
es('sale Gestión de cuentas', grupos.includes('gestion-de-cuentas'))

console.log(fallos.length === 0 ? `TODO BIEN (${ok} comprobaciones)` : `FALLOS (${fallos.length}): ${fallos.join(' · ')}`)
