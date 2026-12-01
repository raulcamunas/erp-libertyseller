/**
 * IMÁGENES DE LISTING · EL CATÁLOGO DE ESTILOS DEL EDITOR (todo lo que se cambia sin gastar IA) Y LOS COLORES. PURO.
 * ==================================================================================================================
 * Tipografías (parejas de Google Fonts: una para titulares y otra para texto), estilos de titular, de tarjeta, de icono, de franja, de fondo, de
 * comparativa, de pasos y de detalles, y los «looks» que cambian varios a la vez. Los colores pasan siempre por `paletaLegible`: el acento se lee
 * sobre blanco, el texto sobre el fondo y ninguno sale gris apagado (lección del bombo blanco y negro, 1 dic 2026).
 */
import type { Diseno, EstiloComparativa, EstiloDetalles, EstiloEscena, EstiloFondo, EstiloFranja, EstiloIcono, EstiloPasos, EstiloTarjeta, EstiloTitular, Plan } from './tipos'

export interface ParejaTipografica {
  id: string
  nombre: string
  /** Para qué productos encaja (se lo enseña a la IA y al editor) */
  para: string
  titulo: { familia: string; peso: number; google: string; espaciado?: string }
  texto: { familia: string; google: string }
  mayusculas: boolean
}

export const PAREJAS: readonly ParejaTipografica[] = [
  { id: 'condensada', nombre: 'Condensada fuerte', para: 'herramientas, deporte, cocina profesional, bricolaje', titulo: { familia: 'Oswald', peso: 700, google: 'Oswald:wght@500;600;700' }, texto: { familia: 'Inter', google: 'Inter:wght@400;500;600;700' }, mayusculas: true },
  { id: 'impacto', nombre: 'Impacto', para: 'ofertas, fitness, motor, productos potentes', titulo: { familia: 'Anton', peso: 400, google: 'Anton' }, texto: { familia: 'Inter', google: 'Inter:wght@400;500;600;700' }, mayusculas: true },
  { id: 'bebas', nombre: 'Póster', para: 'electrónica, gaming, deporte, accesorios', titulo: { familia: 'Bebas Neue', peso: 400, google: 'Bebas+Neue', espaciado: '0.02em' }, texto: { familia: 'Montserrat', google: 'Montserrat:wght@400;500;600;700' }, mayusculas: true },
  { id: 'elegante', nombre: 'Elegante serif', para: 'gourmet, vino, regalo, joyería, decoración', titulo: { familia: 'Playfair Display', peso: 800, google: 'Playfair+Display:wght@600;700;800;900' }, texto: { familia: 'Lato', google: 'Lato:wght@400;700;900' }, mayusculas: false },
  { id: 'romana', nombre: 'Clásica romana', para: 'tradición, artesanía, jamón, aceite, premium', titulo: { familia: 'Cinzel', peso: 700, google: 'Cinzel:wght@600;700;800' }, texto: { familia: 'Lato', google: 'Lato:wght@400;700;900' }, mayusculas: false },
  { id: 'editorial', nombre: 'Editorial', para: 'moda, belleza, hogar con estilo', titulo: { familia: 'DM Serif Display', peso: 400, google: 'DM+Serif+Display' }, texto: { familia: 'Inter', google: 'Inter:wght@400;500;600;700' }, mayusculas: false },
  { id: 'lujo', nombre: 'Lujo fino', para: 'cosmética, joyería, perfumería', titulo: { familia: 'Cormorant Garamond', peso: 700, google: 'Cormorant+Garamond:wght@600;700' }, texto: { familia: 'Montserrat', google: 'Montserrat:wght@400;500;600;700' }, mayusculas: false },
  { id: 'revista', nombre: 'Revista', para: 'libros, papelería, regalos con carácter', titulo: { familia: 'Abril Fatface', peso: 400, google: 'Abril+Fatface' }, texto: { familia: 'Work Sans', google: 'Work+Sans:wght@400;500;600;700' }, mayusculas: false },
  { id: 'seria', nombre: 'Serif seria', para: 'farmacia, salud, profesional, documentos', titulo: { familia: 'Merriweather', peso: 900, google: 'Merriweather:wght@700;900' }, texto: { familia: 'Source Sans 3', google: 'Source+Sans+3:wght@400;600;700' }, mayusculas: false },
  { id: 'calida', nombre: 'Serif cálida', para: 'alimentación casera, panadería, café, mascotas', titulo: { familia: 'Bree Serif', peso: 400, google: 'Bree+Serif' }, texto: { familia: 'Nunito', google: 'Nunito:wght@400;600;700;800' }, mayusculas: false },
  { id: 'redonda', nombre: 'Redonda amable', para: 'bebé, hogar, mascotas, limpieza', titulo: { familia: 'Nunito', peso: 900, google: 'Nunito:wght@400;600;700;800;900' }, texto: { familia: 'Nunito', google: 'Nunito:wght@400;600;700;800;900' }, mayusculas: false },
  { id: 'divertida', nombre: 'Divertida', para: 'juguetes, juegos de mesa, niños, fiestas', titulo: { familia: 'Fredoka', peso: 700, google: 'Fredoka:wght@500;600;700' }, texto: { familia: 'Nunito', google: 'Nunito:wght@400;600;700;800' }, mayusculas: false },
  { id: 'infantil', nombre: 'Infantil gruesa', para: 'juguetes, golosinas, manualidades', titulo: { familia: 'Lilita One', peso: 400, google: 'Lilita+One' }, texto: { familia: 'Nunito', google: 'Nunito:wght@400;600;700;800' }, mayusculas: false },
  { id: 'geometrica', nombre: 'Geométrica', para: 'cualquier cosa: limpia y comercial', titulo: { familia: 'Montserrat', peso: 800, google: 'Montserrat:wght@400;500;600;700;800;900' }, texto: { familia: 'Montserrat', google: 'Montserrat:wght@400;500;600;700;800;900' }, mayusculas: false },
  { id: 'limpia', nombre: 'Limpia moderna', para: 'electrónica, oficina, hogar moderno', titulo: { familia: 'Poppins', peso: 700, google: 'Poppins:wght@400;500;600;700;800' }, texto: { familia: 'Poppins', google: 'Poppins:wght@400;500;600;700;800' }, mayusculas: false },
  { id: 'tecnologica', nombre: 'Tecnológica', para: 'gadgets, informática, audio, domótica', titulo: { familia: 'Space Grotesk', peso: 700, google: 'Space+Grotesk:wght@500;600;700' }, texto: { familia: 'Inter', google: 'Inter:wght@400;500;600;700' }, mayusculas: false },
  { id: 'ancha', nombre: 'Ancha moderna', para: 'marcas jóvenes, bebidas, streetwear', titulo: { familia: 'Unbounded', peso: 800, google: 'Unbounded:wght@500;700;800' }, texto: { familia: 'Outfit', google: 'Outfit:wght@400;500;600;700' }, mayusculas: false },
  { id: 'creativa', nombre: 'Creativa', para: 'diseño, arte, decoración contemporánea', titulo: { familia: 'Syne', peso: 800, google: 'Syne:wght@600;700;800' }, texto: { familia: 'Outfit', google: 'Outfit:wght@400;500;600;700' }, mayusculas: false },
  { id: 'deportiva', nombre: 'Deportiva', para: 'deporte, outdoor, bicis, fitness', titulo: { familia: 'Barlow Condensed', peso: 800, google: 'Barlow+Condensed:wght@600;700;800' }, texto: { familia: 'Barlow', google: 'Barlow:wght@400;500;600;700' }, mayusculas: true },
  { id: 'tecnica', nombre: 'Técnica estrecha', para: 'herramientas, ferretería, motor, industria', titulo: { familia: 'Teko', peso: 600, google: 'Teko:wght@500;600;700' }, texto: { familia: 'Barlow', google: 'Barlow:wght@400;500;600;700' }, mayusculas: true },
  { id: 'retro', nombre: 'Retro', para: 'vintage, música, cerveza artesana, regalos', titulo: { familia: 'Righteous', peso: 400, google: 'Righteous' }, texto: { familia: 'Josefin Sans', google: 'Josefin+Sans:wght@400;600;700' }, mayusculas: false },
  { id: 'vintage', nombre: 'Vintage fina', para: 'decoración, café, barbería, moda clásica', titulo: { familia: 'Josefin Sans', peso: 700, google: 'Josefin+Sans:wght@400;600;700' }, texto: { familia: 'Lato', google: 'Lato:wght@400;700;900' }, mayusculas: true },
  { id: 'negrita', nombre: 'Negrita sólida', para: 'ofertas, packs, productos de gran consumo', titulo: { familia: 'Archivo Black', peso: 400, google: 'Archivo+Black' }, texto: { familia: 'Archivo', google: 'Archivo:wght@400;500;600;700' }, mayusculas: false },
  { id: 'rubik', nombre: 'Amable fuerte', para: 'hogar, cocina, limpieza, mascotas', titulo: { familia: 'Rubik', peso: 800, google: 'Rubik:wght@400;500;700;800' }, texto: { familia: 'Rubik', google: 'Rubik:wght@400;500;700;800' }, mayusculas: false },
  { id: 'fina', nombre: 'Fina y ligera', para: 'cosmética natural, bienestar, textil', titulo: { familia: 'Raleway', peso: 800, google: 'Raleway:wght@400;500;700;800;900' }, texto: { familia: 'Raleway', google: 'Raleway:wght@400;500;700;800;900' }, mayusculas: false },
]

