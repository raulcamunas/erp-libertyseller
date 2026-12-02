/**
 * IMÁGENES DE LISTING · LOS TIPOS COMUNES (servidor y navegador). PURO.
 * ======================================================================
 * Un PROYECTO es un producto: su banco de fotos, el texto que se sepa de él (descripciones, manuales, la ficha…), el PLAN que escribe la IA (textos,
 * identidad, escenas), las ESCENAS que genera la IA de imagen y el DISEÑO, que es lo que se toca en el editor sin gastar IA (tipografías, colores,
 * estilos de cada pieza). Todo vive en Storage (bucket privado `imagenes-listing`, sin migración): ver lib/imagenes-listing/servidor.ts.
 *
 * El motor se probó fuera del ERP el 1 dic 2026 (castañuelas, bombo, chaira, fuet): ~/Dev/imagenes-ia/generador. Este es el mismo motor, dentro.
 */
import type { EstadoDeTraduccion, Idioma, TextosDeIdioma } from './idiomas'

export type TipoDeFoto = 'producto' | 'accesorio' | 'envase' | 'texto' | 'otro'

/** Una foto del banco: la original optimizada y su recorte (sin el fondo blanco, con transparencia) */
export interface FotoDelBanco {
  id: string
  nombre: string
  /** Rutas en Storage */
  ruta: string
  rutaRecorte: string
  ancho: number
  alto: number
  /** El recorte, ya sin el borde blanco: sus medidas (para colocar los círculos de detalle) */
  anchoRecorte: number
  altoRecorte: number
  /** Tenía fondo blanco (si no, el recorte es la foto entera) */
  recortada: boolean
  /** Dónde cae el recorte dentro de la foto original, en fracciones [x0, y0, x1, y1] (las cajas del plan van sobre la original) */
  cajaRecorte?: [number, number, number, number]
  subida: string
}

export interface Icono {
  icono: string
}

/** Lo que escribe la IA. Los nombres de campo son los del motor probado (generador3): no se cambian sin cambiar el esquema y el control de textos */
export interface Plan {
  fotos: Array<{ archivo: string; tipo: TipoDeFoto; que_muestra: string }>
  producto: {
    nombre: string
    marca: string
    que_es: string
    hechos: string[]
    comprador: string
    dudas_del_comprador: string[]
    producto_en: string
    como_se_usa_en: string
    errores_de_uso_en: string
    bodegon_en: string
    otras_marcas_impresas: string[]
  }
  marca: {
    pareja: string
    titulos_en_mayusculas: boolean
    colores: { oscuro: string; acento: string; claro: string }
    estilo_foto_en: string
    tono: string
    sello: { linea1: string; linea2: string; linea3: string }
  }
  foto1: { principal: string; extras: string[] }
  foto2: { titular: string; subtitulo: string; beneficios: Array<{ icono: string; titulo: string; texto: string }>; escena_en: string; texto_arriba: boolean }
  foto3: {
    titular: string
    subtitulo: string
    etiquetas: Array<{ texto: string; detalle: string; foto: string; caja: number[] }>
    datos: Array<{ icono: string; valor: string; etiqueta: string }>
  }
  foto4: { titular: string; subtitulo: string; claves: Array<{ icono: string; texto: string }>; escena_en: string; texto_arriba: boolean }
  foto5: { titular: string; subtitulo: string; nosotros: string; ellos: string; filas: Array<{ nuestro: string; detalle: string; suyo: string }>; generico_en: string }
  foto6: { titular: string; subtitulo: string; pasos: Array<{ titulo: string; texto: string; escena_en: string }> }
  foto7: { titular: string; subtitulo: string; incluye: Array<{ cantidad: string; pieza: string; para_que: string }>; ideal_para: string[] }
  aplus1: { titular: string; subtitulo: string; datos: Array<{ valor: string; etiqueta: string }> }
  aplus2: { titular: string; pilares: Array<{ titulo: string; icono: string; texto: string }> }
  aplus3: { titular: string; texto: string; puntos: string[]; escena_en: string }
  aplus4: { titular: string; preguntas: Array<{ pregunta: string; respuesta: string }> }
}

/** Las escenas que genera la IA de imagen. `render` = la foto principal en estudio; `render-<foto>` = un accesorio o envase en estudio */
export type ClaveDeEscena = 'render' | 'foto2' | 'foto4' | 'pasos' | 'aplus3' | 'generico' | `render-${string}`

