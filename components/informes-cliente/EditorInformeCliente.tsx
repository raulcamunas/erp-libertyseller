'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { ArrowDown, ArrowLeft, ArrowUp, Check, Download, Eye, EyeOff, Link2, Loader2, Mail, Plus, RefreshCw, RotateCcw, Send, Trash2, Undo2, Upload, X } from 'lucide-react'
import { Boton, Insignia, Pestanas, Segmentado } from '@/components/ui-ls'
import { COLOR_ESTADO } from '@/lib/estilo/denso'
import { correoDelInforme } from '@/lib/informes-cliente/correo'
import { aplicarEdiciones, periodoEnTexto, SECCIONES, seccionAplica, TITULO, type Ediciones, type InformeCliente, type Seccion, type TextosDelCorreo, type TrabajoExtra } from '@/lib/informes-cliente/tipos'
import type { InformeCompleto } from '@/lib/informes-cliente/servidor'
import { InformeClienteDoc } from './InformeClienteDoc'
import { TareasDelInforme } from './TareasDelInforme'
import { ESTADO_CITA, haceRato, imprimirInforme, pedir, TONO_TIPO } from './comun'

/**
 * EL EDITOR DE UN INFORME AL CLIENTE (/dashboard/informes-clientes/<id>).
 *
 * A la izquierda lo que el gestor cambia: el informe (titular, «Cómo ha ido», qué secciones salen, los textos del trabajo, lo hecho fuera del ERP y su
 * nota) y el correo (para, asunto, saludo, texto y firma). A la derecha, en vivo, el informe o el correo tal como los recibirá el cliente. Las cifras no se
 * editan: salen de Amazon y del registro de trabajo («Recalcular» las vuelve a sacar sin perder lo editado). Todo se guarda solo, al dejar de escribir.
 */

type Respuesta = { informe: InformeCompleto; correo: TextosDelCorreo; url: string; esAdmin: boolean }
const AREA = 'w-full resize-y rounded-[11px] border border-[var(--ls-linea)] bg-[var(--ls-sup)] px-3 py-2 text-[13.5px] leading-[1.5] text-[var(--ls-t1)] outline-none focus:border-[color-mix(in_srgb,#F26212_55%,var(--ls-linea))]'
const LINEA = 'h-10 w-full rounded-[11px] border border-[var(--ls-linea)] bg-[var(--ls-sup)] px-3 text-[13.5px] text-[var(--ls-t1)] outline-none focus:border-[color-mix(in_srgb,#F26212_55%,var(--ls-linea))]'