export const parejaDe = (id: string | null | undefined): ParejaTipografica => PAREJAS.find((p) => p.id === id) ?? PAREJAS[0]

/** El enlace de Google Fonts de una o varias parejas */
export function enlaceDeFuentes(ids: readonly string[]): string {
  const familias = new Set<string>()
  for (const id of ids) {
    const p = parejaDe(id)
    familias.add(p.titulo.google)
    familias.add(p.texto.google)
  }
  return `https://fonts.googleapis.com/css2?${[...familias].map((f) => `family=${f}`).join('&')}&display=block`
}

export interface Opcion<T extends string> {
  id: T
  nombre: string
  detalle?: string
}

export const TITULARES: readonly Opcion<EstiloTitular>[] = [
  { id: 'caja', nombre: 'Palabra en caja', detalle: 'La segunda parte dentro de una caja de color' },
  { id: 'caja-inclinada', nombre: 'Caja inclinada', detalle: 'Como la caja, con un giro dinámico' },
  { id: 'subrayado', nombre: 'Subrayado grueso', detalle: 'Una barra de color bajo la segunda parte' },
  { id: 'marcador', nombre: 'Marcador', detalle: 'Resaltada como con rotulador' },
  { id: 'degradado', nombre: 'Degradado', detalle: 'La segunda parte con un degradado de color' },
  { id: 'color', nombre: 'Dos colores', detalle: 'La segunda parte en el color de acento' },
  { id: 'contorno', nombre: 'Contorno', detalle: 'La primera parte solo con el contorno' },
  { id: 'barra', nombre: 'Barra lateral', detalle: 'Una barra de color a la izquierda del titular' },
  { id: 'limpio', nombre: 'Limpio', detalle: 'Un solo color, sin adornos' },
]
export const TARJETAS: readonly Opcion<EstiloTarjeta>[] = [
  { id: 'pildora', nombre: 'Píldora' },
  { id: 'redondeada', nombre: 'Redondeada' },
  { id: 'recta', nombre: 'Recta' },
  { id: 'contorno', nombre: 'Contorno' },
  { id: 'cristal', nombre: 'Cristal' },
  { id: 'sombra', nombre: 'Flotante' },
]
export const ICONOS_ESTILO: readonly Opcion<EstiloIcono>[] = [
  { id: 'circulo', nombre: 'Círculo' },
  { id: 'anillo', nombre: 'Anillo' },
  { id: 'cuadrado', nombre: 'Cuadrado' },
  { id: 'solo', nombre: 'Sin fondo' },
]
export const FRANJAS: readonly Opcion<EstiloFranja>[] = [
  { id: 'oscura', nombre: 'Oscura' },
  { id: 'acento', nombre: 'De color' },
  { id: 'clara', nombre: 'Clara' },
  { id: 'sueltos', nombre: 'Iconos sueltos' },
]
export const FONDOS: readonly Opcion<EstiloFondo>[] = [
  { id: 'halo', nombre: 'Claro con halo' },
  { id: 'liso', nombre: 'Liso' },
  { id: 'degradado', nombre: 'Degradado' },
  { id: 'oscuro', nombre: 'Oscuro' },
  { id: 'puntos', nombre: 'Puntos' },
  { id: 'lineas', nombre: 'Líneas' },
]
export const COMPARATIVAS: readonly Opcion<EstiloComparativa>[] = [
  { id: 'vs', nombre: 'Tarjetas con VS', detalle: 'Las dos fotos enfrentadas y las diferencias debajo' },
  { id: 'tabla', nombre: 'Tabla', detalle: 'Filas con ✓ y ✗ en dos columnas' },
  { id: 'columnas', nombre: 'Dos columnas', detalle: 'Cada lado con su lista' },
]
export const PASOS: readonly Opcion<EstiloPasos>[] = [
  { id: 'mosaico', nombre: 'Mosaico vertical' },
  { id: 'filas', nombre: 'Filas' },
  { id: 'numeros', nombre: 'Números grandes' },
]
export const DETALLES: readonly Opcion<EstiloDetalles>[] = [
  { id: 'lista', nombre: 'Lista y producto' },
  { id: 'alrededor', nombre: 'Alrededor del producto' },
]
export const ESCENAS_ESTILO: readonly Opcion<EstiloEscena>[] = [
  { id: 'degradado', nombre: 'Degradado' },
  { id: 'panel', nombre: 'Panel' },
  { id: 'banda', nombre: 'Banda de color' },
]

