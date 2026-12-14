'use client'

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { toast } from 'sonner'
import { Check, Copy, ImagePlus, KeyRound, Loader2, Pencil, Plus, Power, RefreshCw, ShieldAlert, ShieldCheck, Trash2, UserRoundCheck, X } from 'lucide-react'
import { Boton, CabeceraDeModulo, Confirmacion, EstadoVacio, Insignia } from '@/components/ui-ls'
import { PanelLateral } from '@/components/ui-ls/PanelLateral'
import { COLOR_ESTADO } from '@/lib/estilo/denso'
import { NOMBRE_DEL_APARTADO, type Apartado } from '@/lib/portal/logica'
import type { AuditoriaPortal, UsuarioPortal } from '@/lib/portal/servidor'

/**
 * GESTIÓN DE CUENTAS › PORTAL DE CLIENTES (migración 384). Aquí un administrador da a un cliente su usuario del ERP (correo y contraseña) y marca qué ve:
 *   · Ventas y beneficio: el Sellerboard de las cuentas que le vincule (y si puede poner costes);
 *   · Facturas: las de sus contactos de Zoho Books, con su estado y el PDF;
 *   · Informes: los informes publicados de sus clientes de Informes Clientes (es la misma lista que «Accesos de clientes» de Informes Clientes);
 *   · Remesas FBA (11 dic 2026): sus envíos a Amazon de los clientes que se marquen (fba_accesos, la misma lista que Gestión de usuarios › Remesas).
 * La contraseña solo se enseña al crearla o cambiarla. Cortar el acceso le cierra la sesión del portal al momento (cada pantalla y cada ruta lo vuelven a leer).
 */

interface Opciones {
  cuentas: Array<{ id: string; nombre: string; cliente: string | null }>
  contactos: Array<{ id: string; nombre: string }>
  clientesInformes: Array<{ id: string; nombre: string }>
  errorZoho: string | null
}
interface Lista {
  usuarios: UsuarioPortal[]
  disponible: boolean
  auditoria: AuditoriaPortal | null
  falta: string | null
}
interface Datos {
  nombre: string
  email: string
  clave: string
  titulo: string
  apartados: Apartado[]
  ventasCuentas: string[]
  ventasCostes: boolean
  zohoContactos: string[]
  informesClientes: string[]
  /** Remesas FBA: no es un apartado guardado, lo dice tener algún cliente en fba_accesos */
  conRemesas: boolean
  remesasClientes: string[]
  remesasEditar: boolean
}

const URL_DE_ENTRADA = 'https://app.libertyseller.com/auth/login'
const hace = (iso: string | null) => {
  if (!iso) return 'Nunca'
  const min = Math.round((Date.now() - Date.parse(iso)) / 60_000)
  if (min < 2) return 'Ahora mismo'
  if (min < 60) return `Hace ${min} min`
  const h = Math.round(min / 60)
  if (h < 24) return `Hace ${h} h`
  const d = Math.round(h / 24)
  return d < 30 ? `Hace ${d} ${d === 1 ? 'día' : 'días'}` : new Date(iso).toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' })
}
/** 14 caracteres sin los que se confunden (0/O, 1/l/I) */
function claveNueva(): string {
  const letras = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789'
  const r = new Uint32Array(14)
  crypto.getRandomValues(r)
  return Array.from(r, (n) => letras[n % letras.length]).join('')
}
const mensajeParaElCliente = (email: string, clave: string, apartados: Apartado[], remesas = false) => {
  const que = [...apartados.map((a) => NOMBRE_DEL_APARTADO[a].toLowerCase()), ...(remesas ? ['tus envíos a Amazon'] : [])]
  const lista = que.length > 1 ? `${que.slice(0, -1).join(', ')} y ${que[que.length - 1]}` : que[0] ?? 'lo de tu cuenta'
  return `Hola. Ya tienes tu acceso al ERP de Liberty Seller, donde tienes siempre al día ${lista}:\n\n${URL_DE_ENTRADA}\nUsuario: ${email}\nContraseña: ${clave}\n\nTe recomendamos guardarla en tu gestor de contraseñas.\n— Liberty Seller`
}
async function copiar(texto: string, aviso = 'Copiado') {
  try {
    await navigator.clipboard.writeText(texto)
    toast.success(aviso)
  } catch {
    toast.error('No se ha podido copiar')
  }
}
async function pedir<T = unknown>(cuerpo?: unknown, query = ''): Promise<T> {
  const r = await fetch(`/api/portal-clientes${query}`, cuerpo ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo) } : { cache: 'no-store' })
  const j = (await r.json().catch(() => ({}))) as T & { error?: string }
  if (!r.ok) throw new Error(j.error || `Error ${r.status}`)
  return j
}

