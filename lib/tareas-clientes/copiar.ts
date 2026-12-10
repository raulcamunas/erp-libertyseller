import { copiarConIdsNuevos } from './edicion'
import type { Bloque } from './bloques'
import type { TareaTC } from './tipos'

/**
 * COPIAR Y PEGAR TAREAS (y «Duplicar»). PURO: qué se lleva una copia y qué no. El servidor está en copiar-servidor.ts y el portapapeles del navegador abajo del todo.
 *
 * Una copia lleva TODO lo de la tarea: título, icono, color, portada, columna, departamento, etiquetas, fechas, progreso, enlace, responsables, si la ve el cliente, el cuerpo
 * (con identificadores nuevos: no comparte bloques con la original ni con Notion), las propiedades propias del cliente, las subtareas (tal cual, hechas o no), los archivos
 * (copiados en el almacén, no compartidos) y de qué tareas depende. NO lleva los comentarios ni el historial: son la conversación de la original.
 *
 * Pegada en OTRO cliente: los responsables sin acceso a ese cliente se quedan fuera, las propiedades propias solo pasan si ese cliente tiene una con el mismo nombre, la
 * columna se mantiene si ese cliente la tiene (si no, la primera) y las dependencias solo se conservan entre tareas copiadas juntas.
 */

export const MAX_TAREAS_A_COPIAR = 50

/** Lo que se lee de la original para copiarla */
export type OrigenDeCopia = Pick<
  TareaTC,
  'id' | 'cliente_id' | 'titulo' | 'icono' | 'color' | 'portada' | 'estado' | 'departamento' | 'etiquetas' | 'fecha_inicio' | 'fecha_fin' | 'fecha_con_hora' | 'progreso' | 'url' | 'responsables' | 'visible_cliente' | 'contenido' | 'bloqueada_por' | 'propiedades'
>

export interface DestinoDeCopia {
  clienteId: string
  /** Las columnas del cliente de destino, en orden */
  estados: readonly string[]
  /** Quién tiene acceso al cliente de destino (los únicos que pueden llevar la tarea) */
  personas: ReadonlySet<string>
  /** La columna en la que se pega (clic derecho en una columna); null = la de la original */
  estadoPedido?: string | null
}

/** Una fecha tal como se manda al crear: de solo día, el día; con hora, entera */
const fechaParaCopiar = (f: string | null, conHora: boolean): string | null => (f ? (conHora ? f : f.slice(0, 10)) : null)

/** El cuerpo de la copia: los mismos bloques con identificadores nuevos y sin los de Notion (Notion le dará los suyos al crear la página) */
export function cuerpoCopiado(bloques: readonly Bloque[] | null | undefined): Bloque[] {
  return copiarConIdsNuevos(bloques ?? []).map((b) => (b.filaIds ? { ...b, filaIds: b.filaIds.map(() => null) } : b))
}

/** La columna de la copia: la pedida si el destino la tiene; si no, la de la original si el destino la tiene; si no, la primera del destino */
export function columnaDeCopia(origen: Pick<OrigenDeCopia, 'estado'>, destino: Pick<DestinoDeCopia, 'estados' | 'estadoPedido'>): string | null {
  if (destino.estadoPedido && destino.estados.includes(destino.estadoPedido)) return destino.estadoPedido
  if (destino.estados.includes(origen.estado)) return origen.estado
  return destino.estados[0] ?? null
}

export interface EntradaDeCopia {
  campos: {
    titulo: string
    icono: string | null
    color: string | null
    portada: unknown
    departamento: string | null
    etiquetas: string[]
    fecha_inicio: string | null
    fecha_fin: string | null
    progreso: number
    url: string | null
    responsables: string[]
    visible_cliente: boolean
    contenido: Bloque[]
    estado?: string
  }
  /** Responsables que no pasan porque no tienen acceso al cliente de destino */
  responsablesFuera: number
}

/** Lo que se manda a crearTarea para la copia (sin el cliente, que pone quien llama) */
export function entradaDeCopia(origen: OrigenDeCopia, destino: DestinoDeCopia): EntradaDeCopia {
  const responsables = (origen.responsables ?? []).filter((id) => destino.personas.has(id))
  const estado = columnaDeCopia(origen, destino)
  return {
    campos: {
      titulo: origen.titulo ?? '',
      icono: origen.icono ?? null,
      color: origen.color ?? null,
      portada: origen.portada ?? {},
      departamento: origen.departamento ?? null,
      etiquetas: [...(origen.etiquetas ?? [])],
      fecha_inicio: fechaParaCopiar(origen.fecha_inicio, origen.fecha_con_hora),
      fecha_fin: fechaParaCopiar(origen.fecha_fin, origen.fecha_con_hora),
      progreso: Number(origen.progreso) || 0,
      url: origen.url ?? null,
      responsables,
      visible_cliente: origen.visible_cliente === true,
      contenido: cuerpoCopiado(origen.contenido as Bloque[] | null),
      ...(estado ? { estado } : {}),
    },
    responsablesFuera: (origen.responsables ?? []).length - responsables.length,
  }
}

