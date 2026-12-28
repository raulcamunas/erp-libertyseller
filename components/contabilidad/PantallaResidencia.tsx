'use client'

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent as EventoPuntero } from 'react'
import { ChevronLeft, ChevronRight, Eraser, Loader2 } from 'lucide-react'
import { BOTON, COLOR_ESTADO, TARJETA, TEXTO, TIPO, TITULO } from '@/lib/estilo/denso'
import { LIMITE, hoyLocal, margen, resumir, semanaISO, semanasDelAnio, sumarDias, type Pais, type Recuento } from '@/lib/residencia/calculo'

/**
 * CONTADOR RESIDENCIA. Un calendario por semanas donde se pinta dónde pasa cada día quien mira: Dubái, España, viaje (cuenta en los dos) u otro país.
 * Se elige el pincel y se pincha o se arrastra sobre los días; el número de semana pinta la semana entera. Lo pasado (hoy incluido) cuenta como
 * REAL y lo que viene como PLAN, para ver con tiempo cuántos días quedan en España y cuántos faltan en Dubái (lib/residencia/calculo.ts).
 *
 * Se guarda solo al soltar el ratón; si falla, se queda en cola y se reintenta. Se relee al volver a la pestaña (por si se apuntó desde otro sitio)
 * y «hoy» cambia solo a medianoche.
 */

type Pincel = Pais | null

const COLOR: Record<'ES' | 'AE' | 'OTRO', string> = { ES: COLOR_ESTADO.ambar, AE: COLOR_ESTADO.cian, OTRO: COLOR_ESTADO.gris }
const NOMBRE: Record<Pais, string> = { AE: 'Dubái', ES: 'España', ES_AE: 'Viaje', OTRO: 'Otro país' }
const AYUDA: Record<Pais, string> = {
  AE: 'Día en Dubái',
  ES: 'Día en España',
  ES_AE: 'Día de viaje entre España y Dubái: cuenta en los dos',
  OTRO: 'Otro país: no cuenta ni en España ni en Dubái',
}
const PINCELES: Pais[] = ['AE', 'ES', 'ES_AE', 'OTRO']
const MESES = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic']
const MESES_LARGO = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']
const DIAS_SEMANA = ['L', 'M', 'X', 'J', 'V', 'S', 'D']
const COLUMNAS = '58px repeat(7, minmax(0, 1fr)) 64px'

const mezcla = (color: string, pct: number) => `color-mix(in srgb, ${color} ${pct}%, transparent)`
const fechaLarga = (f: string) => `${Number(f.slice(8))} de ${MESES_LARGO[Number(f.slice(5, 7)) - 1]} de ${f.slice(0, 4)}`

/** Lo pasado, relleno; lo planificado, más claro y con borde de rayas */
function pintura(p: Pais | undefined, real: boolean): CSSProperties {
  if (!p) return {}
  const pct = real ? 58 : 20
  if (p === 'ES_AE') {
    return {
      background: `linear-gradient(135deg, ${mezcla(COLOR.ES, pct)} 0 50%, ${mezcla(COLOR.AE, pct)} 50% 100%)`,
      ...(real ? {} : { borderStyle: 'dashed', borderColor: mezcla(COLOR.AE, 70) }),
    }
  }
  const c = COLOR[p]
  return { background: mezcla(c, pct), ...(real ? {} : { borderStyle: 'dashed', borderColor: mezcla(c, 75) }) }
}

function Muestra({ pais, grande = false }: { pais: Pais; grande?: boolean }) {
  const lado = grande ? 'h-3 w-3' : 'h-2 w-2'
  return <span aria-hidden className={`${lado} shrink-0 rounded-[3px]`} style={pintura(pais, true)} />
}