export function PortalClientesAdmin() {
  const [lista, setLista] = useState<Lista | null>(null)
  const [opciones, setOpciones] = useState<Opciones | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [editar, setEditar] = useState<UsuarioPortal | 'nuevo' | null>(null)
  const [recien, setRecien] = useState<{ nombre: string; email: string; clave: string; apartados: Apartado[]; remesas: boolean; nuevo: boolean } | null>(null)
  const [borrar, setBorrar] = useState<UsuarioPortal | null>(null)

  const cargar = useCallback(async () => {
    try {
      setLista(await pedir<Lista>())
      setError(null)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    }
  }, [])
  useEffect(() => {
    void cargar()
    pedir<Opciones>(undefined, '?que=opciones')
      .then(setOpciones)
      .catch(() => setOpciones({ cuentas: [], contactos: [], clientesInformes: [], errorZoho: 'No se han podido leer las opciones.' }))
  }, [cargar])

  const nombres = useMemo(
    () => ({
      cuenta: new Map((opciones?.cuentas ?? []).map((c) => [c.id, c.nombre])),
      contacto: new Map((opciones?.contactos ?? []).map((c) => [c.id, c.nombre])),
      cliente: new Map((opciones?.clientesInformes ?? []).map((c) => [c.id, c.nombre])),
    }),
    [opciones],
  )

  const nuevaClave = async (u: UsuarioPortal) => {
    const clave = claveNueva()
    try {
      await pedir({ accion: 'clave', id: u.id, clave })
      setRecien({ nombre: u.nombre, email: u.email ?? '', clave, apartados: u.apartados, remesas: u.remesasClientes.length > 0, nuevo: false })
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'No se ha podido cambiar')
    }
  }
  const alternarActivo = async (u: UsuarioPortal) => {
    try {
      await pedir({ accion: 'actualizar', id: u.id, activo: !u.activo })
      toast.success(u.activo ? 'Acceso cortado' : 'Acceso activado')
      void cargar()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'No se ha podido cambiar')
    }
  }

  const a = lista?.auditoria
  const cerrada = a ? a.sinCerrar.length === 0 && a.ficherosCerrados && a.sinRlsConSesion.length === 0 && !a.vistasConSesion.some((v) => !v.invoker) : false

  return (
    <div className="mx-auto w-full max-w-[1200px]">
      <CabeceraDeModulo
        icono={UserRoundCheck}
        titulo="Portal de clientes"
        subtitulo="Un usuario del ERP para cada cliente: ve sus ventas y beneficio, sus facturas, sus informes y sus remesas, y nada más"
        acento="cuentas"
        acciones={
          <Boton variante="primario" icono={Plus} onClick={() => setEditar('nuevo')} disabled={!lista?.disponible || !cerrada}>
            Nuevo cliente
          </Boton>
        }
      />
      {error && <p className="mb-4 text-[13px]" style={{ color: COLOR_ESTADO.rojo }}>{error}</p>}
      {lista && (
        <div className="mb-4 flex items-start gap-3 rounded-[14px] border border-[var(--ls-linea)] bg-[var(--ls-sup)] px-4 py-3">
          {cerrada ? <ShieldCheck className="mt-[2px] h-5 w-5 shrink-0" style={{ color: COLOR_ESTADO.verde }} aria-hidden /> : <ShieldAlert className="mt-[2px] h-5 w-5 shrink-0" style={{ color: COLOR_ESTADO.ambar }} aria-hidden />}
          <div className="min-w-0 text-[13px] text-[var(--ls-t2)]">
            {!lista.disponible || !a ? (
              <p>{lista.falta ?? 'Falta lanzar la migración 384 (portal de clientes) en Supabase.'} Hasta entonces no se pueden crear usuarios cliente.</p>
            ) : cerrada ? (
              <p>
                <b className="text-[var(--ls-t1)]">La base está cerrada a los clientes.</b> Un usuario cliente no puede leer ninguna tabla ni ningún fichero del ERP con su sesión: solo
                lo que le dan las pantallas del portal.
              </p>
            ) : (
              <p>
                <b className="text-[var(--ls-t1)]">Faltan tablas por cerrar a los clientes</b> ({a.sinCerrar.length}
                {a.ficherosCerrados ? '' : ' y los ficheros'}): {a.sinCerrar.slice(0, 8).join(', ')}
                {a.sinCerrar.length > 8 ? '…' : ''}. Se intentan cerrar cada vez que se abre esta pantalla y no han podido: hasta que se cierren no se crean usuarios nuevos.
              </p>
            )}
            {a && a.sinRlsConSesion.length > 0 && (
              <p className="mt-1 text-[12px]" style={{ color: COLOR_ESTADO.ambar }}>
                Tablas sin RLS que cualquier sesión puede leer: {a.sinRlsConSesion.join(', ')}
              </p>
            )}
            {a && a.vistasConSesion.some((v) => !v.invoker) && (
              <p className="mt-1 text-[12px]" style={{ color: COLOR_ESTADO.ambar }}>
                Vistas que cualquier sesión puede leer saltándose las políticas: {a.vistasConSesion.filter((v) => !v.invoker).map((v) => v.vista).join(', ')}
              </p>
            )}
          </div>
        </div>
      )}
      {!lista ? (
        <div className="flex items-center gap-2 py-10 text-[13px] text-[var(--ls-t3)]">
          <Loader2 className="h-4 w-4 animate-spin" /> Cargando…
        </div>
      ) : lista.usuarios.length === 0 ? (
        <EstadoVacio
          icono={UserRoundCheck}
          titulo="Ningún cliente tiene usuario todavía"
          descripcion="Crea uno: pones su correo, eliges qué ve y te damos la contraseña y el mensaje para mandárselo."
          acento="cuentas"
        />
      ) : (
        <div className="grid gap-3 lg:grid-cols-2">
          {lista.usuarios.map((u) => (
            <div key={u.id} className="rounded-[16px] border border-[var(--ls-linea)] bg-[var(--ls-sup)] p-4" style={{ opacity: u.activo ? 1 : 0.6 }}>
              <div className="flex items-center gap-3">
                <LogoDelCliente usuario={u} alCambiar={() => void cargar()} />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="min-w-0 truncate text-[15px] font-semibold text-[var(--ls-t1)]">{u.titulo || u.nombre}</h3>
                    <Insignia tono={u.activo ? 'verde' : 'gris'} tamano="sm">
                      {u.activo ? 'Activo' : 'Cortado'}
                    </Insignia>
                    {u.sinFicha && (
                      <Insignia tono="ambar" tamano="sm" title="Usuario cliente creado antes del portal: edítalo para darle apartados">
                        Sin configurar
                      </Insignia>
                    )}
                  </div>
                  <p className="mt-0.5 truncate text-[12.5px] text-[var(--ls-t3)]">
                    {u.nombre} · {u.email}
                  </p>
                </div>
              </div>
              <div className="mt-2.5 space-y-1 text-[12.5px] text-[var(--ls-t2)]">
                {u.apartados.length === 0 && u.remesasClientes.length === 0 && <p className="text-[var(--ls-t3)]">Sin ningún apartado: solo ve su Inicio vacío.</p>}
                {u.apartados.includes('ventas') && (
                  <Linea etiqueta="Ventas">
                    {u.ventasCuentas.map((c) => nombres.cuenta.get(c) ?? 'Cuenta quitada del panel').join(' · ') || '—'}
                    {u.ventasCostes ? ' · pone costes' : ' · solo mirar'}
                  </Linea>
                )}
                {u.apartados.includes('facturas') && <Linea etiqueta="Facturas">{u.zohoContactos.map((c) => nombres.contacto.get(c) ?? `Contacto ${c}`).join(' · ') || '—'}</Linea>}
                {u.apartados.includes('informes') && <Linea etiqueta="Informes">{u.informesClientes.map((c) => nombres.cliente.get(c) ?? 'Cliente quitado').join(' · ')}</Linea>}
                {u.remesasClientes.length > 0 && (
                  <Linea etiqueta="Remesas FBA">
                    {u.remesasClientes.map((c) => nombres.cliente.get(c) ?? 'Cliente quitado').join(' · ')}
                    {u.remesasEditar ? ' · crea y corrige' : ' · solo mirar'}
                  </Linea>
                )}
              </div>
              <p className="mt-2 text-[11.5px] text-[var(--ls-t3)]">Último acceso: {hace(u.ultimoAcceso)}</p>
              <div className="mt-3 flex flex-wrap gap-1.5">
                <Boton tamano="sm" variante="secundario" icono={Pencil} onClick={() => setEditar(u)}>
                  Editar
                </Boton>
                <Boton tamano="sm" variante="fantasma" icono={KeyRound} onClick={() => void nuevaClave(u)}>
                  Nueva contraseña
                </Boton>
                <Boton tamano="sm" variante={u.activo ? 'fantasma' : 'secundario'} icono={Power} onClick={() => void alternarActivo(u)}>
                  {u.activo ? 'Cortar acceso' : 'Activar'}
                </Boton>
                <Boton tamano="sm" variante="fantasma" icono={Trash2} onClick={() => setBorrar(u)}>
                  Borrar
                </Boton>
              </div>
            </div>
          ))}
        </div>
      )}

      <EditorDeUsuario
        abierto={editar !== null}
        usuario={editar === 'nuevo' ? null : editar}
        opciones={opciones}
        onCerrar={() => setEditar(null)}
        onGuardar={async (d) => {
          if (editar === 'nuevo') {
            await pedir({ accion: 'crear', ...d })
            setRecien({ nombre: d.nombre, email: d.email, clave: d.clave, apartados: d.apartados, remesas: d.remesasClientes.length > 0, nuevo: true })
          } else if (editar) {
            // El correo y la contraseña no se cambian desde aquí (la contraseña, con «Nueva contraseña»)
            await pedir({
              accion: 'actualizar',
              id: editar.id,
              nombre: d.nombre,
              titulo: d.titulo,
              apartados: d.apartados,
              ventasCuentas: d.ventasCuentas,
              ventasCostes: d.ventasCostes,
              zohoContactos: d.zohoContactos,
              informesClientes: d.informesClientes,
              remesasClientes: d.remesasClientes,
              remesasEditar: d.remesasEditar,
            })
            toast.success('Guardado')
          }
          setEditar(null)
          void cargar()
        }}
      />

      <PanelLateral abierto={recien !== null} onCambio={(x) => !x && setRecien(null)} titulo={recien?.nuevo ? 'Usuario creado' : 'Contraseña nueva'} descripcion={recien?.nombre} icono={KeyRound} acento="cuentas" ancho={480}>
        {recien && (
          <div className="space-y-4 px-5 py-4">
            <p className="rounded-[10px] border px-3 py-2 text-[12.5px]" style={{ borderColor: `color-mix(in srgb, ${COLOR_ESTADO.ambar} 40%, transparent)`, background: `color-mix(in srgb, ${COLOR_ESTADO.ambar} 10%, transparent)`, color: COLOR_ESTADO.ambar }}>
              Apunta o manda la contraseña ahora: no se vuelve a enseñar. Si se pierde, se hace una nueva.
            </p>
            <Dato etiqueta="Dirección" valor={URL_DE_ENTRADA} />
            <Dato etiqueta="Usuario" valor={recien.email} />
            <Dato etiqueta="Contraseña" valor={recien.clave} grande />
            <div>
              <p className="mb-1.5 text-[11.5px] font-semibold uppercase tracking-[0.08em] text-[var(--ls-t3)]">Mensaje para el cliente</p>
              <pre className="whitespace-pre-wrap rounded-[10px] border border-[var(--ls-linea)] bg-[var(--ls-sup2)] p-3 text-[12.5px] leading-relaxed text-[var(--ls-t1)]">{mensajeParaElCliente(recien.email, recien.clave, recien.apartados, recien.remesas)}</pre>
              <Boton className="mt-2" tamano="sm" variante="primario" icono={Copy} onClick={() => void copiar(mensajeParaElCliente(recien.email, recien.clave, recien.apartados, recien.remesas), 'Mensaje copiado')}>
                Copiar el mensaje
              </Boton>
            </div>
          </div>
        )}
      </PanelLateral>

      <Confirmacion
        abierto={borrar !== null}
        onCambio={(x) => !x && setBorrar(null)}
        titulo={`¿Borrar el usuario de ${borrar?.titulo || borrar?.nombre}?`}
        descripcion="Se borra su usuario y lo que ve. No se puede deshacer; sus datos (ventas, facturas, informes) siguen en el ERP. Si solo quieres que deje de entrar, usa «Cortar acceso»."
        palabra="BORRAR"
        textoConfirmar="Borrar usuario"
        tono="peligro"
        onConfirmar={async () => {
          if (!borrar) return
          try {
            await pedir({ accion: 'borrar', id: borrar.id })
            toast.success('Usuario borrado')
            setBorrar(null)
            void cargar()
          } catch (e) {
            toast.error(e instanceof Error ? e.message : 'No se ha podido borrar')
          }
        }}
      />
    </div>
  )
}

