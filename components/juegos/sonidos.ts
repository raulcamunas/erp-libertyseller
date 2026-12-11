'use client'

/**
 * LOS SONIDOS DE LA SALA DE JUEGOS, hechos con Web Audio (sin ficheros): cartas, fichas, piezas, el «te toca», ganar y perder (y los del Poo
 * Fighters: pedos, la cadena, el portazo del ¡Ocupado!, el plof y el rollo de papel).
 * Se pueden quitar con el altavoz de la cabecera (se recuerda en este navegador).
 */
export type Sonido = 'carta' | 'ficha' | 'pieza' | 'comer' | 'jaque' | 'turno' | 'victoria' | 'derrota' | 'reaccion' | 'pumba' | 'barajar' | 'pedo' | 'cadena' | 'puerta' | 'plof' | 'diarrea' | 'papel'

const CLAVE = 'juegos:sonido'
let ctx: AudioContext | null = null

export const sonidoActivo = () => {
  try {
    return localStorage.getItem(CLAVE) !== 'no'
  } catch {
    return true
  }
}
export const activarSonido = (si: boolean) => {
  try {
    localStorage.setItem(CLAVE, si ? 'si' : 'no')
  } catch {
    /* sin almacenamiento: da igual */
  }
}

function audio(): AudioContext | null {
  if (typeof window === 'undefined') return null
  const C = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!C) return null
  ctx ??= new C()
  if (ctx.state === 'suspended') void ctx.resume().catch(() => {})
  return ctx
}

function tono(a: AudioContext, f: number, t0: number, dur: number, vol: number, tipo: OscillatorType = 'sine', hasta?: number) {
  const o = a.createOscillator()
  const g = a.createGain()
  o.type = tipo
  o.frequency.setValueAtTime(f, t0)
  if (hasta) o.frequency.exponentialRampToValueAtTime(hasta, t0 + dur)
  g.gain.setValueAtTime(0.0001, t0)
  g.gain.exponentialRampToValueAtTime(vol, t0 + 0.012)
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur)
  o.connect(g).connect(a.destination)
  o.start(t0)
  o.stop(t0 + dur + 0.02)
}

/** Un pedo: una nota grave que tiembla (la frecuencia sube y baja muy deprisa) con un poco de ruido */
function pedo(a: AudioContext, t0: number, dur: number, vol: number, f0: number) {
  const o = a.createOscillator()
  const lfo = a.createOscillator()
  const prof = a.createGain()
  const g = a.createGain()
  const filtro = a.createBiquadFilter()
  o.type = 'sawtooth'
  o.frequency.setValueAtTime(f0, t0)
  o.frequency.exponentialRampToValueAtTime(f0 * 0.55, t0 + dur)
  lfo.type = 'square'
  lfo.frequency.setValueAtTime(28, t0)
  lfo.frequency.linearRampToValueAtTime(14, t0 + dur)
  prof.gain.value = f0 * 0.35
  lfo.connect(prof).connect(o.frequency)
  filtro.type = 'lowpass'
  filtro.frequency.value = 520
  g.gain.setValueAtTime(0.0001, t0)
  g.gain.exponentialRampToValueAtTime(vol, t0 + 0.03)
  g.gain.setValueAtTime(vol, t0 + dur * 0.7)
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur)
  o.connect(filtro).connect(g).connect(a.destination)
  o.start(t0)
  lfo.start(t0)
  o.stop(t0 + dur + 0.02)
  lfo.stop(t0 + dur + 0.02)
}

function ruido(a: AudioContext, t0: number, dur: number, vol: number, filtro: number) {
  const n = Math.max(1, Math.floor(a.sampleRate * dur))
  const b = a.createBuffer(1, n, a.sampleRate)
  const d = b.getChannelData(0)
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 2
  const s = a.createBufferSource()
  s.buffer = b
  const f = a.createBiquadFilter()
  f.type = 'bandpass'
  f.frequency.value = filtro
  f.Q.value = 0.9
  const g = a.createGain()
  g.gain.value = vol
  s.connect(f).connect(g).connect(a.destination)
  s.start(t0)
}