/** Los «looks»: cambian varias cosas a la vez (la tipografía y los colores se quedan) */
export const LOOKS: ReadonlyArray<{ id: string; nombre: string; cambios: Partial<Diseno> }> = [
  { id: 'comercial', nombre: 'Comercial', cambios: { titular: 'caja', fondo: 'halo', tarjeta: 'pildora', icono: 'circulo', franja: 'oscura', comparativa: 'vs', pasos: 'mosaico', detalles: 'lista', escena: 'degradado', radio: 40 } },
  { id: 'premium', nombre: 'Premium oscuro', cambios: { titular: 'degradado', fondo: 'oscuro', tarjeta: 'cristal', icono: 'anillo', franja: 'clara', comparativa: 'tabla', pasos: 'numeros', detalles: 'alrededor', escena: 'degradado', radio: 18 } },
  { id: 'minimal', nombre: 'Minimal', cambios: { titular: 'limpio', fondo: 'liso', tarjeta: 'contorno', icono: 'solo', franja: 'sueltos', comparativa: 'columnas', pasos: 'filas', detalles: 'alrededor', escena: 'panel', radio: 6 } },
  { id: 'vivo', nombre: 'Vivo', cambios: { titular: 'caja-inclinada', fondo: 'degradado', tarjeta: 'sombra', icono: 'cuadrado', franja: 'acento', comparativa: 'vs', pasos: 'mosaico', detalles: 'lista', escena: 'banda', radio: 32 } },
  { id: 'editorial', nombre: 'Editorial', cambios: { titular: 'barra', fondo: 'lineas', tarjeta: 'recta', icono: 'anillo', franja: 'oscura', comparativa: 'tabla', pasos: 'filas', detalles: 'alrededor', escena: 'panel', radio: 0 } },
  { id: 'divertido', nombre: 'Divertido', cambios: { titular: 'marcador', fondo: 'puntos', tarjeta: 'redondeada', icono: 'circulo', franja: 'acento', comparativa: 'columnas', pasos: 'numeros', detalles: 'lista', escena: 'banda', radio: 48 } },
]

