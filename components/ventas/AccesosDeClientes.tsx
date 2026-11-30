'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { toast } from 'sonner'
import { Check, Copy, ExternalLink, KeyRound, Link2, Loader2, Pencil, Plus, Power, RotateCcw } from 'lucide-react'
import { Boton } from '@/components/ui-ls/Boton'
import { PanelLateral } from '@/components/ui-ls/PanelLateral'
import { Marco } from './TableroVentas'

/**
 * SELLERBOARD → ACCESOS DE CLIENTES (migración 366). Cada cliente recibe un ENLACE (/ventas/<token>) y una CLAVE para ver su tablero de ventas al día (sus cuentas y
 * nada más) y poner el coste de sus productos. La clave solo se enseña al crearla o cambiarla (en la base va cifrada). Cortar el acceso o cambiar la clave cierra las
 * sesiones abiertas al momento.
 */
interface Acceso {
  id: string
  titulo: string
  token: string
  cuentas: string[]
  puedeCostes: boolean
  activo: boolean
  creadoEn: string
  ultimoAcceso: string | null
  accesos: number
}
interface Cuenta {
  id: string
  nombre: string
  cliente: string | null
  emoji: string | null
}

const enlaceDe = (token: string) => `${typeof window !== 'undefined' ? window.location.origin : 'https://app.libertyseller.com'}/ventas/${token}`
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
const mensajeParaElCliente = (titulo: string, token: string, clave: string) =>
  `Hola. Ya tienes acceso a tu panel de ventas de Amazon, con tus ventas, tarifas, publicidad y beneficio al día:\n\n${enlaceDe(token)}\nClave: ${clave}\n\nDesde ahí también puedes poner el coste de cada producto para que el beneficio salga exacto.\n— Liberty Seller`

async function copiar(texto: string, aviso = 'Copiado') {
  try {
    await navigator.clipboard.writeText(texto)
    toast.success(aviso)
  } catch {
    toast.error('No se ha podido copiar')
  }
}

