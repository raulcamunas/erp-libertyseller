import type { RolUsuario } from '@/lib/types/users'
import { APPS_OCULTAS_A_ADMIN, PERMISOS_SUELTOS, apps } from '@/lib/config/apps'
import { APPS_SIN_MARCAR_AL_HACER_CEO, PUESTO_CEO } from '@/lib/usuarios/ceo'

/**
 * LOS PUESTOS DEL EQUIPO: COMERCIAL, MANAGER COMERCIAL, COMERCIAL AUTÓNOMO Y GESTIÓN ADMINISTRATIVA — PURO.
 * =====================================================================================
 * Lo usan Gestión de Usuarios (el desplegable «Rol» y las casillas que se pre-marcan) y las rutas que crean y editan usuarios. Se comprueba con puestos.prueba.ts.
 *
 * UN PUESTO NO ES UN ROL. `profiles.role` sigue siendo uno de admin / employee / partner / cliente: hay muchísimo código con `role === 'employee'` (el layout, el registro
 * de actividad, las apps que se quedan abiertas, la barra lateral…) y un rol nuevo lo rompería sin dar error. El puesto es una columna aparte (`profiles.puesto`, migración
 * 257) que solo existe para NOMBRAR a cada persona y para PRE-MARCAR las casillas al crear o editar a alguien. Lo que da acceso a algo sigue siendo el rol y las casillas.
 * Por eso el desplegable ofrece los tres puestos como si fueran roles, pero al guardar se convierten en `role = 'employee'` + `puesto`.
 *
 * LAS CASILLAS DE CADA PUESTO salen de lo que tiene hoy el equipo de verdad (leído de user_app_permissions el 27 oct 2026): los cuatro comerciales tienen exactamente
 * agenda, cold-calling, correo, horas y rendimiento; el que supervisa suma equipo-comercial y correo-supervision; la persona de administración tiene correo y vacaciones.
 * Son un punto de partida: se pueden quitar y añadir a mano antes de guardar.
 */

export type Puesto = 'comercial' | 'manager_comercial' | 'comercial_autonomo' | 'gestion_administrativa'

export const PUESTOS: readonly Puesto[] = ['comercial', 'manager_comercial', 'comercial_autonomo', 'gestion_administrativa']

export const esPuesto = (v: unknown): v is Puesto => typeof v === 'string' && (PUESTOS as readonly string[]).includes(v)

export const ETIQUETA_DE_PUESTO: Record<Puesto, string> = {
  comercial: 'Comercial',
  manager_comercial: 'Manager Comercial',
  comercial_autonomo: 'Comercial Autónomo',
  gestion_administrativa: 'Gestión Administrativa',
}

/**
 * «CEO» también se elige en el desplegable, pero NO es un puesto de empleado: se guarda como administrador + `profiles.puesto = 'ceo'` (lib/usuarios/ceo.ts) y por eso no está en
 * PUESTOS ni tiene casillas que pre-marcar. Es la dirección sin las apps de desarrollo (Chat y Tareas de clientes).
 */
export type PuestoDeDireccion = typeof PUESTO_CEO

/** Lo que se guarda en `profiles.puesto`: el de un empleado o el de dirección */
export type PuestoGuardado = Puesto | PuestoDeDireccion

/** Lo que se elige en el desplegable «Rol»: los roles del ERP y, además, los puestos y el CEO */
export type OpcionDeRol = RolUsuario | Puesto | PuestoDeDireccion

export interface OpcionDelDesplegable {
  valor: OpcionDeRol
  etiqueta: string
  /** Para agrupar en el desplegable */
  grupo: 'empleado' | 'puesto' | 'direccion' | 'externo'
  /** Qué significa, en una frase */
  ayuda: string
}