/** El logo del cliente (migración 387): sale grande en el Inicio de su portal. Clic para subirlo o cambiarlo; la X lo quita */
function LogoDelCliente({ usuario: u, alCambiar }: { usuario: UsuarioPortal; alCambiar: () => void }) {
  const entrada = useRef<HTMLInputElement>(null)
  const [subiendo, setSubiendo] = useState(false)
  const subir = async (f: File) => {
    if (f.size > 2 * 1024 * 1024) return toast.error('El logo pesa más de 2 MB: guárdalo más pequeño.')
    setSubiendo(true)
    try {
      const form = new FormData()
      form.append('id', u.id)
      form.append('logo', f)
      const r = await fetch('/api/portal-clientes/logo', { method: 'POST', body: form })
      const j = (await r.json().catch(() => ({}))) as { error?: string }
      if (!r.ok) throw new Error(j.error || `Error ${r.status}`)
      toast.success('Logo puesto: ya sale en su Inicio')
      alCambiar()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'No se ha podido subir')
    } finally {
      setSubiendo(false)
    }
  }
  const quitar = async () => {
    try {
      const r = await fetch(`/api/portal-clientes/logo?id=${u.id}`, { method: 'DELETE' })
      const j = (await r.json().catch(() => ({}))) as { error?: string }
      if (!r.ok) throw new Error(j.error || `Error ${r.status}`)
      toast.success('Logo quitado')
      alCambiar()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'No se ha podido quitar')
    }
  }
  return (
    <div className="group relative shrink-0">
      <button
        type="button"
        onClick={() => entrada.current?.click()}
        disabled={subiendo}
        title={u.logo ? 'Cambiar el logo' : 'Poner su logo (PNG, JPG, WebP o SVG, hasta 2 MB)'}
        aria-label={u.logo ? 'Cambiar el logo' : 'Poner el logo'}
        className={`flex h-14 w-14 items-center justify-center overflow-hidden rounded-[14px] transition-all ${
          u.logo ? 'bg-white p-1.5 shadow-[0_1px_6px_rgba(0,0,0,0.3)] hover:ring-2 hover:ring-[#F26212]/60' : 'border border-dashed border-[var(--ls-linea)] text-[var(--ls-t4)] hover:border-[#F26212]/60 hover:text-[#F26212]'
        }`}
      >
        {subiendo ? (
          <Loader2 className="h-5 w-5 animate-spin text-[var(--ls-t3)]" />
        ) : u.logo ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={u.logo} alt={`Logo de ${u.titulo || u.nombre}`} className="h-full w-full object-contain" />
        ) : (
          <span className="flex flex-col items-center gap-0.5 text-[9.5px] font-medium">
            <ImagePlus className="h-[18px] w-[18px]" />
            Logo
          </span>
        )}
      </button>
      {u.logo && !subiendo && (
        <button
          type="button"
          onClick={() => void quitar()}
          aria-label="Quitar el logo"
          title="Quitar el logo"
          className="absolute -right-1.5 -top-1.5 hidden h-5 w-5 items-center justify-center rounded-full border border-[var(--ls-linea)] bg-[var(--ls-sup)] text-[var(--ls-t3)] shadow-sm hover:text-[#EF4444] group-hover:flex"
        >
          <X className="h-3 w-3" />
        </button>
      )}
      <input
        ref={entrada}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/svg+xml,.svg"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0]
          e.target.value = ''
          if (f) void subir(f)
        }}
      />
    </div>
  )
}

