import sharp from 'sharp'
import { createClient } from '@/lib/supabase/server'
import { createServiceClient } from '@/lib/supabase/service'
import { isMissingSchema } from '@/lib/plataforma/eventos'
import { clientesDelUsuario, ponerAccesos } from '@/lib/informes-cliente/servidor'
import { cuentasDelPanel } from '@/lib/ventas/panel-servidor'
import { zoho, zohoConfigurado, zohoPdfDeFactura, zohoTodo } from '@/lib/zoho/books'
import type { ContactoCrudo, FacturaCruda } from '@/lib/facturacion/tablero'
import { APARTADOS, estadoDeFactura, resumirFacturas, type Apartado, type FacturaPortal } from './logica'

/**
 * EL PORTAL DE CLIENTES (migración 384, 9 dic 2026). SOLO SERVIDOR.
 *
 * Un cliente entra al ERP con su usuario (rol 'cliente', correo y contraseña) y ve SOLO lo suyo, en los apartados que le haya dado un administrador:
 *   · 'ventas'   → el Sellerboard (components/ventas/TableroVentas.tsx en modo cliente) de las conexiones de `portal_accesos.ventas_cuentas`;
 *   · 'facturas' → sus facturas de Zoho Books (los contactos de `portal_accesos.zoho_contactos`), con su estado y el PDF;
 *   · 'informes' → «Mis informes» (informes_accesos, migración 375: se sigue gestionando también desde Informes Clientes).
 *
 * LAS TRES CERRADURAS (las tres hacen falta):
 *   1. la base: la 384 pone en todas las tablas y en los ficheros una política RESTRICTIVA que deja a un cliente sin ver nada con su sesión del
 *      navegador (salvo su propia fila de profiles). `cerrarTablasSiToca` la vuelve a aplicar de vez en cuando para las tablas que se creen después;
 *   2. la API: el middleware le cierra a un cliente todo /api salvo /api/portal, sus informes y sus remesas;
 *   3. cada ruta del portal vuelve a leer su acceso (`exigirPortal`) y filtra en la consulta: una cuenta o una factura que no es suya = no existe.
 */

export type { Apartado, FacturaPortal } from './logica'
export const FALTA_384 = 'Falta lanzar la migración 384 (portal de clientes) en Supabase.'

interface FilaPortal {
  user_id: string
  titulo: string
  apartados: string[] | null
  ventas_cuentas: string[] | null
  ventas_costes: boolean | null
  zoho_contactos: string[] | null
  activo: boolean | null
  creado_por: string | null
  creado_en: string
  /** Migración 387: el logo del cliente (almacén público portal-logos) */
  logo_url?: string | null
}

/** Lo que ve un usuario cliente: lo que lee cada pantalla y cada ruta del portal */
export interface AccesoPortal {
  userId: string
  nombre: string
  email: string | null
  titulo: string
  apartados: Apartado[]
  ventasCuentas: string[]
  ventasCostes: boolean
  zohoContactos: string[]
  informesClientes: string[]
  conRemesas: boolean
  /** Su logo (migración 387), para su Inicio. null = sin logo: sus iniciales */
  logo: string | null
}

/* ------------------------------------------------------------------ */
/* La base cerrada a los clientes                                       */
/* ------------------------------------------------------------------ */

let ultimoCierre = 0
/** Vuelve a poner la política «portal_sin_clientes» en las tablas que se hayan creado después de la 384. Como mucho una vez por hora y servidor */
export async function cerrarTablasSiToca(): Promise<void> {
  if (Date.now() - ultimoCierre < 3_600_000) return
  ultimoCierre = Date.now()
  const { data, error } = await createServiceClient().rpc('portal_cerrar_tablas')
  if (error) {
    if (!isMissingSchema(error)) console.error('[portal] cerrar tablas:', error.message)
    ultimoCierre = 0
    return
  }
  if (Number(data) > 0) console.log(`[portal] ${data} tablas nuevas cerradas a los clientes`)
}

export interface AuditoriaPortal {
  sinRls: string[]
  /** Sin RLS y con permiso de lectura para cualquier sesión: ahí un cliente leería todo */
  sinRlsConSesion: string[]
  sinCerrar: string[]
  ficherosCerrados: boolean
  /** Vistas que cualquier sesión puede leer; `invoker` = respeta las políticas de quien la lee */
  vistasConSesion: Array<{ vista: string; invoker: boolean }>
  funcionesConSesion: Array<{ funcion: string; sinSesion: boolean }>
}
/**
 * La auditoría, cerrando antes lo que se pueda cerrar. Una tabla creada por una migración recién lanzada (la 392, el 14 dic 2026) dejaba la pantalla con
 * «Faltan tablas por cerrar» y sin poder dar altas hasta que pasara la hora de cerrarTablasSiToca: ahora se cierra en el momento en que se ve.
 */
