'use client'

import { useCallback, useEffect, useState } from 'react'
import { Camera, Laptop, Save, SlidersHorizontal, Trash2, UserCog } from 'lucide-react'
import { Avatar, Boton } from '@/components/ui-ls'
import { haceCuanto } from '@/components/ui-ls/utilidades'
import type { FilaAjustes } from '@/lib/tracker/escritorio'
import type { RespuestaAjustes } from '@/lib/tracker/lectura'
import { BotonCerrarSesion, CAJA, FONDO_CAJA, Titulo } from './piezas'

/**
 * TRACKER · AJUSTES. Los generales y, si alguien necesita otra cosa, los suyos (lo que deja «como el general» lo hereda).
 * La app de cada persona recibe el cambio en su siguiente minuto. Y los ordenadores con la sesión abierta, para cerrar
 * la de uno. Cambiar: solo un administrador (la ruta lo comprueba).
 */

const CAPTURAS = [
  { v: 0, t: 'Ninguna' },
  { v: 5, t: 'Cada 5 min' },
  { v: 10, t: 'Cada 10 min' },
  { v: 15, t: 'Cada 15 min' },
  { v: 20, t: 'Cada 20 min' },
  { v: 30, t: 'Cada 30 min' },
  { v: 60, t: 'Cada hora' },
]
const INACTIVO = [1, 2, 3, 5, 10, 15, 20, 30].map((v) => ({ v, t: `${v} min sin tocar nada` }))
const DIAS = [30, 60, 90, 180, 365].map((v) => ({ v, t: v === 365 ? 'Un año' : `${v} días` }))

type Campos = Pick<FilaAjustes, 'capturas_cada_min' | 'desenfocar' | 'inactivo_tras_min' | 'guardar_capturas_dias'>

const soloCampos = (x: Campos): Campos => ({ capturas_cada_min: x.capturas_cada_min, desenfocar: x.desenfocar, inactivo_tras_min: x.inactivo_tras_min, guardar_capturas_dias: x.guardar_capturas_dias })

const SELECT = 'h-10 w-full rounded-[10px] border border-[var(--ls-linea)] bg-[var(--ls-sup)] px-3 text-[13px] text-[var(--ls-t1)] disabled:opacity-60'

