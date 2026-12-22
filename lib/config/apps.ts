import {
  MessagesSquare,
  Crown,
  Boxes,
  Home,
  Users,
  Calculator,
  Globe,
  Linkedin,
  MonitorDot,
  Clock,
  Timer,
  PhoneCall,
  Landmark,
  Tag,
  Store,
  Megaphone,
  PhoneForwarded,
  CalendarDays,
  CalendarRange,
  HandCoins,
  Palmtree,
  Palette,
  Plug,
  Sprout,
  Eraser,
  Receipt,
  FileSpreadsheet,
  Gauge,
  Mail,
  Eye,
  Warehouse,
  Wrench,
  BookOpen,
  BookOpenText,
  Handshake,
  KanbanSquare,
  FlaskConical,
  SearchCheck,
  ClipboardCheck,
  BriefcaseBusiness,
  ChartNoAxesCombined,
  Coins,
  PackageSearch,
  Star,
  Truck,
  Wallet,
  Settings2,
  ImagePlus,
  FileChartColumn,
  BookOpenCheck,
  UserRoundCheck,
  LayoutDashboard,
  Gamepad2,
} from 'lucide-react'
import { LucideIcon } from 'lucide-react'
import type { GrupoParaElMenu } from '@/lib/layout/menu'

export interface AppConfig {
  id: string
  name: string
  /** El nombre que cabe debajo de un icono en el móvil (Inicio y barra de abajo). Sin él se usa `name` */
  nombreCorto?: string
  description: string
  icon: LucideIcon
  route: string
  badge?: string | number
  status?: 'active' | 'inactive' | 'new'
  category?: 'core' | 'productivity' | 'analytics'
}

