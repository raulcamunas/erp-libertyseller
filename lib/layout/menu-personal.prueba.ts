/**
 * EL MENÚ DE CADA PERSONA: comprobaciones de lib/layout/menu-personal.ts.
 * `npx tsx lib/layout/menu-personal.prueba.ts`
 */
import { Folder, Wrench } from 'lucide-react'
import { aplanarMenu, claveDeEntrada } from './menu'
import {
  borrarGrupoDelEditor,
  coloresDelMenu,
  estadoDelEditor,
  grupoNuevoEnElEditor,
  menuDeLaPersona,
  menuDelEditor,
  moverEnElEditor,
  normalizarMenuPersonal,
  seccionesDelMenu,
  SECCION_SUELTAS,
  type GrupoBase,
  type MenuPersonal,
} from './menu-personal'

let fallos = 0
const ok = (n: string, bien: boolean, d = '') => {
  if (!bien) fallos++
  console.log(`  ${bien ? 'OK   ' : 'FALLA'} ${n}${bien || !d ? '' : ` -> ${d}`}`)
}

const app = (id: string) => ({ id })
const DEFECTO: GrupoBase[] = [{ id: 'conta', name: 'Contabilidad', description: 'Las cuentas', icon: Wrench, apps: ['c1', 'c2'] }]
const VISIBLES = ['inicio', 'correo', 'c1', 'c2', 'ventas'].map(app)
const claves = (m: ReadonlyArray<Parameters<typeof claveDeEntrada>[0]>) => m.map(claveDeEntrada).join(',')

console.log('=== sin menú propio, todo como siempre ===')
{
  const m = menuDeLaPersona(VISIBLES, DEFECTO, null)
  ok('los grupos de siempre en su sitio', claves(m) === 'inicio,correo,grupo:conta,ventas', claves(m))
  const c = coloresDelMenu(m, null)
  ok('los colores en orden: las sueltas el primero y el grupo el segundo', c.sueltas === '#FF8A3D' && c.grupos.get('conta') === '#38BDF8')
  const s = seccionesDelMenu(m, null)
  ok('el Inicio: «Tus apps» y luego el grupo', s.map((x) => `${x.id}:${x.apps.length}`).join(',') === 'tus-apps:3,conta:2', JSON.stringify(s.map((x) => x.id)))
}

console.log('=== con menú propio ===')
{
  const personal: MenuPersonal = {
    version: 1,
    grupos: [
      { id: 'conta', nombre: 'Dinero', icono: null, apps: ['c1', 'c2', 'ventas'] },
      { id: 'p-1', nombre: 'Lo mío', icono: 'cohete', apps: ['correo'] },
    ],
    orden: ['grupo:p-1', 'inicio', 'grupo:conta'],
    colores: { [SECCION_SUELTAS]: '#94A3B8', conta: '#F87171', 'p-1': '#A3E635' },
  }
  const m = menuDeLaPersona(VISIBLES, DEFECTO, personal)
  ok('su orden y sus grupos (uno de una sola app también sale)', claves(m) === 'grupo:p-1,inicio,grupo:conta', claves(m))
  const conta = m.find((e) => e.tipo === 'grupo' && e.grupo.id === 'conta')
  ok('el grupo de siempre renombrado conserva su icono', conta?.tipo === 'grupo' && conta.grupo.name === 'Dinero' && conta.grupo.icon === Wrench && conta.apps.length === 3)
  const mio = m.find((e) => e.tipo === 'grupo' && e.grupo.id === 'p-1')
  ok('el grupo nuevo lleva el icono elegido', mio?.tipo === 'grupo' && mio.grupo.icon !== Folder && mio.grupo.icon !== Wrench)
  const c = coloresDelMenu(m, personal)
  ok('sus colores', c.sueltas === '#94A3B8' && c.grupos.get('conta') === '#F87171' && c.grupos.get('p-1') === '#A3E635')
  const s = seccionesDelMenu(m, personal)
  ok('el Inicio: «Tus apps» primero y los grupos en su orden', s.map((x) => x.id).join(',') === 'tus-apps,p-1,conta')
  // Una app que no ve no sale aunque esté en su grupo
  const sinC2 = menuDeLaPersona(VISIBLES.filter((a) => a.id !== 'c2'), DEFECTO, personal)
  ok('los permisos mandan: lo que no ve no sale', !aplanarMenu(sinC2).some((a) => a.id === 'c2'))
  // Una app que gana después y no está en ningún grupo: suelta, en su sitio
  const conNueva = menuDeLaPersona([...VISIBLES, app('nueva')], DEFECTO, personal)
  ok('una app nueva sale suelta', claves(conNueva).includes('nueva'), claves(conNueva))
}