export async function auditoriaCerrando(): Promise<AuditoriaPortal | null> {
  const a = await auditoriaPortal()
  if (!a || (a.sinCerrar.length === 0 && a.ficherosCerrados)) return a
  ultimoCierre = 0
  await cerrarTablasSiToca()
  return auditoriaPortal()
}

/** Por dónde podría leer un cliente con su sesión. Vacío = la base está cerrada */
export function huecosDeLaBase(a: AuditoriaPortal): string[] {
  return [...a.sinCerrar, ...a.sinRlsConSesion, ...a.vistasConSesion.filter((v) => !v.invoker).map((v) => `vista ${v.vista}`), ...(a.ficherosCerrados ? [] : ['ficheros'])]
}

/** El estado de la cerradura de la base (para la pantalla de administración). null = falta la 384 */
export async function auditoriaPortal(): Promise<AuditoriaPortal | null> {
  const { data, error } = await createServiceClient().rpc('auditoria_portal')
  if (error) {
    if (isMissingSchema(error) || error.code === 'PGRST202') return null
    throw error
  }
  const j = (data ?? {}) as {
    sin_rls?: string[]
    sin_rls_con_sesion?: string[]
    sin_cerrar?: string[]
    ficheros_cerrados?: boolean
    vistas_con_sesion?: Array<{ vista: string; invoker: boolean }>
    funciones_definer_con_sesion?: Array<{ funcion: string; sin_sesion: boolean }>
  }
  return {
    sinRls: j.sin_rls ?? [],
    sinRlsConSesion: j.sin_rls_con_sesion ?? [],
    vistasConSesion: j.vistas_con_sesion ?? [],
    sinCerrar: j.sin_cerrar ?? [],
    ficherosCerrados: j.ficheros_cerrados === true,
    funcionesConSesion: (j.funciones_definer_con_sesion ?? []).map((f) => ({ funcion: f.funcion, sinSesion: f.sin_sesion })),
  }
}

/* ------------------------------------------------------------------ */
/* La sesión del cliente                                                */
/* ------------------------------------------------------------------ */

const limpiarApartados = (xs: readonly string[] | null | undefined): Apartado[] => (xs ?? []).filter((x): x is Apartado => (APARTADOS as readonly string[]).includes(x))

/** El acceso de un usuario cliente por su id. null = no es cliente o tiene el acceso cortado */
export async function accesoDelCliente(userId: string): Promise<AccesoPortal | null> {
  const s = createServiceClient()
  const { data: p } = await s.from('profiles').select('role, full_name, email').eq('id', userId).maybeSingle()
  const perfil = p as { role?: string; full_name?: string | null; email?: string | null } | null
  if (perfil?.role !== 'cliente') return null
  void cerrarTablasSiToca()
  const [fila, informes, remesas] = await Promise.all([
    s.from('portal_accesos').select('*').eq('user_id', userId).maybeSingle(),
    clientesDelUsuario(userId).catch(() => [] as string[]),
    s.from('fba_accesos').select('client_id', { count: 'exact', head: true }).eq('user_id', userId),
  ])
  if (fila.error && !isMissingSchema(fila.error)) throw fila.error
  const f = (fila.error ? null : fila.data) as FilaPortal | null
  if (f && f.activo === false) return null
  const apartados = new Set<Apartado>(limpiarApartados(f?.apartados).filter((a) => a !== 'informes'))
  if (informes.length) apartados.add('informes')
  return {
    userId,
    nombre: perfil.full_name?.trim() || perfil.email || 'Cliente',
    email: perfil.email ?? null,
    titulo: f?.titulo?.trim() || perfil.full_name?.trim() || 'Tu cuenta',
    apartados: APARTADOS.filter((a) => apartados.has(a)),
    ventasCuentas: f?.ventas_cuentas ?? [],
    ventasCostes: f?.ventas_costes === true,
    zohoContactos: f?.zoho_contactos ?? [],
    informesClientes: informes,
    conRemesas: (remesas.count ?? 0) > 0,
    logo: f?.logo_url ?? null,
  }
}

/** La sesión del portal: el usuario cliente de esta petición con su acceso. null = sin sesión, no es cliente o tiene el acceso cortado */
export async function sesionDePortal(): Promise<AccesoPortal | null> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return null
  return accesoDelCliente(user.id)
}