export const apps: AppConfig[] = [
  {
    id: 'home',
    name: 'Inicio',
    description: 'Dashboard principal',
    icon: Home,
    route: '/dashboard',
    status: 'active',
    category: 'core'
  },
  {
    id: 'web-leads',
    name: 'CRM Leads Web',
    nombreCorto: 'Leads web',
    description: 'Leads desde tu sitio web',
    icon: Globe,
    route: '/dashboard/web-leads',
    status: 'active',
    category: 'core'
  },
  {
    id: 'linkedin',
    name: 'LinkedIn Prospección',
    nombreCorto: 'LinkedIn',
    description: 'Gestión de prospección ABM en LinkedIn',
    icon: Linkedin,
    route: '/dashboard/linkedin',
    status: 'active',
    category: 'core'
  },
  {
    id: 'agenda',
    name: 'Agenda Comercial',
    nombreCorto: 'Agenda',
    description: 'Calendario de citas del equipo, sincronizado con Google Calendar',
    icon: CalendarDays,
    route: '/dashboard/agenda',
    status: 'new',
    category: 'core'
  },
  {
    // EL CRM DE CLIENTES, que vivía como un botón de la Agenda (/dashboard/agenda/crm) y ahora es una entrada del menú lateral con su propia ruta. Lo ve un administrador,
    // quien supervisa al equipo comercial (el permiso suelto 'equipo-comercial': todos los clientes) y el comercial autónomo (el permiso suelto 'crm-propios': solo los suyos),
    // nadie más: es el mismo corte que aplican las políticas RLS de las migraciones 212 y 261 sobre las tablas crm_*. NO tiene casilla propia en Gestión de Usuarios que
    // sirva (ver APPS_SIN_EFECTO): el acceso se da con esos permisos.
    // El id va LETRA POR LETRA igual que en APP_CRM, en el filtro del menú (AppSidebar) y en el de la rejilla de Inicio.
    id: 'crm',
    name: 'CRM de clientes',
    nombreCorto: 'CRM',
    description: 'Cada cliente en un solo sitio: su fase, lo hablado en la reunión, la propuesta y los documentos',
    icon: Handshake,
    route: '/dashboard/crm',
    status: 'new',
    category: 'core'
  },
  {
    // LAS TAREAS DE CADA CLIENTE, en tablero, tabla, cronograma y calendario, conectadas en los dos sentidos con el Notion «Tareas Clientes». Lo ve un administrador y
    // quien tenga esta casilla en Gestión de Usuarios; un `partner` NO entra por serlo. El filtro de verdad son las políticas RLS de las tablas tc_* (migración 275) y
    // exigirTareas() en las rutas de /api/tareas-clientes. El id va LETRA POR LETRA igual que en la función SQL `puede_ver_tareas_clientes`, en lib/tareas-clientes/acceso.ts
    // y en lib/usuarios/puestos.ts.
    id: 'tareas-clientes',
    name: 'Tareas de clientes',
    nombreCorto: 'Tareas',
    description: 'El tablero de tareas de cada cliente, conectado con Notion: arrastrar, comentar y asignar',
    icon: KanbanSquare,
    route: '/dashboard/tareas-clientes',
    status: 'new',
    category: 'core'
  },
  {
    // EL CHAT DEL EQUIPO: canales, chats privados y mensajes directos dentro del ERP (y, después, juntas con pantalla compartida). Lo ve un administrador y quien tenga esta casilla en
    // Gestión de Usuarios. Las tablas chat_* están cerradas al navegador: todo pasa por /api/chat, que comprueba quién es miembro de qué (migración 284). El id va LETRA POR LETRA
    // igual que en la función SQL `puede_ver_chat` y en lib/chat/acceso.ts.
    id: 'chat',
    name: 'Chat',
    nombreCorto: 'Chat',
    description: 'Canales, chats privados y mensajes directos del equipo, sin salir del ERP',
    icon: MessagesSquare,
    route: '/dashboard/chat',
    status: 'new',
    category: 'core'
  },
  {
    id: 'commissions',
    name: 'Comisiones',
    nombreCorto: 'Comisiones',
    description: 'Calculadora de comisiones y liquidaciones',
    icon: Calculator,
    route: '/dashboard/commissions',
    status: 'active',
    category: 'core'
  },
  {
    id: 'commissions-shoes-f',
    name: 'Comisiones Shoes F',
    nombreCorto: 'Shoes F',
    description: 'Comparativa de años + % manual + desglose por país',
    icon: Calculator,
    route: '/dashboard/commissions-shoes-f',
    status: 'active',
    category: 'core'
  },
  {
    id: 'cold-calling',
    name: 'Cold Calling',
    nombreCorto: 'Cold Calling',
    description: 'Cartera de sellers a prospectar, con estado e historial de llamadas',
    icon: PhoneCall,
    route: '/dashboard/cold-calling',
    status: 'new',
    category: 'core'
  },
  {
    id: 'horas',
    name: 'Mis Horas',
    nombreCorto: 'Mis Horas',
    description: 'Apunta tus horas y mira en vivo tu salario y comisiones',
    icon: Timer,
    route: '/dashboard/horas',
    status: 'new',
    category: 'productivity'
  },
  {
    // Cada comercial ve SU panel; quien supervisa al equipo (admin, partner o el permiso suelto
    // 'equipo-comercial') puede cambiar de persona. El id va LETRA POR LETRA igual que en middleware.ts,
    // que en el requireAppAccess('rendimiento') de sus rutas de API y que en el INSERT de la migración 234:
    // si baila en uno, la pantalla se abre y la API contesta 403 sin decir por qué.
    id: 'rendimiento',
    name: 'Mi rendimiento',
    nombreCorto: 'Rendimiento',
    description: 'Tus llamadas, mensajes, correos y citas del día, con las grabaciones de Rinkel',
    icon: Gauge,
    route: '/dashboard/rendimiento',
    status: 'new',
    category: 'productivity'
  },
  {
    // El webmail de cada comercial dentro del ERP: su buzón de Hostinger conectado por IMAP/SMTP, con hilos y búsqueda.
    // Quien supervisa (admin o el permiso suelto 'equipo-comercial') puede mirar los buzones del equipo comercial,
    // en solo lectura y dejando rastro. El id va LETRA POR LETRA igual que en middleware.ts, que en el
    // requireAppAccess('correo') de sus rutas de API y que en el INSERT de la migración 236.
    id: 'correo',
    name: 'Correo',
    nombreCorto: 'Correo',
    description: 'Tu correo de Hostinger dentro del ERP: lee, contesta y sigue cada conversación',
    icon: Mail,
    route: '/dashboard/correo',
    status: 'new',
    category: 'productivity'
  },
  {
    // El registro de lo que hace cada empleado dentro del ERP: cuándo entra, qué pantallas pisa, qué botones pulsa y cuánto
    // rato está activo. Lo ve un administrador y quien tenga esta casilla en Gestión de Usuarios; los empleados no ven ni
    // la pantalla ni los datos (la tabla actividad_registro está cerrada al navegador, migración 240). El id va LETRA POR
    // LETRA igual que en middleware.ts y que en el requireAppAccess('actividad') de /api/actividad/equipo y /persona.
    id: 'actividad',
    name: 'Actividad del equipo',
    nombreCorto: 'Actividad',
    description: 'Cuándo entra cada persona al ERP, qué hace y cuánto rato está activa',
    icon: Eye,
    route: '/dashboard/actividad',
    status: 'new',
    category: 'analytics'
  },
  {
    // Vive al lado de Tesorería porque bebe de ella: los importes de cada mes
    // salen de allí y la casilla «Enviado» se marca sola desde aquí.
    id: 'facturacion',
    name: 'Facturación',
    nombreCorto: 'Facturación',
    description: 'Crea y envía las facturas en Zoho con su plantilla, y registra cobros y gastos',
    icon: Receipt,
    route: '/dashboard/facturacion',
    status: 'new',
    category: 'core'
  },
  {
    // El panel de Contabilidad: el resumen (bancos, por cobrar, vencido, cobrado, equipo) y la barra que une Tesorería, Facturación, Bancos, Empleados,
    // Comisiones y Tax Reports (components/contabilidad/BarraContabilidad.tsx). Solo administradores y socios, como Tesorería.
    id: 'contabilidad',
    name: 'Resumen',
    nombreCorto: 'Resumen',
    description: 'Contabilidad de un vistazo: bancos, cobros, vencidos y equipo',
    icon: BookOpenText,
    route: '/dashboard/contabilidad',
    status: 'new',
    category: 'core'
  },
  {
    id: 'tesoreria',
    name: 'Tesorería',
    nombreCorto: 'Tesorería',
    description: 'Ingresos por cliente, gastos y beneficio mes a mes',
    icon: Landmark,
    route: '/dashboard/tesoreria',
    status: 'new',
    category: 'core'
  },
  {
    // 'empleados' no lo usa ninguna otra app. El id tiene que coincidir letra
    // por letra aquí, en el mapa de middleware.ts y en la columna app_id de
    // user_app_permissions: si baila en uno de los tres, el módulo queda
    // invisible sin dar ningún error.
    // Icono distinto de Users (gestión de usuarios) y de Activity (Employee
    // Tracker): tres apps con gente dentro y en el menú se distinguen por el
    // dibujo antes que por el texto.
    id: 'empleados',
    name: 'Control empleados',
    nombreCorto: 'Empleados',
    description: 'Horas contratadas, sueldos y subidas mes a mes',
    icon: HandCoins,
    route: '/dashboard/empleados',
    status: 'new',
    category: 'core'
  },
  {
    // Al contrario que 'empleados', esta SÍ la ve el equipo: cada uno su
    // calendario y su saldo, sin un solo dato salarial. Por eso es una ruta
    // aparte y no una pestaña dentro de Control empleados, que está cerrada a
    // admin porque enseña los sueldos.
    // El id tiene que coincidir letra por letra aquí, en el mapa de
    // middleware.ts y en la columna app_id de user_app_permissions (lo reparte
    // la migración 116). Si baila en uno de los tres, la app queda invisible
    // sin dar ningún error.
    id: 'vacaciones',
    name: 'Vacaciones',
    nombreCorto: 'Vacaciones',
    description: 'Quién está fuera en la empresa, tus días y lo que puedes pedir',
    icon: Palmtree,
    route: '/dashboard/vacaciones',
    status: 'new',
    category: 'productivity'
  },
  {
    // Banco de pruebas de la API del proveedor de un cliente. Se llama «test»
    // porque lo es: cuando se sepa qué datos merecen guardarse, esto se
    // convertirá en otra cosa con otro nombre.
    id: 'entrais-test',
    name: 'Entrais Amazon',
    nombreCorto: 'Entrais AMZ',
    description: 'El precio al que publicar cada referencia en Amazon, con el coste del proveedor',
    icon: Tag,
    route: '/dashboard/entrais-test',
    status: 'new',
    category: 'analytics'
  },
  {
    // La tienda de Entrais en PcComponentes (marketplace sobre Mirakl). Solo admin
    // por lo mismo que Entrais Amazon: usa su clave de API contra su cuenta de
    // vendedor y puede cambiar precios y stock de una tienda con pedidos reales.
    // El id va letra por letra aquí, en APPS_SOLO_ADMIN y en middleware.ts.
    id: 'entrais-pccomponentes',
    name: 'Entrais PCcomponentes',
    nombreCorto: 'Entrais PCC',
    description: 'Su tienda en PcComponentes: ofertas, precios y stock, y la subida de productos',
    icon: Store,
    route: '/dashboard/entrais-pccomponentes',
    status: 'new',
    category: 'analytics'
  },
  {
    // ESTA BORRA COSAS DE LA CUENTA DE UN CLIENTE, y por eso lo dice la
    // descripción y no solo el aviso de dentro. Quien la ve en el menú tiene
    // que saber lo que hay al otro lado antes de entrar.
    id: 'limpieza-ofertas',
    name: 'Limpieza de ofertas',
    nombreCorto: 'Limpieza',
    description: 'Quita precios mínimos, máximos y rebajas de un catálogo entero',
    icon: Eraser,
    route: '/dashboard/limpieza-ofertas',
    status: 'new',
    category: 'analytics'
  },
  // 'marketing-api' YA NO ES UNA APP DEL MENÚ. Su contenido —la conexión con
  // Amazon Ads y qué cuentas de anunciante se trabajan— es la pestaña
  // «Publicidad» de Amazon API, porque CONFIGURAR va allí y TRABAJAR va en
  // Growth Partner. /dashboard/marketing-api sigue existiendo y redirige.
  {
    // El id no es 'marketing' a propósito: esa app quedó retirada del menú y
    // reutilizar su id le daría acceso a este módulo a quien tuviera aquel
    // permiso suelto en user_app_permissions.
    id: 'marketing-ads',
    name: 'Informes Marketing',
    nombreCorto: 'Informes',
    description: 'Los informes de Amazon Ads de un cliente, en Excel',
    icon: Megaphone,
    route: '/dashboard/marketing-ads',
    status: 'new',
    category: 'core'
  },
  {
    // TRÁFICO PARA CLIENTES (migración 322) — la página con enlace y clave donde un cliente (o su agencia) ve sus sesiones, unidades, conversión y Buy Box por juego y día,
    // al día, en vez de pedirnos el Excel. Aquí se crean los enlaces y se agrupan los ASIN en juegos. Solo administradores: da acceso a datos de un cliente a gente de fuera.
    id: 'trafico',
    name: 'Tráfico para clientes',
    nombreCorto: 'Tráfico',
    description: 'Enlaces con clave para que un cliente vea su tráfico y conversión por juego, al día',
    icon: ChartNoAxesCombined,
    route: '/dashboard/trafico',
    status: 'new',
    category: 'core'
  },
  {
    // ALMACÉN DANTEC (22 dic 2026) — el stock real de Abril Store en el almacén de Dantec, leído de su BYA Platform al abrir (lib/almacen-dantec). Las cajas
    // cerradas se pasan a unidades con el múltiplo de Remesas. Solo administradores mientras se prueba (APPS_SOLO_ADMIN y la propia página).
    id: 'almacen-dantec',
    name: 'Almacén Dantec',
    nombreCorto: 'Dantec',
    description: 'El stock real de Abril Store en el almacén de Dantec, en cajas y en unidades',
    icon: Warehouse,
    route: '/dashboard/almacen-dantec',
    status: 'new',
    category: 'core'
  },
  {
    // IMÁGENES DE LISTING (1 dic 2026) — las 7 fotos del listing y las 4 de A+ de un producto con IA (textos, render de estudio, escenas con revisión)
    // y un editor completo para ajustarlo todo sin gastar más (tipografías, colores, estilos). Descarga optimizada. NO sube nada a Amazon (decisión de
    // Raúl). Sin migración: vive en el bucket privado `imagenes-listing`. Con la casilla, como cualquier app; el id va letra por letra igual que en
    // middleware.ts y en requireAppAccess('imagenes-listing').
    id: 'imagenes-listing',
    name: 'Imágenes de listing',
    nombreCorto: 'Imágenes',
    description: 'Las fotos del listing y de A+ de un producto con IA, y un editor para dejarlas a tu gusto',
    icon: ImagePlus,
    route: '/dashboard/imagenes-listing',
    status: 'new',
    category: 'core'
  },
  {
    // SOP'S (21 dic 2026): los manuales de la casa (PPC, reclamar a FBA…) y el glosario, para administrativos. Lo lee todo el equipo —administradores, CEO y empleados— SIN
    // casilla (lib/sops/acceso.ts): es lo que se le da a quien entra nuevo. Un partner, un cliente o un jugador no entran. El contenido vive en el repositorio (lib/sops/contenido).
    id: 'sops',
    name: "SOP's",
    nombreCorto: "SOP's",
    description: 'Los manuales del equipo y el glosario',
    icon: BookOpen,
    route: '/dashboard/sops',
    status: 'new',
    category: 'core',
  },
  {
    // CUENTAS DE CLIENTES — el panel desde el que un administrativo lleva una cuenta entera (14 nov 2026: Raúl quita a la persona de marketing y las
    // cuentas pasan a los administrativos). Por cliente: su responsable, la semana del ciclo S1–S4 y lo que toca, las cifras de PPC, las tareas de SEO
    // y de cumplimiento y los avisos, con un botón a cada herramienta. Se concede persona a persona con la casilla; un partner o un cliente no entran
    // nunca (lib/cuentas/acceso.ts). El id va letra por letra igual que en middleware.ts y en APP_CUENTAS.
    id: 'cuentas',
    name: 'Cuentas de clientes',
    nombreCorto: 'Cuentas',
    description: 'Cada cliente que llevas: qué toca esta semana, sus cifras, sus tareas y sus avisos',
    icon: BriefcaseBusiness,
    route: '/dashboard/cuentas',
    status: 'new',
    category: 'core'
  },
  {
    // INFORMES CLIENTES (4 dic 2026): el calendario de informes de cada cuenta (sigue su ciclo S1–S4), el editor del informe y del correo, publicar
    // para el cliente y quién de fuera los ve en «Mis informes». Va por casilla como el resto de Gestión de cuentas (lib/cuentas/acceso.ts)
    id: 'informes-clientes',
    name: 'Informes Clientes',
    nombreCorto: 'Informes',
    description: 'El calendario de informes de cada cliente, el editor del informe y del correo, y publicarlos para que el cliente los vea',
    icon: FileChartColumn,
    route: '/dashboard/informes-clientes',
    status: 'new',
    category: 'core'
  },
  {
    // PORTAL DE CLIENTES (migración 384, 9 dic 2026): aquí un administrador da a un cliente su usuario del ERP (correo y contraseña) y marca qué ve:
    // las ventas y el beneficio de las cuentas que le vincule, sus facturas de Zoho y sus informes. Solo administradores (APPS_SOLO_ADMIN): da datos a gente de fuera.
    // Vive en el desplegable «Contabilidad Amazon» desde el 14 dic 2026 (antes, en Gestión de cuentas)
    id: 'portal-clientes',
    name: 'Portal de clientes',
    nombreCorto: 'Portal',
    description: 'Usuarios para que cada cliente entre al ERP y vea sus ventas y beneficio, sus facturas y sus informes',
    icon: UserRoundCheck,
    route: '/dashboard/portal-clientes',
    status: 'new',
    category: 'core'
  },
  {
    // LAS PANTALLAS DEL CLIENTE en el portal (rol 'cliente'): su inicio, su Sellerboard y sus facturas. No salen en el menú de la agencia (APPS_DEL_PORTAL)
    id: 'portal',
    name: 'Inicio',
    description: 'Tu resumen con Liberty Seller',
    icon: LayoutDashboard,
    route: '/dashboard/portal',
    status: 'active',
    category: 'core'
  },
  {
    id: 'mi-sellerboard',
    name: 'Ventas y beneficio',
    nombreCorto: 'Ventas',
    description: 'Tus ventas, tarifas, publicidad y beneficio en Amazon, al día',
    icon: Coins,
    route: '/dashboard/mi-sellerboard',
    status: 'active',
    category: 'core'
  },
  {
    id: 'mis-facturas',
    name: 'Mis facturas',
    nombreCorto: 'Facturas',
    description: 'Tus facturas de Liberty Seller, con su estado y el PDF',
    icon: Receipt,
    route: '/dashboard/mis-facturas',
    status: 'active',
    category: 'core'
  },
  {
    // MIS INFORMES: la pantalla del CLIENTE (rol 'cliente', como Remesas a FBA). Ve los informes publicados de los clientes de su fila en
    // informes_accesos (375). No sale en el menú de la agencia ni da nada como casilla (APPS_SIN_EFECTO)
    id: 'mis-informes',
    name: 'Mis informes',
    nombreCorto: 'Informes',
    description: 'Los informes de tu cuenta de Amazon que te publica Liberty Seller',
    icon: BookOpenCheck,
    route: '/dashboard/mis-informes',
    status: 'new',
    category: 'core'
  },
  {
    // MARKETING TEST — la ficha de cuenta de Amazon Ads, los productos con su coste, el botón que crea
    // la estructura de 4 campañas y el log de lo que se cambia. Funciona como un submódulo de Growth
    // Partner (el cliente se elige arriba y todo cuelga de él) pero es una app aparte, y lo es a
    // propósito: ESCRIBE en las cuentas de publicidad de los clientes y está en pruebas.
    //
    // Se gasta el dinero de un cliente. Fue SOLO ADMIN hasta el 14 nov 2026; desde entonces la usan también
    // los administrativos que llevan cuentas, con su casilla y con libertad total (decisión de Raúl). Cerrada a
    // partners y clientes en lib/cuentas/acceso.ts, middleware.ts y cada ruta de /api/ads/cuenta.
    id: 'marketing-test',
    name: 'PPC · Amazon Ads',
    nombreCorto: 'PPC',
    description: 'Propuestas del motor, campañas, ficha de cuenta, productos, crear campañas y log de cambios',
    icon: FlaskConical,
    route: '/dashboard/marketing-test',
    status: 'new',
    category: 'core'
  },
  {
    // SEO TEST — el posicionamiento de los productos con datos GRATIS de Amazon: las búsquedas de Brand Analytics (dónde aparece cada producto y qué parte de las compras se lleva) y el texto de su
    // ficha (qué búsquedas que venden faltan en el título, los bullets o el backend). Misma forma que Marketing Test (clientes y países a la izquierda). Solo LEE de Amazon.
    // Administradores y quien lleve cuentas con la casilla (lib/cuentas/acceso.ts); nunca un partner o un cliente. Fue SOLO ADMIN hasta el 14 nov 2026.
    id: 'seo-test',
    name: 'SEO de fichas',
    nombreCorto: 'SEO',
    description: 'Búsquedas de Brand Analytics, posicionamiento y keywords que faltan en la ficha de cada producto',
    icon: SearchCheck,
    route: '/dashboard/seo-test',
    status: 'new',
    category: 'core'
  },
  {
    // CUMPLIMIENTO — antes un submódulo de Growth Partner: lo que Amazon dice de cada listing de un cliente (errores, ocultos, avisos de GPSR y RAP), con un panel por cliente y país, las
    // incidencias agrupadas por lo que dice Amazon y la lista de listings. Solo LEE de Amazon. Ninguna vista junta ni compara clientes.
    // Administradores y quien lleve cuentas con la casilla (lib/cuentas/acceso.ts); nunca un partner o un cliente. Fue SOLO ADMIN hasta el 14 nov 2026.
    id: 'cumplimiento',
    name: 'Cumplimiento',
    nombreCorto: 'Cumplimiento',
    description: 'Salud de los listings ante Amazon por cliente y país: errores, ocultos, normativa (GPSR, RAP) y su evolución',
    icon: ClipboardCheck,
    route: '/dashboard/cumplimiento',
    status: 'new',
    category: 'core'
  },
  {
    // BUY BOX — el motor de precios dinámicos propio (28 nov 2026, para los clientes de arbitraje y para dejar los precios automáticos de Amazon):
    // quién tiene la Buy Box de cada producto y país, a qué precio se gana y con qué margen, suelo y techo automáticos, precio dinámico por producto,
    // por marca o todo, el registro de cuándo se gana y se pierde y el patrón de los rivales. ESCRIBE precios (lib/buybox/servidor.ts). Mismo acceso
    // que el resto de apps de llevar cuentas (lib/cuentas/acceso.ts). El id va letra por letra igual que en middleware.ts.
    id: 'buybox',
    name: 'Buy Box',
    nombreCorto: 'Buy Box',
    description: 'Precios dinámicos propios: quién tiene la Buy Box, a qué precio se gana, margen, suelo y techo, y el registro de lo que pasa',
    icon: Crown,
    route: '/dashboard/buybox',
    status: 'new',
    category: 'core'
  },
  // 'stock-sync' YA NO ES UNA APP DEL MENÚ. No se ha borrado nada: el módulo
  // entero vive ahora dentro de Growth Partner, en /dashboard/growth?m=stock-sync,
  // porque sincronizar el stock de un cliente es TRABAJAR sobre su cuenta y ese
  // es el corte que separa los dos módulos de Amazon (ver el comentario de
  // 'growth'). /dashboard/stock-sync sigue existiendo y redirige, que hay gente
  // con esa dirección abierta y en marcadores.
  //
  // El id 'stock-sync' SIGUE VIVO en user_app_permissions y en el mapa
  // routeToAppId de middleware.ts, y no se toca: borrar esas filas sería tirar
  // los permisos que alguien repartió a mano, y volver a concederlos exige
  // acordarse de a quién. Que no esté en esta lista solo significa que no se
  // pinta como una tarjeta ni como una entrada de menú.
  {
    // SOLO ADMIN, y por la misma razón que 'empleados': desde aquí se cambian
    // precios y stock en las tiendas de los clientes, y se guardan las llaves
    // de acceso a esas tiendas. Está cerrado en cuatro sitios —middleware.ts,
    // el filtro de esta lista en app/dashboard/page.tsx, el de
    // components/layout/AppSidebar.tsx y las políticas RLS de la migración
    // 118—, y el que manda de verdad es el último.
    //
    // Convive con 'stock-sync' a propósito: aquel hace lo mismo por fichero y
    // se ha decidido que los dos sigan. Icono distinto (Plug: se enchufa a
    // Amazon) para que en el menú no se confundan.
    //
    // El id tiene que coincidir letra por letra aquí, en middleware.ts y en la
    // columna app_id de user_app_permissions (lo reparte la migración 118). Si
    // baila en uno de los tres, el módulo queda invisible sin dar ningún error.
    id: 'amazon-api',
    name: 'Amazon API',
    nombreCorto: 'Amazon API',
    description: 'Las tripas: cuentas, catálogo, marcas, costes, BSR y de dónde sale cada dato',
    icon: Plug,
    route: '/dashboard/amazon-api',
    status: 'new',
    category: 'core'
  },
  {
    // SELLERBOARD (26 nov 2026): el panel de ventas y beneficio propio, con los datos de las cuentas de Amazon que ya están conectadas (lib/ventas).
    // Solo administradores: son las cifras de negocio de los clientes. Va en el desplegable «Sellerboard» (GRUPOS_DEL_MENU).
    id: 'ventas',
    name: 'Tablero de ventas',
    nombreCorto: 'Ventas',
    description: 'Ventas, tarifas de Amazon, publicidad y ganancia neta por día, producto y país',
    icon: Coins,
    route: '/dashboard/ventas',
    status: 'new',
    category: 'analytics'
  },
  {
    id: 'ventas-productos',
    name: 'Productos',
    nombreCorto: 'Productos',
    description: 'El COGS de cada producto, su beneficio por unidad y lo que vende al día (como la página «Productos» de Sellerboard)',
    icon: PackageSearch,
    route: '/dashboard/ventas/productos',
    status: 'new',
    category: 'analytics'
  },
  {
    id: 'ventas-envio',
    name: 'Costo de envío',
    nombreCorto: 'Envío',
    description: 'Lo que cuesta mandar los pedidos FBM de cada cliente, por perfiles (como la página «Costo de envío» de Sellerboard)',
    icon: Truck,
    route: '/dashboard/ventas/envio',
    status: 'new',
    category: 'analytics'
  },
  {
    id: 'ventas-flujo',
    name: 'Flujo de caja',
    nombreCorto: 'Flujo de caja',
    description: 'Los pagos de Amazon de cada liquidación y lo que entra y sale a mano: el efectivo del cliente (como «Flujo de caja» de Sellerboard)',
    icon: Wallet,
    route: '/dashboard/ventas/flujo',
    status: 'new',
    category: 'analytics'
  },
  {
    id: 'ventas-configuracion',
    name: 'Configuración',
    nombreCorto: 'Configuración',
    description: 'Las cuentas del panel y cómo se calcula cada una: IVA, FBM Pick & Pack, margen y flujo de caja (como los «Ajustes» de Sellerboard)',
    icon: Settings2,
    route: '/dashboard/ventas/configuracion',
    status: 'new',
    category: 'analytics'
  },
  {
    id: 'ventas-resenas',
    name: 'Reseñas',
    nombreCorto: 'Reseñas',
    description: 'Las solicitudes de reseña de Amazon en automático, por cliente: campañas, cola y lo pedido cada día',
    icon: Star,
    route: '/dashboard/ventas/resenas',
    status: 'new',
    category: 'analytics'
  },
  {
    // GROWTH PARTNER — el trabajo sobre la cuenta de un cliente.
    //
    // EL CORTE ENTRE ESTE MÓDULO Y AMAZON API, que es la regla que decide dónde
    // va cada pantalla nueva y por eso está escrita aquí y no en un documento:
    //
    //   CONFIGURAR va en Amazon API. TRABAJAR va en Growth Partner.
    //
    // De dónde llega el fichero de un cliente se configura en las tripas; el
    // sincronizar de verdad vive aquí. Qué marcas son suyas se decide en las
    // tripas; el análisis FBM→FBA que usa esa marca vive aquí.
    //
    // Todo cuelga de UN SELECTOR DE CLIENTE común a los submódulos. No es una
    // preferencia de diseño: es el compromiso firmado ante Amazon. Los datos de
    // un vendedor se usan exclusivamente para operar SU cuenta, así que no hay
    // ni una vista que mezcle, agregue o compare clientes.
    //
    // SOLO ADMIN, igual que Amazon API: desde aquí se ven los datos de las
    // cuentas de los clientes. El id tiene que coincidir letra por letra aquí,
    // en middleware.ts y en APPS_SOLO_ADMIN de más abajo; si baila en uno, el
    // módulo queda invisible sin dar ningún error.
    id: 'growth',
    name: 'Growth Partner',
    nombreCorto: 'Growth',
    description: 'Lo que hacemos crecer en la cuenta de un cliente: stock, Buy Box y FBM→FBA',
    icon: Sprout,
    route: '/dashboard/growth',
    status: 'new',
    category: 'analytics'
  },
  // 'plataforma' YA NO ES UNA APP DEL MENÚ. Su contenido —los trabajos de
  // ingesta, la cobertura de datos y la ficha de SKU— es ahora la pestaña
  // «Ingesta» de Amazon API: es información sobre lo que guardamos, o sea las
  // tripas, y tenerla en un módulo aparte obligaba a saber de antemano en cuál
  // de los dos estaba cada cosa. /dashboard/plataforma redirige a la pestaña.
  {
    /**
     * APP PROPIA, Y LA PRIMERA EN LA QUE ENTRAN CLIENTES.
     *
     * Nació como submódulo de Growth Partner y se sacó por dos motivos: tener
     * su propio espacio para trabajarla a diario, y poder darle acceso a los
     * clientes a SUS remesas —para que las vean y las corrijan en cooperación
     * con la agencia—. Growth Partner es solo-admin y ve las cuentas de todos
     * los clientes a la vez; eso no se le puede abrir a nadie de fuera.
     *
     * Quién la ve: admin siempre; el rol 'cliente' siempre (es lo único que
     * ve); un employee si tiene el permiso. Qué DATOS ve cada uno lo decide
     * fba_accesos y lo comprueba lib/fba/acceso.ts en cada ruta, no esto.
     */
    id: 'remesas',
    name: 'Remesas a FBA',
    nombreCorto: 'Remesas',
    description: 'Qué mandamos a los almacenes de Amazon y cuánto queda vivo de cada envío',
    icon: Boxes,
    route: '/dashboard/remesas',
    status: 'new',
    category: 'analytics'
  },
  {
    id: 'telefonos',
    name: 'Teléfonos',
    nombreCorto: 'Teléfonos',
    description: 'Números que usamos y para qué es cada uno',
    icon: PhoneForwarded,
    route: '/dashboard/telefonos',
    status: 'new',
    category: 'productivity'
  },
  {
    id: 'users',
    name: 'Gestión de Usuarios',
    nombreCorto: 'Usuarios',
    description: 'Crea y gestiona usuarios del sistema',
    icon: Users,
    route: '/dashboard/users',
    status: 'active',
    category: 'core'
  },
  {
    // 17 dic 2026: la app de Windows del equipo (escritorio/tracker-windows): horas, actividad, programas, webs y capturas.
    // La ve un administrador y quien tenga la casilla; el filtro de verdad es requireAppAccess('tracker') en /api/tracker/panel/*
    id: 'tracker',
    name: 'Tracker',
    nombreCorto: 'Tracker',
    description: 'Quién está trabajando, sus horas, su actividad y sus capturas de pantalla (app de Windows)',
    icon: MonitorDot,
    route: '/dashboard/tracker',
    status: 'active',
    category: 'productivity'
  },
  {
    /**
     * NO ESTÁ EN APPS_SOLO_ADMIN, Y ES DELIBERADO.
     *
     * Estuvo, y el día que se iba a usar no servía: el trabajo que existe para
     * hacer aquí —el día 3, recorrer las cuentas colgando el informe de cada
     * una— no lo hace un socio, lo hace la persona a la que se le encarga. Con
     * la app cerrada a administradores eso acaba en que alguien trabaja con la
     * sesión de otro, que es peor que lo que el cierre pretendía evitar.
     *
     * Se reparte por `user_app_permissions` con este mismo id, o sea a UNA
     * PERSONA, no a un rol: un employee sin la casilla marcada ni ve la entrada
     * ni pasa del redirect de la página. Es el corte de la migración 189 —admin,
     * o el permiso suelto que abre el módulo— y no «rol employee», que sería
     * todo el equipo interno.
     *
     * Y NO SE ABRE PORQUE EL FICHERO SEA INOCUO. El tax report de Amazon lleva,
     * fila a fila, la ciudad, el código postal y el país de entrega de cada
     * pedido, más el Order ID y el enlace a la factura del comprador: datos de
     * COMPRADORES de nuestros clientes. Se guardan seis meses porque el fichero
     * de un cliente va A ESE MISMO CLIENTE —que ya lo tiene en su Seller
     * Central— y no hay cruce entre cuentas; el argumento entero está en la
     * cabecera de la migración 200. Por eso el acceso se da persona a persona.
     *
     * Cerrada en tres sitios, y solo el último manda: este fichero (que solo
     * decide qué se PINTA), el redirect de app/dashboard/tax-reports/page.tsx
     * —que corre en servidor— y el requireAppAccess('tax-reports') de cada ruta
     * de /api/tax-reports, que es el único que ve quien llega por la dirección
     * directa: middleware.ts mete todo lo que empieza por /api/ en rutas
     * públicas.
     *
     * El id tiene que coincidir LETRA POR LETRA con el de las rutas de API y con
     * el del redirect de la página. Si baila en uno, la pantalla se abre y la
     * API contesta 403 sin que nada diga por qué.
     */
    id: 'tax-reports',
    name: 'Tax Reports',
    nombreCorto: 'Tax Reports',
    description: 'El fichero fiscal de cada cliente, mes a mes: qué está puesto y qué falta',
    icon: FileSpreadsheet,
    route: '/dashboard/tax-reports',
    status: 'new',
    category: 'core'
  },
  {
    id: 'usos-horarios',
    name: 'Usos horarios',
    nombreCorto: 'Husos',
    description: 'México (4 zonas) y España (Madrid)',
    icon: Clock,
    route: '/dashboard/usos-horarios',
    status: 'active',
    category: 'productivity'
  },
  {
    // SOLO ADMIN, por dos motivos. Uno: es una pantalla de DECISIÓN y la
    // decisión la toman los socios — enseñarle al equipo tres ERP posibles antes
    // de que haya uno elegido es sembrar tres expectativas y defraudar dos. Dos:
    // las maquetas usan nombres reales de cuentas y clientes de la agencia, con
    // cifras y estados inventados, porque con relleno no se puede juzgar una
    // tabla.
    //
    // Cerrada en tres sitios: middleware.ts, el redirect del propio
    // app/dashboard/disenos/page.tsx (el que manda, porque corre en servidor) y
    // el filtro de esta lista, replicado en app/dashboard/page.tsx y en
    // components/layout/AppSidebar.tsx. No hay migración ni políticas RLS porque
    // el módulo no consulta ninguna tabla: lo que protege esos nombres es el
    // control de rol, no la base de datos.
    //
    // A diferencia de 'empleados' y 'amazon-api', el id no aparece en
    // user_app_permissions: no se puede conceder a nadie suelto, es admin o nada.
    id: 'disenos',
    name: 'Diseños del ERP',
    nombreCorto: 'Diseños',
    description: 'Tres propuestas de cambio de imagen sobre las pantallas reales, para elegir una',
    icon: Palette,
    route: '/dashboard/disenos',
    status: 'new',
    category: 'productivity'
  },
  {
    id: 'contenido',
    name: 'Calendario de contenido',
    nombreCorto: 'Contenido',
    description: 'Qué publica cada uno y qué día, con el fichero y el texto',
    icon: CalendarRange,
    route: '/dashboard/contenido',
    status: 'new',
    category: 'productivity'
  },
  {
    // Solo Raúl y Mario (lib/juegos/jugadores.ts): el menú y el Inicio la esconden a los demás, y las pantallas y su API les cierran la puerta
    id: 'juegos',
    name: 'Juegos',
    description: 'Brisca, Pumba, póker, dominó, damas y ajedrez: contra el otro o contra la máquina, con niveles, logros y cosas que desbloquear',
    icon: Gamepad2,
    route: '/dashboard/juegos',
    status: 'new',
    category: 'productivity'
  }
]