function Linea({ etiqueta, children }: { etiqueta: string; children: ReactNode }) {
  return (
    <p className="leading-[1.45]">
      <span className="font-semibold text-[var(--ls-t1)]">{etiqueta}:</span> {children}
    </p>
  )
}

function Dato({ etiqueta, valor, grande }: { etiqueta: string; valor: string; grande?: boolean }) {
  const [hecho, setHecho] = useState(false)
  return (
    <div>
      <p className="mb-1.5 text-[11.5px] font-semibold uppercase tracking-[0.08em] text-[var(--ls-t3)]">{etiqueta}</p>
      <div className="flex items-center gap-2 rounded-[10px] border border-[var(--ls-linea)] bg-[var(--ls-sup2)] p-2 pl-3">
        <code className={`min-w-0 flex-1 truncate ${grande ? 'text-[17px] font-semibold tracking-[0.04em]' : 'text-[12.5px]'} text-[var(--ls-t1)]`}>{valor}</code>
        <Boton
          tamano="sm"
          variante="fantasma"
          icono={hecho ? Check : Copy}
          soloIcono
          aria-label={`Copiar ${etiqueta.toLowerCase()}`}
          onClick={async () => {
            await copiar(valor, `${etiqueta} copiado`)
            setHecho(true)
            setTimeout(() => setHecho(false), 1500)
          }}
        />
      </div>
    </div>
  )
}