/** Para las rutas de /api/portal: el acceso del cliente, y que tenga ese apartado */
export async function exigirPortal(apartado: Apartado): Promise<{ ok: true; a: AccesoPortal } | { ok: false; estado: number; mensaje: string }> {
  const a = await sesionDePortal()
  if (!a) return { ok: false, estado: 401, mensaje: 'Tu sesión ha caducado o tu acceso está desactivado.' }
  if (!a.apartados.includes(apartado)) return { ok: false, estado: 403, mensaje: 'No tienes este apartado. Pídeselo a Liberty Seller.' }
  return { ok: true, a }
}

/* ------------------------------------------------------------------ */
/* Las facturas (Zoho Books)                                            */
/* ------------------------------------------------------------------ */

// Cada contacto se pide a Zoho como mucho una vez cada 5 minutos por servidor (Zoho cuenta las llamadas por día)
const cacheFacturas = new Map<string, { en: number; filas: FacturaCruda[] }>()
async function facturasDeContacto(contacto: string): Promise<FacturaCruda[]> {
  const c = cacheFacturas.get(contacto)
  if (c && Date.now() - c.en < 5 * 60_000) return c.filas
  const filas = await zohoTodo<FacturaCruda>('invoices', 'invoices', { customer_id: contacto, sort_column: 'date', sort_order: 'D' })
  // Zoho filtra por cliente, pero se comprueba igual: una factura de otro contacto no sale nunca
  const suyas = filas.filter((f) => String(f.customer_id) === contacto)
  cacheFacturas.set(contacto, { en: Date.now(), filas: suyas })
  return suyas
}

/** De estas facturas de Zoho, las que un aviso de Payset ya ha dado por cobradas (migración 394). Nunca falla: sin la tabla, ninguna */
async function cobradasPorAviso(ids: string[]): Promise<Set<string>> {
  if (ids.length === 0) return new Set()
  const { data, error } = await createServiceClient().from('payset_movimientos').select('zoho_invoice_id').eq('tipo', 'cobro').eq('estado', 'aplicado').in('zoho_invoice_id', ids)
  if (error) return new Set()
  return new Set(((data ?? []) as Array<{ zoho_invoice_id: string | null }>).map((r) => r.zoho_invoice_id).filter((x): x is string => !!x))
}

/** Todas las facturas de un cliente (de la más nueva a la más vieja), sin borradores ni anuladas, y el resumen de lo pendiente */
export async function facturasDelPortal(a: AccesoPortal): Promise<{ facturas: FacturaPortal[]; resumen: ReturnType<typeof resumirFacturas> }> {
  if (!a.zohoContactos.length || !zohoConfigurado()) return { facturas: [], resumen: resumirFacturas([]) }
  const listas = await Promise.all(a.zohoContactos.map((c) => facturasDeContacto(c)))
  const cobradas = await cobradasPorAviso(listas.flat().map((f) => String(f.invoice_id)))
  const facturas: FacturaPortal[] = []
  for (const f of listas.flat()) {
    const estado = estadoDeFactura(f.status)
    if (!estado) continue
    const id = String(f.invoice_id)
    // Cobrada por un aviso de Payset (lib/payset/servidor.ts): pagada ya, aunque Zoho no lo sepa hasta que se suba el extracto del mes
    if (estado !== 'pagada' && cobradas.has(id)) {
      facturas.push({ id, numero: f.invoice_number, fecha: f.date, vence: f.due_date || null, total: Number(f.total ?? 0), pendiente: 0, moneda: f.currency_code || 'EUR', estado: 'pagada' })
      continue
    }
    facturas.push({ id, numero: f.invoice_number, fecha: f.date, vence: f.due_date || null, total: Number(f.total ?? 0), pendiente: Number(f.balance ?? 0), moneda: f.currency_code || 'EUR', estado })
  }
  facturas.sort((x, y) => (x.fecha < y.fecha ? 1 : x.fecha > y.fecha ? -1 : x.numero < y.numero ? 1 : -1))
  return { facturas, resumen: resumirFacturas(facturas) }
}

/** El PDF de una de SUS facturas. null = no existe, no es suya o es un borrador o una anulada (la ruta contesta lo mismo en los tres casos) */
export async function pdfDelPortal(a: AccesoPortal, id: string): Promise<ArrayBuffer | null> {
  if (!/^\d{5,30}$/.test(id) || !a.zohoContactos.length) return null
  const r = await zoho<{ invoice?: { customer_id?: string | number; status?: string } }>(`invoices/${id}`).catch(() => null)
  const inv = r?.invoice
  if (!inv || !a.zohoContactos.includes(String(inv.customer_id)) || !estadoDeFactura(inv.status ?? '')) return null
  return zohoPdfDeFactura(id)
}

/* ------------------------------------------------------------------ */
/* Para el ERP: Contabilidad Amazon › Portal de clientes (solo admin)  */
/* ------------------------------------------------------------------ */