/**
 * LAS APPS QUE SON DE ADMIN Y DE NADIE MÁS.
 *
 * Estaba escrito a mano y por duplicado en app/dashboard/page.tsx y en
 * components/layout/AppSidebar.tsx: cuatro `if` idénticos en cada fichero, ocho
 * en total. Así es como se llega a que un módulo salga en el menú pero no en la
 * rejilla, o al revés, sin que nadie dé un error.
 *
 * NO ES EL FILTRO DE VERDAD. Esto solo decide qué se PINTA. Quien manda son las
 * políticas RLS de cada módulo y el requireAmazonAdmin() de cada ruta de API; en
 * middleware.ts todo lo que empieza por /api/ es ruta pública, así que una ruta
 * que no comprueba nada le contesta a cualquiera. Esta lista evita el viaje y la
 * pantalla vacía, nada más.
 *
 * Se comprueba ANTES del «si es admin, acceso a todo» de los dos filtros, y
 * antes del «si aún no se ha cargado el rol, enseñar todas» del menú: sin eso,
 * un employee con el permiso suelto en user_app_permissions vería la entrada, y
 * cualquiera la vería parpadear mientras se resuelve el perfil.
 */
export const APPS_SOLO_ADMIN: ReadonlySet<string> = new Set([
  // Los sueldos de todo el equipo.
  'empleados',
  // El resumen contable (saldos de los bancos de la empresa). Un socio entra por la dirección, como a Tesorería.
  'contabilidad',
  // Las llaves de las tiendas de los clientes y el botón que les cambia el precio.
  'amazon-api',
  // Una pantalla de decisión, con nombres reales de clientes en las maquetas.
  'disenos',
  // Da a gente de FUERA (el cliente o su agencia) acceso a los datos de venta de un cliente
  'trafico',
  'limpieza-ofertas',
  // El stock del almacén de un cliente, de una API de fuera; mientras se prueba (22 dic 2026)
  'almacen-dantec',
  // Da a un cliente su usuario del ERP y decide qué ve (migración 384)
  'portal-clientes',
  // Las seis pantallas de Contabilidad Amazon ('ventas', 'ventas-productos', 'ventas-envio', 'ventas-flujo', 'ventas-configuracion', 'ventas-resenas') y las dos
  // de Entrais ('entrais-test', 'entrais-pccomponentes') ESTUVIERON AQUÍ hasta el 16 dic 2026: Daniella tenía sus casillas marcadas y no le salían. Desde ese
  // día se abren con la casilla, persona a persona (lib/usuarios/acceso-por-casilla.ts). Lo que queda en esta lista sale con la casilla apagada en Gestión de
  // Usuarios, con su motivo (lib/usuarios/casillas.ts), para que nadie marque una casilla que no da nada.
  // 'marketing-test', 'seo-test' y 'cumplimiento' ESTUVIERON AQUÍ hasta el 14 nov 2026: desde ese día las cuentas
  // de los clientes las llevan los administrativos, persona a persona con la casilla (lib/cuentas/acceso.ts).
  // 'tax-reports' ESTUVO AQUÍ Y SE HA QUITADO. No porque el fichero haya dejado
  // de llevar datos de compradores —los lleva—, sino porque el trabajo del día 3
  // lo hace un empleado y con la app cerrada a admin acababa usando la sesión de
  // otro. Ahora se concede con el permiso suelto 'tax-reports', persona a
  // persona: el porqué entero está junto a la entrada de la app, arriba.
])

