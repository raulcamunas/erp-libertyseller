'use client'

import { useMemo, useRef, useState } from 'react'
import { AlertTriangle, CheckCircle2, Download, FileSpreadsheet, Loader2, Upload, X } from 'lucide-react'
import { toast } from 'sonner'
import { Boton, Tarjeta } from '@/components/ui-ls'
import { COLOR_ESTADO } from '@/lib/estilo/denso'
import { bajarBlob, bajarRespuesta } from '../comun/descargar'
import { cx } from '../comun/ui'
import { numerosDeRangos, textoDeRangos } from '@/lib/fba/rangos-cajas'

/**
 * LOS DOS EXCEL QUE SE SUBEN A SELLER CENTRAL, EN EL ORDEN EN QUE SE SUBEN.
 *
 *   1 · MANIFIESTO   qué referencias van y cuántas de cada. LO DA EL ERP: un clic y se
 *                    descarga ya hecho, sobre la plantilla de Amazon que el ERP lleva
 *                    dentro. Se sube en «Enviar a Amazon» y Amazon carga todo el pedido.
 *   2 · EMBALAJE     en qué caja va cada unidad, con peso y medidas. Este SÍ necesita la
 *                    plantilla de Amazon, porque Amazon la genera DESPUÉS, al procesar el
 *                    manifiesto: lleva una fila por cada SKU del envío y el bloque de
 *                    medidas en un sitio distinto cada vez. Entra con la petición, se
 *                    rellena en memoria y sale; no se guarda.
 *
 * El orden importa y la pantalla lo dice: primero se descarga y sube el manifiesto, y
 * solo cuando Amazon lo ha procesado da la plantilla del segundo.
 *
 * Quién: la agencia que edita el cliente (antes, solo el administrador; spec remesas-pro §1.4).
 *
 * EL MANIFIESTO YA EN «ENCAJANDO» (Raúl, 22 dic 2026): solo dice referencias y unidades, que no cambian al encajar, así que se
 * puede subir a Seller Central mientras se encaja (`soloManifiesto`). Con cajas de serie dice además cuántas cajas de cada
 * producto deben salir con su plantilla de embalaje.
 */

interface CajasDeProducto {
  sku: string
  cajas: number
  unidadesPorCaja: number
  sueltas: number
}

interface Resultado {
  ok: boolean
  texto: string
  avisos?: string
}

export function PlantillasAmazon({
  remesaId,
  referencias,
  unidades,
  cajas = null,
  pesoKg = null,
  pesadas = [],
  detalleCajas = [],
  soloManifiesto = false,
  cajasPorProducto = [],
}: {
  remesaId: string
  referencias: number
  unidades: number
  /** Las cajas encajadas: Amazon pregunta cuántas antes de dar su plantilla. null = todavía no se han leído */
  cajas?: number | null
  pesoKg?: number | null
  /** Números de las cajas que pasan de 15 kg (Amazon pide marcarlas como «Carga pesada») */
  pesadas?: number[]
  /** Qué lleva cada caja: para decir cuántas cajas tiene cada producto (grupos de paquetes de Amazon) y cuáles faltan por meter en una plantilla */
  detalleCajas?: Array<{ numero: number; contenido: Array<{ sku: string; unidades: number }> }>
  /** Solo el paso 1, para «Encajando»: el embalaje necesita las cajas terminadas */
  soloManifiesto?: boolean
  /** Las cajas de serie de cada producto (lib/fba/cajas-de-serie.ts, `cajasPorProducto`) */
  cajasPorProducto?: CajasDeProducto[]
}) {
  if (soloManifiesto) {
    return (
      <Tarjeta icono={FileSpreadsheet} acento="remesas" titulo="Manifiesto para Seller Central" subtitulo="Ya se puede subir: lo que se manda no cambia al encajar" sinRelleno>
        <PasoManifiesto remesaId={remesaId} referencias={referencias} unidades={unidades} cajasPorProducto={cajasPorProducto} sinPaso2 />
      </Tarjeta>
    )
  }
  return (
    <Tarjeta icono={FileSpreadsheet} acento="remesas" titulo="Preparar el envío en Seller Central" subtitulo="Primero el manifiesto; luego, el embalaje" sinRelleno>
      <div className="grid divide-y divide-[var(--ls-linea)] md:grid-cols-2 md:divide-x md:divide-y-0">
        <PasoManifiesto remesaId={remesaId} referencias={referencias} unidades={unidades} cajasPorProducto={cajasPorProducto} />
        <PasoEmbalaje remesaId={remesaId} cajas={cajas} pesoKg={pesoKg} pesadas={pesadas} detalle={detalleCajas} />
      </div>
    </Tarjeta>
  )
}