console.log('=== una app nueva con menú propio ===')
{
  // Guardó su menú cuando Contabilidad tenía c1 y c2; luego se crea c3 en ese grupo (delante de c2) y otra suelta
  const conC3: GrupoBase[] = [{ ...DEFECTO[0], apps: ['c1', 'c3', 'c2'] }]
  const personal: MenuPersonal = { version: 1, grupos: [{ id: 'conta', nombre: 'Contabilidad', icono: null, apps: ['c1', 'c2'] }], orden: ['inicio', 'grupo:conta', 'correo', 'ventas'], colores: {} }
  const m = menuDeLaPersona([...VISIBLES, app('c3'), app('suelta')], conC3, personal)
  const conta = m.find((e) => e.tipo === 'grupo')
  ok('la nueva de un grupo de siempre entra en él, en su sitio', conta?.tipo === 'grupo' && conta.apps.map((a) => a.id).join(',') === 'c1,c3,c2', JSON.stringify(conta?.tipo === 'grupo' && conta.apps.map((a) => a.id)))
  // Una que la persona sacó del grupo a mano sigue fuera
  const sacada: MenuPersonal = { ...personal, grupos: [{ id: 'conta', nombre: 'Contabilidad', icono: null, apps: ['c1'] }], orden: ['inicio', 'c2', 'grupo:conta', 'correo', 'ventas'] }
  const m2 = menuDeLaPersona([...VISIBLES, app('c3')], conC3, sacada)
  ok('la que sacó a mano sigue suelta', claves(m2).startsWith('inicio,c2,grupo:conta'), claves(m2))
}

console.log('=== el editor ===')
{
  const m = menuDeLaPersona(VISIBLES, DEFECTO, null)
  let e = estadoDelEditor(m, null)
  ok('parte del menú que se ve', e.raiz.join(',') === 'app:inicio,app:correo,grupo:conta,app:ventas' && e.hijos.conta.join(',') === 'app:c1,app:c2')
  // Meter «ventas» en el grupo, delante de c2
  e = moverEnElEditor(e, 'app:ventas', 'conta', 'app:c2')
  ok('meter una app en un grupo', e.hijos.conta.join(',') === 'app:c1,app:ventas,app:c2' && !e.raiz.includes('app:ventas'))
  // Sacar c1 a la raíz, al principio
  e = moverEnElEditor(e, 'app:c1', 'raiz', 'app:inicio')
  ok('sacar una app de un grupo', e.raiz[0] === 'app:c1' && !e.hijos.conta.includes('app:c1'))
  ok('un grupo no se mete dentro de otro', moverEnElEditor(e, 'grupo:conta', 'conta', null) === e)
  e = grupoNuevoEnElEditor(e, 'p-9')
  ok('un grupo nuevo, arriba, vacío y con un color libre', e.raiz[0] === 'grupo:p-9' && e.hijos['p-9'].length === 0 && e.grupos['p-9'].color !== e.colorSueltas && e.grupos['p-9'].color !== e.grupos.conta.color)
  e = moverEnElEditor(e, 'app:correo', 'p-9', null)
  const guardado = menuDelEditor(e)
  ok('lo que se guarda', guardado.grupos.map((g) => `${g.id}:${g.apps.join('+')}`).join(',') === 'p-9:correo,conta:ventas+c2' && guardado.orden.join(',') === 'grupo:p-9,c1,inicio,grupo:conta', JSON.stringify(guardado))
  const otraVez = menuDeLaPersona(VISIBLES, DEFECTO, normalizarMenuPersonal(JSON.parse(JSON.stringify(guardado))))
  ok('y se vuelve a ver igual', claves(otraVez) === 'grupo:p-9,c1,inicio,grupo:conta', claves(otraVez))
  const sinGrupo = borrarGrupoDelEditor(e, 'conta')
  ok('borrar un grupo deja sus apps sueltas en su sitio', sinGrupo.raiz.join(',') === 'grupo:p-9,app:c1,app:inicio,app:ventas,app:c2' && !sinGrupo.grupos.conta)
}

console.log('=== lo que llega raro ===')
{
  ok('nada = el de siempre', normalizarMenuPersonal(null) === null && normalizarMenuPersonal({ grupos: 'x' }) === null)
  const n = normalizarMenuPersonal({ grupos: [{ id: 'a', nombre: '  ', apps: ['x', 'x', 7] }, { id: 'a', nombre: 'Dup' }, { id: 'b', nombre: 'B', apps: ['x', 'y'] }], orden: ['x', 'x', 3], colores: { a: '#zzz', b: '#38bdf8' } })
  ok('se limpia: sin duplicados, una app en un solo grupo, colores válidos', n != null && n.grupos.length === 2 && n.grupos[0].nombre === 'Grupo' && n.grupos[0].apps.join() === 'x' && n.grupos[1].apps.join() === 'y' && n.orden.join() === 'x' && !n.colores.a && n.colores.b === '#38BDF8', JSON.stringify(n))
}

console.log(fallos ? `\n${fallos} FALLOS` : '\nTODO BIEN')
if (fallos) process.exit(1)