export class ErrorDelPortal extends Error {
  constructor(mensaje: string, public estado = 400) {
    super(mensaje)
  }
}

export interface UsuarioPortal {
  id: string
  nombre: string
  email: string | null
  titulo: string
  apartados: Apartado[]
  ventasCuentas: string[]
  ventasCostes: boolean
  zohoContactos: string[]
  informesClientes: string[]
  /** Remesas FBA (fba_accesos, la misma lista que Gestión de usuarios › Remesas): de qué clientes ve sus envíos a Amazon y si además puede crearlos y corregirlos */
  remesasClientes: string[]
  remesasEditar: boolean
  activo: boolean
  /** Sin fila en portal_accesos: un usuario cliente creado antes del portal (Gestión de Usuarios) */
  sinFicha: boolean
  logo: string | null
  ultimoAcceso: string | null
  creadoEn: string | null
}

export async function listarUsuariosPortal(): Promise<{ usuarios: UsuarioPortal[]; disponible: boolean }> {
  const s = createServiceClient()
  const [perfiles, filas, informes, remesas] = await Promise.all([
    s.from('profiles').select('id, full_name, email, created_at').eq('role', 'cliente').order('full_name'),
    s.from('portal_accesos').select('*'),
    s.from('informes_accesos').select('user_id, client_id'),
    s.from('fba_accesos').select('user_id, client_id, puede_editar'),
  ])
  if (perfiles.error) {
    // 22P02: la base aún no admite el rol 'cliente' (migración 376)
    if (perfiles.error.code === '22P02') return { usuarios: [], disponible: false }
    throw perfiles.error
  }
  if (filas.error) {
    if (isMissingSchema(filas.error)) return { usuarios: [], disponible: false }
    throw filas.error
  }
  const porUsuario = new Map(((filas.data ?? []) as FilaPortal[]).map((f) => [f.user_id, f]))
  const infPor = new Map<string, string[]>()
  for (const x of (informes.data ?? []) as Array<{ user_id: string; client_id: string }>) infPor.set(x.user_id, [...(infPor.get(x.user_id) ?? []), x.client_id])
  const remPor = new Map<string, { clientes: string[]; editar: boolean }>()
  for (const x of (remesas.data ?? []) as Array<{ user_id: string; client_id: string; puede_editar: boolean | null }>) {
    const r = remPor.get(x.user_id) ?? { clientes: [], editar: false }
    r.clientes.push(x.client_id)
    r.editar ||= x.puede_editar === true
    remPor.set(x.user_id, r)
  }
  const perfilesCliente = (perfiles.data ?? []) as Array<{ id: string; full_name: string | null; email: string | null; created_at: string | null }>
  // El último acceso, de auth (son pocos usuarios: uno a uno)
  const ultimos = await Promise.all(perfilesCliente.map((p) => s.auth.admin.getUserById(p.id).then((r) => r.data.user?.last_sign_in_at ?? null).catch(() => null)))
  return {
    disponible: true,
    usuarios: perfilesCliente.map((p, i) => {
      const f = porUsuario.get(p.id)
      const inf = infPor.get(p.id) ?? []
      const apartados = new Set<Apartado>(limpiarApartados(f?.apartados).filter((a) => a !== 'informes'))
      if (inf.length) apartados.add('informes')
      return {
        id: p.id,
        nombre: p.full_name?.trim() || p.email || 'Sin nombre',
        email: p.email,
        titulo: f?.titulo ?? p.full_name ?? '',
        apartados: APARTADOS.filter((a) => apartados.has(a)),
        ventasCuentas: f?.ventas_cuentas ?? [],
        ventasCostes: f?.ventas_costes === true,
        zohoContactos: f?.zoho_contactos ?? [],
        informesClientes: inf,
        remesasClientes: remPor.get(p.id)?.clientes ?? [],
        remesasEditar: remPor.get(p.id)?.editar ?? false,
        activo: f ? f.activo !== false : true,
        sinFicha: !f,
        logo: f?.logo_url ?? null,
        ultimoAcceso: ultimos[i],
        creadoEn: f?.creado_en ?? p.created_at,
      }
    }),
  }
}

