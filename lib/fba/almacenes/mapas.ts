/**
 * LOS DOS MAPAS DE «ALMACENES»: Europa (países) y EE. UU. (estados). La pantalla y la foto hablan de «regiones»: en Europa son
 * países («ES», «IT»), y en EE. UU., estados con su prefijo («US-TX», «US-CA»: DE sería Delaware y Alemania a la vez). «US» a secas es
 * un almacén de EE. UU. que no se sabe dónde está (su código no sigue la regla del aeropuerto).
 */
import { CIUDADES_FC, FONDO_MAPA, LIENZO_MAPA, PAISES_MAPA, type PaisDelMapa } from './mapa-europa'
import { CIUDADES_FC_EEUU, ESTADOS_MAPA, FONDO_MAPA_EEUU, LIENZO_MAPA_EEUU } from './mapa-eeuu'

export type ZonaAlmacenes = 'europa' | 'eeuu'

export interface TextosDeZona {
  /** «Europa» / «EE. UU.» */
  lugar: string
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
  europa: { zona: 'europa', lienzo: LIENZO_MAPA, regiones: PAISES_MAPA, fondo: FONDO_MAPA, ciudades: CIUDADES_FC, textos: { lugar: 'Europa', region: 'país', regiones: 'países' } },
  eeuu: { zona: 'eeuu', lienzo: LIENZO_MAPA_EEUU, regiones: ESTADOS_MAPA, fondo: FONDO_MAPA_EEUU, ciudades: CIUDADES_FC_EEUU, textos: { lugar: 'EE. UU.', region: 'estado', regiones: 'estados' } },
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

/** «ES» → «España», «US-TX» → «Texas», «US» → «Sin ubicar» */
export function nombreDeRegion(codigo: string): string {
  if (codigo === SIN_UBICAR) return 'Sin ubicar'
  return (codigo.startsWith('US-') ? ESTADOS_MAPA[codigo]?.nombre : PAISES_MAPA[codigo]?.nombre) ?? codigo
}

/** El código para las cabeceras y los repartos: «ES», «TX» */
export function codigoCorto(codigo: string): string {
  return codigo.startsWith('US-') ? codigo.slice(3) : codigo
}

/** La silueta de una región (la de su mapa) */
export function regionDelMapa(codigo: string): PaisDelMapa | null {
  return (codigo.startsWith('US-') ? ESTADOS_MAPA[codigo] : PAISES_MAPA[codigo]) ?? null
}
