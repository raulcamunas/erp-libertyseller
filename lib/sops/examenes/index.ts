/**
 * LAS PREGUNTAS DE LOS EXÁMENES, una lista por manual. Solo las lee el servidor: ningún componente del navegador puede importar esta carpeta,
 * porque llevan la respuesta buena (lib/sops/examenes.prueba.ts lo comprueba). Para cambiar preguntas, sube la `version` de ese examen.
 */
import type { Examen } from '../examen'
import { EXAMEN_ARBITRAJE } from './arbitraje'
import { EXAMEN_BUYBOX } from './buybox'
import { EXAMEN_ENVIAR_FBA } from './enviar-fba'
import { EXAMEN_GESTION_Y_GROWTH } from './gestion-y-growth'
import { EXAMEN_GROWTH_ARBITRAJE } from './growth-arbitraje'
import { EXAMEN_GROWTH_MARCA_PRIVADA } from './growth-marca-privada'
import { EXAMEN_MARCA_PRIVADA } from './marca-privada'
import { EXAMEN_PPC } from './ppc'
import { EXAMEN_RECLAMAR_FBA } from './reclamar-fba'

export const EXAMENES: Examen[] = [
  EXAMEN_MARCA_PRIVADA, EXAMEN_ARBITRAJE, EXAMEN_BUYBOX, EXAMEN_GESTION_Y_GROWTH, EXAMEN_GROWTH_MARCA_PRIVADA, EXAMEN_GROWTH_ARBITRAJE,
  EXAMEN_PPC, EXAMEN_ENVIAR_FBA, EXAMEN_RECLAMAR_FBA,
]

export const examenDe = (manual: string): Examen | undefined => EXAMENES.find((e) => e.manual === manual)
