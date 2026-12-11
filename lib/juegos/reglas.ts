import { REGLAS_AJEDREZ } from './ajedrez'
import { REGLAS_BRISCA } from './brisca'
import type { JuegoId } from './catalogo'
import type { Reglas } from './comun'
import { REGLAS_DAMAS } from './damas'
import { REGLAS_DOMINO } from './domino'
import { REGLAS_POKER } from './poker'
import { REGLAS_POO } from './poo'
import { REGLAS_PUMBA } from './pumba'

/** Las reglas de cada juego, para la mesa del servidor */
export const REGLAS: Record<JuegoId, Reglas<object, unknown>> = {
  brisca: REGLAS_BRISCA,
  pumba: REGLAS_PUMBA,
  poo: REGLAS_POO,
  poker: REGLAS_POKER,
  domino: REGLAS_DOMINO,
  damas: REGLAS_DAMAS,
  ajedrez: REGLAS_AJEDREZ,
}