/**
 * Growth Partner NO está en la lista de arriba, y no es un descuido.
 *
 * Es solo-admin CON UNA EXCEPCIÓN: quien tenga el permiso suelto 'stock-sync'
 * —la persona de operaciones, que sube el stock dos veces por semana— entra y ve
 * ÚNICAMENTE el submódulo de sincronismo. Antes de la mudanza ese módulo era una
 * entrada propia del menú y esa persona la tenía; si Growth quedara en
 * APPS_SOLO_ADMIN, la entrada desaparecería del menú y de la rejilla y se
 * quedaría sin ninguna puerta.
 *
 * El porqué entero y el recorte de lo que ve están en lib/growth/acceso.ts. Aquí
 * solo se decide QUÉ SE PINTA; quien manda son las RLS y el middleware.
 */
/**
 * APPS QUE NO SE LE PINTAN AL ADMIN.
 *
 * Al revés que APPS_SOLO_ADMIN: estas NO se esconden porque sean sensibles, sino
 * porque el admin no las usa y le ocupan sitio en un menú que ya es largo.
 *
 * NO QUITAN NINGÚN PERMISO NI CIERRAN NINGUNA RUTA. Solo dejan de pintarse en el
 * menú y en la rejilla del escritorio, y solo a quien es admin:
 *
 *   · 'vacaciones' es el caso que explica la lista. Es la pantalla donde CADA
 *     EMPLEADO ve sus propios días, así que tiene que seguir estando para ellos;
 *     lo que no tiene sentido es ocuparle un hueco al admin, que ahí no gestiona
 *     nada. Quitarla de `apps` se la quitaría a todo el mundo.
 *   · 'commissions-shoes-f' sigue disponible para quien tenga el permiso.
 *   · 'limpieza-ofertas' y 'disenos' están además en APPS_SOLO_ADMIN, así que
 *     esconderlas al admin las esconde de hecho a todos. Sus rutas siguen
 *     funcionando si alguien tiene la dirección guardada; lo que se quita es la
 *     entrada del menú, no el módulo.
 */