export function EditorInformeCliente({ id }: { id: string }) {
  const router = useRouter()
  const [r, setR] = useState<Respuesta | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [ediciones, setEdiciones] = useState<Ediciones>({})
  const [correo, setCorreo] = useState<TextosDelCorreo>({ para: '', asunto: '', saludo: '', intro: '', firma: '' })
  const [panel, setPanel] = useState<'informe' | 'correo'>('informe')
  const [vista, setVista] = useState<'informe' | 'correo'>('informe')
  const [ocupado, setOcupado] = useState<string | null>(null)
  const [borrar, setBorrar] = useState(false)
  // Guardado solo: cada cambio sube `editado`; al guardar, `guardado` lo alcanza. Distintos = hay algo sin guardar
  const [editado, setEditado] = useState(0)
  const [guardado, setGuardado] = useState(0)
  const [guardadoAt, setGuardadoAt] = useState<string | null>(null)
  const ultimo = useRef({ ediciones, correo })
  ultimo.current = { ediciones, correo }

  // El router en una referencia: si `cargar` dependiera de él, cualquier cambio suyo volvería a leer el informe y pisaría lo que se está editando
  const routerRef = useRef(router)
  routerRef.current = router
  const cargar = useCallback(async () => {
    try {
      const x = await pedir<Respuesta>(`/api/informes-clientes?id=${id}`)
      if (x.informe.version !== 2) {
        routerRef.current.replace(`/dashboard/cuentas/informe/${id}`)
        return
      }
      setR(x)
      setEdiciones(x.informe.ediciones ?? {})
      setCorreo(x.correo)
      setGuardadoAt(x.informe.actualizadoAt)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    }
  }, [id])
  useEffect(() => {
    void cargar()
  }, [cargar])

  const guardarYa = useCallback(async () => {
    const v = editado
    await pedir('/api/informes-clientes', { method: 'POST', body: JSON.stringify({ accion: 'guardar', id, ...ultimo.current }) })
    setGuardado((g) => Math.max(g, v))
    setGuardadoAt(new Date().toISOString())
  }, [editado, id])

  useEffect(() => {
    if (editado === 0 || editado === guardado) return
    const t = setTimeout(() => {
      guardarYa().catch((e) => toast.error(e instanceof Error ? e.message : 'No se ha podido guardar'))
    }, 900)
    return () => clearTimeout(t)
  }, [editado, guardado, guardarYa])

  useEffect(() => {
    const aviso = (e: BeforeUnloadEvent) => {
      if (editado !== guardado) e.preventDefault()
    }
    window.addEventListener('beforeunload', aviso)
    return () => window.removeEventListener('beforeunload', aviso)
  }, [editado, guardado])

  // OJO: `f` se ejecuta más tarde (al pintar). El texto de un campo se lee ANTES (const v = e.target.value): dentro de `f` el campo ya ha vuelto a su valor
  const editar = (f: (e: Ediciones) => Ediciones) => {
    setEdiciones((e) => f(e))
    setEditado((n) => n + 1)
  }
  const editarCorreo = (c: Partial<TextosDelCorreo>) => {
    setCorreo((x) => ({ ...x, ...c }))
    setEditado((n) => n + 1)
  }

  const original = r?.informe.datos as InformeCliente | undefined
  const d = useMemo(() => (original ? aplicarEdiciones(original, ediciones) : null), [original, ediciones])
  const htmlCorreo = useMemo(() => (d && r ? correoDelInforme(d, r.url, correo).html : ''), [d, r, correo])

  const accion = async (nombre: string, cuerpo: Record<string, unknown>, ok: string) => {
    setOcupado(nombre)
    try {
      if (editado !== guardado) await guardarYa()
      await pedir('/api/informes-clientes', { method: 'POST', body: JSON.stringify({ id, ...cuerpo }) })
      toast.success(ok)
      await cargar()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'No se ha podido completar')
    } finally {
      setOcupado(null)
    }
  }

  if (error)
    return (
      <div className="mx-auto max-w-[700px] py-16 text-center">
        <p className="text-[14px]" style={{ color: COLOR_ESTADO.rojo }}>{error}</p>
        <Link href="/dashboard/informes-clientes" className="mt-3 inline-block text-[13px] text-[#FF8A3D] hover:underline">
          Volver a Informes Clientes
        </Link>
      </div>
    )
  if (!r || !d || !original)
    return (
      <div className="flex items-center gap-2 py-20 text-[13px] text-[var(--ls-t3)]">
        <Loader2 className="h-4 w-4 animate-spin" /> Abriendo el informe…
      </div>
    )

  const inf = r.informe
  const publicado = inf.estado === 'publicado'
  // Solo los módulos que lleva (los del cliente en Configuración, ya filtrados por tipo al generarlo); en los informes de antes, los de su enfoque
  const enfoque = original.enfoque ?? 'marca_propia'
  const secciones = SECCIONES.filter((s) => (original.modulos ? original.modulos.includes(s.id) : seccionAplica(s.id, inf.tipo, enfoque) && s.porDefecto.includes(enfoque)))
  const ocultas = new Set(ediciones.ocultas ?? [])
  const puntos = ediciones.puntos ?? original.lectura.puntos
  const ponerPuntos = (p: string[]) => editar((e) => ({ ...e, puntos: p }))
  const extra = ediciones.extra ?? []
  const ponerExtra = (x: TrabajoExtra[]) => editar((e) => ({ ...e, extra: x }))
  const sinGuardar = editado !== guardado

  return (
    <div className="mx-auto w-full max-w-[1600px]">
      {/* La barra de arriba: de quién es, en qué estado está y lo que se puede hacer */}
      <div className="sticky top-0 z-20 -mx-4 mb-4 border-b border-[var(--ls-linea)] bg-[color-mix(in_srgb,var(--ls-fondo)_88%,transparent)] px-4 py-3 backdrop-blur-md sm:-mx-6 sm:px-6">
        <div className="flex flex-wrap items-center gap-3">
          <Link href="/dashboard/informes-clientes" aria-label="Volver a Informes Clientes" className="flex h-9 w-9 items-center justify-center rounded-[11px] border border-[var(--ls-linea)] bg-[var(--ls-sup)] text-[var(--ls-t2)] hover:text-[var(--ls-t1)]">
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="truncate text-[17px] font-semibold text-[var(--ls-t1)]">{inf.cliente}</h1>
              <Insignia tono={TONO_TIPO[inf.tipo]}>{TITULO[inf.tipo]}</Insignia>
              <Insignia tono={ESTADO_CITA[inf.estado].tono}>{ESTADO_CITA[inf.estado].texto}</Insignia>
            </div>
            <div className="text-[12px] text-[var(--ls-t3)]">
              {periodoEnTexto(inf.desde, inf.hasta)} · {sinGuardar ? 'guardando…' : guardadoAt ? `guardado ${haceRato(guardadoAt)}` : 'sin cambios'}
              {inf.enviadoA ? ` · correo enviado a ${inf.enviadoA}` : ''}
            </div>
          </div>
          <div className="ml-auto flex flex-wrap items-center gap-2">
            {!publicado && (
              <Boton tamano="sm" variante="fantasma" icono={RefreshCw} cargando={ocupado === 'recalcular'} onClick={() => void accion('recalcular', { accion: 'recalcular' }, 'Cifras al día')} title="Vuelve a sacar las cifras de Amazon y del registro de trabajo; lo editado se conserva">
                Recalcular
              </Boton>
            )}
            <Boton
              tamano="sm"
              icono={Download}
              onClick={() => {
                setVista('informe')
                setTimeout(() => !imprimirInforme('informe-vista', `${inf.cliente} · ${TITULO[inf.tipo]} ${periodoEnTexto(inf.desde, inf.hasta)}`) && toast.error('El navegador ha bloqueado la ventana del PDF: permite las ventanas emergentes de esta página.'), 60)
              }}
            >
              PDF
            </Boton>
            {publicado && (
              <Boton tamano="sm" icono={Link2} onClick={() => navigator.clipboard?.writeText(r.url).then(() => toast.success('Enlace copiado: es el que abre el cliente sin entrar al ERP'), () => toast.error('No se ha podido copiar'))}>
                Enlace
              </Boton>
            )}
            <Boton tamano="sm" icono={Mail} onClick={() => (setPanel('correo'), setVista('correo'))}>
              Correo
            </Boton>
            {publicado ? (
              <Boton tamano="sm" variante="secundario" icono={Undo2} cargando={ocupado === 'despublicar'} onClick={() => void accion('despublicar', { accion: 'despublicar' }, 'El cliente ya no lo ve')}>
                Despublicar
              </Boton>
            ) : (
              <Boton tamano="sm" variante="primario" icono={Upload} cargando={ocupado === 'publicar'} onClick={() => void accion('publicar', { accion: 'publicar' }, 'Publicado: el cliente ya lo ve en «Mis informes» y en su enlace')}>
                Publicar
              </Boton>
            )}
          </div>
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-[minmax(360px,440px)_1fr]">
        {/* ---------------- Lo que se edita ---------------- */}
        <aside className="flex flex-col gap-4 lg:sticky lg:top-[86px] lg:max-h-[calc(100vh-110px)] lg:overflow-y-auto lg:pr-1">
          <Pestanas
            etiqueta="Qué se edita"
            valor={panel}
            onCambio={(p) => (setPanel(p), setVista(p))}
            opciones={[
              { id: 'informe', texto: 'Informe' },
              { id: 'correo', texto: 'Correo' },
            ]}
          />

          {panel === 'informe' ? (
            <>
              <Bloque titulo="Titular" deshacer={ediciones.titular ? () => editar((e) => ({ ...e, titular: null })) : undefined}>
                <textarea rows={3} value={ediciones.titular ?? original.lectura.titular} onChange={(e) => {
                    const v = e.target.value
                    editar((x) => ({ ...x, titular: v }))
                  }} className={AREA} />
              </Bloque>

              <Bloque titulo="Cómo ha ido" ayuda="Cada punto es una línea de la primera página. Cambia el orden, el texto o quita los que no quieras." deshacer={ediciones.puntos ? () => editar((e) => ({ ...e, puntos: null })) : undefined}>
                <div className="flex flex-col gap-2">
                  {puntos.map((p, i) => (
                    <div key={i} className="flex items-start gap-1">
                      <textarea rows={filas(p)} value={p} onChange={(e) => ponerPuntos(puntos.map((x, k) => (k === i ? e.target.value : x)))} className={AREA} />
                      <div className="flex flex-col">
                        <IconoBoton etiqueta="Subir" icono={ArrowUp} desactivado={i === 0} onClick={() => ponerPuntos(mover(puntos, i, -1))} />
                        <IconoBoton etiqueta="Bajar" icono={ArrowDown} desactivado={i === puntos.length - 1} onClick={() => ponerPuntos(mover(puntos, i, 1))} />
                        <IconoBoton etiqueta="Quitar" icono={X} onClick={() => ponerPuntos(puntos.filter((_, k) => k !== i))} />
                      </div>
                    </div>
                  ))}
                  <Boton tamano="sm" variante="fantasma" icono={Plus} onClick={() => ponerPuntos([...puntos, ''])}>
                    Añadir un punto
                  </Boton>
                </div>
              </Bloque>

              <Bloque titulo="Secciones" ayuda="Lo que no quieras enseñar este periodo. El resumen de la primera página y el cierre van siempre.">
                <div className="flex flex-col">
                  {secciones.map((s) => {
                    const ve = !ocultas.has(s.id)
                    return (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => editar((e) => ({ ...e, ocultas: ve ? [...(e.ocultas ?? []), s.id] : (e.ocultas ?? []).filter((x): x is Seccion => x !== s.id) }))}
                        className="flex items-center gap-3 border-b border-[var(--ls-linea)] py-[9px] text-left text-[13.5px] last:border-b-0"
                      >
                        <Interruptor on={ve} />
                        <span className={ve ? 'text-[var(--ls-t1)]' : 'text-[var(--ls-t4)] line-through'}>{s.nombre}</span>
                      </button>
                    )
                  })}
                </div>
              </Bloque>

              {!ocultas.has('trabajo') && (
                <Bloque titulo="El trabajo del periodo" ayuda="Los textos de cada tarjeta. Las cantidades salen del registro de cambios y no se tocan.">
                  <div className="flex flex-col gap-3">
                    {original.trabajo.hecho.map((h) => {
                      const c = ediciones.trabajo?.[h.clave] ?? {}
                      const poner = (cambio: Record<string, unknown>) => editar((e) => ({ ...e, trabajo: { ...(e.trabajo ?? {}), [h.clave]: { ...(e.trabajo?.[h.clave] ?? {}), ...cambio } } }))
                      return (
                        <div key={h.clave} className={`rounded-[12px] border border-[var(--ls-linea)] p-3 ${c.oculto ? 'opacity-55' : ''}`}>
                          <div className="mb-2 flex items-center gap-2">
                            <span className="text-[18px] font-bold tabular-nums text-[#F26212]">{h.cantidad}</span>
                            <input value={c.titulo ?? h.titulo} onChange={(e) => poner({ titulo: e.target.value })} className={`${LINEA} h-9 font-semibold`} disabled={c.oculto} />
                            <IconoBoton etiqueta={c.oculto ? 'Enseñar' : 'Quitar del informe'} icono={c.oculto ? EyeOff : Eye} onClick={() => poner({ oculto: !c.oculto })} />
                          </div>
                          {!c.oculto && (
                            <>
                              <textarea rows={filas(c.porque ?? h.porque)} value={c.porque ?? h.porque} onChange={(e) => poner({ porque: e.target.value })} className={AREA} placeholder="Por qué" />
                              <textarea rows={2} value={c.resultado === undefined ? (h.resultado ?? '') : (c.resultado ?? '')} onChange={(e) => poner({ resultado: e.target.value })} className={`${AREA} mt-2`} placeholder="Resultado (opcional): sale en naranja debajo" />
                            </>
                          )}
                        </div>
                      )
                    })}
                    {original.trabajo.hecho.length === 0 && <p className="text-[12.5px] text-[var(--ls-t3)]">El registro no tiene cambios en este periodo.</p>}

                    <div className="mt-1 text-[11px] font-semibold uppercase tracking-[0.1em] text-[var(--ls-t4)]">Lo hecho fuera del ERP</div>
                    {extra.map((l, i) => (
                      <div key={i} className="rounded-[12px] border border-dashed border-[var(--ls-linea)] p-3">
                        <div className="mb-2 flex items-center gap-2">
                          <input type="number" min={0} value={l.cantidad} onChange={(e) => ponerExtra(extra.map((x, k) => (k === i ? { ...x, cantidad: Number(e.target.value) || 0 } : x)))} className={`${LINEA} h-9 w-[76px] tabular-nums`} aria-label="Cantidad" />
                          <input value={l.titulo} onChange={(e) => ponerExtra(extra.map((x, k) => (k === i ? { ...x, titulo: e.target.value } : x)))} className={`${LINEA} h-9`} placeholder="Qué (p. ej. «Imágenes de la ficha renovadas»)" />
                          <IconoBoton etiqueta="Quitar" icono={Trash2} onClick={() => ponerExtra(extra.filter((_, k) => k !== i))} />
                        </div>
                        <textarea rows={2} value={l.porque} onChange={(e) => ponerExtra(extra.map((x, k) => (k === i ? { ...x, porque: e.target.value } : x)))} className={AREA} placeholder="Por qué" />
                      </div>
                    ))}
                    <Boton tamano="sm" variante="fantasma" icono={Plus} onClick={() => ponerExtra([...extra, { titulo: '', cantidad: 1, porque: '' }])}>
                      Añadir trabajo hecho fuera del ERP
                    </Boton>

                    <TareasDelInforme informeId={inf.id} tareas={ediciones.tareas ?? []} cambiar={(t) => editar((e) => ({ ...e, tareas: t }))} />
                  </div>
                </Bloque>
              )}

              <Bloque titulo="Nota para el cliente" ayuda="Opcional. Sale antes del cierre del informe y en el correo.">
                <input value={ediciones.nota?.titulo ?? 'Nota de tu gestor'} onChange={(e) => {
                  const v = e.target.value
                  editar((x) => ({ ...x, nota: { titulo: v, texto: x.nota?.texto ?? '' } }))
                }} className={`${LINEA} mb-2`} />
                <textarea rows={4} value={ediciones.nota?.texto ?? ''} onChange={(e) => {
                  const v = e.target.value
                  editar((x) => ({ ...x, nota: { titulo: x.nota?.titulo ?? 'Nota de tu gestor', texto: v } }))
                }} className={AREA} placeholder="Un comentario tuyo sobre el periodo" />
              </Bloque>

              {!publicado && (
                <div className="flex items-center gap-2 pb-2">
                  {borrar ? (
                    <>
                      <span className="text-[12.5px] text-[var(--ls-t2)]">¿Borrar este borrador?</span>
                      <Boton
                        tamano="sm"
                        variante="peligro"
                        icono={Trash2}
                        onClick={async () => {
                          try {
                            await pedir(`/api/informes-clientes?id=${id}`, { method: 'DELETE' })
                            toast.success('Borrador borrado')
                            router.push('/dashboard/informes-clientes')
                          } catch (e) {
                            toast.error(e instanceof Error ? e.message : 'No se ha podido borrar')
                          }
                        }}
                      >
                        Sí, borrar
                      </Boton>
                      <Boton tamano="sm" variante="fantasma" onClick={() => setBorrar(false)}>
                        No
                      </Boton>
                    </>
                  ) : (
                    <Boton tamano="sm" variante="fantasma" icono={Trash2} onClick={() => setBorrar(true)}>
                      Borrar borrador
                    </Boton>
                  )}
                </div>
              )}
            </>
          ) : (
            <>
              <Bloque titulo="Para" ayuda="Una o varias direcciones, separadas por comas (máximo cinco). Se recuerda para la próxima vez.">
                <input value={correo.para} onChange={(e) => editarCorreo({ para: e.target.value })} className={LINEA} placeholder="cliente@empresa.com" inputMode="email" />
              </Bloque>
              <Bloque titulo="Asunto">
                <input value={correo.asunto} onChange={(e) => editarCorreo({ asunto: e.target.value })} className={LINEA} />
              </Bloque>
              <Bloque titulo="Saludo y texto">
                <input value={correo.saludo} onChange={(e) => editarCorreo({ saludo: e.target.value })} className={`${LINEA} mb-2`} />
                <textarea rows={5} value={correo.intro} onChange={(e) => editarCorreo({ intro: e.target.value })} className={AREA} />
              </Bloque>
              <Bloque titulo="Firma">
                <textarea rows={3} value={correo.firma} onChange={(e) => editarCorreo({ firma: e.target.value })} className={AREA} />
              </Bloque>
              <div className="rounded-[14px] border border-[var(--ls-linea)] bg-[var(--ls-sup)] p-4">
                <p className="mb-3 text-[12.5px] leading-[1.5] text-[var(--ls-t3)]">
                  Sale desde tu buzón (el que tienes conectado en Correo) con el {inf.tipo === 'semanal' ? 'resumen de la semana y el enlace al detalle' : 'resumen y el botón al informe completo'}. Al enviarlo, el informe queda publicado.
                </p>
                <Boton variante="primario" icono={Send} className="w-full" cargando={ocupado === 'enviar'} disabled={!correo.para.trim() || !correo.asunto.trim()} onClick={() => void accion('enviar', { accion: 'enviar', correo }, 'Correo enviado y publicado')}>
                  {inf.enviadoAt ? 'Enviar otra vez' : 'Enviar el correo'}
                </Boton>
                {inf.enviadoAt && (
                  <p className="mt-2 flex items-center gap-1 text-[12px] text-[var(--ls-t3)]">
                    <Check className="h-[13px] w-[13px]" style={{ color: COLOR_ESTADO.verde }} /> Enviado {haceRato(inf.enviadoAt)} a {inf.enviadoA}
                  </p>
                )}
              </div>
            </>
          )}
        </aside>

        {/* ---------------- Cómo lo verá el cliente ---------------- */}
        <section className="min-w-0">
          <div className="mb-3 flex items-center gap-2">
            <Segmentado
              etiqueta="Vista previa"
              tamano="sm"
              valor={vista}
              onCambio={setVista}
              opciones={[
                { id: 'informe', texto: 'Informe', icono: Eye },
                { id: 'correo', texto: 'Correo', icono: Mail },
              ]}
            />
            <span className="text-[12px] text-[var(--ls-t4)]">Así lo verá el cliente</span>
          </div>
          {!(d.negocio.actual.ventas > 0) && (
            <p className="mb-3 rounded-[12px] border border-[#F26212]/30 bg-[#FEF3EC] px-3 py-2 text-[12.5px] text-[#8A3A0B]">
              Este informe no tiene ventas del periodo. Revisa que la cuenta de Amazon del cliente esté conectada y con datos antes de publicarlo.
            </p>
          )}
          <div className="rounded-[18px] p-3 sm:p-5" style={{ background: '#E7E2DA' }}>
            <div id="informe-vista-caja" hidden={vista !== 'informe'}>
              <div id="informe-vista">
                <InformeClienteDoc d={d} excelHref={`/api/informes-clientes/acciones?id=${inf.id}`} />
              </div>
            </div>
            {vista === 'correo' && <iframe title="Vista previa del correo" srcDoc={htmlCorreo} className="mx-auto block h-[1100px] w-full max-w-[680px] rounded-[14px] border-0 bg-[#F3F1EE]" />}
          </div>
        </section>
      </div>
    </div>
  )
}