let cacheContactos: { en: number; lista: Array<{ id: string; nombre: string }> } | null = null
/** Lo que se puede elegir al dar acceso: las cuentas del Sellerboard, los contactos de Zoho y los clientes de Informes */
export async function opcionesDelPortal(): Promise<{
  cuentas: Array<{ id: string; nombre: string; cliente: string | null }>
  contactos: Array<{ id: string; nombre: string }>
  clientesInformes: Array<{ id: string; nombre: string }>
  errorZoho: string | null
}> {
  const s = createServiceClient()
  let errorZoho: string | null = null
  const contactos = async () => {
    if (cacheContactos && Date.now() - cacheContactos.en < 10 * 60_000) return cacheContactos.lista
    if (!zohoConfigurado()) {
      errorZoho = 'Zoho no está configurado en el servidor.'
      return []
    }
    try {
      const filas = await zohoTodo<ContactoCrudo & { status?: string }>('contacts', 'contacts', { contact_type: 'customer' })
      const lista = filas
        .filter((c) => (c.status ?? 'active') === 'active')
        .map((c) => ({ id: String(c.contact_id), nombre: (c.contact_name || c.company_name || '').trim() || String(c.contact_id) }))
        .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'))
      cacheContactos = { en: Date.now(), lista }
      return lista
    } catch (e) {
      errorZoho = e instanceof Error ? e.message : 'Zoho no responde.'
      return []
    }
  }
  const [cuentas, lista, clientes] = await Promise.all([cuentasDelPanel().catch(() => []), contactos(), s.from('amazon_clients').select('id, name').order('name')])
  return {
    cuentas: cuentas.map((c) => ({ id: c.id, nombre: c.nombre, cliente: c.cliente })),
    contactos: lista,
    clientesInformes: ((clientes.data ?? []) as Array<{ id: string; name: string | null }>).map((c) => ({ id: c.id, nombre: c.name ?? 'Sin nombre' })),
    errorZoho,
  }
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const lista = (v: unknown, valido: (x: string) => boolean, tope = 50): string[] => (Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === 'string' && valido(x)))].slice(0, tope) : [])

/** Solo conexiones que están en el Sellerboard */
async function cuentasValidas(v: unknown): Promise<string[]> {
  const ids = lista(v, (x) => UUID.test(x))
  if (!ids.length) return []
  const { data, error } = await createServiceClient().from('ventas_cuentas').select('connection_id').in('connection_id', ids)
  if (error) throw error
  const hay = new Set(((data ?? []) as Array<{ connection_id: string }>).map((r) => r.connection_id))
  return ids.filter((x) => hay.has(x))
}

export interface DatosDelAcceso {
  titulo?: unknown
  apartados?: unknown
  ventasCuentas?: unknown
  ventasCostes?: unknown
  zohoContactos?: unknown
  informesClientes?: unknown
  /** Remesas FBA: los clientes (amazon_clients) y si puede crear y corregir remesas. Se escribe en fba_accesos */
  remesasClientes?: unknown
  remesasEditar?: unknown
}

async function guardarFicha(userId: string, d: DatosDelAcceso, adminId: string, nueva: boolean): Promise<void> {
  const s = createServiceClient()
  const fila: Record<string, unknown> = { user_id: userId, actualizado_en: new Date().toISOString() }
  if (d.titulo !== undefined) {
    const t = typeof d.titulo === 'string' ? d.titulo.trim().slice(0, 80) : ''
    if (!t) throw new ErrorDelPortal('Pon el nombre del cliente.')
    fila.titulo = t
  }
  if (d.apartados !== undefined) fila.apartados = limpiarApartados(lista(d.apartados, () => true, 5)).filter((a) => a !== 'informes')
  if (d.ventasCuentas !== undefined) fila.ventas_cuentas = await cuentasValidas(d.ventasCuentas)
  if (typeof d.ventasCostes === 'boolean') fila.ventas_costes = d.ventasCostes
  if (d.zohoContactos !== undefined) fila.zoho_contactos = lista(d.zohoContactos, (x) => /^\d{5,30}$/.test(x), 20)
  if (nueva) fila.creado_por = adminId
  // Una ficha que ya existe se ACTUALIZA: un upsert sin el título (cortar el acceso, cambiar solo las cuentas) choca con su NOT NULL antes de ver que ya existe
  const { error } = nueva ? await s.from('portal_accesos').upsert(fila, { onConflict: 'user_id' }) : await s.from('portal_accesos').update(fila).eq('user_id', userId)
  if (error) throw isMissingSchema(error) ? new ErrorDelPortal(FALTA_384, 409) : error
  if (d.informesClientes !== undefined) await ponerAccesos(userId, lista(d.informesClientes, (x) => UUID.test(x)), adminId)
  if (d.remesasClientes !== undefined) await ponerRemesas(userId, lista(d.remesasClientes, (x) => UUID.test(x)), d.remesasEditar === true, adminId)
}

/**
 * LAS REMESAS FBA DE UN USUARIO CLIENTE (Raúl, 11 dic 2026: «añade remesas FBA también, de cada cliente»). Es la misma tabla que usa Gestión de usuarios › Remesas
 * (fba_accesos, migración 193) y la misma regla que /api/fba/accesos: se SUSTITUYE la lista entera y solo se guardan clientes que existen.
 * Con alguna fila, el cliente ve «Remesas a FBA» en su Inicio y en el menú (solo mirar, salvo que se le deje crear y corregir).
 */