export const OPCIONES_DE_ROL: readonly OpcionDelDesplegable[] = [
  { valor: 'employee', etiqueta: 'Empleado', grupo: 'empleado', ayuda: 'Un empleado sin puesto concreto: solo tiene lo que se le marque abajo.' },
  { valor: 'comercial', etiqueta: 'Comercial', grupo: 'puesto', ayuda: 'Llama y agenda citas. Sale en el equipo de Cold Calling y en la Agenda, y se puede asignar leads y listas.' },
  {
    valor: 'manager_comercial',
    etiqueta: 'Manager Comercial',
    grupo: 'puesto',
    ayuda: 'Supervisa al equipo comercial: ve todos los leads, la agenda y los correos del equipo, y reparte listas y leads entre los comerciales.',
  },
  {
    valor: 'comercial_autonomo',
    etiqueta: 'Comercial Autónomo',
    grupo: 'puesto',
    ayuda: 'Vende por su cuenta: en el CRM de clientes ve SOLO los suyos (los que lleva él) y puede darlos de alta, pasarlos de fase, descartarlos y cerrarlos. No ve los de nadie más, ni importes, ni costes del equipo.',
  },
  { valor: 'gestion_administrativa', etiqueta: 'Gestión Administrativa', grupo: 'puesto', ayuda: 'Administración: correo y vacaciones. No llama ni entra en Cold Calling.' },
  { valor: 'admin', etiqueta: 'Admin', grupo: 'direccion', ayuda: 'Dirección: accede a todo.' },
  {
    valor: PUESTO_CEO,
    etiqueta: 'CEO',
    grupo: 'direccion',
    ayuda: 'Dirección con el acceso que se le marque, como cualquier otro rol. Al elegirlo se marcan todas las aplicaciones MENOS el Chat del equipo y Tareas de clientes (lo que se desarrolla dentro del ERP); se le puede dar o quitar cualquier acceso abajo.',
  },
  { valor: 'partner', etiqueta: 'Partner', grupo: 'direccion', ayuda: 'Socio: accede a casi todo, incluidas las finanzas.' },
  { valor: 'cliente', etiqueta: 'Cliente (solo Remesas a FBA)', grupo: 'externo', ayuda: 'Fuera de la agencia: solo entra en Remesas a FBA, a las cuentas que se le den.' },
]

const ROLES: readonly string[] = ['admin', 'employee', 'partner', 'cliente']

/** La opción del desplegable que corresponde a un usuario ya guardado */
export function opcionDeRol(role: unknown, puesto: unknown): OpcionDeRol {
  if (role === 'admin' && puesto === PUESTO_CEO) return PUESTO_CEO
  if (typeof role === 'string' && ROLES.includes(role) && role !== 'employee') return role as RolUsuario
  return esPuesto(puesto) ? puesto : 'employee'
}

/** Lo que se guarda para una opción del desplegable: el rol del ERP y, si es un puesto, el puesto */
export function rolYPuestoDe(opcion: OpcionDeRol): { role: RolUsuario; puesto: PuestoGuardado | null } {
  if (opcion === PUESTO_CEO) return { role: 'admin', puesto: PUESTO_CEO }
  return esPuesto(opcion) ? { role: 'employee', puesto: opcion } : { role: opcion, puesto: null }
}

/** Cómo se nombra a alguien en la tabla de usuarios */
export function etiquetaDeRol(role: unknown, puesto: unknown): string {
  const opcion = opcionDeRol(role, puesto)
  if (opcion === PUESTO_CEO) return 'CEO'
  if (esPuesto(opcion)) return ETIQUETA_DE_PUESTO[opcion]
  return opcion === 'admin' ? 'Admin' : opcion === 'partner' ? 'Partner' : opcion === 'cliente' ? 'Cliente' : 'Empleado'
}

/* ------------------------------------------------------------------ */
/* Las casillas que se pre-marcan                                      */
/* ------------------------------------------------------------------ */

const BASE_COMERCIAL = ['agenda', 'cold-calling', 'correo', 'horas', 'rendimiento'] as const

/**
 * Los ids tienen que existir en `apps` o en `PERMISOS_SUELTOS` de lib/config/apps.ts, LETRA POR LETRA: uno que no exista no da ningún error, simplemente no se marca nada.
 * puestos.prueba.ts lo comprueba contra esas dos listas.
 */
export const PERMISOS_DEL_PUESTO: Readonly<Record<Puesto, readonly string[]>> = {
  comercial: BASE_COMERCIAL,
  manager_comercial: [...BASE_COMERCIAL, 'equipo-comercial', 'correo-supervision', 'gestion-listas'],
  // Solo lo suyo: el CRM de sus clientes. El resto (agenda, correo…) se le marca a mano si lo necesita
  comercial_autonomo: ['crm-propios'],
  // Las apps de llevar cuentas (Cuentas, PPC, SEO, Cumplimiento) NO se marcan solas: están en pruebas y solo las abre un administrador (Raúl, 14 nov 2026)
  gestion_administrativa: ['correo', 'vacaciones', 'tareas-clientes'],
}

export interface Casilla {
  app_id: string
  can_access: boolean
}

/**
 * Marca las casillas de un puesto sobre la lista de casillas del formulario.
 *   · 'sustituir'  deja marcadas SOLO las del puesto (al crear a alguien: no tiene nada que conservar)
 *   · 'sumar'      añade las del puesto a las que ya tenía (al editar: cambiar de puesto no le quita lo que ya se le dio)
 * Sin puesto (un empleado a secas) no toca nada. Solo cambia las casillas que existen en la lista.
 */
