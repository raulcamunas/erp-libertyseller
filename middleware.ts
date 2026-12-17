import { createServerClient, type CookieOptions } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'

export async function middleware(request: NextRequest) {
  // LOS JUEGOS (solo Raúl y Mario) pasan sin consultar nada: cada jugada y cada espera de la mesa hacía aquí getUser y la lectura del rol, y la carta
  // tardaba en salir. La ruta se protege sola (lib/juegos/quien-juega.ts valida el token con Supabase y solo deja a esos dos ids; al resto, 403).
  if (request.nextUrl.pathname.startsWith('/api/juegos')) return NextResponse.next({ request })

  let supabaseResponse = NextResponse.next({
    request,
  })

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll()
        },
        // CookieOptions, el tipo real de @supabase/ssr, en vez del `any` que
        // había: `options` lleva la caducidad, el dominio y los flags de la
        // cookie de sesión, y son justo los que hay que pasar tal cual.
        setAll(cookiesToSet: Array<{ name: string; value: string; options?: CookieOptions }>) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value))
          supabaseResponse = NextResponse.next({
            request,
          })
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          )
        },
      },
    }
  )

  // Refrescar sesión si está expirada
  const { data: { user } } = await supabase.auth.getUser()

  const { pathname } = request.nextUrl

  // Rutas públicas (no requieren autenticación)
  /**
   * PENDIENTE DE DECISIÓN: EL REGISTRO SIGUE ABIERTO, Y ESTA LISTA NO ES DONDE
   * SE CIERRA.
   *
   * Que conste por escrito, porque ya se intentó cerrar por aquí y no sirvió:
   * quitar '/auth/signup' de este array NO IMPIDE NADA. Dos líneas más abajo
   * está `pathname.startsWith('/auth/')`, que vuelve a hacer pública toda la
   * carpeta. Comprobado contra el servidor compilado con la línea quitada y sin
   * cookie: GET /auth/signup seguía contestando 200 con el formulario «Crear
   * Cuenta», exactamente igual que antes. Un endurecimiento que no endurece es
   * peor que ninguno, porque hace creer que la puerta está cerrada.
   *
   * EL AGUJERO ES REAL: cualquiera con un correo se hace una cuenta y el
   * trigger handle_new_user le da rol `employee`, y un employee llega por
   * PostgREST —saltándose la interfaz— a finance_periods, finance_payments, los
   * ajustes de NÓMINA y los 512 contactos de company_prospects, porque esas
   * políticas solo piden estar autenticado.
   *
   * CERRARLO SON DOS COSAS, LAS DOS FUERA DE ESTE FICHERO, y las decide el
   * humano porque se notan usando la aplicación (quien abra /auth/signup pasa
   * de ver el formulario a ver un 404):
   *
   *   1. Borrar app/auth/signup/page.tsx.
   *   2. Apagar Authentication › Providers › Email › «Allow new users to sign
   *      up» en el panel de Supabase. Sin esto la 1 no vale: la clave anónima
   *      viaja en el bundle del navegador y con ella se llama directamente a
   *      /auth/v1/signup sin pasar por ninguna página nuestra.
   *
   * Crear cuentas desde Gestión de Usuarios seguiría funcionando: usa
   * auth.admin.createUser() con la clave de servicio, que es la API de
   * administración y no se ve afectada por ese ajuste.
   */
  /**
   * NO HAY REGISTRO. Las cuentas las crea un admin desde Gestión de Usuarios.
   *
   * Lo pidió Raúl expresamente: «solo quiero que los ADMINS puedan hacerse
   * cuenta, nadie puede hacerse cuenta salvo yo y Mario».
   *
   * Antes `/auth/signup` estaba aquí y la página existía, así que cualquiera
   * con un correo se hacía una cuenta y el trigger handle_new_user le daba rol
   * `employee`. Y un employee NO es inofensivo: la auditoría comprobó que llega
   * por PostgREST —saltándose la interfaz— a finance_periods, finance_payments,
   * los ajustes de NÓMINA y los 512 contactos de company_prospects, porque esas
   * políticas solo piden estar autenticado.
   *
   * ESTO ES SOLO LA MITAD DEL ARREGLO. La otra mitad está en el panel de
   * Supabase (Authentication › Providers › Email › «Allow new users to sign up»
   * apagado), porque la clave anónima viaja en el bundle del navegador y con
   * ella se llama directamente a /auth/v1/signup sin pasar por ninguna página
   * nuestra. Borrar la página sin ese ajuste no cierra nada.
   *
   * Crear cuentas desde Gestión de Usuarios sigue funcionando igual: usa
   * auth.admin.createUser() con la clave de servicio, que es la API de
   * administración y ese ajuste no la toca.
   */
  const publicRoutes = ['/auth/login', '/']
  const isPublicRoute = publicRoutes.includes(pathname) ||
                       pathname.startsWith('/auth/') ||
                       pathname.startsWith('/api/') ||
                       pathname.startsWith('/report/commissions/') ||
                       pathname.startsWith('/audit/share/') ||
                       // La página donde el CLIENTE encaja un envío sin entrar al ERP. La credencial es el
                       // token de la dirección (lib/fba/encaje-enlace.ts): da paso a UN envío y se comprueba
                       // en el servidor en cada petición. Solo esta carpeta: nada más del ERP se abre así
                       pathname.startsWith('/encajar/') ||
                       // El análisis de Amazon de un lead (migración 303): el token de la dirección es la credencial y solo abre ESE informe
                       pathname.startsWith('/analisis/') ||
                       // El panel del cliente (qué tareas se le enseñan): igual, el token de la dirección es la credencial y solo sirve para ESE cliente. Solo esta carpeta
                       pathname.startsWith('/tareas-cliente/') ||
                       // El informe de una cuenta para su CLIENTE (migración 307): el token de la dirección es la credencial y solo abre ESE informe
                       pathname.startsWith('/informe/') ||
                       // El tráfico y la conversión de un cliente (migración 322): el token de la dirección Y una clave (cookie firmada) abren SOLO ese panel
                       pathname.startsWith('/trafico/') ||
                       // La página de «listo» que ve el CLIENTE tras dar acceso a su publicidad desde su enlace: no enseña nada de nadie
                       pathname === '/ads-conectado' ||
                       // El auditor de stock para el cliente (migración 323): mismo enlace con clave, solo LEE lo que el auditor guardó
                       pathname.startsWith('/stock/') ||
                       // El panel de PcComponentes de Entrais (migración 329): mismo enlace con clave, solo LEE ventas y cambios de su tienda
                       pathname.startsWith('/pcc/') ||
                       // El Sellerboard de cada cliente (migración 366): enlace + clave (cookie firmada) abren SOLO sus cuentas; los datos, /api/ventas-cliente/<token>
                       pathname.startsWith('/ventas/') ||
                       // El alta del cliente (migración 368): el token de la dirección es la credencial y solo sirve para que ESE cliente nos dé acceso a su tienda y
                       // a su publicidad; los datos, /api/alta/<token>
                       pathname.startsWith('/alta/') ||
                       // El formulario donde un EMPLEADO envía sus datos de pago (migración 320): el token es la credencial, sirve UNA vez y solo para enviar
                       pathname.startsWith('/datos-de-pago/') ||
                       // El PORTAL del cliente para ese mismo envío (propuesta, etiquetas, cajas y envío), con el
                       // MISMO token y las mismas comprobaciones en el servidor (lib/fba/portal.ts)
                       pathname.startsWith('/envio/') ||
                       // La política de privacidad de la app de Windows del tracker (la pide la Microsoft Store): texto fijo, nada privado
                       pathname === '/privacidad/tracker' ||
                       // OAuth de Amazon. Quien llega a estas dos direcciones es
                       // el CLIENTE desde su Seller Central, sin sesión en el
                       // ERP: mandarle al login rompe el flujo a mitad y él no
                       // tiene forma de saber qué ha pasado. Las dos URI están
                       // registradas en el portal de desarrollador de Amazon y
                       // no se pueden cambiar sin volver a pasar por allí.
                       pathname === '/connect' ||
                       pathname === '/callback' ||
                       // El manifiesto de la aplicación instalable: el navegador lo pide sin sesión y no lleva nada privado
                       pathname === '/manifest.webmanifest' ||
                       // El service worker de los avisos push: el navegador lo pide al registrarlo y al comprobar si hay versión nueva, y no lleva nada privado
                       pathname === '/sw.js'

  // Si no hay usuario y no es ruta pública, redirigir a login
  if (!user && !isPublicRoute) {
    const url = request.nextUrl.clone()
    url.pathname = '/auth/login'
    return NextResponse.redirect(url)
  }

  // Si hay usuario y está en login/signup, redirigir a dashboard
  if (user && pathname === '/auth/login') {
    const url = request.nextUrl.clone()
    url.pathname = '/dashboard'
    return NextResponse.redirect(url)
  }

  // Protección de rutas por rol
  if (user) {
    // Obtener el perfil del usuario
    //
    // El `error` se recoge y SE REGISTRA, pero NO cambia la decisión: si la
    // consulta falla se sigue cayendo a 'employee', que es el rol de menos
    // privilegio. Abrir puertas durante una caída de la base es lo contrario de
    // lo que se quiere.
    //
    // QUÉ PROBLEMA RESUELVE: hasta ahora el error se descartaba entero.
    // Comprobado levantando el ERP contra un Supabase de mentira que devolvía
    // 500 en /rest/v1/profiles: el servidor falso registró la petición del
    // middleware, y en el log del ERP no apareció NI UNA LÍNEA por su parte
    // —las 8 líneas de error que sí salieron eran todas de getUserProfile(),
    // que sí hace console.error—. Con la base caída, todo el mundo pasaba a
    // 'employee' y no quedaba rastro de por qué.
    const { data: profile, error: errorPerfil } = await supabase
      .from('profiles')
      .select('role, puesto')
      .eq('id', user.id)
      .single()

    if (errorPerfil) {
      console.error(
        '[middleware] no se ha podido leer el perfil de',
        user.id,
        'para',
        pathname,
        '- se sigue con el rol employee:',
        errorPerfil.message
      )
    }

    const userRole = profile?.role || 'employee'

    /**
     * EL CLIENTE Y LA API (portal de clientes, migración 384). Un usuario con rol 'cliente' es gente de fuera con sesión de verdad: casi todas
     * las rutas de /api se protegen solas mirando si hay sesión, y se escribieron cuando todo el que tenía sesión era del equipo. Así que para
     * él la API está CERRADA salvo lo suyo: el portal, sus informes, sus remesas y las páginas con enlace (que ya llevan su propia credencial).
     * Lo que ve dentro de cada una lo decide la propia ruta (portal_accesos, informes_accesos, fba_accesos).
     */
    if (userRole === 'cliente' && pathname.startsWith('/api/')) {
      // /api/productos/imagenes: las fotos públicas del catálogo de Amazon (Remesas las pinta); la ruta no le deja elegir la conexión
      const suyas = ['/api/portal/', '/api/mis-informes', '/api/informes-clientes/acciones', '/api/fba', '/api/version', '/api/ventas-cliente/', '/api/auth/', '/api/productos/imagenes']
      if (!suyas.some((r) => pathname === r.replace(/\/$/, '') || pathname.startsWith(r))) {
        return NextResponse.json({ error: 'No tienes acceso a esto.' }, { status: 403 })
      }
    }
    /**
     * EL JUGADOR (sala de juegos, migración 393): alguien de fuera que solo juega. La API de los juegos se protege sola (y ni pasa por aquí); del
     * resto de la API, solo lo de la sesión y la versión.
     */
    if (userRole === 'jugador' && pathname.startsWith('/api/')) {
      const suyas = ['/api/auth/', '/api/version']
      if (!suyas.some((r) => pathname === r.replace(/\/$/, '') || pathname.startsWith(r))) {
        return NextResponse.json({ error: 'No tienes acceso a esto.' }, { status: 403 })
      }
    }
    // Un CEO (administrador con puesto 'ceo', lib/usuarios/ceo.ts) entra solo a las pantallas con casilla que tenga marcada, como un empleado. Inline: el middleware no importa la configuración de apps
    const esCeoUsuario = profile?.role === 'admin' && profile?.puesto === 'ceo'

    // Ruta /admin/* - Solo admins
    if (pathname.startsWith('/admin')) {
      if (userRole !== 'admin') {
        const url = request.nextUrl.clone()
        url.pathname = '/dashboard'
        return NextResponse.redirect(url)
      }
    }

    // Ruta /dashboard/* - Admins, employees, partners… y clientes, a UNA sola.
    if (pathname.startsWith('/dashboard')) {
      /**
       * EL ROL 'cliente': GENTE DE FUERA DE LA AGENCIA (nació para Remesas a FBA; desde el 9 dic 2026 es el portal de clientes, migración 384).
       *
       * Ve sus pantallas del portal y nada más: cualquier otra dirección del
       * ERP —el escritorio, otra app, una URL guardada— le rebota a su Inicio
       * del portal, sin mensaje y sin llegar a pedir nada. No se le manda al
       * login porque SÍ tiene sesión; se le manda a donde puede estar.
       *
       * Qué DATOS ve ahí dentro no lo decide esto: lo deciden fba_accesos y el
       * guardián de cada ruta (lib/fba/acceso.ts). Esto solo cierra el resto
       * del edificio.
       */
      if (userRole === 'cliente') {
        // Y sus informes (4 dic 2026, migración 375): qué informes ve lo decide informes_accesos en /api/mis-informes.
        // Y el PORTAL (9 dic 2026, migración 384): su inicio, su Sellerboard y sus facturas; qué datos ve lo decide portal_accesos en /api/portal
        const suyas = ['/dashboard/portal', '/dashboard/mi-sellerboard', '/dashboard/mis-facturas', '/dashboard/mis-informes', '/dashboard/remesas']
        if (!suyas.some((r) => pathname === r || pathname.startsWith(`${r}/`))) {
          const url = request.nextUrl.clone()
          url.pathname = '/dashboard/portal'
          url.search = ''
          return NextResponse.redirect(url)
        }
        return supabaseResponse
      }

      // EL JUGADOR (migración 393): la sala de juegos y sus mesas, nada más. Cualquier otra dirección del ERP, a la sala
      if (userRole === 'jugador') {
        if (pathname === '/dashboard/juegos' || pathname.startsWith('/dashboard/juegos/')) return supabaseResponse
        const url = request.nextUrl.clone()
        url.pathname = '/dashboard/juegos'
        url.search = ''
        return NextResponse.redirect(url)
      }

      // El portal es de los clientes: si entra alguien del equipo, a su Inicio (los administradores lo gestionan en /dashboard/portal-clientes)
      if (pathname === '/dashboard/portal' || pathname.startsWith('/dashboard/mi-sellerboard') || pathname.startsWith('/dashboard/mis-facturas')) {
        const url = request.nextUrl.clone()
        url.pathname = userRole === 'admin' ? '/dashboard/portal-clientes' : '/dashboard'
        url.search = ''
        return NextResponse.redirect(url)
      }

      // Portal de clientes (alta de usuarios cliente y qué ven): solo administradores. El filtro de verdad está en /api/portal-clientes
      if (pathname.startsWith('/dashboard/portal-clientes') && userRole !== 'admin') {
        const url = request.nextUrl.clone()
        url.pathname = '/dashboard'
        url.search = ''
        return NextResponse.redirect(url)
      }

      if (userRole !== 'admin' && userRole !== 'employee' && userRole !== 'partner') {
        const url = request.nextUrl.clone()
        url.pathname = '/auth/login'
        return NextResponse.redirect(url)
      }

      // Ruta /dashboard/users - Solo admin con email específico
      if (pathname === '/dashboard/users') {
        // Mismo criterio que arriba: el error se registra y la decisión no
        // cambia. Aquí un fallo de la consulta deja `profile` a null y el `if`
        // de abajo redirige, que es el lado seguro.
        const { data: profile, error: errorPerfilUsuarios } = await supabase
          .from('profiles')
          .select('email, role, puesto')
          .eq('id', user.id)
          .single()

        if (errorPerfilUsuarios) {
          console.error(
            '[middleware] no se ha podido leer el perfil de',
            user.id,
            'para /dashboard/users - se deniega:',
            errorPerfilUsuarios.message
          )
        }

        // El mismo criterio que lib/usuarios/gestion.ts (puedeGestionarUsuarios) y que las rutas de /api/users: administrador pleno (un CEO no) con el correo del dueño
        if (profile?.role !== 'admin' || profile?.puesto === 'ceo' || profile?.email !== 'raulcamunas369@gmail.com') {
          const url = request.nextUrl.clone()
          url.pathname = '/dashboard'
          return NextResponse.redirect(url)
        }
      }

      // Ruta /dashboard/empleados - Solo admin
      // Aquí está el sueldo de cada persona del equipo. A diferencia de
      // Tesorería, un partner tampoco entra: le basta con el total del mes,
      // que ya recibe por /api/employees/monthly-cost. El filtro de verdad son
      // las políticas RLS de la migración 111 (is_erp_admin); esto evita el
      // viaje y la pantalla vacía.
      if (pathname === '/dashboard/empleados') {
        if (userRole !== 'admin') {
          const url = request.nextUrl.clone()
          url.pathname = '/dashboard'
          return NextResponse.redirect(url)
        }
      }

      // Ruta /dashboard/amazon-api - Solo admin
      // Desde aquí se cambian precios y stock en las tiendas de los CLIENTES, y
      // se guardan las llaves de acceso a esas tiendas. El listón es el mismo
      // que en Control empleados: ni employees ni partners. El filtro de verdad
      // son las políticas RLS de la migración 118 (is_erp_admin, y la tabla de
      // conexiones sin ningún permiso para `authenticated`); esto evita el viaje
      // y la pantalla vacía.
      //
      // startsWith y no una comparación exacta: cualquier subruta que se añada
      // después queda cerrada desde el primer día, sin tener que acordarse.
      //
      // No hace falta en el mapa routeToAppId de más abajo —ese bloque solo se
      // evalúa para `employee`, y un employee ya no ha llegado hasta aquí—,
      // igual que pasa con 'empleados'. El id 'amazon-api' sí tiene que
      // coincidir letra por letra con lib/config/apps.ts y con el INSERT de la
      // migración 118.
      if (pathname.startsWith('/dashboard/amazon-api')) {
        if (userRole !== 'admin') {
          const url = request.nextUrl.clone()
          url.pathname = '/dashboard'
          return NextResponse.redirect(url)
        }
      }

      // Las apps de llevar cuentas de clientes: Cuentas, Marketing Test, SEO Test y Cumplimiento (lib/cuentas/acceso.ts).
      //
      // Hasta el 14 nov 2026 eran solo admin. Desde ese día las llevan también los administrativos, persona a persona con la casilla de cada app
      // (como Tax Reports): un empleado pasa a la comprobación de casillas de más abajo (routeToAppId). Un partner o un cliente NO entra nunca, ni con
      // casilla, porque vería las cuentas de los demás clientes. El filtro de verdad es requireAppDeCuentas() en cada ruta de /api.
      if (
        pathname.startsWith('/dashboard/cuentas') ||
        pathname.startsWith('/dashboard/informes-clientes') ||
        pathname.startsWith('/dashboard/marketing-test') ||
        pathname.startsWith('/dashboard/seo-test') ||
        pathname.startsWith('/dashboard/cumplimiento') ||
        pathname.startsWith('/dashboard/buybox')
      ) {
        if (userRole !== 'admin' && userRole !== 'employee') {
          const url = request.nextUrl.clone()
          url.pathname = '/dashboard'
          return NextResponse.redirect(url)
        }
      }

      // Ruta /dashboard/ventas (Contabilidad Amazon) y las dos de Entrais: hasta el 16 dic 2026 solo admin. Desde ese día también un empleado CON la casilla
      // de cada pantalla (la comprobación de casillas de más abajo, routeToAppId); un partner o un cliente nunca. El filtro de verdad es requireCasilla()
      // en /api/ventas, /api/entrais y /api/pccomponentes (lib/usuarios/acceso-por-casilla.ts)
      if (pathname.startsWith('/dashboard/ventas') || pathname.startsWith('/dashboard/entrais-test') || pathname.startsWith('/dashboard/entrais-pccomponentes')) {
        if (userRole !== 'admin' && userRole !== 'employee') {
          const url = request.nextUrl.clone()
          url.pathname = '/dashboard'
          return NextResponse.redirect(url)
        }
      }

      // Ruta /dashboard/limpieza-ofertas - Solo admin
      //
      // Desde ahí se BORRAN los límites de precio y las rebajas que un cliente
      // puso a mano, de forma masiva y sin deshacer. Es la pantalla con más
      // capacidad de destrozo del ERP.
      if (pathname.startsWith('/dashboard/limpieza-ofertas')) {
        if (userRole !== 'admin') {
          const url = request.nextUrl.clone()
          url.pathname = '/dashboard'
          return NextResponse.redirect(url)
        }
      }

      // Entrais (Amazon y PcComponentes): aquí se usan las credenciales del proveedor de un cliente, se ven sus PRECIOS DE COMPRA y se cambian precios y stock de
      // una cuenta con pedidos reales. Por eso solo entra quien tenga su casilla (bloque de /dashboard/ventas de arriba, desde el 16 dic 2026)

      // Ruta /dashboard/marketing-api - Solo admin
      //
      // Desde aquí se autoriza el acceso a la cuenta de PUBLICIDAD de un
      // cliente y se guardan sus refresh tokens. El mismo listón que Amazon
      // API: ni employees ni partners. El filtro de verdad son las políticas
      // RLS de la migración 148 —ads_connections no tiene NINGUNA, así que con
      // la clave anónima no se lee ni una fila— y el redirect del propio
      // page.tsx, que corre en el servidor. Esto evita el viaje.
      //
      // El id 'marketing-api' tiene que coincidir letra por letra con
      // lib/config/apps.ts y con APPS_SOLO_ADMIN. Si baila en uno, el módulo
      // queda invisible sin dar ningún error.
      if (pathname.startsWith('/dashboard/marketing-api')) {
        if (userRole !== 'admin') {
          const url = request.nextUrl.clone()
          url.pathname = '/dashboard'
          return NextResponse.redirect(url)
        }
      }

      // Ruta /dashboard/growth - Solo admin
      // Growth Partner: el trabajo sobre la cuenta de un cliente —sincronismo
      // de stock, Buy Box, FBM→FBA—. Desde ahí se ven los catálogos y los
      // precios de las tiendas de los CLIENTES y se gasta su cupo de la API de
      // Amazon, así que el listón es el mismo que en Amazon API: ni employees
      // ni partners.
      //
      // Como allí, el filtro de verdad son las políticas RLS y el
      // requireAmazonAdmin() de cada ruta de /api/plataforma: esto evita el
      // viaje y la pantalla vacía. startsWith para que cualquier submódulo que
      // se añada después quede cerrado desde el primer día, sin acordarse.
      //
      // El id 'growth' tiene que coincidir letra por letra con lib/config/apps.ts
      // y con APPS_SOLO_ADMIN. Si baila en uno, el módulo queda invisible sin
      // dar ningún error.
      //
      // CON UNA EXCEPCIÓN, Y SOLO UNA: quien tenga el permiso suelto
      // 'stock-sync' entra, y la página le enseña ÚNICAMENTE ese submódulo (ver
      // lib/growth/acceso.ts). Es la persona de operaciones, que sube el stock
      // dos veces por semana y que hasta la mudanza entraba por
      // /dashboard/stock-sync. No se le abre nada nuevo: se le devuelve la
      // pantalla que ya usaba. Sin esto se quedaba sin ninguna puerta y sin
      // ningún mensaje, con el permiso todavía puesto en la pantalla de
      // usuarios.
      if (pathname.startsWith('/dashboard/growth')) {
        let puedeEntrar = userRole === 'admin'

        if (!puedeEntrar && userRole === 'employee') {
          const { data: permisoStock } = await supabase
            .from('user_app_permissions')
            .select('can_access')
            .eq('user_id', user.id)
            .eq('app_id', 'stock-sync')
            .single()
          puedeEntrar = permisoStock?.can_access === true
        }

        if (!puedeEntrar) {
          const url = request.nextUrl.clone()
          url.pathname = '/dashboard'
          return NextResponse.redirect(url)
        }
      }

      // Ruta /dashboard/plataforma - Solo admin
      // Ya no es un módulo: la página redirige a la pestaña «Ingesta» de Amazon
      // API, que está cerrada igual. El gate se queda porque la dirección sigue
      // viva en marcadores y no tiene sentido dejar que un employee llegue a un
      // redirect que va a rebotarle de todas formas.
      if (pathname.startsWith('/dashboard/plataforma')) {
        if (userRole !== 'admin') {
          const url = request.nextUrl.clone()
          url.pathname = '/dashboard'
          return NextResponse.redirect(url)
        }
      }

      // Ruta /dashboard/disenos - Solo admin
      // El comparador de propuestas de rediseño. Dos motivos para cerrarlo, no
      // uno: la elección del diseño la toman los socios —enseñar tres ERP
      // posibles antes de que haya uno elegido siembra tres expectativas para
      // defraudar dos—, y además las maquetas llevan nombres reales de cuentas y
      // clientes de la agencia (con cifras y estados inventados), que es lo que
      // hace que se pueda juzgar una tabla de verdad.
      //
      // No entra en el mapa routeToAppId de más abajo ni en
      // user_app_permissions: no se puede conceder suelto, es admin o nada.
      // El filtro de verdad es el redirect del propio page.tsx, que corre en el
      // servidor; esto evita el viaje.
      if (pathname.startsWith('/dashboard/disenos')) {
        if (userRole !== 'admin') {
          const url = request.nextUrl.clone()
          url.pathname = '/dashboard'
          return NextResponse.redirect(url)
        }
      }

      // Protección para partners: solo pueden acceder a /dashboard/clients si son miembros
      if (userRole === 'partner' && pathname.startsWith('/dashboard/clients')) {
        const { data: memberClients } = await supabase
          .from('client_members')
          .select('client_id')
          .eq('user_id', user.id)
          .limit(1)
        
        if (!memberClients || memberClients.length === 0) {
          const url = request.nextUrl.clone()
          url.pathname = '/dashboard'
          return NextResponse.redirect(url)
        }
      }

      // Bloquear partners de otras rutas excepto /dashboard y /dashboard/clients
      if (
        userRole === 'partner' &&
        pathname !== '/dashboard' &&
        !pathname.startsWith('/dashboard/clients') &&
        !pathname.startsWith('/dashboard/monthly-closings') &&
        !pathname.startsWith('/dashboard/biweekly-reports')
      ) {
        const url = request.nextUrl.clone()
        url.pathname = '/dashboard'
        return NextResponse.redirect(url)
      }

      // Verificar permisos por aplicación (excepto para admins, partners y rutas especiales)
      if ((userRole === 'employee' || esCeoUsuario) && pathname !== '/dashboard' && pathname !== '/dashboard/users') {
        // Mapear rutas a app_ids
        const routeToAppId: Record<string, string> = {
          '/dashboard/leads': 'leads',
          '/dashboard/web-leads': 'web-leads',
          '/dashboard/linkedin': 'linkedin',
          '/dashboard/finances': 'finances',
          '/dashboard/commissions': 'commissions',
          '/dashboard/monthly-closings': 'monthly-closings',
          '/dashboard/biweekly-reports': 'biweekly-reports',
          '/dashboard/horas': 'horas',
          '/dashboard/cold-calling': 'cold-calling',
          '/dashboard/marketing-ads': 'marketing-ads',
          // Sincronismo de stock ya no es una app del menú: su pantalla vive
          // dentro de Growth Partner. Esta dirección sigue existiendo y
          // redirige, así que la entrada se queda para que un employee sin el
          // permiso siga rebotando aquí y no en el destino.
          //
          // OJO: Growth Partner es SOLO ADMIN, así que un employee CON el
          // permiso 'stock-sync' pasa este filtro y rebota en el gate de
          // /dashboard/growth. Es la consecuencia de mover el módulo, está
          // dicha en el informe y hay que decidirla: hoy quien sube el stock a
          // Amazon dos veces por semana es la persona de operaciones, y su rol
          // es 'employee'.
          '/dashboard/stock-sync': 'stock-sync',
          '/dashboard/reports': 'reports',
          '/dashboard/documents': 'documents',
          // Tax Reports. El id va LETRA POR LETRA igual que en lib/config/apps.ts
          // (APP_TAX_REPORTS), que el redirect de app/dashboard/tax-reports/page.tsx
          // y que el requireAppAccess('tax-reports') de sus rutas de API: si baila
          // en uno, la pantalla se abre y la API contesta 403 sin decir por qué.
          //
          // No es el filtro de verdad —ese es el redirect de la página, que corre
          // en servidor, más las políticas de la migración 200—, pero sin esta
          // línea un employee sin el permiso cargaba la pantalla entera para que
          // el redirect lo echara después. Las demás apps del menú están aquí.
          '/dashboard/tax-reports': 'tax-reports',
          // Vacaciones va aquí y no en el bloque de solo-admin de arriba: es la
          // pantalla del equipo, cada uno ve SU saldo y SUS peticiones y no
          // lleva ningún dato salarial. El permiso lo reparte la migración 116
          // a admins y employees; el filtro de verdad son sus políticas RLS.
          '/dashboard/vacaciones': 'vacaciones',
          // Mi rendimiento: cada comercial ve el suyo. El permiso lo reparte la migración 234 a los
          // comerciales y a quien supervisa al equipo; el filtro de verdad son las políticas RLS de las
          // tablas rinkel_*, que dejan leer lo propio (o todo a quien supervisa) y nada más.
          '/dashboard/rendimiento': 'rendimiento',
          '/dashboard/rendimiento/informe': 'rendimiento',
          // Configuración de correos (dentro de Mi rendimiento): la abre quien tenga la casilla suelta; un admin entra siempre. El filtro de
          // verdad es requireAppAccess en /api/correo/laboratorio/* (las tablas están cerradas al navegador); el id va letra por letra como en lib/config/apps.ts
          '/dashboard/rendimiento/correos': 'config-correos',
          // Correo: cada comercial lee y escribe desde SU buzón. El permiso lo reparte la migración 236 a los
          // comerciales y a quien supervisa; el filtro de verdad está en las rutas /api/correo, que deciden qué
          // buzón abre cada persona (las tablas correo_* están cerradas al navegador).
          '/dashboard/correo': 'correo',
          // Actividad del equipo: la ven los administradores y quien tenga la casilla. El filtro de verdad es requireAppAccess('actividad')
          // en /api/actividad/equipo y /persona (la tabla está cerrada al navegador); el id va letra por letra como en lib/config/apps.ts
          '/dashboard/actividad': 'actividad',
          // Tracker (app de Windows): el filtro de verdad es requireAppAccess('tracker') en /api/tracker/panel/*
          '/dashboard/tracker': 'tracker',
          '/dashboard/tracker/antiguo': 'tracker',
          // Briefing: lo ven los administradores y quien tenga la casilla. El filtro de verdad es la comprobación de la propia página y
          // requireAppAccess('briefing') en /api/briefing/marcar (las tablas están cerradas al navegador); el id va letra por letra como en lib/config/apps.ts
          '/dashboard/briefing': 'briefing',
          // Las apps de llevar cuentas (lib/cuentas/acceso.ts): un empleado o un CEO, solo con la casilla. El id va letra por letra como en lib/config/apps.ts
          '/dashboard/cuentas': 'cuentas',
          '/dashboard/marketing-test': 'marketing-test',
          '/dashboard/seo-test': 'seo-test',
          '/dashboard/cumplimiento': 'cumplimiento',
          '/dashboard/buybox': 'buybox',
          // Imágenes de listing (Herramientas Agencia): con la casilla; el id va letra por letra como en lib/config/apps.ts
          '/dashboard/imagenes-listing': 'imagenes-listing',
          // Contabilidad Amazon y Entrais (16 dic 2026, lib/usuarios/acceso-por-casilla.ts): cada pantalla con su casilla; el id va letra por letra como en lib/config/apps.ts
          '/dashboard/ventas': 'ventas',
          '/dashboard/ventas/productos': 'ventas-productos',
          '/dashboard/ventas/envio': 'ventas-envio',
          '/dashboard/ventas/flujo': 'ventas-flujo',
          '/dashboard/ventas/configuracion': 'ventas-configuracion',
          '/dashboard/ventas/resenas': 'ventas-resenas',
          '/dashboard/entrais-test': 'entrais-test',
          '/dashboard/entrais-pccomponentes': 'entrais-pccomponentes',
        }

        const appId = routeToAppId[pathname]
        if (appId) {
          // Verificar si el usuario tiene permiso para esta app
          const { data: permission } = await supabase
            .from('user_app_permissions')
            .select('can_access')
            .eq('user_id', user.id)
            .eq('app_id', appId)
            .single()

          // Si no tiene permiso explícito, denegar acceso
          if (!permission?.can_access) {
            const url = request.nextUrl.clone()
            url.pathname = '/dashboard'
            return NextResponse.redirect(url)
          }
        }
      }
    }
  }

  return supabaseResponse
}

export const config = {
  matcher: [
    /*
     * Match all request paths except for the ones starting with:
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - favicon.ico (favicon file)
     * Feel free to modify this pattern to include more paths.
     */
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
  ],
}