/** Las subtareas de la copia: mismas, en el mismo orden; el responsable solo si tiene acceso al cliente de destino */
export function subtareasCopiadas(
  subtareas: ReadonlyArray<{ titulo: string; hecha: boolean; responsable_id: string | null; fecha: string | null; orden: number }>,
  personas: ReadonlySet<string>
): Array<{ titulo: string; hecha: boolean; responsable_id: string | null; fecha: string | null; orden: number }> {
  return [...subtareas]
    .sort((a, b) => Number(a.orden) - Number(b.orden))
    .map((s, i) => ({ titulo: s.titulo, hecha: s.hecha === true, responsable_id: s.responsable_id && personas.has(s.responsable_id) ? s.responsable_id : null, fecha: s.fecha ?? null, orden: i + 1 }))
}

/**
 * De qué depende la copia. Si la tarea de la que depende se ha copiado en la misma tanda, la copia depende de SU copia (copiar un flujo entero «A → B» da «A' → B'»); si no,
 * en el mismo cliente sigue dependiendo de la misma tarea, y en otro cliente se quita (las dependencias son dentro de un cliente).
 */
export function bloqueosCopiados(bloqueadaPor: readonly string[] | null | undefined, copias: ReadonlyMap<string, string>, mismoCliente: boolean): string[] {
  const salida: string[] = []
  for (const id of bloqueadaPor ?? []) {
    const nuevo = copias.get(id) ?? (mismoCliente ? id : null)
    if (nuevo && !salida.includes(nuevo)) salida.push(nuevo)
  }
  return salida
}

/* ------------------------------------------------------------------ */
/* El portapapeles del navegador                                       */
/* ------------------------------------------------------------------ */

/**
 * Lo copiado se guarda en el navegador (localStorage, así se pega en otro cliente o en otra pestaña) y, además, los títulos van al portapapeles del sistema como texto.
 * Al pegar con ⌘V se comprueba que el portapapeles sigue teniendo ESE texto: si después se ha copiado otra cosa, ⌘V no pega tareas viejas por sorpresa.
 */
export const CLAVE_DEL_PORTAPAPELES = 'tc-portapapeles'
/** Lo copiado caduca a los 7 días */
export const VIDA_DEL_PORTAPAPELES_MS = 7 * 86_400_000

export interface Portapapeles {
  ids: string[]
  /** El texto que se dejó en el portapapeles del sistema (los títulos) */
  texto: string
  /** Si se pudo escribir en el portapapeles del sistema (si no, ⌘V no puede comprobar nada y pega lo guardado) */
  escrito: boolean
  en: number
}

export function textoDeTareas(titulos: readonly string[]): string {
  return titulos.map((t) => t.trim() || 'Sin título').join('\n')
}

/** Lo guardado, si es válido y no ha caducado */
export function leerPortapapeles(crudo: string | null, ahora: number): Portapapeles | null {
  if (!crudo) return null
  try {
    const p = JSON.parse(crudo) as Partial<Portapapeles>
    if (!Array.isArray(p.ids) || p.ids.length === 0 || typeof p.en !== 'number' || ahora - p.en > VIDA_DEL_PORTAPAPELES_MS) return null
    const ids = p.ids.filter((x): x is string => typeof x === 'string').slice(0, MAX_TAREAS_A_COPIAR)
    return ids.length > 0 ? { ids, texto: typeof p.texto === 'string' ? p.texto : '', escrito: p.escrito === true, en: p.en } : null
  } catch {
    return null
  }
}

/** ¿El ⌘V que acaba de llegar es de nuestras tareas? (el portapapeles tiene el texto que dejamos, o no se pudo dejar nada y no hay texto ajeno) */
export function esPegadoDeTareas(p: Portapapeles | null, textoPegado: string): boolean {
  if (!p) return false
  const pegado = textoPegado.replace(/\r\n/g, '\n').trim()
  if (p.escrito) return pegado === p.texto.trim()
  return pegado === '' || pegado === p.texto.trim()
}