export function sonar(s: Sonido) {
  if (!sonidoActivo()) return
  const a = audio()
  if (!a) return
  const t = a.currentTime + 0.01
  switch (s) {
    case 'carta':
      ruido(a, t, 0.09, 0.5, 2400)
      break
    case 'barajar':
      for (let i = 0; i < 7; i++) ruido(a, t + i * 0.045, 0.06, 0.35, 2000 + i * 120)
      break
    case 'ficha':
      tono(a, 2300, t, 0.07, 0.12, 'triangle')
      tono(a, 3100, t + 0.045, 0.08, 0.09, 'triangle')
      break
    case 'pieza':
      tono(a, 180, t, 0.08, 0.35, 'sine', 120)
      ruido(a, t, 0.05, 0.25, 900)
      break
    case 'comer':
      tono(a, 220, t, 0.08, 0.35, 'sine', 140)
      tono(a, 160, t + 0.07, 0.1, 0.3, 'sine', 100)
      ruido(a, t + 0.07, 0.06, 0.3, 700)
      break
    case 'jaque':
      tono(a, 660, t, 0.12, 0.14, 'square')
      tono(a, 880, t + 0.1, 0.16, 0.12, 'square')
      break
    case 'turno':
      tono(a, 784, t, 0.16, 0.16)
      tono(a, 1175, t + 0.11, 0.26, 0.14)
      break
    case 'reaccion':
      tono(a, 1046, t, 0.1, 0.1, 'triangle', 1400)
      break
    case 'pumba':
      tono(a, 140, t, 0.28, 0.5, 'sine', 50)
      ruido(a, t, 0.15, 0.4, 300)
      tono(a, 880, t + 0.05, 0.2, 0.12, 'square', 1320)
      break
    case 'pedo':
      pedo(a, t, 0.55, 0.32, 95)
      break
    case 'diarrea':
      pedo(a, t, 0.35, 0.3, 120)
      pedo(a, t + 0.3, 0.7, 0.34, 80)
      ruido(a, t + 0.25, 0.5, 0.35, 260)
      tono(a, 70, t + 0.2, 0.6, 0.45, 'sine', 35)
      break
    case 'cadena':
      // Tirar de la cadena: el clic de la palanca y el agua que se va
      tono(a, 900, t, 0.04, 0.12, 'square')
      for (let i = 0; i < 10; i++) ruido(a, t + 0.08 + i * 0.07, 0.22, 0.28 - i * 0.02, 700 + i * 90)
      tono(a, 420, t + 0.2, 0.7, 0.05, 'sine', 160)
      break
    case 'puerta':
      // Un portazo con el pestillo
      tono(a, 110, t, 0.18, 0.55, 'sine', 55)
      ruido(a, t, 0.12, 0.5, 400)
      tono(a, 1700, t + 0.16, 0.05, 0.12, 'square')
      tono(a, 1250, t + 0.22, 0.05, 0.1, 'square')
      break
    case 'plof':
      tono(a, 300, t, 0.12, 0.35, 'sine', 60)
      ruido(a, t + 0.02, 0.1, 0.3, 500)
      break
    case 'papel':
      // El rollo que gira y el ¡tachán!
      for (let i = 0; i < 6; i++) ruido(a, t + i * 0.04, 0.05, 0.22, 3200)
      ;[784, 988, 1318].forEach((f, i) => tono(a, f, t + 0.26 + i * 0.09, 0.22, 0.13, 'triangle'))
      break
    case 'victoria':
      ;[523, 659, 784, 1046].forEach((f, i) => tono(a, f, t + i * 0.11, 0.32, 0.15, 'triangle'))
      tono(a, 1318, t + 0.46, 0.5, 0.12, 'triangle')
      break
    case 'derrota':
      ;[392, 349, 311, 262].forEach((f, i) => tono(a, f, t + i * 0.16, 0.34, 0.13, 'triangle'))
      break
  }
}