export const APPS_OCULTAS_A_ADMIN: ReadonlySet<string> = new Set([
  'commissions-shoes-f',
  // 'vacaciones' ya no: desde el 14 nov 2026 es la pantalla donde el admin aprueba (bandeja «Pendientes»)
  'limpieza-ofertas',
  'disenos',
  // Quitadas del menú de Raúl el 15 oct 2026: no las usa. Siguen existiendo y sus
  // rutas, datos y permisos no se tocan; quien tenga el permiso las sigue viendo,
  // y para devolverlas basta con quitar el id de esta lista.
  'linkedin',
  // 'tracker' ya no: desde el 17 dic 2026 es el tracker de la app de Windows (antes, la extensión que nadie usaba)
  'usos-horarios',
])

export const APP_GROWTH = 'growth'
export const PERMISO_STOCK_SYNC = 'stock-sync'
/** El id de Tareas de clientes, escrito UNA vez: lo usan la entrada de `apps`, las rutas y la página */
export const APP_TAREAS_CLIENTES = 'tareas-clientes'
/** El id del Chat del equipo, escrito UNA vez: lo usan la entrada de `apps`, el grupo del menú, el acceso (lib/chat/acceso.ts) y la función SQL `puede_ver_chat` (migración 284) */
export const APP_CHAT = 'chat'
/** El id del CRM de clientes, escrito UNA vez: lo usan la entrada de `apps`, el filtro del menú, el de la rejilla de Inicio y APPS_SIN_EFECTO */
export const APP_CRM = 'crm'

