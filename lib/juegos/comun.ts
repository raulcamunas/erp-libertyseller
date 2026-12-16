/**
 * Lo que comparten los juegos de la sala: quién es quién y el contrato que cumple cada juego para que la mesa del servidor (mesa-servidor.ts) lo
 * lleve sin saber de qué va.
 *
 * DOS COSAS DISTINTAS (14 dic 2026, la sala pasa de Raúl contra Mario a 2–6 personas):
 *   · el SITIO en una mesa (`Asiento`, de 0 a n − 1): lo único que ven las reglas de cada juego;
 *   · la PERSONA de la sala (`Persona` en jugadores.ts: 0 Raúl, 1 Mario, 2… los que se den de alta), que la mesa sienta en un sitio.
 * Los juegos de dos (brisca, damas, ajedrez) siguen con `Jugador` (0 | 1); los de más (pumba, poo, dominó, póker) con `Asiento`.
 */

/** El sitio en una mesa de dos */
export type Jugador = 0 | 1
/** El sitio en una mesa de 2 a 6 */
export type Asiento = number
export const otro = (j: Jugador): Jugador => (j === 0 ? 1 : 0)

/** El siguiente que sigue en juego desde `j` en el sentido `sentido` (1 o −1), saltándose a los que están fuera. Si no queda nadie más, `j` */
export function siguienteDe(j: Asiento, n: number, sentido: 1 | -1 = 1, fuera: readonly boolean[] = [], pasos = 1): Asiento {
  let k = j
  for (let paso = 0; paso < pasos; paso++) {
    let i = 0
    do {
      k = (((k + sentido) % n) + n) % n
      i++
    } while (fuera[k] && i < n)
    if (fuera[k]) return j
  }
  return k
}

export type Hecho<P> = { ok: true; partida: P } | { ok: false; error: string }

/** Cómo ha acabado una partida. `ganador` null es empate (o tablas) */
export interface Final {
  ganador: Asiento | null
  /** Para la pantalla y la clasificación: «Jaque mate», «72 a 48», «Mario se rinde»… */
  motivo: string
  detalle?: Record<string, unknown>
}

/** Lo que la mesa le pasa a las reglas en cada jugada: el azar (para robar de un mazo que se acaba) y la banca de fichas de cada sitio (el póker) */
export interface Contexto {
  azar: () => number
  banca: readonly number[]
  /** El reloj de la mesa (ms): el Pumba mide con él la carrera del ¡Pumba! */
  ahora?: number
}

/** Lo que la mesa le pasa a `nueva`: cuántos se sientan (2 si no se dice) y lo que mande la pantalla (las ciegas del póker) */
export type OpcionesDeNueva = Record<string, unknown> & { asientos?: number }

/**
 * Las reglas de un juego, puras: reciben la partida y devuelven otra (nunca la cambian), y no saben nada de red ni de base de datos.
 * Con sintaxis de método a propósito, para que la mesa las guarde todas juntas.
 */
export interface Reglas<P, V> {
  /** `opciones`: cuántos se sientan y lo que manda la pantalla al empezar (las ciegas del póker) */
  nueva(empieza: Asiento, azar: () => number, opciones?: OpcionesDeNueva): P
  /** Quién empezó: en la siguiente empieza el siguiente */
  empezo(p: P): Asiento
  /** Una jugada; el cuerpo es lo que manda la pantalla (sin validar) */
  actuar(p: P, yo: Asiento, cuerpo: Record<string, unknown>, ctx: Contexto): Hecho<P>
  /** Lo que puede ver `yo`: nunca las cartas o fichas escondidas de los demás */
  vista(p: P, yo: Asiento): V
  /** null mientras se juega */
  final(p: P): Final | null
  /** A quién le toca, o null si no le toca a nadie (una pausa) */
  turno(p: P): Asiento | null
  /** Un paso que da la mesa sola pasado un rato: recoger la baza, repartir la siguiente mano… */
  pasoSolo?(p: P): { enMs: number; paso(p: P, azar: () => number): P } | null
  /** Se pueden ofrecer tablas (ajedrez y damas) */
  tablas?: boolean
  /**
   * Si el juego tiene su manera de dejarlo (el póker: levantarse con lo que tienes); sin esto, rendirse es perder. Con `vivos`, solo se le llama si
   * después siguen dos o más en juego (quedarse fuera); si solo queda uno, gana ese y lo apunta la mesa
   */
  rendirse?(p: P, yo: Asiento): Hecho<P>
  /** Los sitios que siguen en juego (los juegos de más de dos en los que uno puede quedarse fuera) */
  vivos?(p: P): Asiento[]
  /**
   * Los que ya han acabado, por orden (el Pumba a más de dos: el primero gana y los demás siguen por los puestos). Con alguno, rendirse cuando solo
   * queda otro lo resuelve el juego (`rendirse`), no la mesa
   */
  puestos?(p: P): Asiento[]
  /** Acabar la partida ya, como esté (la mesa la cierra cuando ya han acabado todas las personas y solo quedan máquinas por los últimos puestos) */
  acabarYa?(p: P): P
  /** Lo que entra (+) o sale (−) de la banca de cada sitio con este cambio (el póker: sentarse, recomprar, levantarse) */
  banca?(antes: P, despues: P): number[]
  /** Lo último que ha hecho alguien, para el aviso de «te toca»: «ha jugado Cxe4». Sin el nombre */
  ultimaJugada?(p: P): string | null
  /** Una partida que aún no ha empezado de verdad y se puede cambiar por otra sin que cuente (la mesa de póker sin nadie sentado) */
  descartable?(p: P): boolean
  /** Al leer una partida guardada: la pasa a la forma de ahora (el Pumba de la baraja española a colores). null: no se puede seguir y se quita */
  alDia?(guardada: unknown): P | null
}

/** Fisher–Yates con el azar que se le pase (Math.random en el servidor; uno fijo en las pruebas) */
export function barajar<T>(cosas: readonly T[], azar: () => number): T[] {
  const c = [...cosas]
  for (let i = c.length - 1; i > 0; i--) {
    const j = Math.floor(azar() * (i + 1))
    ;[c[i], c[j]] = [c[j], c[i]]
  }
  return c
}

/** Un azar con semilla, para las pruebas */
export function azarFijo(semilla: number): () => number {
  let s = semilla >>> 0 || 1
  return () => {
    s ^= s << 13
    s ^= s >>> 17
    s ^= s << 5
    return (s >>> 0) / 4294967296
  }
}

/** Para los juegos que son siempre de dos (brisca, damas, ajedrez): el sitio como 0 o 1 */
export const comoJugador = (a: Asiento): Jugador => (a === 1 ? 1 : 0)

export const idAlAzar = (): string => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`

export const copiar = <T>(x: T): T => JSON.parse(JSON.stringify(x)) as T