export function AccesosDeClientes() {
  const [accesos, setAccesos] = useState<Acceso[] | null>(null)
  const [cuentas, setCuentas] = useState<Cuenta[]>([])
  const [disponible, setDisponible] = useState(true)
  const [editar, setEditar] = useState<Acceso | 'nuevo' | null>(null)
  const [recien, setRecien] = useState<{ titulo: string; token: string; clave: string; nuevo: boolean } | null>(null)

  const cargar = useCallback(async () => {
    const r = await fetch('/api/ventas/accesos', { cache: 'no-store' })
    const j = (await r.json().catch(() => ({}))) as { accesos?: Acceso[]; cuentas?: Cuenta[]; disponible?: boolean; error?: string }
    if (!r.ok) {
      toast.error(j.error ?? 'No se han podido leer los accesos')
      setAccesos([])
      return
    }
    setAccesos(j.accesos ?? [])
    setCuentas(j.cuentas ?? [])
    setDisponible(j.disponible !== false)
  }, [])
  useEffect(() => {
    void cargar()
  }, [cargar])

  const nombreDe = useMemo(() => new Map(cuentas.map((c) => [c.id, c.nombre])), [cuentas])

  const pedir = async (cuerpo: Record<string, unknown>) => {
    const r = await fetch('/api/ventas/accesos', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo) })
    const j = (await r.json().catch(() => ({}))) as Record<string, unknown> & { error?: string }
    if (!r.ok) throw new Error(j.error ?? 'No se ha podido guardar')
    return j
  }

  const nuevaClave = async (a: Acceso) => {
    if (!window.confirm(`¿Cambiar la clave de ${a.titulo}? La de ahora deja de valer y quien esté dentro tendrá que volver a entrar con la nueva.`)) return
    try {
      const j = (await pedir({ accion: 'clave', id: a.id })) as { clave: string }
      setRecien({ titulo: a.titulo, token: a.token, clave: j.clave, nuevo: false })
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'No se ha podido cambiar la clave')
    }
  }
  const alternarActivo = async (a: Acceso) => {
    if (a.activo && !window.confirm(`¿Cortar el acceso de ${a.titulo}? El enlace deja de funcionar al momento. Se puede volver a activar.`)) return
    try {
      await pedir({ accion: 'cambiar', id: a.id, activo: !a.activo })
      toast.success(a.activo ? 'Acceso cortado' : 'Acceso activado')
      void cargar()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'No se ha podido cambiar')
    }
  }

  return (
    <Marco
      titulo="Accesos de clientes"
      subtitulo="Un enlace y una clave para que cada cliente vea su tablero de ventas al día y ponga el coste de sus productos"
      icono={KeyRound}
      acciones={
        <Boton variante="primario" icono={Plus} onClick={() => setEditar('nuevo')} disabled={!disponible}>
          Nuevo acceso
        </Boton>
      }
    >
      {!disponible && <p className="mb-4 rounded-[12px] border border-[var(--ls-linea)] bg-[var(--ls-sup)] p-3 text-[13px] text-[var(--ls-t2)]">Falta lanzar la migración 366 en Supabase para poder crear accesos.</p>}
      {accesos === null ? (
        <div className="flex items-center gap-2 py-10 text-[13px] text-[var(--ls-t3)]">
          <Loader2 className="h-4 w-4 animate-spin" /> Cargando…
        </div>
      ) : accesos.length === 0 ? (
        <div className="rounded-[16px] border border-dashed border-[var(--ls-linea2)] bg-[var(--ls-sup)] px-6 py-12 text-center">
          <Link2 className="mx-auto h-7 w-7 text-[var(--ls-t3)]" aria-hidden />
          <p className="mt-3 text-[14px] font-semibold text-[var(--ls-t1)]">Ningún cliente tiene acceso todavía</p>
          <p className="mx-auto mt-1 max-w-[460px] text-[12.5px] text-[var(--ls-t3)]">Crea uno: eliges el cliente y sus cuentas, y te damos el enlace y la clave para mandárselos. Verá su tablero de ventas al día, como tú.</p>
        </div>
      ) : (
        <div className="grid gap-3 lg:grid-cols-2">
          {accesos.map((a) => (
            <div key={a.id} className="rounded-[16px] border border-[var(--ls-linea)] bg-[var(--ls-sup)] p-4" style={{ opacity: a.activo ? 1 : 0.6 }}>
              <div className="flex items-start gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <h3 className="truncate text-[15px] font-semibold text-[var(--ls-t1)]">{a.titulo}</h3>
                    <span className={`rounded-full px-2 py-[1px] text-[10.5px] font-semibold ${a.activo ? 'bg-[color-mix(in_srgb,#34D399_16%,transparent)] text-[#6EE7B7]' : 'bg-[var(--ls-sup2)] text-[var(--ls-t3)]'}`}>{a.activo ? 'Activo' : 'Cortado'}</span>
                  </div>
                  <p className="mt-1 text-[12.5px] text-[var(--ls-t2)]">{a.cuentas.map((c) => nombreDe.get(c) ?? 'Cuenta quitada del panel').join(' · ')}</p>
                  <p className="mt-1 text-[11.5px] text-[var(--ls-t3)]">
                    Último acceso: {hace(a.ultimoAcceso)} · {a.accesos} {a.accesos === 1 ? 'entrada' : 'entradas'} con clave · {a.puedeCostes ? 'puede poner costes' : 'solo mirar'}
                  </p>
                </div>
              </div>
              <div className="mt-3 flex flex-wrap gap-1.5">
                <Boton tamano="sm" variante="secundario" icono={Copy} onClick={() => copiar(enlaceDe(a.token), 'Enlace copiado')}>
                  Copiar enlace
                </Boton>
                <Boton tamano="sm" variante="fantasma" icono={ExternalLink} onClick={() => window.open(enlaceDe(a.token), '_blank', 'noopener')}>
                  Abrir
                </Boton>
                <Boton tamano="sm" variante="fantasma" icono={RotateCcw} onClick={() => nuevaClave(a)}>
                  Nueva clave
                </Boton>
                <Boton tamano="sm" variante="fantasma" icono={Pencil} onClick={() => setEditar(a)}>
                  Editar
                </Boton>
                <Boton tamano="sm" variante={a.activo ? 'fantasma' : 'secundario'} icono={Power} onClick={() => alternarActivo(a)}>
                  {a.activo ? 'Cortar acceso' : 'Activar'}
                </Boton>
              </div>
            </div>
          ))}
        </div>
      )}

      <EditorDeAcceso
        abierto={editar !== null}
        acceso={editar === 'nuevo' ? null : editar}
        cuentas={cuentas}
        onCerrar={() => setEditar(null)}
        onGuardar={async (datos) => {
          if (editar === 'nuevo') {
            const j = (await pedir({ accion: 'crear', ...datos })) as { token: string; clave: string }
            setRecien({ titulo: datos.titulo, token: j.token, clave: j.clave, nuevo: true })
          } else if (editar) {
            await pedir({ accion: 'cambiar', id: editar.id, ...datos })
            toast.success('Guardado')
          }
          setEditar(null)
          void cargar()
        }}
      />

      <PanelLateral abierto={recien !== null} onCambio={(a) => !a && setRecien(null)} titulo={recien?.nuevo ? 'Acceso creado' : 'Clave nueva'} descripcion={recien?.titulo} icono={KeyRound} acento="marca" ancho={480}>
        {recien && (
          <div className="space-y-4 px-5 py-4">
            <p className="rounded-[10px] border border-[color-mix(in_srgb,#F5B942_40%,transparent)] bg-[color-mix(in_srgb,#F5B942_10%,transparent)] px-3 py-2 text-[12.5px] text-[#FCD34D]">
              Apunta o manda la clave ahora: no se vuelve a enseñar. Si se pierde, se hace una nueva.
            </p>
            <Dato etiqueta="Enlace" valor={enlaceDe(recien.token)} />
            <Dato etiqueta="Clave" valor={recien.clave} grande />
            <div>
              <p className="mb-1.5 text-[11.5px] font-semibold uppercase tracking-[0.08em] text-[var(--ls-t3)]">Mensaje para el cliente</p>
              <pre className="whitespace-pre-wrap rounded-[10px] border border-[var(--ls-linea)] bg-[var(--ls-sup2)] p-3 text-[12.5px] leading-relaxed text-[var(--ls-t1)]">{mensajeParaElCliente(recien.titulo, recien.token, recien.clave)}</pre>
              <Boton className="mt-2" tamano="sm" variante="primario" icono={Copy} onClick={() => copiar(mensajeParaElCliente(recien.titulo, recien.token, recien.clave), 'Mensaje copiado')}>
                Copiar el mensaje
              </Boton>
            </div>
          </div>
        )}
      </PanelLateral>
    </Marco>
  )
}

