/**
 * LOS TRES MAPAS DE «ALMACENES»: Europa (países), EE. UU. y México (estados). La pantalla y la foto hablan de «regiones»: en Europa son
 * países («ES», «IT»); en EE. UU. y México, estados con su prefijo («US-TX», «MX-JAL»: DE sería Delaware y Alemania a la vez). «US» a
 * secas es un almacén de EE. UU. que no se sabe dónde está (su código no sigue la regla del aeropuerto). En México solo cuentan los
 * almacenes que se sabe que están en México: el libro de Amazon.com.mx trae también los de EE. UU. que le envían.
 */
import { CIUDADES_FC, FONDO_MAPA, LIENZO_MAPA, PAISES_MAPA, type PaisDelMapa } from './mapa-europa'
import { CIUDADES_FC_EEUU, ESTADOS_MAPA, FONDO_MAPA_EEUU, LIENZO_MAPA_EEUU } from './mapa-eeuu'
import { CIUDADES_FC_MEXICO, ESTADOS_MEXICO, FONDO_MAPA_MEXICO, LIENZO_MAPA_MEXICO } from './mapa-mexico'

export type ZonaAlmacenes = 'europa' | 'eeuu' | 'mexico'

/** Para los selectores: el orden y el nombre corto de cada mapa */
export const ZONAS: readonly ZonaAlmacenes[] = ['europa', 'eeuu', 'mexico']

export interface TextosDeZona {
  /** «Europa» / «EE. UU.» / «México» */
  lugar: string
  /** «Ver toda Europa» / «Ver todo EE. UU.» / «Ver todo México» */
  verTodo: string
  /** «país» / «estado» */
  region: string
  /** «países» / «estados» */
  regiones: string
}

export interface MapaDeZona {
  zona: ZonaAlmacenes
  lienzo: { readonly ancho: number; readonly alto: number }
  regiones: Readonly<Record<string, PaisDelMapa>>
  fondo: string
  ciudades: Readonly<Record<string, { pais: string; punto: readonly [number, number] }>>
  textos: TextosDeZona
}

export const MAPAS: Readonly<Record<ZonaAlmacenes, MapaDeZona>> = {
  europa: { zona: 'europa', lienzo: LIENZO_MAPA, regiones: PAISES_MAPA, fondo: FONDO_MAPA, ciudades: CIUDADES_FC, textos: { lugar: 'Europa', verTodo: 'Ver toda Europa', region: 'país', regiones: 'países' } },
  eeuu: { zona: 'eeuu', lienzo: LIENZO_MAPA_EEUU, regiones: ESTADOS_MAPA, fondo: FONDO_MAPA_EEUU, ciudades: CIUDADES_FC_EEUU, textos: { lugar: 'EE. UU.', verTodo: 'Ver todo EE. UU.', region: 'estado', regiones: 'estados' } },
  mexico: { zona: 'mexico', lienzo: LIENZO_MAPA_MEXICO, regiones: ESTADOS_MEXICO, fondo: FONDO_MAPA_MEXICO, ciudades: CIUDADES_FC_MEXICO, textos: { lugar: 'México', verTodo: 'Ver todo México', region: 'estado', regiones: 'estados' } },
}

/** El almacén de EE. UU. que no se sabe en qué estado está */
export const SIN_UBICAR = 'US'

/** Dónde cae un almacén en su mapa: su código entero (las excepciones, como PHL7) o sus tres letras. null = no se sabe */
export function lugarDelAlmacen(mapa: MapaDeZona, centro: string): { pais: string; punto: readonly [number, number] } | null {
  const c = centro.trim().toUpperCase()
  return mapa.ciudades[c] ?? mapa.ciudades[c.slice(0, 3)] ?? null
}

/** El estado de un almacén de EE. UU. («US-TX»), o «US» si no se sabe */
export function estadoDelAlmacen(centro: string): string {
  return lugarDelAlmacen(MAPAS.eeuu, centro)?.pais ?? SIN_UBICAR
}

/** El estado de México de un almacén («MX-JAL»), o null si no es de México (o no se sabe dónde está) */
export function estadoDeMexico(centro: string): string | null {
  const c = centro.trim().toUpperCase()
  if (lugarDelAlmacen(MAPAS.eeuu, c)) return null
  return lugarDelAlmacen(MAPAS.mexico, c)?.pais ?? null
}

/** La región en su mapa, por su prefijo */
export function regionDelMapa(codigo: string): PaisDelMapa | null {
  if (codigo.startsWith('US-')) return ESTADOS_MAPA[codigo] ?? null
  if (codigo.startsWith('MX-')) return ESTADOS_MEXICO[codigo] ?? null
  return PAISES_MAPA[codigo] ?? null
}

/** «ES» → «España», «US-TX» → «Texas», «MX-JAL» → «Jalisco», «US» → «Sin ubicar» */
export function nombreDeRegion(codigo: string): string {
  if (codigo === SIN_UBICAR) return 'Sin ubicar'
  return regionDelMapa(codigo)?.nombre ?? codigo
}

/** El código para las cabeceras y los repartos: «ES», «TX», «JAL» */
export function codigoCorto(codigo: string): string {
  return codigo.startsWith('US-') || codigo.startsWith('MX-') ? codigo.slice(3) : codigo
}