/**
 * EL PERMISO QUE CONVIERTE A ALGUIEN EN SUPERVISOR DEL EQUIPO COMERCIAL.
 *
 * Existe para NO tener que dar el rol 'partner'. En este ERP «el que cuenta como
 * admin» en Cold Calling es `role IN ('admin','partner')`, y ese mismo corte es
 * el que abre Tesorería, Facturación, la liquidación de comisiones, Teléfonos,
 * el coste mensual de cada empleado, Amazon/Growth y las rutas de Google
 * Calendar. O sea que ascender a un manager de captación a 'partner' le entrega
 * los márgenes de la agencia y las nóminas de la gente a la que supervisa.
 *
 * Con esto se le da solo lo suyo: las llamadas, la agenda, el CRM y las horas
 * fichadas de todos los comerciales. Lo reparte la migración 212 en la base
 * (función `puede_ver_equipo_comercial`) y lo leen las pantallas a través de
 * lib/equipo-comercial/acceso.ts.
 *
 * EL ID TIENE QUE COINCIDIR LETRA POR LETRA en tres sitios: aquí, en la función
 * SQL de la 212 y en la lectura de user_app_permissions de acceso.ts. Si baila
 * en uno, la casilla se marca en Usuarios, no da ningún error y no pasa nada
 * —exactamente lo que ocurrió con 'stock-sync' y con 'growth'—.
 */
export const PERMISO_EQUIPO_COMERCIAL = 'equipo-comercial'

/**
 * EL PERMISO DEL COMERCIAL AUTÓNOMO EN EL CRM: VE SOLO SUS CLIENTES.
 *
 * Es el otro modo de entrar al CRM de clientes. 'equipo-comercial' enseña los clientes de TODO el equipo (el manager); este enseña ÚNICAMENTE los que lleva la persona (los que
 * tienen su id como responsable, `crm_clients.owner_id`) y le deja trabajarlos: darlos de alta, pasarlos de fase, descartarlos, cerrarlos y apuntar contactos y notas. No le abre
 * los importes (set up y mantenimiento), los PDFs de propuestas y contratos, la bandeja de notas de Gemini ni el coste del equipo. Lo marca solo el puesto «Comercial Autónomo» de
 * Gestión de Usuarios, y se puede dar suelto a cualquier empleado.
 *
 * EL ID TIENE QUE COINCIDIR LETRA POR LETRA en cuatro sitios: aquí, en las funciones SQL de la migración 261 (`puede_ver_crm_propio`), en lib/crm/acceso.ts (que recibe si lo tiene)
 * y en lib/crm/acceso-servidor.ts (que lo lee de user_app_permissions). Si baila en uno, la casilla se marca, no da ningún error y la pantalla sale vacía o no guarda.
 */
export const PERMISO_CRM_PROPIOS = 'crm-propios'

/**
 * EL PERMISO QUE DEJA GESTIONAR LAS LISTAS DE LEADS DE COLD CALLING.
 *
 * Abre, dentro de Cold Calling, la vista «Listas»: ver todas las listas y lo usadas que están, crear listas, mover leads de una lista a otra, asignar una lista o
 * unos leads a un comercial y añadir tiendas del banco. Es el permiso del manager comercial.
 *
 * ES SUELTO (una casilla en Gestión de Usuarios, sin tarjeta ni entrada de menú) por la misma razón que 'equipo-comercial': para no tener que dar el rol 'partner', que
 * arrastra Tesorería, Facturación y las nóminas. Cambiar el dueño de un lead es de dirección (el trigger de la migración 212 lo impide desde el navegador); esta casilla
 * lo permite SOLO a través de la vista «Listas», que lo hace en el servidor con la clave de servicio, queda apuntado en `cold_lead_movimientos` y se puede deshacer.
 *
 * EL ID TIENE QUE COINCIDIR LETRA POR LETRA en cuatro sitios: aquí, en la función SQL `puede_gestionar_listas` de la migración 257, en lib/cold-calling/listas-acceso.ts
 * y en lib/permisos-cliente.ts. Si baila en uno, la casilla se marca, no da ningún error y no pasa nada —exactamente lo que ocurrió con 'stock-sync' y con 'growth'—.
 */
export const PERMISO_GESTION_LISTAS = 'gestion-listas'

/**
 * EL PERMISO QUE DEJA ELEGIR QUÉ BANDEJA DE CORREO LEER.
 *
 * Es un permiso SUELTO (una casilla en Gestión de Usuarios, sin tarjeta ni entrada de menú) que se da persona a persona.
 * Con él, al abrir «Correo», la persona ve un selector con los buzones conectados del equipo y puede leer cualquiera, en
 * SOLO LECTURA y dejando rastro (cada mirada queda anotada y su dueño la ve en los ajustes de su buzón). No lee el de un
 * administrador, ni escribe ni envía desde el de nadie, ni conecta o desconecta buzones ajenos.
 *
 * Es independiente de 'equipo-comercial': aquel solo abre los buzones de los COMERCIALES; este abre los de todo el
 * equipo. Para ver la pantalla hace falta además la casilla de la app «Correo» ('correo').
 *
 * EL ID TIENE QUE COINCIDIR LETRA POR LETRA con la lectura de user_app_permissions de lib/correo/servidor.ts (quienPide):
 * si baila, la casilla se marca en Usuarios, no da ningún error y no pasa nada.
 */
export const PERMISO_CORREO_SUPERVISION = 'correo-supervision'

/**
 * EL PERMISO DE «CONFIGURACIÓN DE LA IA» (Mi rendimiento → botón «Configuración de la IA»; antes «Configuración de correos»: el id no cambia).
 *
 * También SUELTO: una casilla en Gestión de Usuarios, sin tarjeta ni entrada de menú (la mini app vive dentro de Mi rendimiento). La tiene
 * quien afina lo que escribe la IA —el correo y el WhatsApp— y mide qué funciona mejor —la supervisora del equipo comercial—; un administrador entra siempre.
 * Con ella se puede cambiar lo que la IA le dice a los clientes de todo el equipo, así que no se reparte a los comerciales.
 *
 * EL ID TIENE QUE COINCIDIR LETRA POR LETRA con el de middleware.ts (routeToAppId), el de la página y el de requerirConfigCorreos()
 * (lib/correo/laboratorio-rutas.ts): si baila en uno, la casilla se marca, no da ningún error y no pasa nada.
 */