export function AjustesTracker({ esAdmin }: { esAdmin: boolean }) {
  const [datos, setDatos] = useState<RespuestaAjustes | null>(null)
  const [faltaMigracion, setFaltaMigracion] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const cargar = useCallback(async () => {
    try {
      const r = await fetch('/api/tracker/panel/ajustes', { cache: 'no-store' })
      const j = await r.json()
      if (j.faltaMigracion) return setFaltaMigracion(true)
      if (!r.ok) throw new Error(j.error ?? 'Error')
      setDatos(j)
      setError(null)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se han podido leer los ajustes')
    }
  }, [])
  useEffect(() => {
    void cargar()
  }, [cargar])

  const guardar = async (clave: string, campos: Partial<Record<'capturasCadaMin' | 'desenfocar' | 'inactivoTrasMin' | 'guardarCapturasDias', number | boolean | null>>) => {
    const r = await fetch('/api/tracker/panel/ajustes', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ clave, ...campos }) })
    if (!r.ok) {
      const j = await r.json().catch(() => ({}))
      setError(j.error ?? 'No se han podido guardar')
      return false
    }
    await cargar()
    return true
  }

  if (faltaMigracion) return <p className="text-[13px] text-[var(--ls-t3)]">Falta lanzar la migración 402 en la base de datos.</p>
  if (!datos) return <p className="text-[13px] text-[var(--ls-t3)]">{error ?? 'Cargando…'}</p>

  const sinAjustePropio = datos.equipo.filter((p) => !datos.personas.some((x) => x.clave === p.id))

  return (
    <div className="space-y-4">
      {error && <p className="rounded-[12px] border border-[var(--ls-e-rojo)] px-3 py-2 text-[13px] text-[var(--ls-e-rojo)]">{error}</p>}
      {!esAdmin && <p className="text-[12.5px] text-[var(--ls-t3)]">Solo un administrador puede cambiar los ajustes.</p>}

      <section className={`${CAJA} p-5`} style={FONDO_CAJA}>
        <Titulo icono={SlidersHorizontal} sub="Valen para todo el equipo salvo para quien tenga los suyos. La app los recibe en un minuto.">
          Ajustes generales
        </Titulo>
        <FormularioDeAjustes inicial={datos.general} general esAdmin={esAdmin} onGuardar={(c) => guardar('general', c)} />
      </section>

      <section className={`${CAJA} p-5`} style={FONDO_CAJA}>
        <Titulo icono={UserCog} sub="Para alguien que necesite otra frecuencia de capturas u otro aviso de inactividad">
          Por persona
        </Titulo>
        <div className="mt-4 space-y-3">
          {datos.personas.length === 0 && <p className="text-[13px] text-[var(--ls-t3)]">Todos usan los ajustes generales.</p>}
          {datos.personas.map((p) => (
            <div key={p.clave} className="rounded-[14px] border border-[var(--ls-linea)] bg-[var(--ls-sup2)] p-3">
              <div className="flex items-center justify-between gap-3">
                <span className="inline-flex items-center gap-2 text-[13.5px] font-semibold text-[var(--ls-t1)]">
                  <Avatar nombre={p.nombre} tamano={26} />
                  {p.nombre}
                </span>
                {esAdmin && (
                  <Boton
                    tamano="sm"
                    variante="fantasma"
                    icono={Trash2}
                    onClick={async () => {
                      await fetch(`/api/tracker/panel/ajustes?clave=${p.clave}`, { method: 'DELETE' })
                      await cargar()
                    }}
                  >
                    Volver a los generales
                  </Boton>
                )}
              </div>
              <FormularioDeAjustes inicial={p} esAdmin={esAdmin} onGuardar={(c) => guardar(p.clave, c)} />
            </div>
          ))}
          {esAdmin && sinAjustePropio.length > 0 && <NuevoAjustePersonal personas={sinAjustePropio} onCrear={(id) => guardar(id, { capturasCadaMin: datos.general.capturas_cada_min ?? 10 })} />}
        </div>
      </section>

      <section className={`${CAJA} p-5`} style={FONDO_CAJA}>
        <Titulo icono={Laptop} sub="Cerrar la sesión de uno: en su siguiente minuto la app para el contador y vuelve a pedir el correo y la contraseña">
          Ordenadores con la sesión abierta
        </Titulo>
        <ul className="mt-4 space-y-1.5">
          {datos.equipos.length === 0 && <li className="text-[13px] text-[var(--ls-t3)]">Ninguno todavía.</li>}
          {datos.equipos.map((e) => (
            <li key={e.id} className="flex min-w-0 flex-wrap items-center gap-3 rounded-[12px] bg-[var(--ls-sup2)] px-3 py-2">
              <Avatar nombre={e.nombre} tamano={26} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-[13px] font-semibold text-[var(--ls-t1)]">
                  {e.nombre}
                  <span className="font-normal text-[var(--ls-t3)]"> · {e.nombre_equipo ?? 'Ordenador'}</span>
                  {e.version_app && <span className="font-normal text-[var(--ls-t4)]"> · v{e.version_app}</span>}
                </p>
                <p className="truncate text-[11.5px] text-[var(--ls-t3)]">
                  Entró {haceCuanto(e.creado_at)} · {e.ultimo_contacto_at ? `última señal ${haceCuanto(e.ultimo_contacto_at)}` : 'sin señal'}
                </p>
              </div>
              {esAdmin && (
                <BotonCerrarSesion
                  onCerrar={async () => {
                    await fetch('/api/tracker/panel/equipos', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: e.id }) })
                    await cargar()
                  }}
                />
              )}
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}