async function ponerRemesas(userId: string, clientes: readonly string[], editar: boolean, adminId: string): Promise<void> {
  const s = createServiceClient()
  let validos: string[] = []
  if (clientes.length) {
    const { data, error } = await s.from('amazon_clients').select('id').in('id', [...clientes])
    if (error) throw error
    const hay = new Set(((data ?? []) as Array<{ id: string }>).map((c) => c.id))
    validos = clientes.filter((c) => hay.has(c))
  }
  const { error: e1 } = await s.from('fba_accesos').delete().eq('user_id', userId)
  if (e1) throw e1
  if (validos.length) {
    const { error: e2 } = await s.from('fba_accesos').insert(validos.map((c) => ({ user_id: userId, client_id: c, puede_editar: editar, created_by: adminId })))
    if (e2) throw e2
  }
}

async function esUsuarioCliente(userId: string): Promise<boolean> {
  if (!UUID.test(userId)) return false
  const { data } = await createServiceClient().from('profiles').select('role').eq('id', userId).maybeSingle()
  return (data as { role?: string } | null)?.role === 'cliente'
}

/** Alta: el usuario de auth (con la contraseña que pone el administrador), su perfil con rol 'cliente' y lo que ve. Si algo falla, no queda nada a medias */
export async function crearUsuarioPortal(o: DatosDelAcceso & { nombre?: unknown; email?: unknown; clave?: unknown }, adminId: string): Promise<{ id: string }> {
  const email = typeof o.email === 'string' ? o.email.trim().toLowerCase() : ''
  const nombre = typeof o.nombre === 'string' ? o.nombre.trim().slice(0, 80) : ''
  const clave = typeof o.clave === 'string' ? o.clave : ''
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new ErrorDelPortal('El correo no es válido.')
  if (!nombre) throw new ErrorDelPortal('Pon el nombre de la persona.')
  if (clave.length < 10) throw new ErrorDelPortal('La contraseña tiene que tener al menos 10 caracteres.')
  const s = createServiceClient()
  // Que la 384 esté y la base esté CERRADA a los clientes: si no, ni se crea el usuario (con la base abierta, su sesión leería las tablas del equipo)
  const auditoria = await auditoriaCerrando()
  if (!auditoria) throw new ErrorDelPortal(FALTA_384, 409)
  const huecos = huecosDeLaBase(auditoria)
  if (huecos.length) throw new ErrorDelPortal(`La base no está cerrada a los clientes (${huecos.slice(0, 6).join(', ')}). No se crea el usuario.`, 409)
  const { data, error } = await s.auth.admin.createUser({ email, password: clave, email_confirm: true, user_metadata: { full_name: nombre } })
  if (error || !data.user) {
    const msg = error?.message ?? ''
    throw new ErrorDelPortal(/already|registered|exists/i.test(msg) ? 'Ya hay un usuario con ese correo.' : `No se ha podido crear el usuario: ${msg || 'sin respuesta'}`)
  }
  const id = data.user.id
  try {
    // El perfil lo crea un trigger (handle_new_user) con rol employee: se espera y se pasa a cliente. Si no aparece, se crea
    let hay = false
    for (let i = 0; i < 8 && !hay; i++) {
      const { data: p } = await s.from('profiles').select('id').eq('id', id).maybeSingle()
      hay = Boolean(p)
      if (!hay) await new Promise((r) => setTimeout(r, 250))
    }
    const { error: ep } = hay
      ? await s.from('profiles').update({ role: 'cliente', full_name: nombre, email }).eq('id', id)
      : await s.from('profiles').insert({ id, email, full_name: nombre, role: 'cliente' })
    if (ep) throw ep
    await guardarFicha(id, { ...o, titulo: o.titulo ?? nombre }, adminId, true)
    return { id }
  } catch (e) {
    await s.auth.admin.deleteUser(id).catch(() => undefined)
    await s.from('profiles').delete().eq('id', id)
    throw e
  }
}

