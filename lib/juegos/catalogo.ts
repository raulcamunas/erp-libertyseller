/** Los juegos de la sala, en el orden en que salen. Sin iconos ni pantallas: esto lo leen también el servidor y las pruebas */
export type JuegoId = 'brisca' | 'pumba' | 'poker' | 'domino' | 'damas' | 'ajedrez'

export interface FichaDeJuego {
  id: JuegoId
  nombre: string
  lema: string
  /** Lo que dura más o menos una partida */
  duracion: string
  /** «en la Brisca», «al Ajedrez»: para los avisos */
  en: string
  a: string
}

export const JUEGOS: readonly FichaDeJuego[] = [
  { id: 'brisca', nombre: 'Brisca', lema: 'Baraja española, triunfo y a contar puntos', duracion: '5 min', en: 'en la Brisca', a: 'a la Brisca' },
  { id: 'pumba', nombre: 'Pumba', lema: 'Roba dos, salta, cambia palo… y canta ¡Pumba! con la última', duracion: '5 min', en: 'en el Pumba', a: 'al Pumba' },
  { id: 'poker', nombre: 'Póker', lema: "Texas Hold'em mano a mano, con banca de fichas que se guarda", duracion: 'Sin fin', en: 'en el Póker', a: 'al Póker' },
  { id: 'domino', nombre: 'Dominó', lema: 'A robar, la partida a 50 puntos', duracion: '10 min', en: 'en el Dominó', a: 'al Dominó' },
  { id: 'damas', nombre: 'Damas', lema: 'Damas españolas: comer es obligatorio', duracion: '15 min', en: 'en las Damas', a: 'a las Damas' },
  { id: 'ajedrez', nombre: 'Ajedrez', lema: 'Sin reloj, con jaque mate y tablas', duracion: '30 min', en: 'en el Ajedrez', a: 'al Ajedrez' },
]

export const esJuego = (x: unknown): x is JuegoId => typeof x === 'string' && JUEGOS.some((j) => j.id === x)
export const fichaDe = (id: JuegoId): FichaDeJuego => JUEGOS.find((j) => j.id === id) as FichaDeJuego

/** Las reacciones que se pueden mandar en la mesa: asoman en la pantalla del otro */
export const REACCIONES: readonly { id: string; texto: string; frase?: boolean }[] = [
  { id: 'aplausos', texto: '👏' },
  { id: 'risa', texto: '😂' },
  { id: 'susto', texto: '😱' },
  { id: 'fuego', texto: '🔥' },
  { id: 'chulo', texto: '😎' },
  { id: 'payaso', texto: '🤡' },
  { id: 'dormido', texto: '😴' },
  { id: 'buena', texto: '¡Buena!', frase: true },
  { id: 'suerte', texto: 'Qué suerte…', frase: true },
  { id: 'enterar', texto: 'Te vas a enterar', frase: true },
  { id: 'rapido', texto: 'Piensa rápido', frase: true },
  { id: 'gg', texto: 'Bien jugado', frase: true },
]

/** La banca del póker: el rescate cuando uno se queda casi sin nada (una vez al día) */
export const RESCATE = 2_000
export const UMBRAL_DE_RESCATE = 1_000
