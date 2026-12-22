'use client'

import { useState } from 'react'
import { AlertTriangle, Check, Loader2, Plus, Send, X } from 'lucide-react'
import { toast } from 'sonner'
import { Dialogo } from '@/components/plataforma/comun'
import { Boton } from '@/components/ui-ls'
import { CAMPO, COLOR_ESTADO } from '@/lib/estilo/denso'
import type { RemesaDePanel } from '@/lib/fba/datos'
import { cx } from '../comun/ui'
import { EnPortal } from './NuevaPropuestaDialog'

/**
 * MARCAR COMO ENVIADA: ENLAZAR LA PROPUESTA CON SU ENVÍO REAL.
 *
 * Es el momento en que una propuesta deja de serlo y pasa a «Envíos», que solo
 * enseña envíos que existen en Amazon. Por eso aquí se pide el número de envío
 * FBA —el que da Seller Central al crear el envío— y se hacen tres cosas en
 * orden, que se ven mientras pasan:
 *
 *   1. guardar el número en la remesa;
 *   2. comprobarlo contra Amazon: una errata se descubre ahora y no mañana;
 *   3. marcarla como enviada.
 *
 * Si Amazon no reconoce el número, NO se marca: se dice y se corrige. Si Amazon
 * no se puede consultar (el cliente no tiene la API conectada, o contesta mal) sí
 * se puede seguir, pero a propósito y sabiéndolo: la remesa quedará enlazada pero
 * su estado no se seguirá solo.
 *
 * Si la remesa nació de un envío propuesto del plan, la ruta de estado lo pasa a «Enviado» a la vez (spec §8).
 * El diálogo va en un portal, como los demás del módulo.
 */

const FBA = /^FBA[0-9A-Z]{6,20}$/

type Fase = 'quieta' | 'guardando' | 'comprobando' | 'marcando'