export async function actualizarUsuarioPortal(userId: string, o: DatosDelAcceso & { nombre?: unknown; activo?: unknown }, adminId: string): Promise<void> {
  if (!(await esUsuarioCliente(userId))) throw new ErrorDelPortal('Ese usuario no es un cliente.', 404)
  const s = createServiceClient()
  const { data: ficha } = await s.from('portal_accesos').select('user_id, titulo').eq('user_id', userId).maybeSingle()
  if (typeof o.nombre === 'string' && o.nombre.trim()) {
    const { error } = await s.from('profiles').update({ full_name: o.nombre.trim().slice(0, 80) }).eq('id', userId)
    if (error) throw error
  }
  // Un usuario cliente de antes del portal no tiene ficha: la primera vez se crea con su nombre como título
  const datos: DatosDelAcceso = { ...o }
  if (!ficha && datos.titulo === undefined) {
    const { data: p } = await s.from('profiles').select('full_name, email').eq('id', userId).maybeSingle()
    datos.titulo = (p as { full_name?: string | null; email?: string | null } | null)?.full_name || (p as { email?: string | null } | null)?.email || 'Cliente'
  }
  await guardarFicha(userId, datos, adminId, !ficha)
  if (typeof o.activo === 'boolean') {
    const { error } = await s.from('portal_accesos').update({ activo: o.activo }).eq('user_id', userId)
    if (error) throw error
    // Cortado también en auth: no puede ni iniciar sesión (y la que tenga abierta deja de valer al caducar el token, en menos de una hora;
    // mientras tanto cada pantalla y cada ruta del portal ya lo leen como cortado)
    const { error: eb } = await s.auth.admin.updateUserById(userId, { ban_duration: o.activo ? 'none' : '876000h' })
    if (eb) throw eb
  }
}

export async function cambiarClaveDelPortal(userId: string, clave: unknown): Promise<void> {
  if (!(await esUsuarioCliente(userId))) throw new ErrorDelPortal('Ese usuario no es un cliente.', 404)
  if (typeof clave !== 'string' || clave.length < 10) throw new ErrorDelPortal('La contraseña tiene que tener al menos 10 caracteres.')
  const { error } = await createServiceClient().auth.admin.updateUserById(userId, { password: clave })
  if (error) throw new ErrorDelPortal(`No se ha podido cambiar: ${error.message}`)
}

export async function borrarUsuarioPortal(userId: string): Promise<void> {
  if (!(await esUsuarioCliente(userId))) throw new ErrorDelPortal('Ese usuario no es un cliente.', 404)
  const s = createServiceClient()
  const { error } = await s.auth.admin.deleteUser(userId)
  if (error) throw new ErrorDelPortal(`No se ha podido borrar: ${error.message}`)
  // El perfil cuelga de auth.users; por si la base vieja no lo borra en cascada
  await s.from('profiles').delete().eq('id', userId)
  // Y su logo, si tenía (387)
  await borrarLogos(userId).catch(() => undefined)
}

/* ------------------------------------------------------------------ */
/* El logo del cliente (migración 387)                                  */
/* ------------------------------------------------------------------ */

const BUCKET_LOGOS = 'portal-logos'
export const FALTA_387 = 'Falta lanzar la migración 387 (logo del cliente) en Supabase.'
const MAX_LOGO = 2 * 1024 * 1024
/** El tipo de verdad, por los primeros bytes (no por lo que diga el navegador) */
function tipoDeImagen(b: Uint8Array): { tipo: string; ext: string } | null {
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return { tipo: 'image/png', ext: 'png' }
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return { tipo: 'image/jpeg', ext: 'jpg' }
  if (b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50) return { tipo: 'image/webp', ext: 'webp' }
  return null
}

/**
 * ¿ES UN SVG? (Raúl, 11 dic 2026: «¿por qué no puedo subir un logo svg?»). Es texto: se mira el principio, saltando la declaración XML, comentarios y el DOCTYPE
 */
function esSvg(b: Uint8Array): boolean {
  const inicio = new TextDecoder('utf-8', { fatal: false }).decode(b.subarray(0, 4096)).replace(/^\uFEFF/, '').trimStart()
  return /^(<\?xml[^>]*>\s*)?(<!--[\s\S]*?-->\s*)*(<!DOCTYPE[^>]*>\s*)?(<!--[\s\S]*?-->\s*)*<svg[\s>]/i.test(inicio)
}

/** Lado mayor, en píxeles, del PNG que sale de un SVG: de sobra para el Inicio del portal en pantallas retina */
const LADO_LOGO_SVG = 1200

/**
 * UN SVG SE GUARDA COMO PNG: se dibuja aquí (sharp) al tamaño justo, con su transparencia. Así sale igual en el portal, en un PDF o en un correo, y no se guarda ni se sirve en
 * público un SVG, que puede llevar código dentro. La densidad se calcula para que el lado mayor salga de LADO_LOGO_SVG sin reescalar un dibujo ya hecho (se vería borroso)
 */