export interface IntentoDeEscena {
  n: number
  ruta: string
  /** 'intento' (con personas si la escena las lleva) o 'bodegon' (la versión sin personas) */
  tipo: 'intento' | 'bodegon'
  calidad: 'low' | 'medium' | 'high'
  nota: number | null
  ok: boolean
  problemas: string[]
  /** Pasos: las tres viñetas cortadas */
  partes?: string[]
  /** Medidas de la imagen guardada (el render, ya recortado al producto) */
  ancho?: number
  alto?: number
}

export interface EstadoDeEscena {
  clave: ClaveDeEscena
  estado: 'generando' | 'lista' | 'error'
  inicio: string
  fin?: string
  error?: string
  /** Lo que pidió una persona para esta escena (se suma a la del plan) */
  instruccion?: string
  intentos: IntentoDeEscena[]
  /** La ruta elegida (la mejor del revisor, o la que escoja una persona en el editor) */
  elegida: string | null
  /** El revisor no aprobó ninguna: que la mire una persona */
  paraRevision: boolean
  /** Solo los renders: si sustituye a la foto real (aprobado por el revisor, o forzado por una persona) */
  aprobado?: boolean
  motivoRechazo?: string
  /** Dólares gastados en esta escena (generación + revisión) */
  coste: number
  /** Medidas de la imagen elegida, ya preparada (render: recortado al producto) */
  ancho?: number
  alto?: number
}

/* ------------------------------------------------------------------ EL DISEÑO (lo que se cambia en el editor sin gastar IA) */
export type EstiloTitular = 'caja' | 'caja-inclinada' | 'subrayado' | 'marcador' | 'degradado' | 'color' | 'contorno' | 'barra' | 'limpio'
export type EstiloTarjeta = 'pildora' | 'redondeada' | 'recta' | 'contorno' | 'cristal' | 'sombra'
export type EstiloIcono = 'circulo' | 'anillo' | 'cuadrado' | 'solo'
export type EstiloFranja = 'oscura' | 'acento' | 'clara' | 'sueltos'
export type EstiloFondo = 'halo' | 'liso' | 'degradado' | 'oscuro' | 'puntos' | 'lineas'
export type EstiloComparativa = 'vs' | 'tabla' | 'columnas'
export type EstiloPasos = 'mosaico' | 'filas' | 'numeros'
export type EstiloDetalles = 'lista' | 'alrededor'
export type EstiloEscena = 'degradado' | 'panel' | 'banda'

export interface Diseno {
  pareja: string
  mayusculas: boolean
  /** Multiplica el tamaño de los titulares (0,8–1,25) */
  escalaTitular: number
  titular: EstiloTitular
  colores: { oscuro: string; acento: string; claro: string }
  fondo: EstiloFondo
  tarjeta: EstiloTarjeta
  icono: EstiloIcono
  franja: EstiloFranja
  comparativa: EstiloComparativa
  pasos: EstiloPasos
  detalles: EstiloDetalles
  escena: EstiloEscena
  marcaVisible: boolean
  sombras: boolean
  /** Esquinas de cajas, tarjetas y fotos (0 = rectas) */
  radio: number
  /** Inclinar en diagonal los productos muy alargados */
  inclinarAlargados: boolean
  /** La marca de arriba: el nombre en texto o el logo subido (si no hay logo, texto) */
  marcaModo?: 'texto' | 'logo'
  /** Color del logo: 'auto' (blanco sobre foto, oscuro sobre claro), 'original' (sus colores), 'oscuro', 'acento', 'blanco' o un #hex */
  logoColor?: string
  /** Tamaño del logo (0,6–1,6) */
  logoTam?: number
}