const CAMPO = 'h-10 w-full rounded-[10px] border border-[var(--ls-linea)] bg-[var(--ls-sup2)] px-3 text-[14px] text-[var(--ls-t1)] outline-none focus:border-[var(--ls-linea2)]'

function Casilla({ si, onClick, titulo, texto }: { si: boolean; onClick: () => void; titulo: string; texto?: string }) {
  return (
    <button type="button" onClick={onClick} className={`flex w-full items-start gap-2.5 rounded-[10px] border px-3 py-2.5 text-left transition-colors ${si ? 'border-[var(--ls-acc-graf)] bg-[var(--ls-acc-suave)]' : 'border-[var(--ls-linea)] hover:border-[var(--ls-linea2)]'}`}>
      <span className={`mt-[1px] grid h-4 w-4 flex-none place-items-center rounded-[4px] border ${si ? 'border-[var(--ls-acc-graf)] bg-[var(--ls-acc-relleno)] text-[var(--ls-acc-tinta)]' : 'border-[var(--ls-linea2)]'}`}>{si && <Check className="h-3 w-3" aria-hidden />}</span>
      <span className="min-w-0">
        <span className="block text-[13px] font-medium text-[var(--ls-t1)]">{titulo}</span>
        {texto && <span className="block text-[11.5px] text-[var(--ls-t3)]">{texto}</span>}
      </span>
    </button>
  )
}