/* ------------------------------------------------------------------ */
/* 1 · Manifiesto: un clic                                             */
/* ------------------------------------------------------------------ */

function PasoManifiesto({
  remesaId,
  referencias,
  unidades,
  cajasPorProducto = [],
  sinPaso2 = false,
}: {
  remesaId: string
  referencias: number
  unidades: number
  cajasPorProducto?: CajasDeProducto[]
  /** En «Encajando» no hay paso 2 todavía: el último punto no lo nombra */
  sinPaso2?: boolean
}) {
  const entrada = useRef<HTMLInputElement>(null)
  const [propia, setPropia] = useState<File | null>(null)
  const [verPropia, setVerPropia] = useState(false)
  const [trabajando, setTrabajando] = useState(false)
  const [resultado, setResultado] = useState<Resultado | null>(null)
  const [descargado, setDescargado] = useState(false)

  async function descargar() {
    setTrabajando(true)
    setResultado(null)
    try {
      // Sin plantilla propia el cuerpo va vacío y la ruta usa la de Amazon que lleva el ERP
      const form = new FormData()
      if (propia) form.append('plantilla', propia)
      const res = await fetch(`/api/fba/remesas/${remesaId}/manifiesto`, { method: 'POST', body: form })
      if (!res.ok) {
        const p = (await res.json().catch(() => null)) as { error?: string } | null
        const texto = p?.error ?? 'No se ha podido generar el manifiesto'
        setResultado({ ok: false, texto })
        toast.error(texto)
        return
      }
      await bajarRespuesta(res, 'manifiesto.xlsx')
      const descartadas = Number(res.headers.get('X-Descartadas') ?? 0)
      const r: Resultado = {
        ok: true,
        texto: `${res.headers.get('X-Lineas')} líneas y ${res.headers.get('X-Unidades')} unidades en el archivo${res.headers.get('X-Plantilla') === 'propia' ? ' (con tu plantilla)' : ''}.`,
        avisos: descartadas > 0 ? `${descartadas} sin poder incluir: ${decodeURIComponent(res.headers.get('X-Motivos') ?? '')}` : undefined,
      }
      setResultado(r)
      setDescargado(true)
      if (r.avisos) toast.warning(r.avisos, { duration: 10_000 })
      else toast.success('Manifiesto descargado. Ahora súbelo en Seller Central')
    } finally {
      setTrabajando(false)
    }
  }

  return (
    <div className="flex min-w-0 flex-col gap-3 p-4">
      <div className="flex items-start gap-2">
        <FileSpreadsheet className="mt-[2px] h-4 w-4 shrink-0 text-[var(--ls-t3)]" />
        <div className="min-w-0">
          <p className="text-[13px] font-semibold text-[var(--ls-t1)]">1 · Manifiesto</p>
          <p className="text-[11.5px] leading-[1.5] text-[var(--ls-t3)]">
            Qué referencias van y cuántas de cada: con este archivo Amazon carga todo el pedido de golpe. Ya está hecho, no hay que subir nada.
          </p>
        </div>
      </div>

      <p className="text-[12px] sm:pl-6 text-[var(--ls-t2)]">
        <b className="font-semibold tabular-nums text-[var(--ls-t1)]">{referencias}</b> referencia{referencias === 1 ? '' : 's'} ·{' '}
        <b className="font-semibold tabular-nums text-[var(--ls-t1)]">{unidades.toLocaleString('es-ES')}</b> unidades
      </p>

      {cajasPorProducto.length > 0 && (
        <div className="sm:pl-6">
          <p className="text-[11.5px] leading-[1.5] text-[var(--ls-t3)]">Con la plantilla de embalaje de cada producto, en Seller Central deben salir:</p>
          <ul className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-[12px] tabular-nums text-[var(--ls-t2)]">
            {cajasPorProducto.map((c) => (
              <li key={c.sku}>
                <span className="font-mono text-[11.5px] text-[var(--ls-t3)]">{c.sku}</span>{' '}
                <b className="font-semibold text-[var(--ls-t1)]">{c.cajas.toLocaleString('es-ES')}</b> caja{c.cajas === 1 ? '' : 's'} de {c.unidadesPorCaja}
                {c.sueltas > 0 && <span style={{ color: COLOR_ESTADO.ambar }}> + {c.sueltas} sueltas</span>}
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="sm:pl-6">
        <Boton variante="primario" tamano="sm" icono={Download} cargando={trabajando} onClick={() => void descargar()}>
          {trabajando ? 'Preparando…' : descargado ? 'Descargar otra vez' : 'Descargar manifiesto'}
        </Boton>
      </div>

      {resultado && (
        <div className="flex items-start gap-2 sm:pl-6 text-[11.5px] leading-[1.5] text-[var(--ls-t2)]">
          {resultado.ok ? (
            <CheckCircle2 className="mt-[2px] h-[14px] w-[14px] shrink-0" style={{ color: COLOR_ESTADO.verde }} />
          ) : (
            <AlertTriangle className="mt-[2px] h-[14px] w-[14px] shrink-0" style={{ color: COLOR_ESTADO.rojo }} />
          )}
          <span>
            {resultado.texto}
            {resultado.avisos && <span className="mt-[2px] block text-[var(--ls-t3)]">{resultado.avisos}</span>}
          </span>
        </div>
      )}

      <ol className="list-decimal sm:ml-6 space-y-[2px] pl-4 text-[11.5px] leading-[1.5] text-[var(--ls-t3)]">
        {/* El camino, como en las capturas de Raúl del 22 dic 2026 (menú clásico). En el menú nuevo es Cadena de suministro → Enviar a Amazon */}
        <li>
          En Seller Central: <b className="font-medium text-[var(--ls-t2)]">Inventario → Logística de Amazon → Envíos</b> (o busca «envíos» en el menú), pestaña{' '}
          <b className="font-medium text-[var(--ls-t2)]">Enviar a Amazon</b> y <b className="font-medium text-[var(--ls-t2)]">Empezar de cero</b>.
        </li>
        <li>
          En «Paso 1», marca <b className="font-medium text-[var(--ls-t2)]">Subir archivo</b> y pulsa <b className="font-medium text-[var(--ls-t2)]">Subir fichero completado</b> con este Excel. Lo de generar y rellenar
          la plantilla ya está hecho.
        </li>
        {/* Raúl, 22 dic 2026: al subir el de ShoesF, 5 SKU salieron así y se arreglan uno a uno */}
        <li>
          Si algún SKU sale con <b className="font-medium text-[var(--ls-t2)]">«Falta la categoría de preparación»</b>, púlsalo, elige «No necesita preparación», guarda y pulsa «Confirmar SKU».
        </li>
        {cajasPorProducto.length > 0 ? (
          <li>En cada producto con caja de serie, elige su plantilla de embalaje: las cajas tienen que coincidir con las de arriba.</li>
        ) : null}
        {!sinPaso2 && <li>Con todos listos, «Embalaje de unidades individuales» y sigue con el paso 2.</li>}
      </ol>

      {/* La salida para el día que Amazon cambie el formato: rellenar SU plantilla en vez de la integrada */}
      <div className="sm:pl-6">
        {!verPropia ? (
          <button type="button" onClick={() => setVerPropia(true)} className="text-[11px] text-[var(--ls-t4)] underline-offset-2 hover:text-[var(--ls-t2)] hover:underline">
            ¿Amazon ha cambiado la plantilla? Usa la tuya
          </button>
        ) : (
          <div className="space-y-[6px] rounded-[10px] border border-[var(--ls-linea)] bg-[var(--ls-sup2)] p-3">
            <p className="text-[11px] leading-[1.5] text-[var(--ls-t3)]">
              Si Amazon publica otro formato, baja su plantilla vacía de «Enviar a Amazon» y elígela: el manifiesto se rellena sobre ella en lugar de la que lleva el ERP.
            </p>
            <input
              ref={entrada}
              type="file"
              accept=".xlsx"
              className="hidden"
              onChange={(e) => {
                setPropia(e.target.files?.[0] ?? null)
                setResultado(null)
              }}
            />
            <div className="flex flex-wrap items-center gap-2">
              <Boton variante="secundario" tamano="sm" icono={Upload} onClick={() => entrada.current?.click()}>
                {propia ? 'Cambiar plantilla' : 'Elegir plantilla (.xlsx)'}
              </Boton>
              {propia && (
                <span className="inline-flex min-w-0 max-w-[220px] items-center gap-1 text-[12px] text-[var(--ls-t2)]" title={propia.name}>
                  <span className="truncate">{propia.name}</span>
                  <Boton variante="fantasma" tamano="sm" soloIcono icono={X} aria-label="Quitar la plantilla" onClick={() => setPropia(null)} />
                </span>
              )}
              <button
                type="button"
                onClick={() => {
                  setVerPropia(false)
                  setPropia(null)
                }}
                className="ml-auto text-[11px] text-[var(--ls-t4)] hover:text-[var(--ls-t2)]"
              >
                Volver a la del ERP
              </button>
            </div>
            {propia && <p className="text-[11px] text-[var(--ls-t3)]">El botón de arriba rellenará esta plantilla.</p>}
          </div>
        )}
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* 2 · Embalaje: con la plantilla que da Amazon                        */
/* ------------------------------------------------------------------ */

/** Más de esto, Amazon pide marcar la caja como «Carga pesada» arriba y en los laterales (advertencia al subir el embalaje de ShoesF, 22 dic 2026) */
export const KG_CARGA_PESADA = 15

/** Un Excel ya relleno, esperando a que se pulse «Descargar». Con varios grupos de paquetes hay uno por grupo */
interface Rellena {
  /** Los SKU de la plantilla: soltar otra vez la del mismo grupo sustituye a la anterior */
  clave: string
  archivo: string
  texto: string
  avisos?: string
  blob: Blob
  nombre: string
  /** Las cajas del encaje que van en ella */
  numeros: number[]
}

const lista = (x: string[]) => (x.length <= 1 ? x.join('') : `${x.slice(0, -1).join(', ')} y ${x[x.length - 1]}`)

function PasoEmbalaje({
  remesaId,
  cajas,
  pesoKg,
  pesadas,
  detalle,
}: {
  remesaId: string
  cajas: number | null
  pesoKg: number | null
  pesadas: number[]
  detalle: Array<{ numero: number; contenido: Array<{ sku: string; unidades: number }> }>
}) {
  const entrada = useRef<HTMLInputElement>(null)
  const [trabajando, setTrabajando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  /** Los Excel rellenos (Raúl, 22 dic 2026: «que haya un botón de descargar en vez de que se descargue solo»), uno por grupo de paquetes */
  const [rellenas, setRellenas] = useState<Rellena[]>([])
  const [encima, setEncima] = useState(false)
  // dragenter/dragleave saltan también al pasar por los hijos: se cuenta para no parpadear
  const capas = useRef(0)

  /** Cuántas cajas lleva cada producto: si Amazon parte el envío en grupos de paquetes, en cada grupo se pone la suma de los suyos */
  const porProducto = useMemo(() => {
    const m = new Map<string, number>()
    let mixtas = 0
    for (const c of detalle) {
      const skus = [...new Set(c.contenido.filter((l) => l.unidades > 0).map((l) => l.sku))]
      if (skus.length === 1) m.set(skus[0], (m.get(skus[0]) ?? 0) + 1)
      else if (skus.length > 1) mixtas++
    }
    return { productos: [...m.entries()].map(([sku, n]) => ({ sku, cajas: n })), mixtas }
  }, [detalle])

  /** Las cajas con contenido que todavía no están en ninguna plantilla rellena: son de otro grupo */
  const faltan = useMemo(() => {
    if (rellenas.length === 0) return null
    const hechas = new Set(rellenas.flatMap((r) => r.numeros))
    const sin = detalle.filter((c) => c.contenido.some((l) => l.unidades > 0) && !hechas.has(c.numero))
    return { numeros: sin.map((c) => c.numero), skus: [...new Set(sin.flatMap((c) => c.contenido.filter((l) => l.unidades > 0).map((l) => l.sku)))] }
  }, [rellenas, detalle])

  /** Se rellena en cuanto llega la plantilla, al soltarla o al elegirla: no hay que pulsar nada más */
  async function rellenar(f: File) {
    setError(null)
    if (!/\.xlsx$/i.test(f.name)) {
      setError(`«${f.name}» no es un Excel (.xlsx). Es la plantilla que da Amazon al elegir «Subir archivo de Excel».`)
      return
    }
    setTrabajando(true)
    try {
      const form = new FormData()
      form.append('plantilla', f)
      const res = await fetch(`/api/fba/remesas/${remesaId}/embalaje`, { method: 'POST', body: form })
      if (!res.ok) {
        const p = (await res.json().catch(() => null)) as { error?: string } | null
        const texto = p?.error ?? 'No se ha podido rellenar la plantilla'
        setError(texto)
        toast.error(texto)
        return
      }
      const blob = await res.blob()
      const nombre = /filename="([^"]+)"/.exec(res.headers.get('Content-Disposition') ?? '')?.[1] ?? 'embalaje.xlsx'
      const numeros = numerosDeRangos(res.headers.get('X-Cajas-Numeros'))
      const skus = decodeURIComponent(res.headers.get('X-Skus-Plantilla') ?? '')
      const otro = Number(res.headers.get('X-Otro-Grupo') ?? 0)
      const nCajas = Number(res.headers.get('X-Cajas') ?? numeros.length)
      const desc = Number(res.headers.get('X-Descuadres') ?? 0)
      const uds = res.headers.get('X-Unidades')
      const texto =
        otro > 0
          ? `Grupo de ${lista(skus.split(', ').filter(Boolean))}: ${nCajas} ${nCajas === 1 ? 'caja' : 'cajas'} (${numeros.length === 1 ? 'la' : 'las'} ${textoDeRangos(numeros)} del encaje, en ese orden) y ${uds} unidades.`
          : `${nCajas} cajas y ${uds} unidades rellenadas.`
      const r: Rellena = {
        clave: skus || f.name,
        archivo: f.name,
        texto,
        avisos: desc > 0 ? `Descuadres con lo que espera Amazon: ${decodeURIComponent(res.headers.get('X-Descuadre-Detalle') ?? '')}` : undefined,
        blob,
        nombre,
        numeros,
      }
      // La plantilla del mismo grupo sustituye a la anterior; la de otro grupo se añade
      setRellenas((xs) => [...xs.filter((x) => x.clave !== r.clave), r].sort((a, b) => (a.numeros[0] ?? 0) - (b.numeros[0] ?? 0)))
      if (r.avisos) toast.warning(r.avisos, { duration: 10_000 })
    } catch {
      setError('Se ha cortado la conexión con el servidor. Vuelve a soltar la plantilla.')
    } finally {
      setTrabajando(false)
    }
  }

  return (
    <div className="flex min-w-0 flex-col gap-3 p-4">
      <div className="flex items-start gap-2">
        <FileSpreadsheet className="mt-[2px] h-4 w-4 shrink-0 text-[var(--ls-t3)]" />
        <div className="min-w-0">
          <p className="text-[13px] font-semibold text-[var(--ls-t1)]">2 · Embalaje</p>
          <p className="text-[11.5px] leading-[1.5] text-[var(--ls-t3)]">
            En qué caja va cada unidad, con peso y medidas. Esta plantilla la genera Amazon <b className="font-medium text-[var(--ls-t2)]">después</b> de procesar el manifiesto, con las referencias de ese envío: en
            Seller Central, al llegar a «Información de embalaje de la caja», descárgala y suéltala aquí.
          </p>
        </div>
      </div>

      {/* CUÁNTAS CAJAS (Raúl, 22 dic 2026: «que ponga cuántas cajas tengo que poner, porque no me acuerdo»). Amazon lo pregunta antes de
          dar la plantilla y tiene que ser el número de cajas encajadas: con otro, la plantilla sale con columnas de más o de menos */}
      {cajas !== null && cajas > 0 && (
        <div className="rounded-[10px] border border-[var(--ls-linea)] bg-[var(--ls-sup2)] px-4 py-3 sm:ml-6">
          <div className="flex items-center gap-4">
            <div className="shrink-0 text-center">
              <p className="text-[26px] font-semibold leading-none tabular-nums text-[var(--ls-t1)]">{cajas}</p>
              <p className="mt-1 text-[11px] text-[var(--ls-t3)]">{cajas === 1 ? 'caja' : 'cajas'}</p>
            </div>
            <p className="min-w-0 text-[11.5px] leading-[1.5] text-[var(--ls-t3)]">
              En Amazon: <b className="font-medium text-[var(--ls-t2)]">«Se necesitarán varias cajas»</b> → Confirmar → <b className="font-medium text-[var(--ls-t2)]">«Subir archivo de Excel»</b>. Cuando
              pregunte cuántas cajas, pon <b className="font-semibold tabular-nums text-[var(--ls-t1)]">{cajas}</b>
              {porProducto.productos.length > 1 ? ' si sale un solo grupo de paquetes' : ''}
              {pesoKg ? <>; pesan {pesoKg.toLocaleString('es-ES', { maximumFractionDigits: 1 })} kg en total</> : null}.
            </p>
          </div>
          {/* GRUPOS DE PAQUETES (Raúl, 22 dic 2026: «me aparece en Amazon 2 grupos diferentes»). Amazon separa los productos que no pueden ir en
              la misma caja y pregunta las cajas de cada grupo por separado: en cada uno va la suma de las cajas de sus productos */}
          {porProducto.productos.length > 1 && (
            <div className="mt-2 border-t border-[var(--ls-linea)] pt-2 text-[11.5px] leading-[1.5] text-[var(--ls-t3)]">
              <p>
                ¿Amazon lo parte en varios <b className="font-medium text-[var(--ls-t2)]">grupos de paquetes</b>? Rellena cada grupo por separado: pon las cajas de sus productos, baja su plantilla y suéltala
                aquí. Cajas de cada producto:
              </p>
              <ul className="mt-1.5 grid gap-x-4 gap-y-0.5 sm:grid-cols-2">
                {porProducto.productos.map((p) => (
                  <li key={p.sku} className="flex items-baseline justify-between gap-2">
                    <span className="truncate font-mono text-[11px] text-[var(--ls-t2)]" title={p.sku}>{p.sku}</span>
                    <span className="shrink-0 tabular-nums text-[var(--ls-t1)]">{p.cajas} {p.cajas === 1 ? 'caja' : 'cajas'}</span>
                  </li>
                ))}
              </ul>
              {porProducto.mixtas > 0 && (
                <p className="mt-1">
                  Y {porProducto.mixtas} {porProducto.mixtas === 1 ? 'caja lleva' : 'cajas llevan'} varios productos: cuentan en el grupo de esos productos (si son de grupos distintos, hay que separarlos).
                </p>
              )}
            </div>
          )}
          {pesadas.length > 0 && (
            <p className="mt-2 flex items-start gap-1.5 border-t border-[var(--ls-linea)] pt-2 text-[11.5px] leading-[1.5] text-[var(--ls-t2)]">
              <AlertTriangle className="mt-[2px] h-[13px] w-[13px] shrink-0" style={{ color: COLOR_ESTADO.ambar }} />
              <span>
                {pesadas.length === 1 ? `La caja ${pesadas[0]} pesa` : `Las cajas ${enumerar(pesadas)} pesan`} más de {KG_CARGA_PESADA} kg: Amazon pide marcar{pesadas.length === 1 ? 'la' : 'las'} como{' '}
                <b className="font-medium">«Carga pesada»</b> arriba y en los laterales. Díselo al cliente al mandarle las etiquetas de caja.
              </span>
            </p>
          )}
        </div>
      )}

      <input
        ref={entrada}
        type="file"
        accept=".xlsx"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0]
          e.target.value = ''
          if (f) void rellenar(f)
        }}
      />

      {/* ARRASTRAR Y SOLTAR (Raúl, 22 dic 2026). Se suelta la plantilla y se rellena sola; pulsar abre el selector de siempre */}
      <button
        type="button"
        disabled={trabajando}
        onClick={() => entrada.current?.click()}
        onDragEnter={(e) => {
          e.preventDefault()
          capas.current += 1
          setEncima(true)
        }}
        onDragOver={(e) => {
          e.preventDefault()
          e.dataTransfer.dropEffect = 'copy'
        }}
        onDragLeave={() => {
          capas.current = Math.max(0, capas.current - 1)
          if (capas.current === 0) setEncima(false)
        }}
        onDrop={(e) => {
          e.preventDefault()
          capas.current = 0
          setEncima(false)
          const f = e.dataTransfer.files?.[0]
          if (f && !trabajando) void rellenar(f)
        }}
        className={cx(
          'flex flex-col items-center justify-center gap-1.5 rounded-[12px] border border-dashed px-4 py-5 text-center outline-none sm:ml-6',
          'focus-visible:border-[var(--ls-acc-graf)] disabled:cursor-progress',
          encima ? 'border-[var(--ls-mod-remesas)] bg-[color-mix(in_srgb,var(--ls-mod-remesas)_8%,transparent)]' : 'border-[var(--ls-linea2)] hover:border-[var(--ls-t4)] hover:bg-[var(--ls-sup2)]'
        )}
      >
        {trabajando ? (
          <>
            <Loader2 className="h-5 w-5 animate-spin text-[var(--ls-t3)]" aria-hidden />
            <span className="text-[12.5px] font-medium text-[var(--ls-t2)]">Rellenando la plantilla…</span>
          </>
        ) : (
          <>
            <Upload className="h-5 w-5 text-[var(--ls-t3)]" aria-hidden />
            <span className="text-[12.5px] font-medium text-[var(--ls-t1)]">
              {encima ? 'Suéltala aquí' : faltan && faltan.numeros.length > 0 ? 'Suelta la plantilla del otro grupo' : rellenas.length || error ? 'Suelta otra plantilla o pulsa para elegirla' : 'Arrastra aquí la plantilla de Amazon'}
            </span>
            {!encima && rellenas.length === 0 && !error && <span className="text-[11px] text-[var(--ls-t3)]">o pulsa para elegirla (.xlsx)</span>}
          </>
        )}
      </button>

      {error && (
        <div className="flex items-start gap-2 text-[11.5px] leading-[1.5] text-[var(--ls-t2)] sm:pl-6">
          <AlertTriangle className="mt-[2px] h-[14px] w-[14px] shrink-0" style={{ color: COLOR_ESTADO.rojo }} />
          <span className="min-w-0">{error}</span>
        </div>
      )}

      {rellenas.map((r) => (
        <div key={r.clave} className="flex flex-col gap-2.5 sm:pl-6">
          <div className="flex items-start gap-2 text-[11.5px] leading-[1.5] text-[var(--ls-t2)]">
            <CheckCircle2 className="mt-[2px] h-[14px] w-[14px] shrink-0" style={{ color: COLOR_ESTADO.verde }} />
            <span className="min-w-0">
              {r.texto}
              <span className="block truncate text-[var(--ls-t4)]" title={r.archivo}>Sobre {r.archivo}</span>
              {r.avisos && <span className="mt-[2px] block text-[var(--ls-t3)]">{r.avisos}</span>}
            </span>
          </div>
          <div>
            <Boton variante="primario" tamano="sm" icono={Download} onClick={() => bajarBlob(r.blob, r.nombre)}>
              {rellenas.length > 1 || (faltan && faltan.numeros.length > 0) ? `Descargar el Excel de este grupo` : 'Descargar el Excel relleno'}
            </Boton>
            <p className="mt-1.5 text-[11px] text-[var(--ls-t3)]">Súbelo en Seller Central{rellenas.length > 1 || (faltan && faltan.numeros.length > 0) ? ', en su grupo de paquetes,' : ''} con «Subir y validar el archivo».</p>
          </div>
        </div>
      ))}

      {faltan && faltan.numeros.length > 0 && (
        <p className="flex items-start gap-1.5 text-[11.5px] leading-[1.5] text-[var(--ls-t2)] sm:pl-6">
          <AlertTriangle className="mt-[2px] h-[13px] w-[13px] shrink-0" style={{ color: COLOR_ESTADO.ambar }} />
          <span>
            Faltan {faltan.numeros.length === 1 ? 'la caja' : `${faltan.numeros.length} cajas, las`} {textoDeRangos(faltan.numeros)} ({lista(faltan.skus)}): son de otro grupo de paquetes. En Seller Central, en ese grupo,
            pon {faltan.numeros.length} {faltan.numeros.length === 1 ? 'caja' : 'cajas'}, elige «Subir archivo de Excel», baja su plantilla y suéltala aquí.
          </span>
        </p>
      )}
      {faltan && faltan.numeros.length === 0 && rellenas.length > 1 && (
        <p className="flex items-start gap-1.5 text-[11.5px] leading-[1.5] text-[var(--ls-t3)] sm:pl-6">
          <CheckCircle2 className="mt-[2px] h-[13px] w-[13px] shrink-0" style={{ color: COLOR_ESTADO.verde }} />
          <span>Las {cajas ?? rellenas.reduce((s, r) => s + r.numeros.length, 0)} cajas están repartidas en sus {rellenas.length} plantillas.</span>
        </p>
      )}
    </div>
  )
}

/** «1, 2 y 5» */
function enumerar(n: number[]): string {
  return n.length <= 1 ? n.join('') : `${n.slice(0, -1).join(', ')} y ${n[n.length - 1]}`
}
