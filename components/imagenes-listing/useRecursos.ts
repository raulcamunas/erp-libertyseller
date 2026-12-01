'use client'
/**
 * IMÁGENES DE LISTING · DE LO GUARDADO A LO QUE PINTAN LAS PLANTILLAS: qué foto es el producto (el render aprobado o el recorte real), los
 * accesorios de la principal, las miniaturas de cada pieza, los puntos del producto para las líneas y la escena elegida de cada foto.
 */
import { useEffect, useMemo, useState } from 'react'
import type { Diseno, EstadoDeEscena, FotoDelBanco, Plan, ProyectoCompleto } from '@/lib/imagenes-listing/tipos'
import { claveMini, type ImagenLista, type Recursos } from './Plantillas'
import { esAlargado, inclinada, miniatura, nitida, puntosDelProducto } from './procesado'

/** La foto del banco a la que se refiere un nombre del plan («f1ab2», «f1ab2.jpg»…) */
export const buscarFoto = (fotos: FotoDelBanco[], n: string | undefined | null) => (n ? fotos.find((f) => n === f.id || n.includes(f.id)) : undefined)

/** El plan con las fotos de las piezas apuntando a la foto del banco (la IA a veces añade la extensión) */
export function normalizarPlan(plan: Plan, fotos: FotoDelBanco[]): Plan {
  const principal = buscarFoto(fotos, plan.foto1.principal) ?? fotos[0]
  return {
    ...plan,
    foto3: { ...plan.foto3, etiquetas: (plan.foto3.etiquetas ?? []).map((q) => ({ ...q, foto: (buscarFoto(fotos, q.foto) ?? principal)?.id ?? q.foto })) },
  }
}

const elegidaDe = (e: EstadoDeEscena | undefined) => (e && e.elegida ? e.intentos.find((i) => i.ruta === e.elegida) : undefined)

export function useRecursos(datos: ProyectoCompleto | null, enlaces: Record<string, string>, plan: Plan | null, diseno: Diseno | null): Recursos | null {
  const fotos = datos?.proyecto.fotos ?? []
  const escenas = datos?.escenas ?? {}
  // Lo que cambia las imágenes (no los textos): así escribir en el editor no vuelve a calcular nada
  const firma = JSON.stringify({
    f: fotos.map((f) => f.id), p: plan?.foto1, et: (plan?.foto3.etiquetas ?? []).map((q) => [q.foto, q.caja]), tipos: plan?.fotos.map((x) => [x.archivo, x.tipo]),
    e: Object.values(escenas).map((e) => e && [e.clave, e.elegida, e.aprobado, e.estado]), inc: diseno?.inclinarAlargados, marca: plan?.producto.marca ?? datos?.proyecto.marca,
    l: Object.keys(enlaces).length, logo: datos?.proyecto.logo?.ruta,
  })
  const [recursos, setRecursos] = useState<Recursos | null>(null)
  const entrada = useMemo(() => ({ datos, enlaces, plan, diseno }), [firma]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const { datos: d, enlaces: L, plan: pl, diseno: ds } = entrada
    if (!d || !pl || !d.proyecto.fotos.length) {
      setRecursos(null)
      return
    }
    let vivo = true
    ;(async () => {
      const fs = d.proyecto.fotos
      const esc = d.escenas
      const principal = buscarFoto(fs, pl.foto1.principal) ?? fs[0]
      const tipoDe = (f: FotoDelBanco) => pl.fotos.find((x) => x.archivo === f.id || x.archivo.includes(f.id))?.tipo ?? 'producto'
      // Una foto real recortada sale ampliada y enfocada (si es pequeña): ocupa media imagen de 2000 px
      const recorte = async (f: FotoDelBanco): Promise<ImagenLista> => {
        const base = { url: L[f.rutaRecorte], ancho: f.anchoRecorte || f.ancho, alto: f.altoRecorte || f.alto }
        const n = base.url ? await nitida(base.url, base.ancho, base.alto).catch(() => base) : base
        return { ...n, render: false }
      }
      const deRender = (e: EstadoDeEscena | undefined): ImagenLista | null => {
        const i = elegidaDe(e)
        if (!e || !i || !L[i.ruta]) return null
        return { url: L[i.ruta], ancho: i.ancho ?? e.ancho ?? 1000, alto: i.alto ?? e.alto ?? 1000, render: true }
      }
      const render = esc.render?.aprobado ? deRender(esc.render) : null
      const recto = render ?? (await recorte(principal))
      const heroe = ds?.inclinarAlargados && esAlargado(recto.ancho, recto.alto) ? { ...(await inclinada(recto.url, recto.render)), render: recto.render } : recto

      const extras: ImagenLista[] = []
      for (const f of pl.foto1.extras.map((n) => buscarFoto(fs, n)).filter((f): f is FotoDelBanco => !!f && f.id !== principal.id).slice(0, 2)) {
        const er = esc[`render-${f.id}`]
        const r = er?.aprobado ? deRender(er) : null
        if (r) extras.push(r)
        // Un envase cuyo render no se aprobó no sale (junto al render del producto queda feo); sin render intentado, sale su foto
        else if (!(tipoDe(f) === 'envase' && er?.estado === 'lista')) extras.push(await recorte(f))
      }

      const urlPieza = L[principal.rutaRecorte]
      const puntos = urlPieza ? await puntosDelProducto(urlPieza, false).catch(() => null) : null
      const piezaNitida = urlPieza ? await nitida(urlPieza, principal.anchoRecorte || principal.ancho, principal.altoRecorte || principal.alto).catch(() => null) : null
      const minis: Record<string, string> = {}
      await Promise.all((pl.foto3.etiquetas ?? []).map(async (q) => {
        const f = buscarFoto(fs, q.foto) ?? principal
        const u = L[f.ruta]
        if (u && Array.isArray(q.caja) && q.caja.length === 4) minis[claveMini(f.id, q.caja)] = await miniatura(u, q.caja).catch(() => '')
      }))

      const url = (clave: string) => {
        const i = elegidaDe(esc[clave])
        return i ? L[i.ruta] : undefined
      }
      const pasos = elegidaDe(esc.pasos)?.partes?.map((r) => L[r])
      if (!vivo) return
      setRecursos({
        heroe, heroeRecto: recto, extras,
        pieza: urlPieza ? { url: piezaNitida?.url ?? urlPieza, ancho: piezaNitida?.ancho ?? (principal.anchoRecorte || principal.ancho), alto: piezaNitida?.alto ?? (principal.altoRecorte || principal.alto), puntos, caja: principal.cajaRecorte ?? [0, 0, 1, 1], foto: principal.id } : null,
        minis,
        escenas: { foto2: url('foto2'), foto4: url('foto4'), pasos, aplus3: url('aplus3'), generico: url('generico') },
        marca: pl.producto.marca || d.proyecto.marca,
        logo: d.proyecto.logo && L[d.proyecto.logo.ruta] ? { url: L[d.proyecto.logo.ruta], ancho: d.proyecto.logo.ancho, alto: d.proyecto.logo.alto, vector: d.proyecto.logo.vector } : null,
      })
    })().catch(() => undefined)
    return () => { vivo = false }
  }, [entrada])

  return recursos
}