export const PERMISO_CONFIG_CORREOS = 'config-correos'

/**
 * El id de Tax Reports, escrito UNA vez.
 *
 * Lo usan la entrada de `apps`, el redirect de la página y el
 * requireAppAccess() de sus rutas de API, y tiene que ser el mismo en los tres:
 * si baila en uno, la pantalla se abre y la API contesta 403 sin decir por qué.
 */
export const APP_TAX_REPORTS = 'tax-reports'

/**
 * ¿Ve esta persona el CRM de clientes en el menú?
 *
 * Administrador, quien tenga el permiso suelto 'equipo-comercial' (el manager de captación: ve los clientes de todo el equipo) o el de 'crm-propios' (el comercial autónomo: ve
 * solo los suyos). Es lo mismo que decide la página con alcanceDelCrm() (lib/crm/acceso.ts) y las funciones SQL de las migraciones 212 y 261 que usan las políticas RLS: si la
 * entrada del menú se abriera para alguien a quien la base le cierra las tablas, vería una pantalla vacía sin saber por qué. Aquí solo se decide QUÉ SE PINTA; quien manda es la RLS.
 */
export function puedeVerCrm(
  rol: string | null | undefined,
  permisos: ReadonlySet<string>
): boolean {
  return rol === 'admin' || (rol === 'employee' && (permisos.has(PERMISO_EQUIPO_COMERCIAL) || permisos.has(PERMISO_CRM_PROPIOS)))
}

export function puedeVerGrowth(
  rol: string | null | undefined,
  permisos: ReadonlySet<string>
): boolean {
  return rol === 'admin' || permisos.has(PERMISO_STOCK_SYNC)
}

/**
 * PERMISOS QUE EXISTEN PERO NO SON UNA APP DEL MENÚ.
 *
 * `apps` es «lo que se pinta como tarjeta y como entrada de menú». La pantalla
 * de usuarios usaba esa misma lista para decidir qué casillas ofrecer, y ahí se
 * abrió un agujero que costó encontrar:
 *
 *   · 'stock-sync' dejó de ser una app cuando el módulo se mudó dentro de Growth
 *     Partner, pero SIGUE SIENDO el permiso que abre esa puerta. Al salir de
 *     `apps` se quedó sin casilla, o sea IMPOSIBLE DE CONCEDER desde la pantalla.
 *   · A la vez sí había casilla de 'growth', que no la lee nadie: ni
 *     puedeVerGrowth(), ni el middleware, ni modulosPermitidos(). Se marcaba, se
 *     guardaba, y no pasaba nada.
 *
 * O sea: la única casilla que servía no estaba, y la que estaba no servía. Esto
 * arregla la primera mitad; la segunda la arregla APPS_SIN_EFECTO de abajo.
 *
 * No se vuelven a meter en `apps` a propósito: eso los pintaría otra vez como
 * tarjeta y como entrada de menú, que es justo lo que se quiso quitar.
 */
export const PERMISOS_SUELTOS: ReadonlyArray<{ id: string; name: string; description: string }> = [
  {
    id: PERMISO_STOCK_SYNC,
    name: 'Mapeo de stock',
    description:
      'Entra en Growth Partner y ve ÚNICAMENTE el sincronismo de stock: el mapeo manual de SKU ' +
      'de un cliente, con alta, edición y borrado de líneas. No ve Buy Box ni FBM→FBA.',
  },
  {
    id: PERMISO_EQUIPO_COMERCIAL,
    name: 'Supervisión del equipo comercial',
    description:
      'Para un manager de captación. Ve y trabaja el Cold Calling de TODOS los comerciales ' +
      '(estado, rellamadas y notas de cualquier lead, pero NO puede reasignar leads), la agenda ' +
      'y el CRM del equipo entero —sin los PDFs de contratos—, y las horas fichadas de cada uno. ' +
      'NO abre Tesorería, ni ' +
      'Facturación, ni Comisiones y su liquidación, ni el coste o el sueldo de ningún empleado, ' +
      'ni Amazon API: para eso hace falta ser admin o partner, y esta casilla existe justo para ' +
      'no tener que dar ese rol.',
  },
  {
    id: PERMISO_CRM_PROPIOS,
    name: 'CRM de clientes (solo los suyos)',
    description:
      'Para un comercial autónomo. Abre el CRM de clientes y le enseña ÚNICAMENTE los clientes que lleva él: ' +
      'puede darlos de alta, pasarlos de fase, descartarlos, cerrarlos y apuntar contactos y notas. NO ve los de ' +
      'nadie más, ni los importes (set up y mantenimiento), ni los PDFs de propuestas y contratos, ni el coste del ' +
      'equipo. Distinta de «Supervisión del equipo comercial», que enseña el CRM de todo el equipo. Lo marca ' +
      'solo el puesto «Comercial Autónomo».',
  },
  {
    id: PERMISO_GESTION_LISTAS,
    name: 'Gestión de listas de leads',
    description:
      'Para un manager comercial. Abre, dentro de Cold Calling, la vista «Listas»: ve todas las listas y ' +
      'lo usadas y llamadas que están, crea listas, mueve leads de una a otra, asigna una lista o unos leads ' +
      'a un comercial (esto SÍ cambia el dueño del lead, pero solo desde esa vista, con rastro y pudiendo ' +
      'deshacerlo) y añade tiendas del banco. Hace falta además la casilla de Cold Calling. NO abre ' +
      'Tesorería, Facturación, Comisiones ni los sueldos.',
  },
  {
    id: PERMISO_CORREO_SUPERVISION,
    name: 'Supervisión del correo',
    description:
      'Al abrir «Correo» puede elegir qué bandeja leer: la de cualquier persona del equipo con el ' +
      'correo conectado (la de un administrador no). Solo LEE: no contesta, no envía, no marca nada ' +
      'y no conecta ni desconecta buzones, y cada vez que mira uno queda anotado y su dueño lo ve. ' +
      'Hace falta además la casilla «Correo». Distinta de «Supervisión del equipo comercial», que ' +
      'solo abre los buzones de los comerciales.',
  },
  {
    id: PERMISO_CONFIG_CORREOS,
    name: 'Configuración de la IA',
    description:
      'Abre, dentro de Mi rendimiento, la configuración de lo que escribe la IA. En Correo: las instrucciones ' +
      'de cada versión, los correos de ejemplo propios, la prueba con un lead y los resultados (qué versión ' +
      'consigue más respuestas). En WhatsApp: los ajustes del mensaje, la prueba con casos y la publicación de ' +
      'versiones. Lo que cambia ahí lo usa TODO el equipo comercial al redactar con IA. No lee ' +
      'ningún buzón ni envía correos ni mensajes. Hace falta además la casilla de Mi rendimiento.',
  },
  {
    // El id va LETRA POR LETRA como APP_BRIEFING (lib/briefing/tipos.ts), el mapa de middleware.ts y requireAppAccess('briefing') de /api/briefing/marcar
    id: 'briefing',
    name: 'Briefing diario',
    description:
      'Abre la pantalla del briefing diario (/dashboard/briefing): lo que pasó ayer y lo pendiente de hoy en el equipo comercial, las cuentas, ' +
      'las tareas de clientes y el correo, y deja marcar cada punto como resuelto. Un administrador lo ve siempre.',
  },
]

/**
 * CASILLAS QUE NO HACEN NADA Y QUE LA PANTALLA TIENE QUE DESACTIVAR.
 *
 * 'growth' se guarda en user_app_permissions si alguien la marca, pero el acceso
 * a Growth Partner lo deciden el rol de admin y el permiso 'stock-sync', nunca
 * esta fila. Dejarla marcable es prometer un acceso que no se da, sin avisar.
 *
 * No se borra la casilla, se desactiva con el motivo escrito al lado: borrarla
 * escondería que existen filas 'growth' en la base repartidas a gente que creyó
 * tener acceso.
 */
