import { createClient } from '@/lib/supabase/server'
import { getUserProfile } from '@/lib/supabase/get-user-profile'
import { redirect } from 'next/navigation'
import { esCeo } from '@/lib/usuarios/ceo'
import { APP_SOPS, esDelEquipo } from '@/lib/sops/acceso'
import { apps, APPS_DEL_PORTAL, APPS_FUERA_DEL_MENU, APPS_OCULTAS_A_ADMIN, APPS_SOLO_ADMIN, APP_CRM, APP_GROWTH, puedeVerCrm, puedeVerGrowth } from '@/lib/config/apps'
import { InicioApps } from '@/components/inicio/InicioApps'
import { primerNombre } from '@/lib/inicio/saludo'
import { leerMenuPersonal } from '@/lib/layout/menu-personal-servidor'
import { jugadorDeLaSala } from '@/lib/juegos/jugadores'

export default async function DashboardPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) {
    redirect('/auth/login')
  }

  const profile = await getUserProfile()

  if (!profile) {
    redirect('/auth/login')
  }

  // Obtener permisos del usuario
  let userPermissions: Set<string> = new Set()
  
  // Si es admin, tiene acceso a todo. Un CEO (lib/usuarios/ceo.ts) no: se cargan sus casillas como las de un empleado
  if (profile.role === 'admin' && !esCeo(profile.role, profile.puesto)) {
    userPermissions = new Set(apps.map(app => app.id))
  } else if (profile.role === 'partner') {
    // Los partners solo tienen acceso a client-canvas (si son miembros de algún cliente)
    // Verificar si el partner es miembro de algún cliente
    const { data: memberClients } = await supabase
      .from('client_members')
      .select('client_id')
      .eq('user_id', user.id)
      .limit(1)
    
    if (memberClients && memberClients.length > 0) {
      userPermissions.add('client-canvas')
    }
  } else {
    // Si es employee, cargar permisos específicos
    const { data: permissions } = await supabase
      .from('user_app_permissions')
      .select('app_id')
      .eq('user_id', user.id)
      .eq('can_access', true)

    if (permissions) {
      userPermissions = new Set(permissions.map(p => p.app_id))
    }
  }

  // Filtrar apps según permisos
  const filteredApps = apps.filter(app => {
    // Las que se abren desde otra pantalla (Actividad del equipo, desde Mi rendimiento) no tienen tarjeta
    if (APPS_FUERA_DEL_MENU.has(app.id)) return false
    // El rol 'cliente' es gente de fuera: ve Remesas a FBA y absolutamente nada
    // más, ni el Inicio. El middleware ya le cierra las rutas; esto es para que
    // el menú no le enseñe puertas que no puede abrir.
    // (Un cliente no llega aquí: el middleware le lleva a su portal, /dashboard/portal)
    if (profile.role === 'cliente') return false
    // Las pantallas del portal son de los clientes: la agencia las gestiona en Portal de clientes e Informes Clientes
    if (APPS_DEL_PORTAL.has(app.id)) return false

    // Home siempre visible
    if (app.id === 'home') return true
    // SOP's: el equipo entero, sin casilla (también un CEO); ni partners ni clientes
    if (app.id === APP_SOPS) return esDelEquipo(profile.role)
    // Un CEO ve solo las aplicaciones con casilla (lib/usuarios/ceo.ts)
    if (esCeo(profile.role, profile.puesto) && app.id !== 'users') return userPermissions.has(app.id)
    
    // Gestión de usuarios solo para admin específico
    if (app.id === 'users') {
      return profile.role === 'admin' && profile.email === 'raulcamunas369@gmail.com'
    }
    // Los Juegos, solo Raúl y Mario
    if (app.id === 'juegos') return jugadorDeLaSala(profile.id) !== null

    // Las apps de solo-admin, con el motivo de cada una escrito junto a la
    // lista en lib/config/apps.ts. Se comprueba ANTES del "para admins, acceso
    // a todo" de abajo para que ni un employee con el permiso suelto en
    // user_app_permissions las vea.
    if (APPS_SOLO_ADMIN.has(app.id)) {
      return profile.role === 'admin' && !APPS_OCULTAS_A_ADMIN.has(app.id)
    }

    // Las que el admin no usa. No es un permiso: el módulo sigue abierto y
    // quien lo tenga concedido lo sigue viendo. Ver APPS_OCULTAS_A_ADMIN.
    if (profile.role === 'admin' && APPS_OCULTAS_A_ADMIN.has(app.id)) return false

    // Growth Partner: admin, más quien tenga el permiso suelto 'stock-sync', que
    // dentro solo ve el sincronismo. Ver lib/growth/acceso.ts.
    if (app.id === APP_GROWTH) {
      return puedeVerGrowth(profile.role, userPermissions)
    }

    // El CRM de clientes: admin, o quien supervisa al equipo comercial ('equipo-comercial').
    if (app.id === APP_CRM) {
      return puedeVerCrm(profile.role, userPermissions)
    }

    // Para admins, acceso a todo
    if (profile.role === 'admin') return true
    
    // Para partners, solo acceso a client-canvas si tienen permisos
    if (profile.role === 'partner') {
      return userPermissions.has(app.id)
    }
    
    // Para employees, verificar permisos
    return userPermissions.has(app.id)
  })

  // El menú que se ha hecho esa persona («Editar menú»): las secciones del Inicio salen ya en su orden y con sus colores
  const menuPersonal = profile.role === 'cliente' ? null : await leerMenuPersonal(user.id)

  // «Inicio» es esta misma pantalla: no se enseña su tarjeta. Cómo se pinta todo lo demás (cabecera, rejilla, movimiento) está en components/inicio
  return (
    <InicioApps
      nombre={primerNombre(profile.full_name, user.email)}
      rol={profile.role}
      puesto={profile.puesto}
      apps={filteredApps.filter((app) => app.id !== 'home')}
      idsDelMenu={filteredApps.map((app) => app.id)}
      menuPersonal={menuPersonal}
      usuarioId={profile.role === 'cliente' ? null : user.id}
    />
  )
}
