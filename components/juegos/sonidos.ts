'use client'

/**
 * LOS SONIDOS DE LA SALA DE JUEGOS, hechos con Web Audio (sin ficheros): cartas, fichas, piezas, el «te toca», ganar y perder.
 * Se pueden quitar con el altavoz de la cabecera (se recuerda en este navegador).
 */
export type Sonido = 'carta' | 'ficha' | 'pieza' | 'comer' | 'jaque' | 'turno' | 'victoria' | 'derrota' | 'reaccion' | 'pumba' | 'barajar'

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
    case 'victoria':
      ;[523, 659, 784, 1046].forEach((f, i) => tono(a, f, t + i * 0.11, 0.32, 0.15, 'triangle'))
      tono(a, 1318, t + 0.46, 0.5, 0.12, 'triangle')
      break
    case 'derrota':
      ;[392, 349, 311, 262].forEach((f, i) => tono(a, f, t + i * 0.16, 0.34, 0.13, 'triangle'))
      break
  }
}