export function aplicarPuesto<T extends Casilla>(casillas: readonly T[], puesto: PuestoGuardado | null, modo: 'sustituir' | 'sumar'): T[] {
  if (puesto === null) return casillas.map((c) => ({ ...c }))
  // El CEO: todas las aplicaciones (las que tienen tarjeta; no los permisos sueltos) menos lo que se desarrolla dentro del ERP
  if (puesto === PUESTO_CEO) {
    // Tampoco las que ya no se usan (APPS_OCULTAS_A_ADMIN): a Mario se le marcaron al hacerle CEO y le salían en el menú (1 dic 2026)
    const delCeo = new Set(apps.map((a) => a.id).filter((id) => !APPS_SIN_MARCAR_AL_HACER_CEO.has(id) && !APPS_OCULTAS_A_ADMIN.has(id) && !PERMISOS_SUELTOS.some((p) => p.id === id)))
    return casillas.map((c) => ({ ...c, can_access: delCeo.has(c.app_id) ? true : modo === 'sustituir' ? false : c.can_access }))
  }
  const del = new Set(PERMISOS_DEL_PUESTO[puesto])
  return casillas.map((c) => ({ ...c, can_access: del.has(c.app_id) ? true : modo === 'sustituir' ? false : c.can_access }))
}

/** ¿Es alguien que llama? Un Comercial sí, siempre; una Gestión Administrativa no; un Manager o un Autónomo según lo que se marque (por defecto, lo que ya era: un autónomo no) */
export function esComercialDelPuesto(puesto: PuestoGuardado | null, marcado: boolean | undefined): boolean | undefined {
  if (puesto === 'comercial') return true
  if (puesto === 'gestion_administrativa') return false
  return marcado
}

/** ¿Se le crea una lista de leads propia al darlo de alta? A quien llama (un comercial, o un manager que también llama) */
export function llevaListaPropia(puesto: PuestoGuardado | null, esComercial: boolean): boolean {
  return puesto === 'comercial' || (puesto === 'manager_comercial' && esComercial)
}

/* ------------------------------------------------------------------ */
/* Lo que llega a las rutas                                            */
/* ------------------------------------------------------------------ */

export type CambioDePuesto = { ok: true; puesto?: PuestoGuardado | null; is_comercial?: boolean } | { ok: false; error: string }

/**
 * Lo que una petición de crear o editar un usuario quiere cambiar de su puesto, ya validado.
 *   · `puesto`       undefined = no se toca · null = se quita · un puesto = se pone. Solo un empleado puede tener puesto; si el rol final no lo es, se quita.
 *   · `is_comercial` undefined = no se toca. Un Comercial siempre es true y una Gestión Administrativa siempre false, diga lo que diga la petición.
 * `rolFinal` es el rol que tendrá la persona al terminar (el de la petición, o el que ya tenía si la petición no lo cambia).
 */
export function cambioDePuestoDeLaPeticion(cuerpo: { puesto?: unknown; is_comercial?: unknown }, rolFinal: string): CambioDePuesto {
  let puesto: PuestoGuardado | null | undefined
  if (cuerpo.puesto === undefined) puesto = undefined
  else if (cuerpo.puesto === null || cuerpo.puesto === '') puesto = null
  else if (esPuesto(cuerpo.puesto) || cuerpo.puesto === PUESTO_CEO) puesto = cuerpo.puesto
  else return { ok: false, error: 'Ese puesto no existe' }

  // El CEO es un administrador; los demás puestos, de empleados
  if (puesto === PUESTO_CEO && rolFinal !== 'admin') return { ok: false, error: 'El puesto de CEO solo se le puede dar a un administrador' }
  if (puesto && puesto !== PUESTO_CEO && rolFinal !== 'employee') return { ok: false, error: 'Un puesto solo se le puede dar a un empleado' }
  // Sin decir nada del puesto: a un empleado no se le toca; a un admin tampoco (puede ser un CEO y editarlo no lo vuelve admin); al resto se le quita el que se le quedara
  if (puesto === undefined && rolFinal !== 'employee' && rolFinal !== 'admin') puesto = null

  let marcado: boolean | undefined
  if (cuerpo.is_comercial === undefined) marcado = undefined
  else if (typeof cuerpo.is_comercial === 'boolean') marcado = cuerpo.is_comercial
  else return { ok: false, error: 'is_comercial tiene que ser verdadero o falso' }

  const salida: { ok: true; puesto?: PuestoGuardado | null; is_comercial?: boolean } = { ok: true }
  if (puesto !== undefined) salida.puesto = puesto
  const comercial = esComercialDelPuesto(puesto && puesto !== PUESTO_CEO ? puesto : null, marcado)
  if (comercial !== undefined) salida.is_comercial = comercial
  return salida
}