export const APPS_SIN_EFECTO: ReadonlyMap<string, string> = new Map([
  ['mis-informes', 'Es la pantalla de los clientes (rol «Cliente»): qué informes ve cada uno se decide en Informes Clientes › Accesos de clientes.'],
  ['portal', 'Es la pantalla de los clientes (rol «Cliente»): qué ve cada uno se decide en Contabilidad Amazon › Portal de clientes.'],
  ['mi-sellerboard', 'Es la pantalla de los clientes (rol «Cliente»): qué cuentas ve cada uno se decide en Contabilidad Amazon › Portal de clientes.'],
  ['mis-facturas', 'Es la pantalla de los clientes (rol «Cliente»): qué facturas ve cada uno se decide en Contabilidad Amazon › Portal de clientes.'],
  [
    APP_GROWTH,
    'Growth Partner es solo para administradores. Para dar acceso al mapeo de stock, usa la casilla «Mapeo de stock».',
  ],
  [
    APP_CRM,
    'El CRM de clientes lo ve un administrador, quien tenga la casilla «Supervisión del equipo comercial» (todos los clientes) o la de «CRM de clientes (solo los suyos)»; esta casilla no abre nada por sí sola.',
  ],
])

/**
 * LOS DESPLEGABLES DEL MENÚ LATERAL.
 *
 * Dos entradas del menú reúnen varias aplicaciones para que la barra no se llene. SON SOLO UNA FORMA DE ORDENAR: no tienen permiso, ni ruta, ni casilla en Gestión de
 * Usuarios. Cada aplicación de dentro sigue con su propio acceso, el de siempre (su casilla en `user_app_permissions`, o ser administrador si es de solo
 * administradores): quien ve una aplicación dentro de un grupo es quien ya la veía fuera. Un grupo aparece para quien ve al menos DOS de sus aplicaciones; con una
 * sola, esa aplicación sale suelta (lib/layout/menu.ts).
 *
 * Los ids de aplicación de aquí van LETRA POR LETRA como en `apps`, en middleware.ts y en los requireAppAccess de cada una: si baila uno, la aplicación se queda fuera del
 * grupo y sale suelta, sin dar ningún error. El id de un grupo NO es el de ninguna aplicación (no puede serlo: ningún permiso lo usa).
 */
export interface GrupoDelMenu extends GrupoParaElMenu {
  name: string
  description: string
  icon: LucideIcon
}

export const GRUPOS_DEL_MENU: readonly GrupoDelMenu[] = [
  {
    id: 'contabilidad',
    name: 'Contabilidad',
    description: 'Tesorería, facturación, control de empleados, tracker, comisiones y Tax Reports',
    icon: BookOpenText,
    apps: ['contabilidad', 'tesoreria', 'facturacion', 'empleados', 'tracker', 'commissions', 'tax-reports'],
    despuesDe: 'correo',
  },
  {
    // COMERCIAL (26 nov 2026, Raúl): lo del equipo comercial en un desplegable, para quien NO es comercial. A los comerciales (puesto comercial, manager
    // comercial o comercial autónomo) les siguen saliendo sueltas, como siempre: es su día a día (gruposDelMenuPara).
    id: 'comercial',
    name: 'Comercial',
    description: 'CRM Leads Web, Agenda Comercial, CRM de clientes, Cold Calling, Mis Horas y Mi rendimiento',
    icon: Handshake,
    apps: ['web-leads', 'agenda', 'crm', 'cold-calling', 'horas', 'rendimiento'],
    despuesDe: 'home',
  },
  {
    id: 'herramientas-agencia',
    name: 'Herramientas Agencia',
    description: "SOP's, Teléfonos, Growth Partner, Amazon API, informes de marketing, imágenes de listing y el Almacén Dantec",
    icon: Wrench,
    apps: ['sops', 'telefonos', 'growth', 'amazon-api', 'marketing-ads', 'trafico', 'imagenes-listing', 'almacen-dantec'],
    despuesDe: 'correo',
  },
  {
    // Lo que usa quien lleva las cuentas de los clientes (lib/cuentas/acceso.ts). Va antes que el resto de herramientas: es su trabajo diario
    id: 'gestion-de-cuentas',
    name: 'Gestión de cuentas',
    // Remesas a FBA vive aquí desde el 24 nov 2026 (Raúl): es parte del día a día de quien lleva la cuenta
    description: 'Cuentas de clientes, Informes Clientes, Remesas a FBA, PPC, SEO de fichas, Cumplimiento y Buy Box',
    icon: BriefcaseBusiness,
    apps: ['cuentas', 'informes-clientes', 'remesas', 'marketing-test', 'seo-test', 'cumplimiento', 'buybox'],
    despuesDe: 'correo',
  },
  {
    // El «Sellerboard» propio (26 nov 2026), «Contabilidad Amazon» desde el 14 dic 2026 (Raúl). El id sigue siendo 'sellerboard': lo guardan los menús personales
    // (menu_personal) y las casillas de Gestión de usuarios. Con el Portal de clientes, que da a cada cliente su usuario para ver estas cifras
    id: 'sellerboard',
    name: 'Contabilidad Amazon',
    description: 'Tablero de ventas y beneficio, productos con su COGS, reseñas y el portal de clientes',
    icon: Coins,
    apps: ['ventas', 'ventas-productos', 'ventas-envio', 'ventas-flujo', 'ventas-resenas', 'portal-clientes', 'ventas-configuracion'],
    despuesDe: 'correo',
  },
  {
    id: 'herramientas-entrais',
    name: 'Herramientas Entrais',
    description: 'Entrais en Amazon y Entrais en PcComponentes',
    icon: Store,
    apps: ['entrais-test', 'entrais-pccomponentes'],
    despuesDe: 'correo',
  },
]

/**
 * APLICACIONES QUE EXISTEN PERO NO SE PINTAN EN EL MENÚ NI EN LA REJILLA DEL INICIO.
 *
 * Se llega a ellas desde otra pantalla. Siguen en `apps` a propósito: su casilla en Gestión de Usuarios, su ruta y su filtro en middleware.ts no cambian.
 *
 *   · 'actividad' («Actividad del equipo»): se abre con el botón de dentro de Mi rendimiento, que lo ve quien tiene su casilla (o un administrador), y la propia
 *     pantalla trae un botón para volver. Mientras se mira, el menú enciende Mi rendimiento (lib/layout/menu.ts: PANTALLAS_QUE_CUELGAN_DE).
 */
export const APPS_FUERA_DEL_MENU: ReadonlySet<string> = new Set(['actividad'])

/**
 * LAS PANTALLAS DEL PORTAL DE CLIENTES (rol 'cliente', migración 384). Solo las ve un cliente, y de ellas solo las de sus apartados (el Inicio siempre);
 * nunca salen en el menú ni en el Inicio de la agencia. Qué datos hay dentro lo deciden /api/portal y /api/mis-informes, no esto.
 */
export const APPS_DEL_PORTAL: ReadonlyMap<string, 'inicio' | 'ventas' | 'facturas' | 'informes'> = new Map([
  ['portal', 'inicio'],
  ['mi-sellerboard', 'ventas'],
  ['mis-facturas', 'facturas'],
  ['mis-informes', 'informes'],
])
/** ¿Ve un cliente esta pantalla en su menú? (`apartados` = los suyos, de lib/portal/servidor.ts) */
export function appDelPortalVisible(appId: string, apartados: readonly string[]): boolean {
  const a = APPS_DEL_PORTAL.get(appId)
  return a === 'inicio' || (a !== undefined && apartados.includes(a))
}

/**
 * APLICACIONES QUE VAN EN EL PIE DE LA BARRA LATERAL (entre tu nombre y los avisos) y no en la lista de arriba. Siguen en la rejilla del Inicio.
 *
 *   · 'tareas-clientes' («Tareas Clientes») y 'chat» («Chat»): se abren a pantalla completa, como otra aplicación (lib/layout/inmersivo.ts), con la barra del ERP a la vista como un carril fino.
 */
export const APPS_EN_EL_PIE: ReadonlySet<string> = new Set(['tareas-clientes', 'chat'])

export const getAppById = (id: string): AppConfig | undefined => {
  return apps.find(app => app.id === id)
}

/** El nombre para debajo de un icono en el móvil: el corto si lo tiene, si no el de siempre */
export const nombreCortoDe = (app: Pick<AppConfig, 'name' | 'nombreCorto'>): string => app.nombreCorto ?? app.name

export const getAppsByCategory = (category: string): AppConfig[] => {
  return apps.filter(app => app.category === category)
}

/** Los puestos del equipo comercial: a ellos el menú les enseña sus aplicaciones sueltas, sin el desplegable «Comercial» */
export const PUESTOS_COMERCIALES: ReadonlySet<string> = new Set(['comercial', 'manager_comercial', 'comercial_autonomo'])

/** Los desplegables del menú que ve cada persona: los comerciales no tienen el de «Comercial» */
export function gruposDelMenuPara(puesto: string | null | undefined): readonly GrupoDelMenu[] {
  return puesto && PUESTOS_COMERCIALES.has(puesto) ? GRUPOS_DEL_MENU.filter((g) => g.id !== 'comercial') : GRUPOS_DEL_MENU
}
