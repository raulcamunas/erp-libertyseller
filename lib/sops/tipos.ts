/**
 * SOP's (21 dic 2026): los manuales del equipo dentro del ERP. El contenido vive en el repositorio (lib/sops/contenido), no en la base de datos: lo escribimos con
 * Claude y se sube con el resto del código. No hay editor ni migración.
 *
 * MARCAS DENTRO DEL TEXTO (lib/sops/texto.ts las trocea):
 *   **negrita** · *cursiva* · `código` · ==resaltado== · __subrayado__
 *   {s:id} → «sección 14» enlazada, {l:id} → «la sección 14» (dentro del mismo manual)
 */
export interface Lista { k: 'ul' | 'ol'; l: string[]; junta?: boolean }
export interface Tabla { k: 't'; w: number[]; head: string[] | null; rows: string[][]; kv?: boolean; /** La primera columna en naranja (números) */ naranja0?: boolean; /** Filas destacadas (totales) */ fuerte?: number[] }
export interface Captura { k: 'cap'; id: string; pie: string; /** Qué es cada número de la captura, en orden */ marcas: string[] }
export type Bloque =
  | { k: 'p'; t: string }
  | { k: 'h2'; t: string }
  | Lista
  | Tabla
  | { k: 'box' | 'black'; h: string; t: string[] }
  | { k: 'flow'; l: string[] }
  | { k: 'kpi'; l: string[][] }
  | { k: 'fig'; id: string; cap: string; /** Lo rellena el servidor (lib/sops/servidor.ts) */ svg?: string }
  | { k: 'cita'; t: string }
  | Captura
  | { k: 'qa'; l: string[][]; /** La respuesta se destapa al pulsar */ oculta?: boolean }
  /** Texto para copiar y pegar (correos, plantillas) */
  | { k: 'copiar'; h: string; l: string[] }
  | { k: 'check'; l: string[] }

export interface Seccion { id: string; kicker: string; titulo: string; b: Bloque[]; /** «01», «02»…: lo pone el servidor */ n?: string }
export interface Parte { titulo: string; sub: string; s: Seccion[] }

export type AreaDeSop = 'marketing' | 'logistica'
export interface Manual {
  id: string
  area: AreaDeSop
  titulo: string
  corto: string
  entradilla: string
  para: string
  version: string
  /** Aplicación del ERP de la que habla */
  app?: string
  /** Captura que se enseña en la portada */
  portada?: string
  partes: Parte[]
}

/** Lo que mide la captura y dónde caen sus números, en % del ancho y del alto (recursos/sops/capturas/capturas.json) */
/** Cada marca es [x, y] en % (el centro del número) o [x, y, 1]: x es donde empieza el texto que señala */
export interface MedidaDeCaptura { w: number; h: number; marcas: (number[] | null)[] }

export type TemaDelGlosario = 'metricas' | 'campanas' | 'motor' | 'ficha' | 'logistica' | 'cuenta' | 'agencia'
export interface Termino {
  t: string
  /** Otras formas de escribirlo: sirven para buscar y para subrayarlo en los manuales */
  alias?: string[]
  tema: TemaDelGlosario
  d: string
  /** Un ejemplo corto */
  ej?: string
  /** «manual/seccion» donde se explica */
  ver?: string
  /** No se subraya en los manuales (palabras demasiado comunes o que ya salen explicadas) */
  mudo?: boolean
}

export interface Herramienta { id: string; para: string; haces: string[]; cuando: string; /** Manual relacionado */ manual?: string }
