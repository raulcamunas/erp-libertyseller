'use client'

import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { Check, ClipboardPaste, Copy, ExternalLink, Pencil, TriangleAlert, Truck, X } from 'lucide-react'
import { toast } from 'sonner'
import { Boton, Tarjeta } from '@/components/ui-ls'
import { Esqueleto } from '@/components/ui-ls/Esqueleto'
import { COLOR_ESTADO } from '@/lib/estilo/denso'
import {
  KG_PESADO_UPS,
  LIMITES_UPS,
  MAX_CORREOS_UPS,
  MAX_PAQUETES_UPS,
  PUNTOS_DE_RECOGIDA_UPS,
  RECOGIDA_VACIA,
  URL_RECOGIDA_UPS,
  correosDe,
  horaUps,
  leerTablaDeAmazon,
  referenciaDeRecogida,
  tandasDeRecogida,
  type DatosRecogidaUps,
} from '@/lib/fba/recogida-ups'
import { leerRespuesta } from '../comun/errores'
import { cx } from '../comun/ui'
import { useAgencia } from '../comun/useAgencia'

/**
 * RECOGIDA DE UPS (22 dic 2026). Una tarjeta que sale en la Ficha del cliente y en el paso «Lista» del pedido:
 *
 *   «Abrir UPS»          el formulario de recogida (wwwapps.ups.com/apps/pickup/request), en otra pestaña
 *   Pegar la tabla       la de «Números de seguimiento» de Seller Central, del «1» de la primera caja a la última dimensión
 *   Copiar en UPS        cada dato en el orden del formulario, con su botón de copiar: los seguimientos con comas, paquetes, kilos,
 *                        referencia (el n.º de envío) y los datos del cliente. Lo que en UPS es elegir (Sí/No, la hora) se dice, no se copia
 *   Datos del cliente    se rellenan una vez aquí mismo («Editar») y se guardan en su ficha (migración 405). La primera vez salen
 *                        rellenos con la dirección «Enviar desde» de Amazon, para revisar
 *
 * Solo la agencia. Lo pegado se guarda en la pestaña (sessionStorage) para no perderlo al cambiar de sección.
 */

interface Respuesta {
  datos: DatosRecogidaUps | null
  sugerencia: DatosRecogidaUps | null
  migracion405: boolean
}

const CAMPO =
  'h-9 w-full rounded-[10px] border border-[var(--ls-linea)] bg-[var(--ls-sup2)] px-[10px] text-[13px] text-[var(--ls-t1)] outline-none placeholder:text-[var(--ls-t4)] ' +
  'hover:border-[var(--ls-linea2)] focus:border-[var(--ls-acc-graf)] focus:shadow-[inset_0_0_0_1px_var(--ls-acc-graf)] [@media(pointer:coarse)]:h-11'

async function copiarTexto(texto: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(texto)
    return true
  } catch {
    // Sin permiso del portapapeles (o sin https): a la antigua
    const area = document.createElement('textarea')
    area.value = texto
    area.style.position = 'fixed'
    area.style.opacity = '0'
    document.body.appendChild(area)
    area.select()
    const hecho = document.execCommand('copy')
    area.remove()
    return hecho
  }
}