/** Las filas de una caja de texto para que se lea entero sin desplazarse (unos 46 caracteres por línea en el panel) */
const filas = (t: string) => Math.min(8, Math.max(2, Math.ceil(t.length / 46) + (t.match(/\n/g)?.length ?? 0)))

function mover<T>(xs: T[], i: number, d: -1 | 1): T[] {
  const j = i + d
  if (j < 0 || j >= xs.length) return xs
  const c = [...xs]
  ;[c[i], c[j]] = [c[j], c[i]]
  return c
}

function Bloque({ titulo, ayuda, deshacer, children }: { titulo: string; ayuda?: string; deshacer?: () => void; children: React.ReactNode }) {
  return (
    <div className="rounded-[16px] border border-[var(--ls-linea)] bg-[var(--ls-sup)] p-4">
      <div className="mb-2 flex items-center gap-2">
        <h2 className="text-[13px] font-semibold text-[var(--ls-t1)]">{titulo}</h2>
        {deshacer && (
          <button type="button" onClick={deshacer} className="ml-auto inline-flex items-center gap-1 text-[11.5px] text-[var(--ls-t3)] hover:text-[var(--ls-t1)]" title="Vuelve al texto que propone el sistema">
            <RotateCcw className="h-[12px] w-[12px]" /> El del sistema
          </button>
        )}
      </div>
      {ayuda && <p className="mb-3 text-[12px] leading-[1.45] text-[var(--ls-t3)]">{ayuda}</p>}
      {children}
    </div>
  )
}

function IconoBoton({ etiqueta, icono: Icono, onClick, desactivado }: { etiqueta: string; icono: typeof X; onClick: () => void; desactivado?: boolean }) {
  return (
    <button type="button" aria-label={etiqueta} title={etiqueta} disabled={desactivado} onClick={onClick} className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[8px] text-[var(--ls-t3)] transition-colors hover:bg-[var(--ls-sup2)] hover:text-[var(--ls-t1)] disabled:opacity-30">
      <Icono className="h-[14px] w-[14px]" />
    </button>
  )
}

function Interruptor({ on }: { on: boolean }) {
  return (
    <span className="relative inline-flex h-[20px] w-[34px] shrink-0 rounded-full transition-colors" style={{ background: on ? '#F26212' : 'var(--ls-sup2)', boxShadow: 'inset 0 0 0 1px var(--ls-linea)' }} aria-hidden>
      <span className="absolute top-[3px] h-[14px] w-[14px] rounded-full bg-white transition-all" style={{ left: on ? 17 : 3 }} />
    </span>
  )
}