function FormularioDeAjustes({ inicial, general = false, esAdmin, onGuardar }: { inicial: Campos; general?: boolean; esAdmin: boolean; onGuardar: (c: Record<string, number | boolean | null>) => Promise<boolean> }) {
  const [c, setC] = useState<Campos>(() => soloCampos(inicial))
  const [guardando, setGuardando] = useState(false)
  const [hecho, setHecho] = useState(false)
  useEffect(() => setC(soloCampos(inicial)), [inicial])
  const cambiado = JSON.stringify(c) !== JSON.stringify(soloCampos(inicial))
  const opcion = (v: number | null) => (v === null ? '' : String(v))
  const leer = (s: string) => (s === '' ? null : Number(s))

  return (
    <div className="mt-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <label className="space-y-1">
          <span className="flex h-4 items-center gap-1.5 text-[12px] text-[var(--ls-t3)]">
            <Camera className="h-3.5 w-3.5" /> Capturas de pantalla
          </span>
          <select disabled={!esAdmin} className={SELECT} value={opcion(c.capturas_cada_min)} onChange={(e) => setC({ ...c, capturas_cada_min: leer(e.target.value) })}>
            {!general && <option value="">Como el general</option>}
            {CAPTURAS.map((o) => (
              <option key={o.v} value={o.v}>
                {o.t}
              </option>
            ))}
          </select>
        </label>
        <label className="space-y-1">
          <span className="flex h-4 items-center text-[12px] text-[var(--ls-t3)]">Desenfocar las capturas</span>
          <select disabled={!esAdmin} className={SELECT} value={c.desenfocar === null ? '' : c.desenfocar ? 'si' : 'no'} onChange={(e) => setC({ ...c, desenfocar: e.target.value === '' ? null : e.target.value === 'si' })}>
            {!general && <option value="">Como el general</option>}
            <option value="no">No, nítidas</option>
            <option value="si">Sí, desenfocadas</option>
          </select>
        </label>
        <label className="space-y-1">
          <span className="flex h-4 items-center text-[12px] text-[var(--ls-t3)]">Cuenta como inactivo tras</span>
          <select disabled={!esAdmin} className={SELECT} value={opcion(c.inactivo_tras_min)} onChange={(e) => setC({ ...c, inactivo_tras_min: leer(e.target.value) })}>
            {!general && <option value="">Como el general</option>}
            {INACTIVO.map((o) => (
              <option key={o.v} value={o.v}>
                {o.t}
              </option>
            ))}
          </select>
        </label>
        {general && (
          <label className="space-y-1">
            <span className="flex h-4 items-center text-[12px] text-[var(--ls-t3)]">Guardar las capturas</span>
            <select disabled={!esAdmin} className={SELECT} value={opcion(c.guardar_capturas_dias)} onChange={(e) => setC({ ...c, guardar_capturas_dias: leer(e.target.value) })}>
              {DIAS.map((o) => (
                <option key={o.v} value={o.v}>
                  {o.t}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
      {esAdmin && (
        <div className="mt-3 flex items-center gap-3">
          <Boton
            tamano="sm"
            variante="primario"
            icono={Save}
            disabled={!cambiado}
            cargando={guardando}
            onClick={async () => {
              setGuardando(true)
              const bien = await onGuardar({ capturasCadaMin: c.capturas_cada_min, desenfocar: c.desenfocar, inactivoTrasMin: c.inactivo_tras_min, ...(general ? { guardarCapturasDias: c.guardar_capturas_dias } : {}) })
              setGuardando(false)
              if (bien) {
                setHecho(true)
                setTimeout(() => setHecho(false), 2500)
              }
            }}
          >
            Guardar
          </Boton>
          {hecho && <span className="text-[12.5px] text-[var(--ls-e-verde)]">Guardado. Las apps lo reciben en su siguiente minuto.</span>}
        </div>
      )}
    </div>
  )
}

function NuevoAjustePersonal({ personas, onCrear }: { personas: Array<{ id: string; nombre: string }>; onCrear: (id: string) => Promise<boolean> }) {
  const [id, setId] = useState('')
  return (
    <div className="flex flex-wrap items-center gap-2 pt-1">
      <select className={`${SELECT} max-w-[260px]`} value={id} onChange={(e) => setId(e.target.value)}>
        <option value="">Elegir una persona…</option>
        {personas.map((p) => (
          <option key={p.id} value={p.id}>
            {p.nombre}
          </option>
        ))}
      </select>
      <Boton
        tamano="sm"
        disabled={!id}
        onClick={async () => {
          if (await onCrear(id)) setId('')
        }}
      >
        Darle sus propios ajustes
      </Boton>
    </div>
  )
}