/* ======================================================================================================================= COLORES */
export function aRgb(hex: string): [number, number, number] {
  let h = String(hex || '').trim().replace('#', '')
  if (h.length === 3) h = h.split('').map((c) => c + c).join('')
  const n = parseInt(h.slice(0, 6), 16)
  if (!/^[0-9a-f]{6}/i.test(h) || Number.isNaN(n)) return [128, 128, 128]
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}
export const aHex = ([r, g, b]: readonly number[]): string => '#' + [r, g, b].map((x) => Math.round(Math.max(0, Math.min(255, x))).toString(16).padStart(2, '0')).join('').toUpperCase()

/** Mezcla dos colores: t = 0 → a, t = 1 → b */
export const mezclar = (a: string, b: string, t: number): string => {
  const x = aRgb(a), y = aRgb(b)
  return aHex(x.map((v, i) => v + (y[i] - v) * t))
}

function luminancia(hex: string): number {
  const f = (c: number) => { const v = c / 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4 }
  const [r, g, b] = aRgb(hex)
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b)
}
/** Contraste WCAG entre dos colores (1–21) */
export function contraste(a: string, b: string): number {
  const [x, y] = [luminancia(a), luminancia(b)].sort((m, n) => n - m)
  return (x + 0.05) / (y + 0.05)
}

