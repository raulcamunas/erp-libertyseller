/** Los juegos de la sala, en el orden en que salen. Sin iconos ni pantallas: esto lo leen también el servidor y las pruebas */
export type JuegoId = 'brisca' | 'pumba' | 'poo' | 'poker' | 'domino' | 'damas' | 'ajedrez'

export interface FichaDeJuego {
  id: JuegoId
  nombre: string
  lema: string
  /** Lo que dura más o menos una partida */
  duracion: string
  /** «en la Brisca», «al Ajedrez»: para los avisos */
  en: string
  a: string
  /** Desde cuándo está en la sala (los que llegaron después del principio): los logros de «todos los juegos» lo piden desde ese día */
  desde?: string
  /** Cuántos se pueden sentar a la mesa (personas y máquinas). Sin esto, dos */
  asientos?: { min: number; max: number }
}

export const JUEGOS: readonly FichaDeJuego[] = [
  { id: 'brisca', nombre: 'Brisca', lema: 'Baraja española, triunfo y a contar puntos', duracion: '5 min', en: 'en la Brisca', a: 'a la Brisca' },
  { id: 'pumba', nombre: 'Pumba', lema: 'Colores y números: chúpate dos o cuatro, salta, cambia el color… y canta ¡Pumba! con la última', duracion: '5 min', en: 'en el Pumba', a: 'al Pumba', asientos: { min: 2, max: 6 } },
  {
    id: 'poo',
    nombre: 'Poo Fighters',
    lema: 'Esquiva la Diarrea a golpe de papel, laxantes y ¡Ocupado!',
    duracion: '10 min',
    en: 'en el Poo Fighters',
    a: 'al Poo Fighters',
    desde: '2026-12-12',
    asientos: { min: 2, max: 5 },
  },
  { id: 'poker', nombre: 'Póker', lema: "Texas Hold'em de 2 a 6, con banca de fichas que se guarda", duracion: 'Sin fin', en: 'en el Póker', a: 'al Póker', asientos: { min: 2, max: 6 } },
  { id: 'domino', nombre: 'Dominó', lema: 'A robar, la partida a 50 puntos', duracion: '10 min', en: 'en el Dominó', a: 'al Dominó', asientos: { min: 2, max: 4 } },
  { id: 'damas', nombre: 'Damas', lema: 'Damas españolas: tú decides si comes', duracion: '15 min', en: 'en las Damas', a: 'a las Damas' },
  { id: 'ajedrez', nombre: 'Ajedrez', lema: 'Sin reloj, con jaque mate y tablas', duracion: '30 min', en: 'en el Ajedrez', a: 'al Ajedrez' },
]

/** Cuántos juegos había en la sala ese día (para los logros de ganar a todos) */
export const juegosQueHabia = (cuando: string): number => JUEGOS.filter((j) => !j.desde || j.desde <= cuando.slice(0, 10)).length

export const esJuego = (x: unknown): x is JuegoId => typeof x === 'string' && JUEGOS.some((j) => j.id === x)
export const fichaDe = (id: JuegoId): FichaDeJuego => JUEGOS.find((j) => j.id === id) as FichaDeJuego
/** Cuántos se pueden sentar a ese juego */
export const asientosDe = (id: JuegoId): { min: number; max: number } => fichaDe(id).asientos ?? { min: 2, max: 2 }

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
export const RESCATE = 5_000
export const UMBRAL_DE_RESCATE = 2_500

/** CONTRA LA MÁQUINA: tres dificultades. Se gana menos experiencia que contra el otro (`xp`: la parte de lo que daría ganarle a él) */
export type Dificultad = 'facil' | 'normal' | 'dificil'
export const DIFICULTADES: readonly { id: Dificultad; nombre: string; texto: string; xp: number }[] = [
  { id: 'facil', nombre: 'Fácil', texto: 'Para calentar: se despista y regala jugadas', xp: 0.2 },
  { id: 'normal', nombre: 'Normal', texto: 'Juega con cabeza, pero se le escapan cosas', xp: 0.35 },
  { id: 'dificil', nombre: 'Difícil', texto: 'Cuenta cartas, calcula y no perdona', xp: 0.5 },
]
export const esDificultad = (x: unknown): x is Dificultad => typeof x === 'string' && DIFICULTADES.some((d) => d.id === x)
export const dificultadDe = (id: Dificultad) => DIFICULTADES.find((d) => d.id === id) as (typeof DIFICULTADES)[number]
export const NOMBRE_DE_LA_MAQUINA = 'La máquina'
