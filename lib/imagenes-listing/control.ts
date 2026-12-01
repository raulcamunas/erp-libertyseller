/**
 * IMÁGENES DE LISTING · EL CONTROL DE TEXTOS POR CÓDIGO. PURO (se prueba en control.prueba.ts).
 * ============================================================================================
 * Lo que la IA hace mal aunque las instrucciones lo prohíban (visto con las castañuelas, el bombo, la chaira y el fuet, 1 dic 2026): frases de
 * ficha técnica o de cautela, comparativas con preguntas o contra «otras opciones», datos de relleno, «pieza izquierda / derecha», la marca impresa
 * en un titular, titulares telegrama. El servidor le pide a la IA que corrija solo lo que sale aquí (hasta 2 vueltas), como «Crear con IA» de SEO.
 */
import type { Plan } from './tipos'

export interface FalloDeTexto {
  ruta: string
  problema: string
}

const FRASES_VACIAS = [/la ficha indica/i, /seg[uú]n la ficha/i, /se aprecia/i, /puede variar/i, /no indicad[oa]/i, /sin nombre/i, /figura en/i,
  /\bconsulta\b/i, /\bcomprueba\b/i, /ten en cuenta/i, /aparece en la caja/i, /est[aá] impres[oa]/i]
const UNIDADES = /(\b(cm|mm|m|kg|g|ml|l|h|min|mah|w|v|años?|meses|horas?|litros?|gramos?|pulgadas?)\b|°|%|")/i
const ALTERNATIVA_VAGA = /(^(otr[oa]s?|opciones|alternativas?|cualquier)\b|gen[eé]ric|ilustrad|b[aá]sic|est[aá]ndar|convencional|pieza suelta|competencia|del mercado)/i
const CAMPOS_TITULAR = new Set(['titular', 'linea1', 'linea2', 'linea3'])
const NO_SON_TEXTO = new Set(['foto', 'caja', 'icono', 'texto_arriba', 'escena_en', 'generico_en'])

/** Todos los textos que se leen en las imágenes, con su ruta («foto5.filas[2].suyo») */
function* textos(valor: unknown, ruta: string): Generator<[string, string]> {
  if (typeof valor === 'string') {
    yield [ruta, valor]
  } else if (Array.isArray(valor)) {
    for (let i = 0; i < valor.length; i++) yield* textos(valor[i], `${ruta}[${i}]`)
  } else if (valor && typeof valor === 'object') {
    for (const [k, v] of Object.entries(valor)) if (!NO_SON_TEXTO.has(k) && !k.endsWith('_en')) yield* textos(v, ruta ? `${ruta}.${k}` : k)
  }
}

const palabrasDeMarca = (m: string) => (m.match(/[\p{L}\p{N}]+/gu) ?? []).filter((w) => w.length > 3 && !/^(colecci[oó]n|profesional|modelo|original)$/i.test(w))

export function controlarTextos(plan: Plan): FalloDeTexto[] {
  const fallos: FalloDeTexto[] = []
  const pon = (ruta: string, problema: string) => {
    if (!fallos.some((f) => f.ruta === ruta && f.problema === problema)) fallos.push({ ruta, problema })
  }
  const imagenes: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(plan)) if (/^(foto[2-7]|aplus[1-4])$/.test(k)) imagenes[k] = v

  // 1 · Frases de ficha técnica o de cautela
  for (const [ruta, t] of textos(imagenes, '')) {
    const f = FRASES_VACIAS.find((r) => r.test(t))
    if (f) pon(ruta, `«${t}» suena a ficha técnica o a cautela («${t.match(f)?.[0]}»): afírmalo o cámbialo por un beneficio`)
  }
  // 2 · La comparativa
  const f5 = plan.foto5
  if (f5) {
    if (ALTERNATIVA_VAGA.test((f5.ellos ?? '').trim())) pon('foto5.ellos', `«${f5.ellos}» es vago: pon la alternativa barata típica de la categoría con nombre concreto`)
    const vistos = new Map<string, number>()
    ;(f5.filas ?? []).forEach((r, i) => {
      for (const lado of ['nuestro', 'suyo'] as const) if (/[¿?]/.test(r[lado] ?? '')) pon(`foto5.filas[${i}].${lado}`, `«${r[lado]}» es una pregunta: tiene que ser una diferencia concreta`)
      const clave = (r.suyo ?? '').trim().toLowerCase()
      if (vistos.has(clave)) pon(`foto5.filas[${i}].suyo`, `«${r.suyo}» repite la fila ${vistos.get(clave)! + 1}: cada fila, una diferencia distinta`)
      else vistos.set(clave, i)
    })
  }
  // 3 · Datos de relleno: contar lo obvio (un número suelto pequeño sin unidad)
  for (const clave of ['foto3', 'aplus1'] as const) {
    ;(plan[clave]?.datos ?? []).forEach((d, i) => {
      const v = (d.valor ?? '').trim()
      if (/^\d{1,2}$/.test(v) && Number(v) <= 4 && !UNIDADES.test(d.etiqueta ?? '')) pon(`${clave}.datos[${i}]`, `«${v} · ${d.etiqueta}» es relleno: pon una cifra o un hecho que el comprador valore, o quita el dato`)
    })
  }
  // 4 · Partes y «lo que recibes»
  const partes = (plan.foto3?.etiquetas ?? []).map((q) => (q.texto ?? '').trim().toLowerCase())
  ;(plan.foto3?.etiquetas ?? []).forEach((q, i) => {
    if (/izquierd|derech/i.test(q.texto)) pon(`foto3.etiquetas[${i}].texto`, `«${q.texto}»: una parte no es «izquierda/derecha»: nombra una parte distinta del producto`)
    if (partes.filter((p) => p === (q.texto ?? '').trim().toLowerCase()).length > 1) pon(`foto3.etiquetas[${i}].texto`, `«${q.texto}» está repetida`)
  })
  ;(plan.foto7?.incluye ?? []).forEach((x, i) => {
    if (/izquierd|derech/i.test(x.pieza)) pon(`foto7.incluye[${i}].pieza`, `«${x.pieza}»: agrupa las piezas iguales, sin izquierda/derecha`)
  })
  // 5 · La marca impresa que no es la de venta, nunca en titulares ni en el sello
  const deVenta = new Set(palabrasDeMarca(plan.producto?.marca ?? '').map((w) => w.toLowerCase()))
  const otras = (plan.producto?.otras_marcas_impresas ?? []).filter((m) => m.trim() && !palabrasDeMarca(m).some((w) => deVenta.has(w.toLowerCase())))
  const revisarMarca = (ruta: string, t: string) => {
    for (const m of otras)
      for (const w of palabrasDeMarca(m))
        if (new RegExp(`(^|[^\\p{L}])${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|[^\\p{L}])`, 'iu').test(t)) pon(ruta, `«${t}» nombra «${m}», que no es la marca de venta (${plan.producto.marca}): fuera de titulares y sellos`)
  }
  for (const [ruta, t] of textos(imagenes, '')) if (CAMPOS_TITULAR.has(ruta.split('.').pop()!.replace(/\[\d+\]$/, ''))) revisarMarca(ruta, t)
  for (const [ruta, t] of textos(plan.marca?.sello ?? {}, 'marca.sello')) revisarMarca(ruta, t)
  // 6 · Titulares: ni telegramas ni párrafos
  for (const [clave, v] of Object.entries(imagenes)) {
    const t = (v as { titular?: string })?.titular
    if (t) {
      const n = t.trim().split(/\s+/).length
      if (n < 3 || n > 9) pon(`${clave}.titular`, `«${t}» tiene ${n} palabras: un titular va de 4 a 8`)
    }
  }
  return fallos
}