function aHsl(hex: string): [number, number, number] {
  const [r, g, b] = aRgb(hex).map((v) => v / 255)
  const max = Math.max(r, g, b), min = Math.min(r, g, b)
  const l = (max + min) / 2
  if (max === min) return [0, 0, l]
  const d = max - min
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min)
  const h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4
  return [h / 6, s, l]
}
function deHsl(h: number, s: number, l: number): string {
  const f = (p: number, q: number, t: number) => {
    if (t < 0) t += 1
    if (t > 1) t -= 1
    if (t < 1 / 6) return p + (q - p) * 6 * t
    if (t < 1 / 2) return q
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6
    return p
  }
  if (s === 0) return aHex([l * 255, l * 255, l * 255])
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s
  const p = 2 * l - q
  return aHex([f(p, q, h + 1 / 3) * 255, f(p, q, h) * 255, f(p, q, h - 1 / 3) * 255])
}

/** Oscurece (paso < 0) o aclara el color hasta que tenga el contraste pedido con el fondo */
function hastaContraste(color: string, fondo: string, minimo: number, paso: number): string {
  const [h, s, l0] = aHsl(color)
  let l = l0
  for (let i = 0; i < 60 && contraste(deHsl(h, s, l), fondo) < minimo; i++) l = Math.max(0.03, Math.min(0.97, l + paso))
  return deHsl(h, s, l)
}

/** Un color gris o apagado no sirve de acento: si lo es, el de respaldo; si no, con un mínimo de saturación */
function vivo(color: string, respaldo: string): string {
  const [h, s, l] = aHsl(color)
  if (s < 0.22) return respaldo
  return deHsl(h, Math.max(s, 0.45), l)
}

export interface Paleta {
  /** Titulares y texto sobre fondo claro */
  oscuro: string
  /** El color de la marca: cajas, iconos, detalles (se lee sobre blanco) */
  acento: string
  /** El texto que va dentro de lo que es de color acento */
  sobreAcento: string
  /** Fondo de las infografías */
  claro: string
  /** Acento muy claro (fondos de tarjeta) */
  suave: string
  /** Acento aclarado (degradados) */
  acentoClaro: string
}