function Dato({ etiqueta, valor, grande }: { etiqueta: string; valor: string; grande?: boolean }) {
  const [hecho, setHecho] = useState(false)
  return (
    <div>
      <p className="mb-1.5 text-[11.5px] font-semibold uppercase tracking-[0.08em] text-[var(--ls-t3)]">{etiqueta}</p>
      <div className="flex items-center gap-2 rounded-[10px] border border-[var(--ls-linea)] bg-[var(--ls-sup2)] p-2 pl-3">
        <code className={`min-w-0 flex-1 truncate ${grande ? 'text-[17px] font-semibold tracking-[0.06em]' : 'text-[12.5px]'} text-[var(--ls-t1)]`}>{valor}</code>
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

function EditorDeAcceso({ abierto, acceso, cuentas, onCerrar, onGuardar }: { abierto: boolean; acceso: Acceso | null; cuentas: Cuenta[]; onCerrar: () => void; onGuardar: (d: { titulo: string; cuentas: string[]; puedeCostes: boolean }) => Promise<void> }) {
  const [titulo, setTitulo] = useState('')
  const [elegidas, setElegidas] = useState<string[]>([])
  const [costes, setCostes] = useState(true)
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [buscar, setBuscar] = useState('')
  useEffect(() => {
    if (!abierto) return
    setTitulo(acceso?.titulo ?? '')
    setElegidas(acceso?.cuentas ?? [])
    setCostes(acceso?.puedeCostes ?? true)
    setError(null)
    setBuscar('')
  }, [abierto, acceso])
  const q = buscar.trim().toLowerCase()
  const lista = cuentas.filter((c) => !q || c.nombre.toLowerCase().includes(q) || (c.cliente ?? '').toLowerCase().includes(q))
  const alternar = (id: string) => {
    setElegidas((e) => (e.includes(id) ? e.filter((x) => x !== id) : [...e, id]))
    // Con la primera cuenta, el nombre del cliente se rellena solo (se puede cambiar)
    if (!titulo.trim()) {
      const c = cuentas.find((x) => x.id === id)
      if (c) setTitulo(c.cliente || c.nombre)
    }
  }
  return (
    <PanelLateral
      abierto={abierto}
      onCambio={(a) => !a && onCerrar()}
      titulo={acceso ? `Editar · ${acceso.titulo}` : 'Nuevo acceso'}
      descripcion="El cliente verá el tablero de ventas de estas cuentas, al día."
      icono={KeyRound}
      acento="marca"
      ancho={480}
      pie={
        <div className="flex w-full justify-end gap-2">
          <Boton tamano="sm" variante="secundario" onClick={onCerrar}>
            Cancelar
          </Boton>
          <Boton
            tamano="sm"
            variante="primario"
            cargando={guardando}
            disabled={!titulo.trim() || elegidas.length === 0}
            onClick={async () => {
              setGuardando(true)
              setError(null)
              try {
                await onGuardar({ titulo: titulo.trim(), cuentas: elegidas, puedeCostes: costes })
              } catch (e) {
                setError(e instanceof Error ? e.message : 'No se ha podido guardar')
              } finally {
                setGuardando(false)
              }
            }}
          >
            {acceso ? 'Guardar' : 'Crear acceso'}
          </Boton>
        </div>
      }
    >
      <div className="space-y-4 px-5 py-4">
        {error && <p className="rounded-[10px] border border-[color-mix(in_srgb,#F87171_45%,transparent)] bg-[color-mix(in_srgb,#F87171_10%,transparent)] px-3 py-2 text-[12.5px] text-[#FCA5A5]">{error}</p>}
        <label className="block">
          <span className="mb-1.5 block text-[12px] font-semibold text-[var(--ls-t2)]">Nombre del cliente</span>
          <input value={titulo} onChange={(e) => setTitulo(e.target.value.slice(0, 80))} placeholder="Cobo Family" className="h-10 w-full rounded-[10px] border border-[var(--ls-linea)] bg-[var(--ls-sup2)] px-3 text-[14px] text-[var(--ls-t1)] outline-none focus:border-[var(--ls-linea2)]" />
          <span className="mt-1 block text-[11.5px] text-[var(--ls-t3)]">Es el título que verá arriba del todo.</span>
        </label>
        <div>
          <span className="mb-1.5 block text-[12px] font-semibold text-[var(--ls-t2)]">Sus cuentas ({elegidas.length})</span>
          <input value={buscar} onChange={(e) => setBuscar(e.target.value)} placeholder="Buscar cuenta…" className="mb-2 h-9 w-full rounded-[10px] border border-[var(--ls-linea)] bg-[var(--ls-sup2)] px-3 text-[13px] text-[var(--ls-t1)] outline-none focus:border-[var(--ls-linea2)]" />
          <div className="max-h-[320px] space-y-1 overflow-y-auto pr-1">
            {lista.map((c) => {
              const si = elegidas.includes(c.id)
              return (
                <button key={c.id} type="button" onClick={() => alternar(c.id)} className={`flex w-full items-center gap-2.5 rounded-[10px] border px-3 py-2 text-left transition-colors ${si ? 'border-[var(--ls-acc-graf)] bg-[var(--ls-acc-suave)]' : 'border-[var(--ls-linea)] hover:border-[var(--ls-linea2)]'}`}>
                  <span className={`grid h-4 w-4 flex-none place-items-center rounded-[4px] border ${si ? 'border-[var(--ls-acc-graf)] bg-[var(--ls-acc-relleno)] text-[var(--ls-acc-tinta)]' : 'border-[var(--ls-linea2)]'}`}>{si && <Check className="h-3 w-3" aria-hidden />}</span>
                  <span className="text-[15px]">{c.emoji ?? ''}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13px] font-medium text-[var(--ls-t1)]">{c.nombre}</span>
                    {c.cliente && c.cliente !== c.nombre && <span className="block truncate text-[11.5px] text-[var(--ls-t3)]">{c.cliente}</span>}
                  </span>
                </button>
              )
            })}
            {lista.length === 0 && <p className="py-4 text-center text-[12.5px] text-[var(--ls-t3)]">Ninguna cuenta del panel con ese nombre.</p>}
          </div>
        </div>
        <button type="button" onClick={() => setCostes((x) => !x)} className="flex w-full items-start gap-2.5 rounded-[10px] border border-[var(--ls-linea)] px-3 py-2.5 text-left">
          <span className={`mt-[1px] grid h-4 w-4 flex-none place-items-center rounded-[4px] border ${costes ? 'border-[var(--ls-acc-graf)] bg-[var(--ls-acc-relleno)] text-[var(--ls-acc-tinta)]' : 'border-[var(--ls-linea2)]'}`}>{costes && <Check className="h-3 w-3" aria-hidden />}</span>
          <span>
            <span className="block text-[13px] font-medium text-[var(--ls-t1)]">Puede poner el coste de sus productos</span>
            <span className="block text-[11.5px] text-[var(--ls-t3)]">Lo cambia en su tablero y se guarda en el ERP (lo verás tú también). Lo demás, solo mirar.</span>
          </span>
        </button>
      </div>
    </PanelLateral>
  )
}