/** Una lista con buscador y casillas (cuentas, contactos de Zoho, clientes de Informes) */
function Elegir({ items, elegidos, onCambio, vacio }: { items: Array<{ id: string; nombre: string; sub?: string | null }>; elegidos: string[]; onCambio: (ids: string[]) => void; vacio: string }) {
  const [buscar, setBuscar] = useState('')
  const q = buscar.trim().toLowerCase()
  // Los elegidos arriba: al editar se ve de un vistazo qué tiene
  const lista = items
    .filter((c) => !q || c.nombre.toLowerCase().includes(q) || (c.sub ?? '').toLowerCase().includes(q))
    .sort((a, b) => Number(elegidos.includes(b.id)) - Number(elegidos.includes(a.id)))
  return (
    <div>
      {items.length > 8 && <input value={buscar} onChange={(e) => setBuscar(e.target.value)} placeholder="Buscar…" className="mb-2 h-9 w-full rounded-[10px] border border-[var(--ls-linea)] bg-[var(--ls-sup2)] px-3 text-[13px] text-[var(--ls-t1)] outline-none focus:border-[var(--ls-linea2)]" />}
      <div className="max-h-[240px] space-y-1 overflow-y-auto pr-1">
        {lista.map((c) => {
          const si = elegidos.includes(c.id)
          return (
            <button key={c.id} type="button" onClick={() => onCambio(si ? elegidos.filter((x) => x !== c.id) : [...elegidos, c.id])} className={`flex w-full items-center gap-2.5 rounded-[10px] border px-3 py-1.5 text-left transition-colors ${si ? 'border-[var(--ls-acc-graf)] bg-[var(--ls-acc-suave)]' : 'border-[var(--ls-linea)] hover:border-[var(--ls-linea2)]'}`}>
              <span className={`grid h-4 w-4 flex-none place-items-center rounded-[4px] border ${si ? 'border-[var(--ls-acc-graf)] bg-[var(--ls-acc-relleno)] text-[var(--ls-acc-tinta)]' : 'border-[var(--ls-linea2)]'}`}>{si && <Check className="h-3 w-3" aria-hidden />}</span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[13px] font-medium text-[var(--ls-t1)]">{c.nombre}</span>
                {c.sub && c.sub !== c.nombre && <span className="block truncate text-[11.5px] text-[var(--ls-t3)]">{c.sub}</span>}
              </span>
            </button>
          )
        })}
        {lista.length === 0 && <p className="py-3 text-center text-[12.5px] text-[var(--ls-t3)]">{vacio}</p>}
      </div>
    </div>
  )
}