/** Los colores del diseño, con contraste garantizado */
export function paletaLegible(c: { oscuro: string; acento: string; claro: string }): Paleta {
  const oscuro = hastaContraste(c.oscuro, '#FFFFFF', 11, -0.03)
  const acento = hastaContraste(vivo(c.acento, '#E0562A'), '#FFFFFF', 3, -0.03)
  const claro = contraste(c.claro, oscuro) > 11 ? c.claro : '#F7F5F2'
  const sobreAcento = contraste('#FFFFFF', acento) >= contraste(oscuro, acento) ? '#FFFFFF' : oscuro
  return { oscuro, acento, sobreAcento, claro, suave: mezclar(acento, '#FFFFFF', 0.86), acentoClaro: mezclar(acento, '#FFFFFF', 0.22) }
}

/** Unas paletas listas para elegir en el editor (además de la que sugiere la IA) */
export const PALETAS: ReadonlyArray<{ nombre: string; oscuro: string; acento: string; claro: string }> = [
  { nombre: 'Naranja', oscuro: '#1E1B18', acento: '#F26212', claro: '#FAF7F3' },
  { nombre: 'Azul', oscuro: '#0F1B2D', acento: '#1F6FEB', claro: '#F4F7FB' },
  { nombre: 'Verde', oscuro: '#12201A', acento: '#1F9D57', claro: '#F4F8F5' },
  { nombre: 'Rojo', oscuro: '#1F1416', acento: '#D7263D', claro: '#FBF6F6' },
  { nombre: 'Morado', oscuro: '#1A1426', acento: '#7B3FE4', claro: '#F7F4FC' },
  { nombre: 'Rosa', oscuro: '#25141E', acento: '#E0457B', claro: '#FCF5F8' },
  { nombre: 'Turquesa', oscuro: '#0E1F22', acento: '#0E9AA7', claro: '#F2F9F9' },
  { nombre: 'Oro', oscuro: '#1C1A16', acento: '#B8892E', claro: '#FAF8F2' },
  { nombre: 'Terracota', oscuro: '#2A1915', acento: '#B5523B', claro: '#F8F2EC' },
  { nombre: 'Gris pizarra', oscuro: '#161A1F', acento: '#4C6A85', claro: '#F4F5F7' },
  { nombre: 'Amarillo', oscuro: '#1D1B12', acento: '#C79100', claro: '#FBF9F0' },
  { nombre: 'Negro y lima', oscuro: '#111111', acento: '#6E9E00', claro: '#F6F8F1' },
]

/** El diseño de partida: lo que sugiere la IA en el plan, con el look «comercial» */
export function disenoInicial(plan: Plan | null): Diseno {
  const pareja = parejaDe(plan?.marca.pareja)
  return {
    pareja: pareja.id,
    mayusculas: plan?.marca.titulos_en_mayusculas ?? pareja.mayusculas,
    escalaTitular: 1,
    titular: 'caja',
    colores: plan ? { ...plan.marca.colores } : { oscuro: '#1E1B18', acento: '#F26212', claro: '#FAF7F3' },
    fondo: 'halo',
    tarjeta: 'pildora',
    icono: 'circulo',
    franja: 'oscura',
    comparativa: 'vs',
    pasos: 'mosaico',
    detalles: 'lista',
    escena: 'degradado',
    marcaVisible: true,
    sombras: true,
    radio: 40,
    inclinarAlargados: true,
    marcaModo: 'texto',
    logoColor: 'auto',
    logoTam: 1,
  }
}

/** Un diseño guardado al que le falten campos (de una versión anterior) se completa con los de partida */
export const completarDiseno = (d: Partial<Diseno> | null | undefined, plan: Plan | null): Diseno => ({ ...disenoInicial(plan), ...(d ?? {}), colores: { ...disenoInicial(plan).colores, ...(d?.colores ?? {}) } })

/** Parte un titular en dos (lo normal y lo destacado: la última parte, de 1 a 3 palabras, lo más cerca de la mitad) */
export function partirTitular(titular: string): [string, string] {
  const p = titular.trim().split(/\s+/)
  if (p.length <= 2) return ['', titular.trim()]
  let corte = Math.max(1, Math.min(p.length - 1, Math.round(p.length * 0.55)))
  if (p.length - corte > 3) corte = p.length - 3
  return [p.slice(0, corte).join(' '), p.slice(corte).join(' ')]
}