export function EnlazarEnvioDialog({ remesa, onCerrar, onHecho }: { remesa: RemesaDePanel; onCerrar: () => void; onHecho: () => void }) {
  const [numero, setNumero] = useState(remesa.referenciaEnvio ?? '')
  const [fase, setFase] = useState<Fase>('quieta')
  const [error, setError] = useState<string | null>(null)
  const [noSePudoComprobar, setNoSePudoComprobar] = useState<string | null>(null)
  /**
   * LOS OTROS NÚMEROS (22 dic 2026). Amazon puede repartir el envío en varios centros, cada uno con su FBA (Abril: cojines a ZAZ1 y soporte a MAD6).
   * Se guardan con la remesa (otros-envios) para que se sigan todos y el segundo no se importe como un envío nuevo.
   */
  const [otros, setOtros] = useState<string[]>([])

  const limpio = numero.trim().toUpperCase()
  const otrosLimpios = otros.map((o) => o.trim().toUpperCase()).filter(Boolean)
  const otrosValidos = otrosLimpios.every((o) => FBA.test(o)) && new Set([limpio, ...otrosLimpios]).size === otrosLimpios.length + 1
  const valido = FBA.test(limpio) && otrosValidos
  const ocupado = fase !== 'quieta'

  async function ejecutar(omitirComprobacion: boolean) {
    setError(null)
    setNoSePudoComprobar(null)
    try {
      // 1. El número (y los otros, si Amazon lo repartió en varios centros)
      if (limpio !== (remesa.referenciaEnvio ?? '') || otrosLimpios.length > 0) setFase('guardando')
      if (limpio !== (remesa.referenciaEnvio ?? '')) {
        const res = await fetch(`/api/fba/remesas/${remesa.id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ referenciaEnvio: limpio }),
        })
        if (!res.ok) {
          const p = (await res.json().catch(() => null)) as { error?: string } | null
          setError(p?.error ?? 'No se ha podido guardar el número de envío')
          return
        }
      }
      if (otrosLimpios.length > 0) {
        const res = await fetch(`/api/fba/remesas/${remesa.id}/otros-envios`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ numeros: otrosLimpios }),
        })
        if (!res.ok) {
          const p = (await res.json().catch(() => null)) as { error?: string } | null
          setError(p?.error ?? 'No se han podido guardar los otros números de envío')
          return
        }
      }

      // 2. Amazon
      if (!omitirComprobacion) {
        setFase('comprobando')
        const res = await fetch(`/api/fba/remesas/${remesa.id}/seguir`, { method: 'POST' })
        const p = (await res.json().catch(() => null)) as { error?: string } | null
        if (res.status === 404) {
          setError(p?.error ?? 'Amazon no reconoce ese número de envío')
          return
        }
        if (!res.ok) {
          setNoSePudoComprobar(p?.error ?? 'No se ha podido consultar a Amazon')
          return
        }
      }

      // 3. El paso
      setFase('marcando')
      const res = await fetch(`/api/fba/remesas/${remesa.id}/estado`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ hasta: 'enviada', desde: remesa.estado }),
      })
      const p = (await res.json().catch(() => null)) as { error?: string; motivos?: string[]; envioPropuesto?: unknown } | null
      if (!res.ok) {
        setError(p?.motivos?.join('\n') ?? p?.error ?? 'No se ha podido marcar como enviada')
        return
      }
      toast.success(p?.envioPropuesto ? 'Enviada y enlazada con Amazon: ya está en Envíos, y su envío propuesto del plan pasa a «Enviado»' : 'Enviada y enlazada con Amazon: ya está en Envíos')
      onHecho()
    } catch {
      setError('Se ha cortado la conexión con el servidor. Revisa la red y vuelve a probar: lo que ya se hizo no se repite.')
    } finally {
      setFase('quieta')
    }
  }

  return (
    <EnPortal>
    <Dialogo
      titulo="Marcar como enviada"
      entradilla="La propuesta deja de serlo y pasa a la pestaña Envíos, enlazada con su envío de Amazon."
      onCerrar={ocupado ? () => undefined : onCerrar}
      ancho="max-w-[480px]"
      pie={
        <div className="flex w-full flex-wrap items-center justify-end gap-2">
          <Boton variante="secundario" tamano="sm" onClick={onCerrar} disabled={ocupado}>
            Cancelar
          </Boton>
          {noSePudoComprobar ? (
            <Boton variante="primario" tamano="sm" icono={Send} cargando={ocupado} onClick={() => void ejecutar(true)}>
              Marcar sin comprobar
            </Boton>
          ) : (
            <Boton variante="primario" tamano="sm" icono={Send} cargando={ocupado} disabled={!valido} onClick={() => void ejecutar(false)}>
              Marcar como enviada
            </Boton>
          )}
        </div>
      }
    >
      <div>
        <label className={CAMPO.etiqueta} htmlFor="numero-fba">
          Número de envío FBA <span className={CAMPO.obligatorio}>*</span>
        </label>
        <input
          id="numero-fba"
          value={numero}
          onChange={(e) => {
            setNumero(e.target.value)
            setError(null)
            setNoSePudoComprobar(null)
          }}
          placeholder="FBA15ABCDEF"
          spellCheck={false}
          autoFocus
          disabled={ocupado}
          autoCapitalize="characters"
          autoComplete="off"
          className={cx(CAMPO.input, 'h-10 font-mono text-[14px] [@media(pointer:coarse)]:h-11')}
        />
        <p className={CAMPO.nota}>
          Lo da Seller Central al crear el envío y empieza por <span className="font-mono">FBA</span>. No es el de la remesa ni el del transportista.
          {numero.trim() !== '' && !FBA.test(limpio) && <span className="ml-1" style={{ color: COLOR_ESTADO.ambar }}>Ese formato no es el de un envío de Amazon.</span>}
        </p>

        {otros.map((o, i) => {
          const l = o.trim().toUpperCase()
          const repetido = l !== '' && (l === limpio || otrosLimpios.indexOf(l) !== otrosLimpios.lastIndexOf(l))
          return (
            <div key={i} className="mt-2">
              <div className="flex items-center gap-1.5">
                <input
                  value={o}
                  onChange={(e) => {
                    const v = e.target.value
                    setOtros((xs) => xs.map((x, j) => (j === i ? v : x)))
                    setError(null)
                    setNoSePudoComprobar(null)
                  }}
                  aria-label={`Otro número de envío FBA ${i + 2}`}
                  placeholder="FBA15GHIJKL"
                  spellCheck={false}
                  autoFocus
                  disabled={ocupado}
                  autoCapitalize="characters"
                  autoComplete="off"
                  className={cx(CAMPO.input, 'h-10 flex-1 font-mono text-[14px] [@media(pointer:coarse)]:h-11')}
                />
                <Boton variante="fantasma" tamano="sm" soloIcono icono={X} aria-label="Quitar este número" disabled={ocupado} onClick={() => setOtros((xs) => xs.filter((_, j) => j !== i))} />
              </div>
              {l !== '' && !FBA.test(l) && <p className={CAMPO.nota} style={{ color: COLOR_ESTADO.ambar }}>Ese formato no es el de un envío de Amazon.</p>}
              {repetido && <p className={CAMPO.nota} style={{ color: COLOR_ESTADO.ambar }}>Ese número ya está puesto.</p>}
            </div>
          )
        })}
        {otros.length < 9 && (
          <button
            type="button"
            disabled={ocupado}
            onClick={() => setOtros((xs) => [...xs, ''])}
            className="mt-2 inline-flex items-center gap-1 text-[12px] font-medium text-[var(--ls-t2)] underline-offset-2 hover:text-[var(--ls-t1)] hover:underline disabled:opacity-50"
          >
            <Plus className="h-3.5 w-3.5" /> {otros.length === 0 ? 'Amazon lo ha repartido en varios almacenes: añadir otro número FBA' : 'Añadir otro número FBA'}
          </button>
        )}
      </div>

      <ol className="space-y-[6px] rounded-[10px] border border-[var(--ls-linea)] bg-[var(--ls-sup2)] px-[10px] py-[8px]">
        {(
          [
            ['guardando', otrosLimpios.length > 0 ? `Guardar los ${otrosLimpios.length + 1} números en la remesa` : 'Guardar el número en la remesa'],
            ['comprobando', otrosLimpios.length > 0 ? 'Comprobar que Amazon los reconoce' : 'Comprobar que Amazon lo reconoce'],
            ['marcando', 'Marcarla como enviada y pasarla a Envíos'],
          ] as Array<[Fase, string]>
        ).map(([f, texto], i) => {
          const orden: Fase[] = ['guardando', 'comprobando', 'marcando']
          const hecho = ocupado && orden.indexOf(fase) > i
          const activo = fase === f
          return (
            <li key={f} className="flex items-center gap-2 text-[12px] text-[var(--ls-t2)]">
              <span className="flex h-[16px] w-[16px] shrink-0 items-center justify-center rounded-full border border-[var(--ls-linea2)] text-[10px] text-[var(--ls-t4)]">
                {hecho ? <Check className="h-[10px] w-[10px]" style={{ color: COLOR_ESTADO.verde }} strokeWidth={3} /> : activo ? <Loader2 className="h-[10px] w-[10px] animate-spin" /> : i + 1}
              </span>
              {texto}
            </li>
          )
        })}
      </ol>

      {error && (
        <div
          className="flex items-start gap-2 rounded-[10px] border border-[var(--ls-linea2)] bg-[var(--ls-sup2)] px-[10px] py-[8px] text-[12.5px] leading-[1.5] text-[var(--ls-t1)]"
          style={{ borderLeft: `3px solid ${COLOR_ESTADO.rojo}` }}
          role="alert"
        >
          <AlertTriangle className="mt-[2px] h-[14px] w-[14px] shrink-0" style={{ color: COLOR_ESTADO.rojo }} />
          <span className="whitespace-pre-line">{error}</span>
        </div>
      )}
      {noSePudoComprobar && (
        <div
          className="flex items-start gap-2 rounded-[10px] border border-[var(--ls-linea2)] bg-[var(--ls-sup2)] px-[10px] py-[8px] text-[12.5px] leading-[1.5] text-[var(--ls-t1)]"
          style={{ borderLeft: `3px solid ${COLOR_ESTADO.ambar}` }}
          role="alert"
        >
          <AlertTriangle className="mt-[2px] h-[14px] w-[14px] shrink-0" style={{ color: COLOR_ESTADO.ambar }} />
          <span>
            {noSePudoComprobar} Puedes marcarla igualmente: quedará enlazada con el número, pero su estado en Amazon no se seguirá solo.
          </span>
        </div>
      )}
    </Dialogo>
    </EnPortal>
  )
}
