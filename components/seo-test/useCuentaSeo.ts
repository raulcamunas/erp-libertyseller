'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { llamar } from '@/components/marketing-test/llamar'
import type { ConsultaAnterior, ConsultaGuardada, FichaGuardada, ProductoSeguido, PuntoDeEvolucion } from '@/lib/seo/datos'

export interface LecturaSeo {
  acceso: 'desconocido' | 'si' | 'no'
  error: string | null
  sincronizando: boolean
  periodoEnCurso: 'WEEK' | 'MONTH' | null
  fichaLeidaAt: string | null
  mesOk: string | null
  semanaOk: string | null
  /** Migración 299 lanzada: hay evolución, competencia y propuestas */
  mejoras?: boolean
  competenciaOk?: string | null
  competenciaError?: string | null
  competenciaEnCurso?: boolean
  periodosLeidos?: number
  /** El `desde` del mes y la semana que se enseñan (el que la lectura dio por terminado, no la semana a medias). null si aún no hay nada */
  periodoMostrado?: { WEEK: string | null; MONTH: string | null }
  /** Los ASIN para los que Amazon no da Brand Analytics (migración 332). [] sin la migración */
  asinsSinBa?: string[]
}

export interface DatosSeo {
  lectura: LecturaSeo
  productos: ProductoSeguido[]
  consultas: { MONTH: ConsultaGuardada[]; WEEK: ConsultaGuardada[] }
  /** Las búsquedas del periodo anterior al último, para comparar (vacío sin la migración 299 o sin dos periodos) */
  anteriores?: { MONTH: ConsultaAnterior[]; WEEK: ConsultaAnterior[] }
  evolucion?: PuntoDeEvolucion[]
  fichas: FichaGuardada[]
  /** El precio de cada producto en el catálogo de la cuenta (para descartar búsquedas que compran a otro precio) */
  precios?: Record<string, number | null>
  /** Las fichas cambiadas en Amazon desde aquí (la ventana de 30 días del SOP) */
  cambios?: Array<{ asin: string; aplicadaAt: string }>
  /** Las búsquedas marcadas a mano en la cuenta y país (migración 333): «No es nuestro producto» y «Sí es nuestro». Sin la migración, listas vacías y `disponible: false` */
  decisiones?: { ajenas: string[]; nuestras: string[]; disponible: boolean; /** Las marcas de la competencia en uso (migración 338) */ marcas?: Array<{ clave: string; texto: string; origen: string }> }
  /** Por ASIN, las búsquedas que su análisis con IA guardado da por ajenas (migración 370): la nota de tarjetas y selector las quita, como el editor */
  ajenasIa?: Record<string, string[]>
}

// Cada 15 s (antes 8): cada pregunta da un paso de lectura en el servidor y la base va justa
const ESPERA_MS = 15_000
const MAX_PREGUNTAS = 40

/**
 * Todo lo de una cuenta y país de SEO Test. Lo guardado se enseña al instante; si hay una lectura en marcha (o falta el primer informe), se vuelve a preguntar cada pocos segundos y la pantalla se
 * actualiza sola cuando Amazon termina.
 */
export function useCuentaSeo(cuentaId: string) {
  const [datos, setDatos] = useState<DatosSeo | null>(null)
  const [error, setError] = useState<string | null>(null)
  const generacion = useRef(0)

  /*
   * LO QUE LA PANTALLA SABE ANTES QUE EL SERVIDOR. La nota de las tarjetas y del selector sale de estos datos, cargados al entrar; el editor, en cambio, hace
   * el análisis con IA al abrir un producto y aplica cambios. Sin esto la lista se quedaba con la nota vieja (Daniella, 1 dic 2026: 97 en el editor y 52 en
   * el selector; 61 en dos productos ya cambiados). Se guardan aquí y se ponen encima de cada carga del servidor: las ajenas del análisis nuevo, y el texto
   * aplicado hasta que Amazon vuelva a leer la ficha.
   */
  const aplicadas = useRef(new Map<string, { textos: Partial<FichaGuardada>; at: number }>())
  const ajenasNuevas = useRef(new Map<string, string[]>())
  const conParches = useCallback((d: DatosSeo): DatosSeo => {
    if (aplicadas.current.size === 0 && ajenasNuevas.current.size === 0) return d
    const fichas = d.fichas.map((f) => {
      const p = aplicadas.current.get(f.asin)
      if (!p) return f
      // Ya se ha vuelto a leer de Amazon después de aplicar: manda la lectura
      if (Date.parse(f.leidaAt) > p.at) {
        aplicadas.current.delete(f.asin)
        return f
      }
      return { ...f, ...p.textos }
    })
    const ajenasIa = { ...(d.ajenasIa ?? {}) }
    for (const [asin, lista] of ajenasNuevas.current) ajenasIa[asin] = lista
    return { ...d, fichas, ajenasIa }
  }, [])
  const fichaAplicada = useCallback((asin: string, textos: Partial<FichaGuardada>) => {
    aplicadas.current.set(asin, { textos, at: Date.now() })
    setDatos((d) => (d ? conParches(d) : d))
  }, [conParches])
  const ajenasDelAnalisis = useCallback((asin: string, ajenas: string[]) => {
    ajenasNuevas.current.set(asin, ajenas)
    setDatos((d) => (d ? conParches(d) : d))
  }, [conParches])

  const cargar = useCallback(
    async (forzar: boolean) => {
      const mia = ++generacion.current
      const vigente = () => generacion.current === mia
      try {
        if (forzar) await llamar('/api/seo/cuenta', { metodo: 'POST', cuerpo: { cuenta: cuentaId, accion: 'actualizar' } })
        for (let i = 0; i < MAX_PREGUNTAS; i++) {
          if (!vigente()) return
          const d = await llamar<DatosSeo>(`/api/seo/cuenta?cuenta=${encodeURIComponent(cuentaId)}`)
          if (!vigente()) return
          setDatos(conParches(d))
          setError(null)
          // Con un error apuntado y nada en marcha no se vuelve a preguntar: la lectura no se reintenta hasta dentro de 30 minutos y la pantalla ya enseña el error (antes se quedaba
          // preguntando diez minutos con la ruedita, sin decir nada)
          const esperar = d.productos.length > 0 && d.lectura.acceso !== 'no' && !(d.lectura.error && !d.lectura.sincronizando) && (d.lectura.sincronizando || !d.lectura.mesOk || !d.lectura.semanaOk || !d.lectura.fichaLeidaAt)
          if (!esperar) return
          await new Promise((r) => setTimeout(r, ESPERA_MS))
        }
      } catch (e) {
        if (vigente()) setError(e instanceof Error ? e.message : 'No se ha podido cargar.')
      }
    },
    [cuentaId, conParches]
  )

  useEffect(() => {
    aplicadas.current.clear()
    ajenasNuevas.current.clear()
    setDatos(null)
    void cargar(false)
    return () => {
      generacion.current++
    }
  }, [cargar])

  return { datos, error, recargar: () => cargar(false), actualizar: () => cargar(true), fichaAplicada, ajenasDelAnalisis }
}