/** Las 11 imágenes */
export const IMAGENES = [
  { id: 'principal', nombre: 'Principal', grupo: 'listing', ancho: 2000, alto: 2000 },
  { id: 'beneficio', nombre: 'Beneficio', grupo: 'listing', ancho: 2000, alto: 2000 },
  { id: 'detalles', nombre: 'Detalles', grupo: 'listing', ancho: 2000, alto: 2000 },
  { id: 'lifestyle', nombre: 'Lifestyle', grupo: 'listing', ancho: 2000, alto: 2000 },
  { id: 'comparativa', nombre: 'Comparativa', grupo: 'listing', ancho: 2000, alto: 2000 },
  { id: 'uso', nombre: 'Uso', grupo: 'listing', ancho: 2000, alto: 2000 },
  { id: 'cierre', nombre: 'Lo que recibes', grupo: 'listing', ancho: 2000, alto: 2000 },
  { id: 'aplus1', nombre: 'A+ 1 · Héroe', grupo: 'aplus', ancho: 1940, alto: 1200 },
  { id: 'aplus2', nombre: 'A+ 2 · Detalles', grupo: 'aplus', ancho: 1940, alto: 1200 },
  { id: 'aplus3', nombre: 'A+ 3 · Escena', grupo: 'aplus', ancho: 1940, alto: 1200 },
  { id: 'aplus4', nombre: 'A+ 4 · Preguntas', grupo: 'aplus', ancho: 1940, alto: 1200 },
] as const
export type IdImagen = (typeof IMAGENES)[number]['id']

/** Lo que el editor guarda de cada imagen además del plan: ocultarla del ZIP, la escena que va en ella… */
export interface AjustesDeImagen {
  oculta?: boolean
  /** La composición de esta imagen (una de COMPOSICIONES en Plantillas.tsx); sin ella, la del diseño general */
  composicion?: string
  /** Ruta de la escena elegida para esta imagen (si no, la elegida de su escena) */
  escena?: string | null
}

export interface LogoDelProyecto {
  ruta: string
  ancho: number
  alto: number
  vector: { d: string; ancho: number; alto: number } | null
  subido: string
}

export interface Proyecto {
  id: string
  nombre: string
  /** Con qué marca se vende (manda sobre la impresa en el producto) */
  marca: string
  /** Lo que se sabe del producto: descripción, ficha, manual, medidas… (lo lee la IA) */
  notas: string
  fotos: FotoDelBanco[]
  diseno: Diseno | null
  imagenes: Partial<Record<IdImagen, AjustesDeImagen>>
  /** El plan está en plan.json; aquí, cuándo y en qué estado */
  plan: { estado: 'sin' | 'generando' | 'listo' | 'error'; inicio?: string; fin?: string; error?: string; coste?: number }
  /** Lo gastado en reescrituras de textos con IA */
  costeTextos: number
  /** El logo subido: sin fondo (sus colores) y vectorizado (un color, para pintarlo del que se quiera) */
  logo?: LogoDelProyecto | null
  /** El kit de marca del cliente (diseño, logo y ambiente compartidos entre sus productos) */
  kitId?: string | null
  /** Escenas sin personas (más baratas y fiables con cuchillos, herramientas o productos difíciles de sujetar) */
  sinPersonas?: boolean
  /** El ASIN del producto en Amazon: sus búsquedas reales (Brand Analytics) van a los textos */
  asin?: string
  /** Búsquedas o palabras clave importantes, escritas a mano (una por línea) */
  busquedas?: string
  /** Las traducciones de los textos (francés, italiano, alemán, inglés): su estado; los textos van en textos-<idioma>.json */
  traducciones?: Partial<Record<Idioma, EstadoDeTraduccion>>
  creado: string
  creadoPor: string | null
  actualizado: string
}

/** El kit de marca de un cliente: lo que se repite en todos sus productos */
export interface KitDeMarca {
  id: string
  nombre: string
  marca: string
  diseno: Diseno
  logo: LogoDelProyecto | null
  /** Una escena aprobada de uno de sus productos: las escenas nuevas salen en el mismo set (luz, superficies, ambiente) */
  ambiente: { ruta: string; desde: string } | null
  creado: string
  actualizado: string
}

/** Lo que devuelve GET /api/imagenes-listing/[id]: el proyecto, su plan, sus escenas y los enlaces firmados de todo lo que hay en Storage */
export interface ProyectoCompleto {
  proyecto: Proyecto
  plan: Plan | null
  /** El plan tal como lo escribió la IA (para «deshacer mis cambios») */
  planIa: Plan | null
  escenas: Partial<Record<string, EstadoDeEscena>>
  /** Su kit de marca, si tiene */
  kit: KitDeMarca | null
  /** Los textos de cada idioma traducido */
  traducciones: Partial<Record<Idioma, TextosDeIdioma>>
  /** ruta → enlace firmado (12 h) */
  enlaces: Record<string, string>
  coste: number
}

/** Para la lista de proyectos */
export interface ResumenDeProyecto {
  id: string
  nombre: string
  marca: string
  fotos: number
  portada: string | null
  plan: Proyecto['plan']['estado']
  actualizado: string
  coste: number
}