function EditorDeUsuario({ abierto, usuario, opciones, onCerrar, onGuardar }: { abierto: boolean; usuario: UsuarioPortal | null; opciones: Opciones | null; onCerrar: () => void; onGuardar: (d: Datos) => Promise<void> }) {
  const vacio: Datos = { nombre: '', email: '', clave: '', titulo: '', apartados: [], ventasCuentas: [], ventasCostes: true, zohoContactos: [], informesClientes: [], conRemesas: false, remesasClientes: [], remesasEditar: false }
  const [d, setD] = useState<Datos>(vacio)
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    if (!abierto) return
    setD(
      usuario
        ? {
            nombre: usuario.nombre,
            email: usuario.email ?? '',
            clave: '',
            titulo: usuario.titulo,
            apartados: usuario.apartados,
            ventasCuentas: usuario.ventasCuentas,
            ventasCostes: usuario.ventasCostes,
            zohoContactos: usuario.zohoContactos,
            informesClientes: usuario.informesClientes,
            conRemesas: usuario.remesasClientes.length > 0,
            remesasClientes: usuario.remesasClientes,
            remesasEditar: usuario.remesasEditar,
          }
        : { ...vacio, clave: claveNueva() },
    )
    setError(null)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [abierto, usuario])
  const poner = (p: Partial<Datos>) => setD((x) => ({ ...x, ...p }))
  const tiene = (a: Apartado) => d.apartados.includes(a)
  const alternar = (a: Apartado) => poner({ apartados: tiene(a) ? d.apartados.filter((x) => x !== a) : [...d.apartados, a] })

  // Lo que falta para guardar
  const falta = !d.nombre.trim()
    ? 'Falta el nombre de la persona'
    : !usuario && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.email.trim())
      ? 'Falta un correo válido'
      : !usuario && d.clave.length < 10
        ? 'La contraseña necesita 10 caracteres'
        : !d.titulo.trim()
          ? 'Falta el nombre del cliente'
          : tiene('ventas') && d.ventasCuentas.length === 0
            ? 'Elige al menos una cuenta de ventas'
            : tiene('facturas') && d.zohoContactos.length === 0
              ? 'Elige al menos un contacto de Zoho'
              : tiene('informes') && d.informesClientes.length === 0
                ? 'Elige al menos un cliente de Informes'
                : d.conRemesas && d.remesasClientes.length === 0
                  ? 'Elige al menos un cliente de Remesas'
                  : null

  const guardar = async () => {
    setGuardando(true)
    setError(null)
    try {
      // Un apartado quitado se guarda vacío: que no quede nada colgando
      await onGuardar({
        ...d,
        nombre: d.nombre.trim(),
        email: d.email.trim().toLowerCase(),
        titulo: d.titulo.trim(),
        ventasCuentas: tiene('ventas') ? d.ventasCuentas : [],
        zohoContactos: tiene('facturas') ? d.zohoContactos : [],
        informesClientes: tiene('informes') ? d.informesClientes : [],
        remesasClientes: d.conRemesas ? d.remesasClientes : [],
        remesasEditar: d.conRemesas && d.remesasEditar,
      })
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se ha podido guardar')
    } finally {
      setGuardando(false)
    }
  }

  return (
    <PanelLateral
      abierto={abierto}
      onCambio={(x) => !x && onCerrar()}
      titulo={usuario ? `Editar · ${usuario.titulo || usuario.nombre}` : 'Nuevo cliente'}
      descripcion="Entra al ERP con su correo y su contraseña y solo ve lo que marques aquí."
      icono={UserRoundCheck}
      acento="cuentas"
      ancho={520}
      pie={
        <div className="flex w-full items-center justify-end gap-2">
          {falta && <span className="mr-auto text-[12px] text-[var(--ls-t3)]">{falta}</span>}
          <Boton tamano="sm" variante="secundario" onClick={onCerrar}>
            Cancelar
          </Boton>
          <Boton tamano="sm" variante="primario" cargando={guardando} disabled={Boolean(falta)} onClick={() => void guardar()}>
            {usuario ? 'Guardar' : 'Crear usuario'}
          </Boton>
        </div>
      }
    >
      <div className="space-y-4 px-5 py-4">
        {error && <p className="rounded-[10px] border px-3 py-2 text-[12.5px]" style={{ borderColor: `color-mix(in srgb, ${COLOR_ESTADO.rojo} 45%, transparent)`, background: `color-mix(in srgb, ${COLOR_ESTADO.rojo} 10%, transparent)`, color: COLOR_ESTADO.rojo }}>{error}</p>}
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block">
            <span className="mb-1.5 block text-[12px] font-semibold text-[var(--ls-t2)]">Persona</span>
            <input value={d.nombre} onChange={(e) => poner({ nombre: e.target.value.slice(0, 80) })} placeholder="Yolanda Hernández" className={CAMPO} />
          </label>
          <label className="block">
            <span className="mb-1.5 block text-[12px] font-semibold text-[var(--ls-t2)]">Cliente</span>
            <input value={d.titulo} onChange={(e) => poner({ titulo: e.target.value.slice(0, 80) })} placeholder="YO by Yolanda" className={CAMPO} />
          </label>
        </div>
        {!usuario ? (
          <>
            <label className="block">
              <span className="mb-1.5 block text-[12px] font-semibold text-[var(--ls-t2)]">Correo (su usuario)</span>
              <input value={d.email} onChange={(e) => poner({ email: e.target.value.trim() })} type="email" autoComplete="off" placeholder="nombre@empresa.com" className={CAMPO} />
            </label>
            <label className="block">
              <span className="mb-1.5 block text-[12px] font-semibold text-[var(--ls-t2)]">Contraseña</span>
              <span className="flex gap-2">
                <input value={d.clave} onChange={(e) => poner({ clave: e.target.value })} autoComplete="new-password" className={`${CAMPO} font-mono`} />
                <Boton variante="secundario" icono={RefreshCw} soloIcono aria-label="Generar otra contraseña" onClick={() => poner({ clave: claveNueva() })} />
              </span>
              <span className="mt-1 block text-[11.5px] text-[var(--ls-t3)]">Al crearlo te la damos con el mensaje para mandársela. Luego no se vuelve a enseñar.</span>
            </label>
          </>
        ) : (
          <p className="text-[12.5px] text-[var(--ls-t3)]">Usuario: {usuario.email}. Para darle otra contraseña, «Nueva contraseña» en su tarjeta.</p>
        )}

        <div className="space-y-2">
          <p className="text-[12px] font-semibold text-[var(--ls-t2)]">Qué ve</p>
          <Casilla si={tiene('ventas')} onClick={() => alternar('ventas')} titulo="Ventas y beneficio" texto="Su Contabilidad Amazon, al día: las cuentas que marques" />
          {tiene('ventas') && (
            <div className="ml-6 space-y-2">
              <Elegir items={(opciones?.cuentas ?? []).map((c) => ({ id: c.id, nombre: c.nombre, sub: c.cliente }))} elegidos={d.ventasCuentas} onCambio={(ids) => poner({ ventasCuentas: ids })} vacio={opciones ? 'Ninguna cuenta de Contabilidad Amazon con ese nombre.' : 'Cargando…'} />
              <Casilla si={d.ventasCostes} onClick={() => poner({ ventasCostes: !d.ventasCostes })} titulo="Puede poner el coste de sus productos" texto="Se guarda en el ERP con su nombre. Lo demás, solo mirar." />
            </div>
          )}
          <Casilla si={tiene('facturas')} onClick={() => alternar('facturas')} titulo="Facturas" texto="Todas las de sus contactos de Zoho Books, con su estado y el PDF" />
          {tiene('facturas') && (
            <div className="ml-6">
              {opciones?.errorZoho && <p className="mb-2 text-[12px]" style={{ color: COLOR_ESTADO.ambar }}>Zoho: {opciones.errorZoho}</p>}
              <Elegir items={opciones?.contactos ?? []} elegidos={d.zohoContactos} onCambio={(ids) => poner({ zohoContactos: ids })} vacio={opciones ? 'Ningún contacto de Zoho con ese nombre.' : 'Cargando…'} />
            </div>
          )}
          <Casilla si={tiene('informes')} onClick={() => alternar('informes')} titulo="Informes" texto="Los informes publicados de estos clientes (los mismos que en Informes Clientes › Accesos)" />
          {tiene('informes') && (
            <div className="ml-6">
              <Elegir items={opciones?.clientesInformes ?? []} elegidos={d.informesClientes} onCambio={(ids) => poner({ informesClientes: ids })} vacio={opciones ? 'Ningún cliente con ese nombre.' : 'Cargando…'} />
            </div>
          )}
          <Casilla
            si={d.conRemesas}
            onClick={() => poner({ conRemesas: !d.conRemesas, remesasClientes: !d.conRemesas && d.remesasClientes.length === 0 ? d.informesClientes.slice(0, 1) : d.remesasClientes })}
            titulo="Remesas FBA"
            texto="Sus envíos a los almacenes de Amazon: qué ha salido, qué ha llegado y qué falta (los mismos que en Gestión de usuarios › Remesas)"
          />
          {d.conRemesas && (
            <div className="ml-6 space-y-2">
              <Elegir items={opciones?.clientesInformes ?? []} elegidos={d.remesasClientes} onCambio={(ids) => poner({ remesasClientes: ids })} vacio={opciones ? 'Ningún cliente con ese nombre.' : 'Cargando…'} />
              <Casilla si={d.remesasEditar} onClick={() => poner({ remesasEditar: !d.remesasEditar })} titulo="Puede crear y corregir remesas" texto="Si no, solo las mira. Borrar, nunca." />
            </div>
          )}
        </div>
      </div>
    </PanelLateral>
  )
}