export function RecogidaUps({ clienteId, clienteNombre, puedeEditar, ancha = false }: { clienteId: string; clienteNombre: string; puedeEditar: boolean; ancha?: boolean }) {
  const r = useAgencia<Respuesta>(`/api/fba/recogida-ups?cliente=${clienteId}`, { que: 'No se han podido leer los datos de recogida' })
  const [guardados, setGuardados] = useState<DatosRecogidaUps | null>(null)
  const datos = guardados ?? r.datos?.datos ?? null
  const sinMigracion = r.datos?.migracion405 === false

  const clavePegado = `recogida-ups:${clienteId}`
  const [pegado, setPegado] = useState('')
  const [tanda, setTanda] = useState(0)
  const [copiados, setCopiados] = useState<Set<string>>(new Set())
  const [recien, setRecien] = useState<string | null>(null)
  const [editando, setEditando] = useState(false)
  useEffect(() => {
    try {
      setPegado(sessionStorage.getItem(clavePegado) ?? '')
    } catch {}
  }, [clavePegado])
  function cambiarPegado(t: string) {
    setPegado(t)
    setCopiados(new Set())
    setTanda(0)
    try {
      if (t) sessionStorage.setItem(clavePegado, t)
      else sessionStorage.removeItem(clavePegado)
    } catch {}
  }

  const tabla = useMemo(() => leerTablaDeAmazon(pegado), [pegado])
  const tandas = useMemo(() => tandasDeRecogida(tabla.cajas), [tabla])
  const actual = tandas[tanda] ?? tandas[0] ?? null

  async function copiar(clave: string, texto: string) {
    if (!(await copiarTexto(texto))) return void toast.error('No se ha podido copiar: selecciónalo y copia a mano')
    setCopiados((s) => new Set(s).add(`${tanda}:${clave}`))
    setRecien(clave)
    window.setTimeout(() => setRecien((x) => (x === clave ? null : x)), 1400)
  }

  async function pegarDelPortapapeles() {
    try {
      const t = await navigator.clipboard.readText()
      if (!t.trim()) throw new Error('vacío')
      // UN ENVÍO REPARTIDO EN VARIOS CENTROS (22 dic 2026, Abril: ZAZ1 y MAD6): Amazon da una tabla por envío y UPS recoge todas las cajas a la
      // vez. Si lo pegado no comparte ningún seguimiento con lo que ya hay, es la tabla del otro envío: se AÑADE. Si comparte, es la misma: se cambia
      const nueva = leerTablaDeAmazon(t)
      const yaHay = new Set(tabla.cajas.map((c) => c.seguimiento))
      if (tabla.cajas.length > 0 && nueva.cajas.length > 0 && !nueva.cajas.some((c) => yaHay.has(c.seguimiento))) {
        toast.success(`Añadidas las ${nueva.cajas.length} cajas del otro envío`)
        return cambiarPegado(`${pegado.trimEnd()}\n${t}`)
      }
      return cambiarPegado(t)
    } catch {}
    document.getElementById(`pegado-${clienteId}`)?.focus()
    toast.message('Pega la tabla con ⌘V (Ctrl+V)')
  }

  /* ---------- Las filas, en el orden del formulario de UPS ---------- */
  const correos = correosDe(datos?.correos)
  const referencia = referenciaDeRecogida(tabla.envios)
  const falta = <span className="text-[var(--ls-t4)]">Pega la tabla de Amazon</span>

  const bloques: Array<{ titulo: string; accion?: ReactNode; filas: Fila[] }> = [
    {
      titulo: 'Preguntas sobre etiquetas de envío',
      filas: [
        { clave: 'etiquetas', etiqueta: '¿Etiquetas de UPS preimpresas?', elegir: 'Sí' },
        { clave: 'seguimientos', etiqueta: 'Números de seguimiento', valor: actual?.seguimientos, vacio: falta, mono: true, largo: true },
      ],
    },
    {
      titulo: 'Información y ubicación de la recogida',
      accion:
        datos && puedeEditar && !sinMigracion && !editando ? (
          <button type="button" onClick={() => setEditando(true)} className="inline-flex items-center gap-1 text-[12px] font-medium text-[var(--ls-t3)] hover:text-[var(--ls-t1)]">
            <Pencil className="h-3 w-3" aria-hidden /> Editar
          </button>
        ) : null,
      filas: datos
        ? [
            { clave: 'empresa', etiqueta: 'Empresa o nombre', valor: datos.empresa },
            { clave: 'contacto', etiqueta: 'Nombre cont.', valor: datos.contacto, opcional: true },
            { clave: 'direccion1', etiqueta: 'Línea de dirección 1', valor: datos.direccion1 },
            { clave: 'direccion2', etiqueta: 'Dirección (línea 2)', valor: datos.direccion2, opcional: true },
            { clave: 'direccion3', etiqueta: 'Dirección (línea 3)', valor: datos.direccion3, opcional: true },
            { clave: 'particular', etiqueta: 'Domicilio particular', elegir: datos.domicilioParticular ? 'Marcar' : 'Sin marcar' },
            { clave: 'ciudad', etiqueta: 'Ciudad', valor: datos.ciudad },
            { clave: 'otros', etiqueta: 'Otros datos de dirección', valor: datos.otrosDatos, opcional: true },
            { clave: 'cp', etiqueta: 'Código postal', valor: datos.codigoPostal, mono: true },
            { clave: 'telefono', etiqueta: 'Teléfono', valor: datos.telefono, mono: true },
            { clave: 'extension', etiqueta: 'Ext.', valor: datos.extension, opcional: true, mono: true },
          ]
        : [],
    },
    {
      titulo: 'Información de servicio',
      filas: [
        { clave: 'paquetes', etiqueta: 'Paquete(s) en la recogida', elegir: actual ? String(actual.paquetes) : undefined, vacio: falta },
        { clave: 'peso', etiqueta: 'Peso total de la recogida (kg)', valor: actual ? String(actual.pesoTotalKg) : undefined, vacio: falta, mono: true },
        { clave: 'pesadas', etiqueta: `¿Algún artículo de más de ${KG_PESADO_UPS} kg?`, elegir: actual ? (actual.hayPesadas ? 'Sí' : 'No') : undefined, vacio: falta },
        { clave: 'documentos', etiqueta: 'Documentos sin valor comercial', elegir: 'No' },
        { clave: 'opciones', etiqueta: 'Opciones de recogida', elegir: 'UPS recogerá' },
      ],
    },
    {
      titulo: 'Fecha y hora de recogida',
      filas: [
        { clave: 'fecha', etiqueta: 'Fecha de recogida', elegir: 'La que toque' },
        { clave: 'lista', etiqueta: 'Listo desde', elegir: horaUps(datos?.horaLista) || undefined, opcional: true },
        { clave: 'cierre', etiqueta: 'Última hora de recogida', elegir: horaUps(datos?.horaCierre) || undefined, opcional: true },
        { clave: 'punto', etiqueta: 'Punto de recogida preferido', elegir: datos?.puntoRecogida || undefined, opcional: true },
        { clave: 'referencia', etiqueta: 'Referencia de recogida', valor: referencia || undefined, vacio: falta, mono: true },
        { clave: 'instrucciones', etiqueta: 'Instrucciones especiales', valor: datos?.instrucciones, opcional: true },
      ],
    },
    {
      titulo: 'Notificaciones de recogida',
      filas: correos.map((c, i) => ({ clave: `correo${i}`, etiqueta: correos.length > 1 ? `Correo ${i + 1}` : 'Correo electrónico', valor: c })),
    },
  ]

  const avisos: string[] = []
  if (pegado.trim() && !tabla.cajas.length) avisos.push('No encuentro números de seguimiento de UPS (empiezan por 1Z). Copia la tabla desde el «1» de la primera caja hasta la última dimensión.')
  if (actual?.sinPeso.length) avisos.push(`${actual.sinPeso.length === 1 ? 'A la caja' : 'A las cajas'} ${actual.sinPeso.join(', ')} le${actual.sinPeso.length === 1 ? '' : 's'} falta el peso: el total no ${actual.sinPeso.length === 1 ? 'la' : 'las'} cuenta.`)
  if (tandas.length > 1) avisos.push(`UPS admite ${MAX_PAQUETES_UPS} paquetes por recogida: son ${tandas.length} recogidas. Pide una con cada tanda.`)
  if (tabla.envios.length > 1) avisos.push(`Hay cajas de ${tabla.envios.length} envíos de Amazon (${tabla.envios.join(', ')}): UPS las recoge todas en la misma recogida.`)
  if (tabla.repetidos) avisos.push(`${tabla.repetidos} número${tabla.repetidos === 1 ? '' : 's'} de seguimiento repetido${tabla.repetidos === 1 ? '' : 's'}: se cuenta${tabla.repetidos === 1 ? '' : 'n'} una vez.`)

  return (
    <Tarjeta
      icono={Truck}
      acento="remesas"
      titulo="Recogida UPS"
      subtitulo="Pega la tabla de Amazon y copia cada dato en la web de UPS"
      acciones={
        <Boton asChild variante="primario" tamano="sm" iconoDerecha={ExternalLink}>
          <a href={URL_RECOGIDA_UPS} target="_blank" rel="noopener noreferrer">
            Abrir UPS
          </a>
        </Boton>
      }
      sinRelleno
    >
      <div className={cx('grid min-w-0 divide-y divide-[var(--ls-linea)]', ancha ? 'lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:divide-x lg:divide-y-0' : '2xl:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] 2xl:divide-x 2xl:divide-y-0')}>
        {/* ---------- 1 · La tabla de Amazon ---------- */}
        <div className="flex min-w-0 flex-col gap-3 p-4">
          <div className="flex items-start justify-between gap-3">
            <p className="text-[12px] leading-[1.5] text-[var(--ls-t3)]">
              En Seller Central, en el envío, la tabla <b className="font-semibold text-[var(--ls-t2)]">«Números de seguimiento»</b>: selecciona desde el «1» de la primera caja hasta la última dimensión, cópiala y pégala aquí. Si Amazon lo ha repartido en varios envíos, pega la tabla de cada uno: se suman.
            </p>
            {pegado ? (
              <Boton variante="fantasma" tamano="sm" icono={X} onClick={() => cambiarPegado('')}>
                Borrar
              </Boton>
            ) : (
              <Boton variante="secundario" tamano="sm" icono={ClipboardPaste} onClick={() => void pegarDelPortapapeles()}>
                Pegar
              </Boton>
            )}
          </div>

          <textarea
            id={`pegado-${clienteId}`}
            value={pegado}
            onChange={(e) => cambiarPegado(e.target.value)}
            rows={tabla.cajas.length ? 3 : 6}
            spellCheck={false}
            placeholder={'1\tFBA15N4M89Q4U000001\t1ZK4574F6866595372\tConfirmado\t16\t36 x 60 x 60\n2\tFBA15N4M89Q4U000002\t…'}
            className={cx(CAMPO, 'h-auto resize-y py-2 font-mono text-[11.5px] leading-[1.55]')}
            aria-label="Tabla de números de seguimiento de Amazon"
          />

          {actual && (
            <>
              <div className="grid grid-cols-3 overflow-hidden rounded-[12px] border border-[var(--ls-linea)]">
                <Dato titulo="Cajas" valor={String(actual.paquetes)} />
                <Dato titulo="Peso total" valor={`${actual.pesoTotalKg} kg`} borde />
                <Dato titulo="Envío" valor={tabla.envios[0] ?? '—'} borde mono />
              </div>

              {tandas.length > 1 && (
                <div className="flex flex-wrap gap-1.5" role="group" aria-label="Recogidas">
                  {tandas.map((t, i) => (
                    <button
                      key={t.indice}
                      type="button"
                      onClick={() => setTanda(i)}
                      aria-pressed={i === tanda}
                      className={cx('h-8 rounded-[9px] border px-3 text-[12px] font-medium', i === tanda ? 'border-[var(--ls-t2)] text-[var(--ls-t1)]' : 'border-[var(--ls-linea)] text-[var(--ls-t3)] hover:text-[var(--ls-t1)]')}
                    >
                      Recogida {t.indice} · cajas {t.cajas[0].numero}–{t.cajas[t.cajas.length - 1].numero}
                    </button>
                  ))}
                </div>
              )}

              <div className="max-h-[320px] overflow-auto rounded-[12px] border border-[var(--ls-linea)]">
                <table className="w-full text-[12px]">
                  <thead className="sticky top-0 bg-[var(--ls-sup)] text-left text-[11px] text-[var(--ls-t4)]">
                    <tr>
                      <th className="px-3 py-1.5 font-medium">Caja</th>
                      <th className="px-3 py-1.5 font-medium">Seguimiento</th>
                      <th className="px-3 py-1.5 text-right font-medium">kg</th>
                      <th className="hidden px-3 py-1.5 font-medium sm:table-cell">Medidas</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--ls-linea)]">
                    {actual.cajas.map((c) => (
                      <tr key={c.seguimiento}>
                        <td className="px-3 py-1.5 tabular-nums text-[var(--ls-t3)]">{c.numero}</td>
                        <td className="px-3 py-1.5 font-mono text-[11.5px] text-[var(--ls-t1)]">{c.seguimiento}</td>
                        <td className="px-3 py-1.5 text-right tabular-nums" style={c.pesoKg === null ? { color: COLOR_ESTADO.ambar } : c.pesoKg > KG_PESADO_UPS ? { color: COLOR_ESTADO.rojo } : undefined}>
                          {c.pesoKg === null ? 'falta' : c.pesoKg.toLocaleString('es-ES')}
                        </td>
                        <td className="hidden px-3 py-1.5 tabular-nums text-[var(--ls-t3)] sm:table-cell">{c.medidas ?? '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}

          {avisos.map((a) => (
            <p key={a} className="flex items-start gap-2 text-[12px] leading-[1.5] text-[var(--ls-t2)]">
              <TriangleAlert className="mt-[2px] h-[14px] w-[14px] shrink-0" style={{ color: COLOR_ESTADO.ambar }} aria-hidden />
              {a}
            </p>
          ))}
        </div>

        {/* ---------- 2 · Lo que se copia en UPS ---------- */}
        <div className="min-w-0 p-4">
          {r.cargando && !r.datos ? (
            <div className="space-y-2">
              <Esqueleto className="h-8 w-full" />
              <Esqueleto className="h-8 w-full" />
              <Esqueleto className="h-8 w-2/3" />
            </div>
          ) : editando ? (
            <EditorDatos
              clienteId={clienteId}
              inicial={datos ?? r.datos?.sugerencia ?? RECOGIDA_VACIA}
              deAmazon={!datos && !!r.datos?.sugerencia}
              onCancelar={() => setEditando(false)}
              onGuardado={(d) => {
                setGuardados(d)
                setEditando(false)
                void r.recargar()
              }}
            />
          ) : (
            <div className="space-y-4">
              {r.error && <p className="text-[12.5px] text-[var(--ls-e-rojo)]">{r.error}</p>}
              {bloques.map((b, i) => (
                <section key={b.titulo} aria-label={b.titulo}>
                  <div className="mb-1 flex items-center justify-between gap-2">
                    <h4 className="text-[11px] font-semibold uppercase tracking-[0.04em] text-[var(--ls-t4)]">
                      {i + 1} · {b.titulo}
                    </h4>
                    {b.accion}
                  </div>

                  {i === 1 && !datos ? (
                    <SinDatos clienteNombre={clienteNombre} sinMigracion={sinMigracion} puedeEditar={puedeEditar} conSugerencia={!!r.datos?.sugerencia} onRellenar={() => setEditando(true)} />
                  ) : i === 4 && !b.filas.length ? (
                    <p className="text-[12px] text-[var(--ls-t4)]">{datos ? 'Sin correos de aviso en la ficha (opcional).' : 'Opcional.'}</p>
                  ) : (
                    <ul className="divide-y divide-[var(--ls-linea)] rounded-[12px] border border-[var(--ls-linea)]">
                      {b.filas
                        .filter((f) => !f.opcional || f.valor || f.elegir)
                        .map((f) => (
                          <FilaUps key={f.clave} fila={f} copiado={copiados.has(`${tanda}:${f.clave}`)} recien={recien === f.clave} onCopiar={copiar} />
                        ))}
                    </ul>
                  )}
                </section>
              ))}
              <p className="text-[11.5px] leading-[1.5] text-[var(--ls-t4)]">Lo que va sin botón de copiar se elige en un desplegable o una casilla de UPS.</p>
            </div>
          )}
        </div>
      </div>
    </Tarjeta>
  )
}

/* ------------------------------------------------------------------ */
/* Piezas                                                              */
/* ------------------------------------------------------------------ */

interface Fila {
  clave: string
  etiqueta: string
  /** Se copia con su botón */
  valor?: string
  /** En UPS se elige (radio, desplegable): se dice, no se copia */
  elegir?: string
  vacio?: ReactNode
  opcional?: boolean
  mono?: boolean
  /** Texto largo: en su propia línea, partido donde haga falta */
  largo?: boolean
}

function FilaUps({ fila, copiado, recien, onCopiar }: { fila: Fila; copiado: boolean; recien: boolean; onCopiar: (clave: string, texto: string) => void }) {
  const { etiqueta, valor, elegir, vacio, mono, largo } = fila
  if (valor) {
    return (
      <li>
        <button
          type="button"
          onClick={() => onCopiar(fila.clave, valor)}
          title={`Copiar ${etiqueta.toLowerCase()}`}
          className={cx('group flex w-full min-w-0 gap-x-3 px-3 py-2 text-left transition-colors hover:bg-[var(--ls-sup2)]', largo ? 'flex-col items-stretch gap-y-1' : 'items-center')}
        >
          <span className={cx('text-[12px] text-[var(--ls-t3)]', largo ? '' : 'w-[42%] shrink-0 sm:w-[190px]')}>{etiqueta}</span>
          <span className="flex min-w-0 flex-1 items-center gap-2">
            {/* Lo largo (los seguimientos) se parte solo después de cada coma, nunca a mitad de un número; lo que se copia va sin el espacio invisible */}
            <span className={cx('min-w-0 flex-1 text-[13px] text-[var(--ls-t1)]', mono && 'font-mono text-[12.5px]', largo ? 'leading-[1.5] [overflow-wrap:anywhere]' : 'truncate')}>{largo ? valor.replace(/,/g, ',\u200b') : valor}</span>
            <span
              className={cx('grid h-7 w-7 shrink-0 place-items-center rounded-md transition-colors', recien || copiado ? '' : 'text-[var(--ls-t4)] group-hover:text-[var(--ls-t1)]')}
              style={recien || copiado ? { color: COLOR_ESTADO.verde } : undefined}
              aria-hidden
            >
              {recien || copiado ? <Check className="h-[15px] w-[15px]" /> : <Copy className="h-[14px] w-[14px]" />}
            </span>
          </span>
          <span className="sr-only">{recien ? 'Copiado' : ''}</span>
        </button>
      </li>
    )
  }
  return (
    <li className="flex min-w-0 items-center gap-x-3 px-3 py-2">
      <span className="w-[42%] shrink-0 text-[12px] text-[var(--ls-t3)] sm:w-[190px]">{etiqueta}</span>
      <span className="min-w-0 flex-1 truncate text-[13px] font-medium text-[var(--ls-t1)]">{elegir ?? <span className="font-normal">{vacio ?? <span className="text-[var(--ls-t4)]">—</span>}</span>}</span>
    </li>
  )
}

function Dato({ titulo, valor, borde = false, mono = false }: { titulo: string; valor: string; borde?: boolean; mono?: boolean }) {
  return (
    <div className={cx('min-w-0 px-3 py-2', borde && 'border-l border-[var(--ls-linea)]')}>
      <p className="text-[11px] text-[var(--ls-t4)]">{titulo}</p>
      <p className={cx('truncate text-[16px] font-semibold tabular-nums text-[var(--ls-t1)]', mono && 'font-mono text-[13px] leading-[24px]')}>{valor}</p>
    </div>
  )
}

function SinDatos({ clienteNombre, sinMigracion, puedeEditar, conSugerencia, onRellenar }: { clienteNombre: string; sinMigracion: boolean; puedeEditar: boolean; conSugerencia: boolean; onRellenar: () => void }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-[12px] border border-dashed border-[var(--ls-linea2)] px-3 py-3">
      <p className="min-w-0 flex-1 text-[12.5px] leading-[1.5] text-[var(--ls-t2)]">
        {sinMigracion
          ? 'Falta lanzar la migración 405 en Supabase: hasta entonces no se pueden guardar los datos de recogida.'
          : `Faltan los datos de recogida de ${clienteNombre}. Se rellenan una vez y quedan en su ficha.${conSugerencia ? ' Salen ya con su dirección de Amazon.' : ''}`}
      </p>
      {!sinMigracion && puedeEditar && (
        <Boton variante="secundario" tamano="sm" icono={Pencil} onClick={onRellenar}>
          Rellenar
        </Boton>
      )}
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Los datos del cliente                                               */
/* ------------------------------------------------------------------ */

function EditorDatos({ clienteId, inicial, deAmazon, onCancelar, onGuardado }: { clienteId: string; inicial: DatosRecogidaUps; deAmazon: boolean; onCancelar: () => void; onGuardado: (d: DatosRecogidaUps) => void }) {
  const [b, setB] = useState<DatosRecogidaUps>(inicial)
  const [guardando, setGuardando] = useState(false)
  const pon = <K extends keyof DatosRecogidaUps>(k: K, v: DatosRecogidaUps[K]) => setB((x) => ({ ...x, [k]: v }))

  async function guardar() {
    setGuardando(true)
    try {
      const res = await fetch('/api/fba/recogida-ups', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ cliente: clienteId, ...b }) })
      const x = await leerRespuesta<{ datos: DatosRecogidaUps }>(res, 'No se han podido guardar los datos de recogida')
      if (!x.ok) return void toast.error(x.error)
      toast.success('Datos de recogida guardados en la ficha')
      onGuardado(x.datos.datos)
    } catch {
      toast.error('No hay conexión con el servidor: comprueba la red y vuelve a probar.')
    } finally {
      setGuardando(false)
    }
  }

  type CampoTexto = keyof typeof LIMITES_UPS & keyof DatosRecogidaUps
  // El teléfono, sin espacios ni guiones según se escribe (en UPS caben 15 cifras, y «+34 600 12 34 56» no cabría)
  const limpiar = (k: CampoTexto, v: string) => (k === 'telefono' ? v.replace(/[\s.()-]/g, '') : k === 'extension' ? v.replace(/\D/g, '') : v).slice(0, LIMITES_UPS[k])
  const texto = (k: CampoTexto, etiqueta: string, o: { obligatorio?: boolean; placeholder?: string; ancho?: string } = {}) => (
    <Campo etiqueta={etiqueta} obligatorio={o.obligatorio} cuenta={`${b[k].length}/${LIMITES_UPS[k]}`} className={o.ancho}>
      <input value={b[k]} onChange={(e) => pon(k, limpiar(k, e.target.value))} placeholder={o.placeholder} inputMode={k === 'telefono' || k === 'extension' ? 'tel' : undefined} className={CAMPO} />
    </Campo>
  )

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        void guardar()
      }}
      className="space-y-3"
    >
      <div>
        <h4 className="text-[13.5px] font-semibold text-[var(--ls-t1)]">Datos de recogida</h4>
        <p className="mt-0.5 text-[12px] leading-[1.5] text-[var(--ls-t3)]">
          Los de la web de UPS, con sus mismos límites de letras.{deAmazon && ' Vienen de la dirección «Enviar desde» de Amazon: revísalos antes de guardar.'}
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        {texto('empresa', 'Empresa o nombre', { obligatorio: true })}
        {texto('contacto', 'Nombre de contacto')}
        {texto('direccion1', 'Línea de dirección 1', { obligatorio: true, ancho: 'sm:col-span-2' })}
        {texto('direccion2', 'Línea 2', { placeholder: 'Nave 4' })}
        {texto('direccion3', 'Línea 3', { placeholder: '2º' })}
        {texto('ciudad', 'Ciudad', { obligatorio: true })}
        {texto('codigoPostal', 'Código postal', { obligatorio: true })}
        {texto('otrosDatos', 'Otros datos de dirección', { ancho: 'sm:col-span-2', placeholder: 'Polígono, urbanización…' })}
        {texto('telefono', 'Teléfono', { obligatorio: true })}
        {texto('extension', 'Ext.')}
        <label className="flex cursor-pointer select-none items-center gap-2 text-[12.5px] text-[var(--ls-t2)] sm:col-span-2">
          <input type="checkbox" checked={b.domicilioParticular} onChange={(e) => pon('domicilioParticular', e.target.checked)} className="h-3.5 w-3.5 accent-[var(--ls-mod-remesas)]" />
          Es un domicilio particular
        </label>

        <Campo etiqueta="Listo desde">
          <input type="time" step={300} value={b.horaLista} onChange={(e) => pon('horaLista', e.target.value)} className={CAMPO} />
        </Campo>
        <Campo etiqueta="Última hora de recogida">
          <input type="time" step={300} value={b.horaCierre} onChange={(e) => pon('horaCierre', e.target.value)} className={CAMPO} />
        </Campo>
        <Campo etiqueta="Punto de recogida preferido" className="sm:col-span-2">
          <input value={b.puntoRecogida} onChange={(e) => pon('puntoRecogida', e.target.value.slice(0, 40))} list={`puntos-${clienteId}`} placeholder="Recepción, puerta trasera…" className={CAMPO} />
          <datalist id={`puntos-${clienteId}`}>
            {PUNTOS_DE_RECOGIDA_UPS.map((p) => (
              <option key={p} value={p} />
            ))}
          </datalist>
        </Campo>
        {texto('instrucciones', 'Instrucciones especiales', { ancho: 'sm:col-span-2', placeholder: 'Llamar al llegar · muelle 2' })}
        <Campo etiqueta={`Correos de aviso (hasta ${MAX_CORREOS_UPS}, separados por comas)`} className="sm:col-span-2">
          <input value={b.correos} onChange={(e) => pon('correos', e.target.value)} placeholder="almacen@cliente.es, envios@libertyseller.com" className={CAMPO} />
        </Campo>
      </div>

      <div className="flex justify-end gap-2 pt-1">
        <Boton variante="fantasma" tamano="sm" icono={X} onClick={onCancelar}>
          Cancelar
        </Boton>
        <Boton variante="primario" tamano="sm" type="submit" cargando={guardando}>
          Guardar en la ficha
        </Boton>
      </div>
    </form>
  )
}

function Campo({ etiqueta, obligatorio = false, cuenta, className, children }: { etiqueta: string; obligatorio?: boolean; cuenta?: string; className?: string; children: ReactNode }) {
  return (
    <label className={cx('block min-w-0', className)}>
      <span className="mb-1 flex items-baseline justify-between gap-2 text-[11.5px] font-medium text-[var(--ls-t3)]">
        <span>
          {etiqueta}
          {obligatorio && <span className="text-[var(--ls-t4)]"> *</span>}
        </span>
        {cuenta && <span className="tabular-nums text-[10.5px] font-normal text-[var(--ls-t4)]">{cuenta}</span>}
      </span>
      {children}
    </label>
  )
}