export function PantallaResidencia() {
  const [hoy, setHoy] = useState(() => hoyLocal())
  const [anio, setAnio] = useState(() => Number(hoyLocal().slice(0, 4)))
  const [dias, setDias] = useState<Map<string, Pais>>(() => new Map())
  const [cargando, setCargando] = useState(true)
  const [errorCarga, setErrorCarga] = useState<string | null>(null)
  const [pincel, setPincel] = useState<Pincel>('AE')
  const [guardado, setGuardado] = useState<{ estado: 'ok' | 'guardando' } | { estado: 'error'; mensaje: string }>({ estado: 'ok' })

  const diasRef = useRef(dias)
  diasRef.current = dias
  const pendiente = useRef(new Map<string, Pais | null>())
  /** El trazo en curso: pinta del día donde se empezó al día bajo el ratón (un rango seguido, como al elegir fechas), sobre cómo estaba todo al empezar */
  const trazo = useRef<{ valor: Pais | null; inicio: string; base: Map<string, Pais>; desde: string; hasta: string } | null>(null)
  const cola = useRef<Promise<void>>(Promise.resolve())
  const filaHoy = useRef<HTMLDivElement>(null)
  const yaCentrado = useRef<number | null>(null)

  // «Hoy» cambia solo a medianoche (lo de ayer pasa de plan a real)
  useEffect(() => {
    const t = setInterval(() => setHoy(hoyLocal()), 60_000)
    return () => clearInterval(t)
  }, [])

  // El año entero, el anterior (los 12 meses de Dubái) y la primera semana del siguiente
  const rango = useMemo(() => {
    const desde = [`${anio - 1}-01-01`, sumarDias(hoy, -366)].sort()[0]
    const hasta = [`${anio + 1}-01-10`, hoy].sort()[1]
    return { desde, hasta }
  }, [anio, hoy])

  const cargar = useCallback(
    async (silencioso = false) => {
      // Con cambios sin guardar o a mitad de un trazo no se relee: pisaría lo que se está pintando
      if (pendiente.current.size > 0 || trazo.current) return
      const { desde, hasta } = rango
      if (!silencioso) setCargando(true)
      try {
        const r = await fetch(`/api/residencia?desde=${desde}&hasta=${hasta}`, { cache: 'no-store' })
        const j = (await r.json().catch(() => ({}))) as { dias?: { fecha: string; pais: Pais }[]; error?: string }
        if (!r.ok) throw new Error(j.error ?? 'No se han podido leer los días')
        setDias((antes) => {
          const m = new Map(antes)
          for (const k of [...m.keys()]) if (k >= desde && k <= hasta) m.delete(k)
          for (const d of j.dias ?? []) m.set(d.fecha, d.pais)
          for (const [k, v] of pendiente.current) {
            if (v) m.set(k, v)
            else m.delete(k)
          }
          return m
        })
        setErrorCarga(null)
      } catch (e) {
        setErrorCarga(e instanceof Error ? e.message : String(e))
      } finally {
        setCargando(false)
      }
    },
    [rango]
  )

  useEffect(() => {
    void cargar()
  }, [cargar])

  useEffect(() => {
    const alVolver = () => {
      if (document.visibilityState === 'visible') void cargar(true)
    }
    document.addEventListener('visibilitychange', alVolver)
    window.addEventListener('focus', alVolver)
    return () => {
      document.removeEventListener('visibilitychange', alVolver)
      window.removeEventListener('focus', alVolver)
    }
  }, [cargar])

  // Se guarda en orden (un guardado detrás de otro): dos trazos rápidos sobre el mismo día no se pisan
  const guardar = useCallback(() => {
    cola.current = cola.current.then(async () => {
      if (pendiente.current.size === 0) return
      const lote = [...pendiente.current].map(([fecha, pais]) => ({ fecha, pais }))
      pendiente.current.clear()
      setGuardado({ estado: 'guardando' })
      try {
        const r = await fetch('/api/residencia', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ dias: lote }) })
        const j = (await r.json().catch(() => ({}))) as { error?: string }
        if (!r.ok) throw new Error(j.error ?? 'No se ha podido guardar')
        setGuardado(pendiente.current.size > 0 ? { estado: 'guardando' } : { estado: 'ok' })
      } catch (e) {
        // A la cola otra vez, sin pisar lo que se haya pintado después
        for (const d of lote) if (!pendiente.current.has(d.fecha)) pendiente.current.set(d.fecha, d.pais)
        setGuardado({ estado: 'error', mensaje: e instanceof Error ? e.message : String(e) })
      }
    })
  }, [])

  const aplicar = useCallback((fechas: readonly string[], valor: Pais | null) => {
    const m = new Map(diasRef.current)
    let cambia = false
    for (const f of fechas) {
      if ((m.get(f) ?? null) === valor) continue
      if (valor) m.set(f, valor)
      else m.delete(f)
      pendiente.current.set(f, valor)
      cambia = true
    }
    if (cambia) {
      diasRef.current = m
      setDias(m)
    }
  }, [])

  // El trazo acaba al soltar, esté donde esté el ratón: entonces se apunta lo que ha cambiado y se guarda
  useEffect(() => {
    const soltar = () => {
      const t = trazo.current
      if (!t) return
      trazo.current = null
      for (let f = t.desde; f <= t.hasta; f = sumarDias(f, 1)) {
        const antes = t.base.get(f) ?? null
        const ahora = diasRef.current.get(f) ?? null
        if (antes !== ahora) pendiente.current.set(f, ahora)
      }
      guardar()
    }
    window.addEventListener('pointerup', soltar)
    window.addEventListener('pointercancel', soltar)
    return () => {
      window.removeEventListener('pointerup', soltar)
      window.removeEventListener('pointercancel', soltar)
    }
  }, [guardar])

  const fechaBajo = (x: number, y: number) => (document.elementFromPoint(x, y) as HTMLElement | null)?.closest<HTMLElement>('[data-fecha]')?.dataset.fecha

  const empezar = (e: EventoPuntero) => {
    if (e.button !== 0) return
    const f = (e.target as HTMLElement).closest<HTMLElement>('[data-fecha]')?.dataset.fecha
    if (!f) return
    e.preventDefault()
    // Si el primer día ya es de ese país, el trazo borra (pinchar otra vez quita)
    const valor = pincel !== null && diasRef.current.get(f) === pincel ? null : pincel
    trazo.current = { valor, inicio: f, base: new Map(diasRef.current), desde: f, hasta: f }
    pintarHasta(f)
  }
  const pintarHasta = (f: string) => {
    const t = trazo.current
    if (!t) return
    const [a, b] = f < t.inicio ? [f, t.inicio] : [t.inicio, f]
    if (a < t.desde) t.desde = a
    if (b > t.hasta) t.hasta = b
    const m = new Map(t.base)
    for (let d = a; d <= b; d = sumarDias(d, 1)) {
      if (t.valor) m.set(d, t.valor)
      else m.delete(d)
    }
    diasRef.current = m
    setDias(m)
  }
  const mover = (e: EventoPuntero) => {
    if (!trazo.current) return
    const f = fechaBajo(e.clientX, e.clientY)
    if (f) pintarHasta(f)
  }
  const pintarSemana = (semana: readonly string[]) => {
    const valor = pincel !== null && semana.every((f) => diasRef.current.get(f) === pincel) ? null : pincel
    aplicar(semana, valor)
    guardar()
  }

  const semanas = useMemo(() => semanasDelAnio(anio), [anio])
  const r = useMemo(() => resumir(dias, anio, hoy), [dias, anio, hoy])
  const anioActual = Number(hoy.slice(0, 4))

  // Al abrir el año en curso, la semana de hoy a la vista
  useEffect(() => {
    if (cargando || anio !== anioActual || yaCentrado.current === anio) return
    yaCentrado.current = anio
    filaHoy.current?.scrollIntoView({ block: 'center' })
  }, [cargando, anio, anioActual])

  const mitad = Math.ceil(semanas.length / 2)
  const bloques = [semanas.slice(0, mitad), semanas.slice(mitad)]

  const fila = (semana: string[]) => {
    const primeroDeMes = semana.find((f) => f.endsWith('-01') && f.startsWith(String(anio)))
    const tieneHoy = semana.includes(hoy)
    const es = semana.filter((f) => f.startsWith(String(anio)) && (dias.get(f) === 'ES' || dias.get(f) === 'ES_AE')).length
    const ae = semana.filter((f) => f.startsWith(String(anio)) && (dias.get(f) === 'AE' || dias.get(f) === 'ES_AE')).length
    return (
      <div key={semana[0]} ref={tieneHoy ? filaHoy : undefined} className="grid h-[30px] items-stretch gap-[3px]" style={{ gridTemplateColumns: COLUMNAS }}>
        <div className="flex items-center gap-1.5 pr-1">
          <span className={`w-[26px] ${TIPO.xs} ${TEXTO.t2}`}>{primeroDeMes ? MESES[Number(primeroDeMes.slice(5, 7)) - 1] : ''}</span>
          <button
            type="button"
            onClick={() => pintarSemana(semana)}
            title={pincel ? `Toda la semana: ${NOMBRE[pincel]}` : 'Borrar la semana entera'}
            className={`rounded-[4px] px-1 text-[11px] tabular-nums ${TEXTO.t4} hover:bg-[var(--ls-sup3)] hover:text-[var(--ls-t1)]`}
          >
            S{semanaISO(semana[0])}
          </button>
        </div>
        {semana.map((f) => {
          const p = dias.get(f)
          const real = f <= hoy
          const fuera = !f.startsWith(String(anio))
          const esHoy = f === hoy
          return (
            <div
              key={f}
              // Sin transición (ni la global de globals.css): al arrastrar, el color tiene que salir en el momento
              data-fecha={f}
              title={`${fechaLarga(f)} · ${p ? NOMBRE[p] : 'Sin apuntar'}${p && !real ? ' (plan)' : ''}${esHoy ? ' · hoy' : ''}`}
              className={`flex cursor-pointer items-center justify-center rounded-[4px] border border-transparent text-[11px] tabular-nums ${
                p ? TEXTO.t1 : real && !fuera ? 'bg-[var(--ls-sup2)] text-[var(--ls-t3)]' : 'text-[var(--ls-t4)] hover:bg-[var(--ls-sup2)]'
              } ${fuera ? 'opacity-35' : ''} ${esHoy ? 'font-semibold' : ''}`}
              style={{ ...pintura(p, real), touchAction: 'none', transition: 'none', ...(esHoy ? { boxShadow: 'inset 0 0 0 2px var(--ls-acc)' } : {}) }}
            >
              {Number(f.slice(8))}
            </div>
          )
        })}
        <div className={`flex items-center justify-end gap-2 text-[11px] tabular-nums ${TEXTO.t3}`}>
          {es > 0 && (
            <span className="inline-flex items-center gap-1" title={`${es} en España esta semana`}>
              <Muestra pais="ES" />
              {es}
            </span>
          )}
          {ae > 0 && (
            <span className="inline-flex items-center gap-1" title={`${ae} en Dubái esta semana`}>
              <Muestra pais="AE" />
              {ae}
            </span>
          )}
        </div>
      </div>
    )
  }

  return (
    <div className="flex min-w-0 flex-col gap-3">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h1 className={TITULO.pantalla}>Contador de residencia</h1>
          <p className={`${TITULO.entradilla} mt-[2px] max-w-[90ch]`}>
            Apunta dónde pasas cada día. Lo que ya ha pasado cuenta como real y lo que viene como plan, para ver con tiempo cuántos días te quedan en España
            y cuántos te faltan en Dubái.
          </p>
        </div>
        <div className="flex items-center gap-1.5">
          <button type="button" aria-label="Año anterior" onClick={() => setAnio((a) => a - 1)} className={`${BOTON.base} ${BOTON.secundario} ${BOTON.alto} px-2`}>
            <ChevronLeft className="h-3.5 w-3.5" />
          </button>
          <span className={`w-[52px] text-center ${TIPO.l} ${TIPO.num} ${TEXTO.t1}`}>{anio}</span>
          <button type="button" aria-label="Año siguiente" onClick={() => setAnio((a) => a + 1)} className={`${BOTON.base} ${BOTON.secundario} ${BOTON.alto} px-2`}>
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => {
              if (anio !== anioActual) {
                yaCentrado.current = null
                setAnio(anioActual)
              } else filaHoy.current?.scrollIntoView({ block: 'center', behavior: 'smooth' })
            }}
            className={`${BOTON.base} ${BOTON.secundario} ${BOTON.alto}`}
          >
            Hoy
          </button>
        </div>
      </div>

      <div className="grid gap-3 md:grid-cols-2">
        <TarjetaPais pais="ES" nombre="España" regla="Como mucho 183 días en el año" recuento={r.es} anio={anio} />
        <TarjetaPais pais="AE" nombre="Dubái" regla="Al menos 183 días" recuento={r.ae} anio={anio} extra={`Últimos 12 meses hasta hoy: ${r.aeUltimos12} días`} />
      </div>

      <div className={`flex flex-wrap items-center gap-x-5 gap-y-1 ${TIPO.s} ${TEXTO.t3}`}>
        <span style={r.sinApuntar > 0 ? { color: COLOR_ESTADO.ambar } : undefined}>
          {hoy < `${anio}-01-01`
            ? `${anio} aún no ha empezado: todo lo que apuntes es plan`
            : r.sinApuntar > 0
              ? `${r.sinApuntar} ${r.sinApuntar === 1 ? 'día ya pasado' : 'días ya pasados'} de ${anio} sin apuntar`
              : `Todo lo pasado de ${anio} está apuntado`}
        </span>
        {r.otro.total > 0 && <span>Otro país: {r.otro.total}</span>}
        <span>
          {anio} tiene {r.diasDelAnio} días
        </span>
      </div>

      <div className={`${TARJETA.base} flex flex-wrap items-center gap-2 px-[10px] py-2`}>
        <span className={TITULO.rotulo}>Pincel</span>
        {PINCELES.map((p) => (
          <button
            key={p}
            type="button"
            title={AYUDA[p]}
            onClick={() => setPincel(p)}
            aria-pressed={pincel === p}
            className={`${BOTON.base} ${BOTON.secundario} ${BOTON.alto} ${pincel === p ? '!border-[var(--ls-linea2)] !bg-[var(--ls-sup3)] !text-[var(--ls-t1)]' : ''}`}
          >
            <Muestra pais={p} grande />
            {NOMBRE[p]}
          </button>
        ))}
        <button
          type="button"
          title="Quitar el país de los días"
          onClick={() => setPincel(null)}
          aria-pressed={pincel === null}
          className={`${BOTON.base} ${BOTON.secundario} ${BOTON.alto} ${pincel === null ? '!border-[var(--ls-linea2)] !bg-[var(--ls-sup3)] !text-[var(--ls-t1)]' : ''}`}
        >
          <Eraser className="h-3.5 w-3.5" />
          Borrar
        </button>
        <span className={`${TIPO.s} ${TEXTO.t4} max-md:hidden`}>Pincha un día o arrastra del primero al último · el número de semana la pinta entera</span>
        <span className={`ml-auto flex items-center gap-1.5 ${TIPO.s}`}>
          {guardado.estado === 'guardando' && (
            <span className={`inline-flex items-center gap-1 ${TEXTO.t3}`}>
              <Loader2 className="h-3 w-3 animate-spin" /> Guardando…
            </span>
          )}
          {guardado.estado === 'ok' && !cargando && !errorCarga && <span className={TEXTO.t4}>Guardado</span>}
          {guardado.estado === 'error' && (
            <>
              <span style={{ color: COLOR_ESTADO.rojo }}>{guardado.mensaje}</span>
              <button type="button" onClick={guardar} className={`${BOTON.base} ${BOTON.secundario}`}>
                Reintentar
              </button>
            </>
          )}
        </span>
      </div>

      {errorCarga && (
        <div className={`${TARJETA.base} flex items-center justify-between gap-3 px-[10px] py-2 ${TIPO.s}`} style={{ color: COLOR_ESTADO.rojo }}>
          {errorCarga}
          <button type="button" onClick={() => void cargar()} className={`${BOTON.base} ${BOTON.secundario}`}>
            Reintentar
          </button>
        </div>
      )}

      <div className={`${TARJETA.base} relative select-none p-[10px]`} onPointerDown={empezar} onPointerMove={mover}>
        {cargando && (
          <div className="absolute inset-0 z-10 grid place-items-center rounded-[6px] bg-[var(--ls-sup)]/70">
            <Loader2 className={`h-4 w-4 animate-spin ${TEXTO.t3}`} />
          </div>
        )}
        <div className="grid gap-x-6 gap-y-[3px] xl:grid-cols-2">
          {bloques.map((b, i) => (
            <div key={i} className="flex min-w-0 flex-col gap-[3px]">
              <div className="grid h-5 items-center gap-[3px]" style={{ gridTemplateColumns: COLUMNAS }}>
                <span />
                {DIAS_SEMANA.map((d) => (
                  <span key={d} className={`text-center ${TIPO.xs} ${TEXTO.t4}`}>
                    {d}
                  </span>
                ))}
                <span className={`text-right ${TIPO.xs} ${TEXTO.t4}`}>Semana</span>
              </div>
              {b.map(fila)}
            </div>
          ))}
        </div>
      </div>

      <p className={`${TIPO.s} ${TEXTO.t4} max-w-[110ch]`}>
        En España, pasar de 183 días en el año natural te hace residente fiscal. En Dubái, el certificado de residencia pide 183 días en 12 meses seguidos
        (90 si tienes residencia y casa o trabajo allí). Los días de viaje cuentan en los dos países.
      </p>
    </div>
  )
}