async function svgAPng(b: Uint8Array): Promise<Uint8Array> {
  const datos = Buffer.from(b)
  let meta: sharp.Metadata
  try {
    meta = await sharp(datos).metadata()
  } catch {
    throw new ErrorDelPortal('Ese SVG no se puede leer: expórtalo de nuevo o súbelo en PNG.')
  }
  const lado = Math.max(meta.width ?? 0, meta.height ?? 0)
  if (!(lado > 0)) throw new ErrorDelPortal('Ese SVG no dice su tamaño (le falta el viewBox): expórtalo de nuevo o súbelo en PNG.')
  const densidad = Math.min(2400, Math.max(72, (72 * LADO_LOGO_SVG) / lado))
  try {
    const png = await sharp(datos, { density: densidad }).resize({ width: LADO_LOGO_SVG, height: LADO_LOGO_SVG, fit: 'inside', withoutEnlargement: true }).png().toBuffer()
    return new Uint8Array(png)
  } catch {
    throw new ErrorDelPortal('Ese SVG no se ha podido dibujar: expórtalo de nuevo o súbelo en PNG.')
  }
}

async function borrarLogos(userId: string, salvo?: string): Promise<void> {
  const s = createServiceClient()
  const { data } = await s.storage.from(BUCKET_LOGOS).list(userId, { limit: 100 })
  const sobran = (data ?? []).map((f) => `${userId}/${f.name}`).filter((r) => r !== salvo)
  if (sobran.length) await s.storage.from(BUCKET_LOGOS).remove(sobran)
}

/** Sube el logo de un usuario cliente y lo deja en su ficha. Devuelve su dirección pública */
export async function ponerLogoDelPortal(userId: string, bytes: Uint8Array): Promise<string> {
  if (!(await esUsuarioCliente(userId))) throw new ErrorDelPortal('Ese usuario no es un cliente.', 404)
  if (bytes.length === 0) throw new ErrorDelPortal('La imagen está vacía.')
  if (bytes.length > MAX_LOGO) throw new ErrorDelPortal('El logo pesa más de 2 MB: guárdalo más pequeño.')
  if (esSvg(bytes)) {
    bytes = await svgAPng(bytes)
    if (bytes.length > MAX_LOGO) throw new ErrorDelPortal('Ese SVG da un PNG de más de 2 MB: súbelo en PNG más pequeño.')
  }
  const t = tipoDeImagen(bytes)
  if (!t) throw new ErrorDelPortal('El logo tiene que ser PNG, JPG, WebP o SVG.')
  const s = createServiceClient()
  const { data: ficha, error: e1 } = await s.from('portal_accesos').select('user_id').eq('user_id', userId).maybeSingle()
  if (e1) throw isMissingSchema(e1) ? new ErrorDelPortal(FALTA_384, 409) : e1
  if (!ficha) throw new ErrorDelPortal('Configura antes su acceso (Editar) y luego pon el logo.')
  // Un nombre nuevo cada vez: la dirección cambia y nadie ve el logo de antes guardado en su navegador
  const ruta = `${userId}/${Date.now()}.${t.ext}`
  const subir = () => s.storage.from(BUCKET_LOGOS).upload(ruta, bytes, { contentType: t.tipo, upsert: true, cacheControl: '31536000' })
  let { error } = await subir()
  if (error && /bucket not found/i.test(error.message)) {
    // Sin la 387 todavía: se crea el almacén aquí (público, solo imágenes de 2 MB) y se vuelve a intentar
    await s.storage.createBucket(BUCKET_LOGOS, { public: true, fileSizeLimit: MAX_LOGO, allowedMimeTypes: ['image/png', 'image/jpeg', 'image/webp'] })
    ;({ error } = await subir())
  }
  if (error) throw new Error(`No se ha podido subir el logo: ${error.message}`)
  const url = s.storage.from(BUCKET_LOGOS).getPublicUrl(ruta).data.publicUrl
  const { error: e2 } = await s.from('portal_accesos').update({ logo_url: url, actualizado_en: new Date().toISOString() }).eq('user_id', userId)
  if (e2) {
    await s.storage.from(BUCKET_LOGOS).remove([ruta])
    throw isMissingSchema(e2) || /logo_url/.test(e2.message) ? new ErrorDelPortal(FALTA_387, 409) : e2
  }
  await borrarLogos(userId, ruta).catch(() => undefined)
  return url
}

export async function quitarLogoDelPortal(userId: string): Promise<void> {
  if (!(await esUsuarioCliente(userId))) throw new ErrorDelPortal('Ese usuario no es un cliente.', 404)
  const { error } = await createServiceClient().from('portal_accesos').update({ logo_url: null, actualizado_en: new Date().toISOString() }).eq('user_id', userId)
  if (error) throw isMissingSchema(error) || /logo_url/.test(error.message) ? new ErrorDelPortal(FALTA_387, 409) : error
  await borrarLogos(userId).catch(() => undefined)
}