function TarjetaPais({ pais, nombre, regla, recuento, anio, extra }: { pais: 'ES' | 'AE'; nombre: string; regla: string; recuento: Recuento; anio: number; extra?: string }) {
  const { dias, bien } = margen(pais, recuento.total)
  const escala = Math.max(LIMITE, recuento.total)
  const ancho = (n: number) => `${(n / escala) * 100}%`
  const estado =
    pais === 'ES'
      ? bien
        ? { texto: dias === 0 ? 'Llegas justo a 183: ni un día más en España' : `Te ${dias === 1 ? 'queda 1 día' : `quedan ${dias} días`} en España en ${anio}`, color: dias <= 15 ? COLOR_ESTADO.ambar : undefined }
        : { texto: `Te pasas por ${-dias} ${dias === -1 ? 'día' : 'días'}: serías residente fiscal en España`, color: COLOR_ESTADO.rojo }
      : bien
        ? { texto: `183 días cumplidos en ${anio}`, color: COLOR_ESTADO.verde }
        : { texto: `Te ${dias === 1 ? 'falta 1 día' : `faltan ${dias} días`} para los 183`, color: undefined }
  return (
    <div className={`${TARJETA.base} flex flex-col gap-2 px-3 py-[10px]`}>
      <div className="flex items-center gap-2">
        <Muestra pais={pais} grande />
        <span className={`${TIPO.l} ${TEXTO.t1}`}>{nombre}</span>
        <span className={`ml-auto ${TIPO.s} ${TEXTO.t4}`}>{regla}</span>
      </div>
      <div className="flex items-baseline gap-1.5">
        <span className={`text-[26px] font-semibold leading-none tabular-nums ${TEXTO.t1}`}>{recuento.total}</span>
        <span className={`${TIPO.m} ${TEXTO.t3}`}>/ {LIMITE} días</span>
        <span className={`ml-auto ${TIPO.s} ${TIPO.num} ${TEXTO.t3}`}>
          Real {recuento.real} · Plan {recuento.plan}
        </span>
      </div>
      <div className="relative h-2 overflow-hidden rounded-full bg-[var(--ls-sup3)]">
        <div className="absolute inset-y-0 left-0" style={{ width: ancho(recuento.real), background: mezcla(COLOR[pais], 85) }} />
        <div className="absolute inset-y-0" style={{ left: ancho(recuento.real), width: ancho(recuento.plan), background: mezcla(COLOR[pais], 32) }} />
        {recuento.total > LIMITE && <div className="absolute inset-y-0 w-[2px]" style={{ left: ancho(LIMITE), background: 'var(--ls-t1)' }} />}
      </div>
      <div className={`flex flex-wrap items-center justify-between gap-x-3 ${TIPO.s}`}>
        <span className={estado.color ? '' : TEXTO.t2} style={estado.color ? { color: estado.color } : undefined}>
          {estado.texto}
        </span>
        {extra && <span className={TEXTO.t3}>{extra}</span>}
      </div>
    </div>
  )
}
