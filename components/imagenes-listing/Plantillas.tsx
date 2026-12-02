/**
 * IMÁGENES DE LISTING · LAS 11 PLANTILLAS (7 del listing a 2000 × 2000 y 4 de A+ a 1940 × 1200), con todos los estilos del editor.
 * ==================================================================================================================================
 * Son maquetas HTML a tamaño real: en pantalla se ven escaladas y al descargar se pintan tal cual (exportar.ts). Todo lo que se cambia aquí es
 * GRATIS: tipografía, colores, titular, tarjetas, iconos, franjas, fondo, comparativa, pasos, detalles y escenas. Lo único que cuesta IA son las
 * escenas (fotos) y los textos, y llegan ya hechos en `plan` y `recursos`.
 *
 * Los textos se ajustan solos (ajuste.ts): data-ajustar en los de tamaño fijo y data-llenar en los bloques que crecen hasta llenar su hueco.
 * Diseño heredado del motor probado (generador4.py, 1 dic 2026): titular en dos niveles, franja de iconos, píldoras con la pieza real, VS,
 * mosaico de pasos, «Lo esencial» si hay pocas piezas, abanico de packs, render fundido con multiply (sin sombras dobles), productos alargados en diagonal.
 */
import type { CSSProperties, ReactNode } from 'react'
import { mezclar, paletaLegible, parejaDe, partirTitular, type Paleta } from '@/lib/imagenes-listing/estilos'
import { ROTULOS, type IdiomaOEs } from '@/lib/imagenes-listing/idiomas'
import type { Diseno, IdImagen, Plan } from '@/lib/imagenes-listing/tipos'
import { IconoListing } from './iconos'
import { puntoSobreElProducto } from './procesado'

/* ======================================================================================================================= LO QUE NECESITA */
export interface ImagenLista {
  url: string
  ancho: number
  alto: number
  /** Un render de estudio con fondo blanco (se funde con multiply); si no, un recorte con transparencia (lleva sombra) */
  render: boolean
}

export interface Recursos {
  /** El producto para las fotos grandes: el render aprobado o el recorte de la foto principal (ya inclinado si es muy alargado y se pide) */
  heroe: ImagenLista | null
  /** El mismo sin inclinar (para el abanico de los packs) */
  heroeRecto: ImagenLista | null
  /** Los accesorios o envases que van junto al producto en la principal */
  extras: ImagenLista[]
  /** El recorte de la foto principal y sus puntos opacos: las líneas de los detalles acaban sobre la pieza */
  pieza: { url: string; ancho: number; alto: number; puntos: Float32Array | null; caja: [number, number, number, number]; foto: string } | null
  /** claveMini(foto, caja) → miniatura de esa pieza */
  minis: Record<string, string>
  escenas: { foto2?: string; foto4?: string; pasos?: Array<string | undefined>; aplus3?: string; generico?: string }
  marca: string
  /** El logo subido: sus colores (PNG sin fondo) y su vector de un color */
  logo: { url: string; ancho: number; alto: number; vector: { d: string; ancho: number; alto: number } | null } | null
}

export const claveMini = (foto: string, caja: number[]) => `${foto}|${(caja ?? []).map((n) => Number(n).toFixed(3)).join(',')}`

export const TAMANOS: Record<IdImagen, [number, number]> = {
  principal: [2000, 2000], beneficio: [2000, 2000], detalles: [2000, 2000], lifestyle: [2000, 2000], comparativa: [2000, 2000], uso: [2000, 2000],
  cierre: [2000, 2000], aplus1: [1940, 1200], aplus2: [1940, 1200], aplus3: [1940, 1200], aplus4: [1940, 1200],
}

/* ======================================================================================================================= EL TEMA */
interface Tema {
  d: Diseno
  p: Paleta
  oscuro: boolean
  tit: CSSProperties
  fX: string
  /** Texto principal y secundario sobre el fondo de la página */
  tinta: string
  tinta2: string
  /** Fondo de las tarjetas */
  sup: string
  sombra: (s: string) => string | undefined
  /** Un radio de esquina escalado con el ajuste «Esquinas» (40 = el de partida) */
  rad: (px: number) => number
}

function tema(d: Diseno): Tema {
  const p = paletaLegible(d.colores)
  const par = parejaDe(d.pareja)
  const oscuro = d.fondo === 'oscuro'
  return {
    d, p, oscuro, fX: par.texto.familia,
    tit: { fontFamily: `'${par.titulo.familia}', sans-serif`, fontWeight: par.titulo.peso, textTransform: d.mayusculas ? 'uppercase' : 'none', lineHeight: 1.04, letterSpacing: par.titulo.espaciado ?? '.005em' },
    tinta: oscuro ? '#FFFFFF' : p.oscuro,
    tinta2: oscuro ? 'rgba(255,255,255,.78)' : mezclar(p.oscuro, '#FFFFFF', 0.22),
    sup: oscuro ? 'rgba(255,255,255,.08)' : p.suave,
    sombra: (s) => (d.sombras ? s : undefined),
    rad: (px) => Math.round((px * d.radio) / 40),
  }
}

const abs = (x: number, y: number, w?: number, h?: number, extra?: CSSProperties): CSSProperties => ({ position: 'absolute', left: x, top: y, width: w, height: h, ...extra })
const centro: CSSProperties = { display: 'flex', alignItems: 'center', justifyContent: 'center' }
const una: CSSProperties = { whiteSpace: 'nowrap', overflow: 'hidden', minWidth: 0 }
const flex1: CSSProperties = { flex: 1, minWidth: 0 }

/* ======================================================================================================================= PIEZAS */
function Lienzo({ ancho, alto, t, children, blanco }: { ancho: number; alto: number; t: Tema; children: ReactNode; blanco?: boolean }) {
  return (
    // Todo lo heredable, fijado: la maqueta va dentro de botones y paneles del ERP (un botón centra el texto) y al exportar se copia tal cual
    <div style={{
      position: 'relative', width: ancho, height: alto, overflow: 'hidden', fontFamily: `'${t.fX}', sans-serif`, color: t.tinta, background: '#FFFFFF', WebkitFontSmoothing: 'antialiased',
      boxSizing: 'border-box', textAlign: 'left', lineHeight: 'normal', letterSpacing: 'normal', whiteSpace: 'normal', fontWeight: 400, fontStyle: 'normal', textTransform: 'none', fontSize: 16, wordSpacing: 'normal',
    }}>
      {!blanco && <Fondo t={t} />}
      {children}
    </div>
  )
}

function Fondo({ t }: { t: Tema }) {
  const { p, d } = t
  const bg = {
    halo: `radial-gradient(70% 60% at 80% 40%, ${mezclar(p.acento, '#FFFFFF', 0.78)} 0%, ${mezclar(p.oscuro, '#FFFFFF', 0.95)} 60%, #FFFFFF 100%)`,
    liso: p.claro,
    degradado: `linear-gradient(160deg, #FFFFFF 0%, ${p.claro} 45%, ${mezclar(p.acento, '#FFFFFF', 0.68)} 100%)`,
    oscuro: `radial-gradient(80% 70% at 70% 35%, ${mezclar(p.oscuro, p.acento, 0.3)} 0%, ${p.oscuro} 72%)`,
    puntos: `radial-gradient(${mezclar(p.acento, '#FFFFFF', 0.55)} 2.6px, transparent 3.2px) 0 0 / 46px 46px, ${p.claro}`,
    lineas: `repeating-linear-gradient(135deg, ${mezclar(p.acento, '#FFFFFF', 0.86)} 0 3px, transparent 3px 40px), ${p.claro}`,
  }[d.fondo]
  return <div style={{ position: 'absolute', inset: 0, background: bg }} />
}

/** El titular en dos niveles (lo normal y lo destacado, según el estilo elegido) y el subtítulo debajo */
function Titular({ t, texto, x = 0, y = 0, ancho, tam, claro = false, alinear = 'left', sub, subTam, enFlujo = false }: {
  t: Tema; texto: string; x?: number; y?: number; ancho: number; tam: number; claro?: boolean; alinear?: 'left' | 'center'; sub?: string; subTam?: number; enFlujo?: boolean
}) {
  const { p, d } = t
  const [a, b] = partirTitular(texto || '')
  const T = Math.round(tam * (d.escalaTitular || 1))
  const col = claro ? '#FFFFFF' : t.tinta
  const sombraTexto = claro ? '0 4px 24px rgba(0,0,0,.45)' : undefined
  const radioCaja = `${(0.16 * d.radio) / 40}em`
  const vivoSobreOscuro = mezclar(p.acento, '#FFFFFF', 0.28)
  let estiloA: CSSProperties = {}
  let estiloB: CSSProperties = {}
  switch (d.titular) {
    case 'caja':
    case 'caja-inclinada':
      estiloB = {
        display: 'inline-block', background: `linear-gradient(100deg, ${p.acento}, ${p.acentoClaro})`, color: p.sobreAcento, padding: '.06em .32em .02em', borderRadius: radioCaja,
        boxShadow: t.sombra(`0 .08em .25em ${p.acento}55`), textShadow: 'none', transform: d.titular === 'caja-inclinada' ? 'rotate(-2.5deg)' : undefined, margin: d.titular === 'caja-inclinada' ? '.06em 0' : undefined,
      }
      break
    case 'subrayado':
      estiloB = { backgroundImage: `linear-gradient(${p.acento}, ${p.acento})`, backgroundSize: '100% .14em', backgroundPosition: '0 96%', backgroundRepeat: 'no-repeat', padding: '0 .04em .06em' }
      break
    case 'marcador':
      // Sobre foto, el trazo cubre la letra entera (si no, media letra oscura queda sobre fondo oscuro); sobre claro, el subrayado de rotulador
      estiloB = claro
        ? { background: p.acento, padding: '0 .16em .06em', color: p.sobreAcento, textShadow: 'none' }
        : { background: `linear-gradient(transparent 40%, ${mezclar(p.acento, '#FFFFFF', 0.5)} 40% 90%, transparent 90%)`, padding: '0 .14em', color: t.tinta, textShadow: 'none' }
      break
    case 'degradado':
      estiloB = {
        backgroundImage: `linear-gradient(90deg, ${claro ? vivoSobreOscuro : p.acento}, ${claro ? '#FFFFFF' : mezclar(p.acento, p.oscuro, 0.45)})`, WebkitBackgroundClip: 'text', backgroundClip: 'text',
        color: 'transparent', WebkitTextFillColor: 'transparent', textShadow: 'none', paddingBottom: '.06em',
      }
      break
    case 'color':
      estiloB = { color: claro || t.oscuro ? vivoSobreOscuro : p.acento }
      break
    case 'contorno':
      estiloA = { color: 'transparent', WebkitTextStroke: `${Math.max(2, T * 0.022)}px ${col}`, textShadow: 'none' }
      estiloB = { color: claro || t.oscuro ? vivoSobreOscuro : p.acento }
      break
    case 'barra':
      estiloB = { color: claro || t.oscuro ? vivoSobreOscuro : p.acento }
      break
    default:
      break
  }
  const linea = (contenido: ReactNode, estilo: CSSProperties, margen = 0) => (
    <div data-ajustar="1" data-fs={T} style={{ ...t.tit, fontSize: T, maxWidth: ancho, whiteSpace: 'nowrap', color: col, textShadow: sombraTexto, marginTop: margen, textAlign: alinear, padding: d.titular === 'caja-inclinada' ? '0 .08em' : undefined }}>
      <span style={{ display: 'inline-block', ...estilo }}>{contenido}</span>
    </div>
  )
  const al = alinear === 'center' ? 'center' : 'flex-start'
  const lineas = (
    <>
      {a && linea(a, estiloA)}
      {linea(b, estiloB, a ? 10 : 0)}
    </>
  )
  return (
    <div style={{ ...(enFlujo ? { position: 'relative' } : abs(x, y)), width: ancho, display: 'flex', flexDirection: 'column', alignItems: al }}>
      {d.titular === 'barra' ? (
        <div style={{ borderLeft: `${Math.round(T * 0.12)}px solid ${p.acento}`, paddingLeft: Math.round(T * 0.3), display: 'flex', flexDirection: 'column', alignItems: al, maxWidth: ancho }}>{lineas}</div>
      ) : lineas}
      {sub && (
        <div data-ajustar="3" data-fs={subTam ?? Math.round(T * 0.36)} style={{
          fontSize: subTam ?? Math.round(T * 0.36), lineHeight: 1.3, fontWeight: 500, color: claro ? '#F2F2F2' : t.tinta2, width: ancho - 40, textAlign: alinear, marginTop: 22,
          textShadow: claro ? '0 2px 14px rgba(0,0,0,.55)' : undefined, overflow: 'hidden',
        }}>{sub}</div>
      )}
    </div>
  )
}

/** El color del logo según el ajuste: null = sus colores originales */
function colorDeLogo(t: Tema, claro: boolean): string | null {
  const c = t.d.logoColor ?? 'auto'
  const sobreOscuro = claro || t.oscuro
  if (c === 'original') return null
  if (c === 'oscuro') return t.p.oscuro
  if (c === 'blanco') return '#FFFFFF'
  if (c === 'acento') return sobreOscuro ? mezclar(t.p.acento, '#FFFFFF', 0.25) : t.p.acento
  if (/^#[0-9a-f]{6}$/i.test(c)) return c
  return sobreOscuro ? '#FFFFFF' : t.p.oscuro
}

/** El logo, del color elegido (su vector) o con sus colores (el PNG sin fondo), dentro de una caja máxima */
function Logo({ t, logo, maxAncho, maxAlto, claro }: { t: Tema; logo: NonNullable<Recursos['logo']>; maxAncho: number; maxAlto: number; claro: boolean }) {
  const color = colorDeLogo(t, claro)
  const v = color ? logo.vector : null
  const base = v ?? { ancho: logo.ancho, alto: logo.alto }
  const esc = Math.min(maxAncho / Math.max(1, base.ancho), maxAlto / Math.max(1, base.alto))
  const w = Math.round(base.ancho * esc), h = Math.round(base.alto * esc)
  const sombra = claro ? 'drop-shadow(0 2px 12px rgba(0,0,0,.35))' : undefined
  if (v && color) {
    return (
      <svg width={w} height={h} viewBox={`0 0 ${v.ancho} ${v.alto}`} style={{ display: 'block', filter: sombra }}>
        <path d={v.d} fill={color} fillRule="evenodd" />
      </svg>
    )
  }
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={logo.url} alt="" width={w} height={h} style={{ display: 'block', width: w, height: h, filter: sombra }} />
}

function MarcaTexto({ t, r, y = 60, claro = false }: { t: Tema; r: Recursos; y?: number; claro?: boolean }) {
  if (!t.d.marcaVisible) return null
  if (t.d.marcaModo === 'logo' && r.logo) {
    const k = t.d.logoTam ?? 1
    return <div style={{ position: 'absolute', right: 70, top: y - 6 }}><Logo t={t} logo={r.logo} maxAncho={480 * k} maxAlto={110 * k} claro={claro} /></div>
  }
  if (!r.marca) return null
  return (
    <div data-ajustar="1" data-fs={54} style={{ ...t.tit, position: 'absolute', right: 70, top: y, maxWidth: 480, whiteSpace: 'nowrap', textAlign: 'right', fontSize: 54, letterSpacing: '.18em', textTransform: 'uppercase', color: claro ? '#FFFFFF' : t.tinta, opacity: 0.92, textShadow: claro ? '0 2px 14px rgba(0,0,0,.45)' : undefined }}>
      {r.marca}
    </div>
  )
}

/** El distintivo de un icono o de un número, en em, según el estilo de iconos */
function Insignia({ t, em, icono, contenido, sobreOscuro = false }: { t: Tema; em: number; icono?: string; contenido?: ReactNode; sobreOscuro?: boolean }) {
  const { p, d } = t
  const vivo = sobreOscuro || t.oscuro ? mezclar(p.acento, '#FFFFFF', 0.25) : p.acento
  const base: CSSProperties = { width: `${em}em`, height: `${em}em`, flex: 'none', ...centro }
  let caja: CSSProperties
  let color: string
  switch (d.icono) {
    case 'anillo':
      caja = { ...base, borderRadius: '50%', border: `${em * 0.075}em solid ${vivo}`, background: sobreOscuro || t.oscuro ? 'transparent' : '#FFFFFF' }
      color = vivo
      break
    case 'cuadrado':
      caja = { ...base, borderRadius: `${em * 0.26}em`, background: p.acento }
      color = p.sobreAcento
      break
    case 'solo':
      caja = { ...base }
      color = vivo
      break
    default:
      caja = { ...base, borderRadius: '50%', background: p.acento }
      color = p.sobreAcento
  }
  return (
    <div style={caja}>
      {icono ? <IconoListing nombre={icono} tam={`${em * (d.icono === 'solo' ? 0.82 : 0.56)}em`} color={color} grosor={2} /> : <span style={{ ...t.tit, fontSize: `${em * 0.4}em`, color, textTransform: 'none' }}>{contenido}</span>}
    </div>
  )
}

/** Una tarjeta en em (píldora, redondeada, recta…): lo de la izquierda, el título en una línea y la explicación debajo */
function Tarjeta({ t, izq, titulo, texto, unaLinea = true, sobreFoto = false, blanca = false }: { t: Tema; izq?: ReactNode; titulo: string; texto?: string; unaLinea?: boolean; sobreFoto?: boolean; blanca?: boolean }) {
  const { p, d } = t
  const claroDeVerdad = sobreFoto || blanca || !t.oscuro
  let estilo: CSSProperties = { display: 'flex', alignItems: 'center', gap: '.5em', padding: '.3em .9em .3em .3em' }
  const fondoSuave = sobreFoto ? 'rgba(255,255,255,.94)' : blanca ? '#FFFFFF' : t.sup
  switch (d.tarjeta) {
    case 'redondeada':
      estilo = { ...estilo, borderRadius: `${Math.max(0.1, (0.6 * d.radio) / 40)}em`, background: fondoSuave, boxShadow: t.sombra(`0 .2em .55em ${p.oscuro}18`) }
      break
    case 'recta':
      estilo = { ...estilo, borderRadius: 0, background: fondoSuave, borderLeft: `.16em solid ${p.acento}`, padding: '.3em .9em .3em .4em' }
      break
    case 'contorno':
      estilo = { ...estilo, borderRadius: `${(0.6 * d.radio) / 40}em`, background: sobreFoto ? 'rgba(255,255,255,.92)' : claroDeVerdad ? '#FFFFFF' : 'transparent', border: `.06em solid ${p.acento}` }
      break
    case 'cristal':
      estilo = { ...estilo, borderRadius: `${(0.7 * d.radio) / 40}em`, background: sobreFoto ? 'rgba(255,255,255,.82)' : t.oscuro ? 'rgba(255,255,255,.1)' : 'rgba(255,255,255,.6)', border: `.04em solid ${t.oscuro && !sobreFoto ? 'rgba(255,255,255,.22)' : 'rgba(255,255,255,.95)'}`, boxShadow: t.sombra(`0 .2em .8em ${p.oscuro}14`) }
      break
    case 'sombra':
      estilo = { ...estilo, borderRadius: `${(0.6 * d.radio) / 40}em`, background: t.oscuro && !sobreFoto && !blanca ? 'rgba(255,255,255,.1)' : '#FFFFFF', boxShadow: t.sombra(`0 .35em 1.1em ${p.oscuro}2E`) }
      break
    default:
      estilo = { ...estilo, borderRadius: 999, background: fondoSuave, boxShadow: t.sombra(`0 .2em .55em ${p.oscuro}18`) }
  }
  const tinta = claroDeVerdad && (sobreFoto || blanca || !t.oscuro) ? p.oscuro : '#FFFFFF'
  const tinta2 = tinta === '#FFFFFF' ? 'rgba(255,255,255,.75)' : mezclar(p.oscuro, '#FFFFFF', 0.25)
  return (
    <div style={estilo}>
      {izq}
      <div style={flex1}>
        <div className={unaLinea ? 'una' : undefined} style={{ ...t.tit, fontSize: '1em', lineHeight: 1.05, color: tinta, ...(unaLinea ? una : {}) }}>{titulo}</div>
        {texto && <div style={{ fontSize: '.6em', lineHeight: 1.28, fontWeight: 500, marginTop: '.15em', color: tinta2 }}>{texto}</div>}
      </div>
    </div>
  )
}

/** Un bloque cuya letra crece hasta llenar su hueco (ajuste.ts) */
function Bloque({ x, y, w, h, max = 60, gap, children, extra }: { x: number; y: number; w: number; h: number; max?: number; gap?: string; children: ReactNode; extra?: CSSProperties }) {
  return (
    <div data-llenar={max} style={{ ...abs(x, y, w, h), overflow: 'hidden', display: 'flex', flexDirection: 'column', justifyContent: 'space-evenly', gap, ...extra }}>
      {children}
    </div>
  )
}

/** La franja de iconos a lo ancho */
function Franja({ t, items, x = 60, y, ancho = 1880, alto = 260, sobreFoto = false }: { t: Tema; items: Array<{ icono: string; texto: string }>; x?: number; y: number; ancho?: number; alto?: number; sobreFoto?: boolean }) {
  const { p, d } = t
  if (!items.length) return null
  if (d.franja === 'sueltos') {
    return (
      <div style={{ ...abs(x, y, ancho, alto), display: 'flex', gap: 22 }}>
        {items.map((it, i) => (
          <div key={i} style={{
            flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', textAlign: 'center', padding: '0 16px', borderRadius: t.rad(32),
            background: sobreFoto ? 'rgba(255,255,255,.94)' : t.oscuro ? 'rgba(255,255,255,.07)' : '#FFFFFF', boxShadow: t.sombra(`0 14px 34px ${p.oscuro}22`),
          }}>
            <div style={{ fontSize: 56 }}><Insignia t={t} em={2} icono={it.icono} /></div>
            <div data-ajustar="2" data-fs={30} style={{ fontSize: 30, lineHeight: 1.2, fontWeight: 600, color: sobreFoto || !t.oscuro ? p.oscuro : '#FFFFFF', marginTop: 12, width: '100%', overflow: 'hidden' }}>{it.texto}</div>
          </div>
        ))}
      </div>
    )
  }
  const v = {
    oscura: { bg: `linear-gradient(100deg, ${p.oscuro}, ${mezclar(p.oscuro, p.acento, 0.35)})`, tx: '#FFFFFF', ic: '#FFFFFF', sep: 'rgba(255,255,255,.25)', borde: undefined },
    acento: { bg: `linear-gradient(100deg, ${p.acento}, ${p.acentoClaro})`, tx: p.sobreAcento, ic: p.sobreAcento, sep: p.sobreAcento === '#FFFFFF' ? 'rgba(255,255,255,.3)' : `${p.oscuro}33`, borde: undefined },
    clara: { bg: '#FFFFFF', tx: p.oscuro, ic: p.acento, sep: mezclar(p.oscuro, '#FFFFFF', 0.86), borde: `3px solid ${mezclar(p.acento, '#FFFFFF', 0.6)}` },
  }[d.franja === 'acento' || d.franja === 'clara' ? d.franja : 'oscura']
  return (
    <div style={{ ...abs(x, y, ancho, alto), borderRadius: t.rad(40), display: 'flex', background: v.bg, border: v.borde, boxShadow: t.sombra(`0 20px 50px ${p.oscuro}40`) }}>
      {items.map((it, i) => (
        <div key={i} style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', textAlign: 'center', padding: '0 14px', borderLeft: i ? `2px solid ${v.sep}` : undefined }}>
          <IconoListing nombre={it.icono} tam={84} color={v.ic} grosor={1.7} />
          <div data-ajustar="2" data-fs={32} style={{ fontSize: 32, lineHeight: 1.2, fontWeight: 600, color: v.tx, marginTop: 14, width: '100%', overflow: 'hidden' }}>{it.texto}</div>
        </div>
      ))}
    </div>
  )
}

/** El producto: un render se funde con el fondo (multiply: su blanco desaparece y su sombra de estudio se queda); un recorte lleva sombra */
function Producto({ t, img, x, y, w, h, estilo }: { t: Tema; img: ImagenLista | null; x: number; y: number; w: number; h: number; estilo?: CSSProperties }) {
  if (!img) return null
  // Sobre fondo oscuro, un render (fondo blanco fundido con multiply) se pondría oscuro: va sobre una tarjeta de estudio clara
  const estudio = img.render && t.oscuro
  return (
    <div style={{
      ...abs(x, y, w, h), ...centro,
      ...(estudio ? { padding: '5%', borderRadius: t.rad(40), background: 'radial-gradient(75% 70% at 50% 42%, #FFFFFF 0%, #F3F1EC 68%, #E4E0D8 100%)', boxShadow: t.sombra('0 24px 60px rgba(0,0,0,.35)') } : {}),
    }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={img.url} alt="" data-producto={img.render ? undefined : '1'} style={{
        position: 'relative', width: '100%', height: '100%', objectFit: 'contain',
        ...(img.render ? { mixBlendMode: 'multiply' } : { filter: t.d.sombras ? 'drop-shadow(0 34px 34px rgba(0,0,0,.25))' : undefined }), ...estilo,
      }} />
    </div>
  )
}

/** Una escena de la IA; si aún no está, el producto sobre un degradado de la marca (para que el diseño se vea igual) */
function Escena({ t, url, r, x, y, w, h, posicion = '50% 50%', radio = 0, sombra }: { t: Tema; url?: string; r: Recursos; x: number; y: number; w: number; h: number; posicion?: string; radio?: number; sombra?: string }) {
  const base: CSSProperties = { ...abs(x, y, w, h), borderRadius: radio, overflow: 'hidden', boxShadow: sombra }
  if (url) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={url} alt="" style={{ ...base, objectFit: 'cover', objectPosition: posicion }} />
  }
  return (
    <div data-falta="escena" style={{ ...base, background: `radial-gradient(70% 60% at 50% 60%, #FFFFFF 0%, ${t.p.claro} 55%, ${mezclar(t.p.acento, '#FFFFFF', 0.55)} 100%)` }}>
      {r.heroe && <Producto t={{ ...t, oscuro: false }} img={r.heroe} x={w * 0.2} y={h * 0.3} w={w * 0.6} h={h * 0.6} />}
    </div>
  )
}

const velo = (dir: string, fuerza = 0.78) => `linear-gradient(${dir}, rgba(0,0,0,${fuerza}), rgba(0,0,0,${fuerza * 0.45}) 60%, rgba(0,0,0,0))`

/* ======================================================================================================================= LAS PLANTILLAS */
interface Props {
  plan: Plan
  d: Diseno
  r: Recursos
  /** La composición de esta imagen (COMPOSICIONES); sin ella, la del diseño general */
  composicion?: string
  /** El idioma de los textos (para los rótulos fijos de las plantillas; los demás vienen ya traducidos en el plan) */
  idioma?: IdiomaOEs
}

/** Las composiciones de cada imagen, para elegirlas una a una (las primeras son las del diseño general) */
export const COMPOSICIONES: Partial<Record<IdImagen, ReadonlyArray<{ id: string; nombre: string }>>> = {
  beneficio: [{ id: 'degradado', nombre: 'Foto entera' }, { id: 'panel', nombre: 'Foto en panel' }, { id: 'banda', nombre: 'Banda arriba' }, { id: 'partida', nombre: 'Foto y columna' }, { id: 'tarjetas', nombre: 'Tarjetas flotantes' }],
  detalles: [{ id: 'lista', nombre: 'Lista y producto' }, { id: 'alrededor', nombre: 'Alrededor' }, { id: 'lupas', nombre: 'Lupas' }, { id: 'mosaico', nombre: 'Mosaico' }],
  lifestyle: [{ id: 'degradado', nombre: 'Foto entera' }, { id: 'panel', nombre: 'Foto en panel' }, { id: 'banda', nombre: 'Banda arriba' }, { id: 'partida', nombre: 'Foto y columna' }, { id: 'cita', nombre: 'Titular centrado' }],
  comparativa: [{ id: 'vs', nombre: 'Tarjetas con VS' }, { id: 'tabla', nombre: 'Tabla' }, { id: 'columnas', nombre: 'Dos columnas' }],
  uso: [{ id: 'mosaico', nombre: 'Mosaico' }, { id: 'filas', nombre: 'Filas' }, { id: 'numeros', nombre: 'Números grandes' }, { id: 'linea', nombre: 'Línea de pasos' }],
  cierre: [{ id: 'clasico', nombre: 'Lista y foto' }, { id: 'central', nombre: 'Producto en el centro' }],
  aplus1: [{ id: 'clasico', nombre: 'Datos y producto' }, { id: 'centrado', nombre: 'Producto centrado' }, { id: 'banda', nombre: 'Banda oscura' }],
  aplus2: [{ id: 'lineas', nombre: 'Con líneas' }, { id: 'rejilla', nombre: 'Rejilla' }],
  aplus3: [{ id: 'degradado', nombre: 'Foto entera' }, { id: 'panel', nombre: 'Foto en panel' }, { id: 'banda', nombre: 'Banda lateral' }],
  aplus4: [{ id: 'clasico', nombre: 'Preguntas y sello' }, { id: 'columnas', nombre: 'Dos columnas' }],
}

/** La composición que sale si no se elige ninguna (la del diseño general) */
export function composicionPorDefecto(id: IdImagen, d: Diseno): string | undefined {
  if (id === 'beneficio' || id === 'lifestyle' || id === 'aplus3') return d.escena
  if (id === 'detalles') return d.detalles
  if (id === 'comparativa') return d.comparativa
  if (id === 'uso') return d.pasos
  return COMPOSICIONES[id]?.[0]?.id
}

/** Foto a un lado y columna de texto al otro (beneficio y lifestyle) */
function Partida({ t, r, url, titular, subtitulo, items }: { t: Tema; r: Recursos; url?: string; titular: string; subtitulo: string; items: Array<{ icono: string; titulo: string; texto?: string }> }) {
  return (
    <Lienzo ancho={2000} alto={2000} t={t}>
      <Escena t={t} r={r} url={url} x={0} y={0} w={1060} h={2000} posicion="45% 50%" />
      <div style={{ ...abs(1060, 0, 8, 2000), background: t.p.acento }} />
      <Titular t={t} texto={titular} x={1150} y={170} ancho={780} tam={104} sub={subtitulo} subTam={38} />
      <MarcaTexto t={t} r={r} y={56} />
      <Bloque x={1150} y={760} w={780} h={1160} max={64} gap=".45em">
        {items.map((it, i) => <Tarjeta key={i} t={t} unaLinea={false} izq={<Insignia t={t} em={2.4} icono={it.icono} />} titulo={it.titulo} texto={it.texto} />)}
      </Bloque>
    </Lienzo>
  )
}

function Principal({ plan, d, r }: Props) {
  const t = tema(d)
  void plan
  if (r.extras.length) {
    const altoX = Math.floor(1700 / r.extras.length)
    return (
      <Lienzo ancho={2000} alto={2000} t={t} blanco>
        {r.extras.map((x, k) => <Producto key={k} t={{ ...t, oscuro: false }} img={x} x={80} y={150 + k * altoX} w={620} h={altoX - 60} />)}
        <Producto t={{ ...t, oscuro: false }} img={r.heroe} x={640} y={100} w={1290} h={1800} />
      </Lienzo>
    )
  }
  return (
    <Lienzo ancho={2000} alto={2000} t={t} blanco>
      <Producto t={{ ...t, oscuro: false }} img={r.heroe} x={90} y={90} w={1820} h={1820} />
    </Lienzo>
  )
}

/** Las fotos con escena (beneficio y lifestyle): degradado sobre la foto, foto en panel, o banda de color arriba */
function ConEscena({ t, r, url, titular, subtitulo, abajo }: { t: Tema; r: Recursos; url?: string; titular: string; subtitulo: string; abajo: (sobreFoto: boolean, panel: boolean) => ReactNode }) {
  const { d, p } = t
  const anchoTit = d.marcaVisible && r.marca ? 1300 : 1840
  if (d.escena === 'panel') {
    return (
      <Lienzo ancho={2000} alto={2000} t={t}>
        <Titular t={t} texto={titular} x={80} y={70} ancho={anchoTit} tam={112} sub={subtitulo} subTam={42} />
        <MarcaTexto t={t} r={r} />
        <Escena t={t} r={r} url={url} x={60} y={450} w={1880} h={1490} radio={t.rad(48)} sombra={t.sombra(`0 24px 60px ${p.oscuro}33`)} />
        {abajo(true, true)}
      </Lienzo>
    )
  }
  if (d.escena === 'banda') {
    return (
      <Lienzo ancho={2000} alto={2000} t={t}>
        <Escena t={t} r={r} url={url} x={0} y={600} w={2000} h={1400} />
        <div style={{ ...abs(0, 0, 2000, 600), background: `linear-gradient(110deg, ${p.oscuro}, ${mezclar(p.oscuro, p.acento, 0.4)})` }} />
        <Titular t={t} texto={titular} x={80} y={70} ancho={anchoTit} tam={120} claro sub={subtitulo} subTam={42} />
        <MarcaTexto t={t} r={r} claro />
        {abajo(true, false)}
      </Lienzo>
    )
  }
  return (
    <Lienzo ancho={2000} alto={2000} t={t} blanco>
      <Escena t={t} r={r} url={url} x={0} y={0} w={2000} h={2000} />
      <div style={{ ...abs(0, 0, 2000, 760), background: velo('180deg') }} />
      <Titular t={t} texto={titular} x={80} y={80} ancho={anchoTit} tam={132} claro sub={subtitulo} subTam={48} />
      <MarcaTexto t={t} r={r} claro />
      {abajo(true, false)}
    </Lienzo>
  )
}

function Beneficio({ plan, d: d0, r, composicion }: Props) {
  const c = composicion ?? d0.escena
  const d = ['degradado', 'panel', 'banda'].includes(c) ? { ...d0, escena: c as Diseno['escena'] } : d0
  const t = tema(d)
  const f2 = plan.foto2
  if (c === 'partida') return <Partida t={t} r={r} url={r.escenas.foto2} titular={f2.titular} subtitulo={f2.subtitulo} items={(f2.beneficios ?? []).map((b) => ({ icono: b.icono, titulo: b.titulo, texto: b.texto }))} />
  if (c === 'tarjetas') {
    const bs = (f2.beneficios ?? []).slice(0, 4)
    return (
      <Lienzo ancho={2000} alto={2000} t={t} blanco>
        <Escena t={t} r={r} url={r.escenas.foto2} x={0} y={0} w={2000} h={2000} />
        <div style={{ ...abs(0, 0, 2000, 760), background: velo('180deg') }} />
        <div style={{ ...abs(0, 1300, 2000, 700), background: velo('0deg', 0.55) }} />
        <Titular t={t} texto={f2.titular} x={80} y={80} ancho={d.marcaVisible && r.marca ? 1300 : 1840} tam={132} claro sub={f2.subtitulo} subTam={48} />
        <MarcaTexto t={t} r={r} claro />
        <div style={{ ...abs(60, 1440, 1880, 500), display: 'flex', gap: 28 }}>
          {bs.map((b, i) => (
            <div key={i} style={{ flex: 1, minWidth: 0, borderRadius: t.rad(36), background: 'rgba(255,255,255,.95)', boxShadow: t.sombra('0 24px 50px rgba(0,0,0,.3)'), padding: '40px 30px', display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center' }}>
              <div style={{ fontSize: 56 }}><Insignia t={t} em={2.1} icono={b.icono} /></div>
              <div data-ajustar="2" data-fs={54} style={{ ...t.tit, fontSize: 54, color: t.p.oscuro, marginTop: 24, width: '100%', overflow: 'hidden' }}>{b.titulo}</div>
              <div data-ajustar="4" data-fs={34} style={{ fontSize: 34, lineHeight: 1.3, fontWeight: 500, color: mezclar(t.p.oscuro, '#FFFFFF', 0.25), marginTop: 14, width: '100%', overflow: 'hidden' }}>{b.texto}</div>
            </div>
          ))}
        </div>
      </Lienzo>
    )
  }
  const items = [...(f2.beneficios ?? []).map((b) => ({ icono: b.icono, texto: b.titulo })), ...(plan.foto3.datos ?? []).slice(0, f2.beneficios?.length >= 4 ? 0 : 1).map((x) => ({ icono: x.icono, texto: `${x.valor} · ${x.etiqueta}` }))]
  return (
    <ConEscena t={t} r={r} url={r.escenas.foto2} titular={f2.titular} subtitulo={f2.subtitulo}
      abajo={(sobreFoto, panel) => <Franja t={t} items={items} x={panel ? 110 : 60} ancho={panel ? 1780 : 1880} y={panel ? 1640 : 1660} alto={panel ? 250 : 270} sobreFoto={sobreFoto} />} />
  )
}

function Lifestyle({ plan, d: d0, r, composicion }: Props) {
  const c = composicion ?? d0.escena
  const d = ['degradado', 'panel', 'banda'].includes(c) ? { ...d0, escena: c as Diseno['escena'] } : d0
  const t = tema(d)
  const f4 = plan.foto4
  if (c === 'partida') return <Partida t={t} r={r} url={r.escenas.foto4} titular={f4.titular} subtitulo={f4.subtitulo} items={(f4.claves ?? []).map((k) => ({ icono: k.icono, titulo: k.texto }))} />
  if (c === 'cita') {
    return (
      <Lienzo ancho={2000} alto={2000} t={t} blanco>
        <Escena t={t} r={r} url={r.escenas.foto4} x={0} y={0} w={2000} h={2000} />
        <div style={{ position: 'absolute', inset: 0, background: 'radial-gradient(70% 55% at 50% 45%, rgba(0,0,0,.62) 0%, rgba(0,0,0,.42) 60%, rgba(0,0,0,.7) 100%)' }} />
        <MarcaTexto t={t} r={r} claro />
        <div style={{ ...abs(150, 520, 1700, 760), display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
          <div style={{ width: 140, height: 10, borderRadius: 5, background: t.p.acento, marginBottom: 46 }} />
          <Titular t={t} texto={f4.titular} ancho={1700} tam={150} claro alinear="center" sub={f4.subtitulo} subTam={50} enFlujo />
        </div>
        <div style={{ ...abs(60, 1560, 1880, 340), display: 'flex', gap: 24, alignItems: 'stretch' }}>
          {(f4.claves ?? []).slice(0, 4).map((k, i) => (
            <div key={i} data-llenar={40} style={{ flex: 1, minWidth: 0, overflow: 'hidden', display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
              <Tarjeta t={t} sobreFoto unaLinea={false} izq={<Insignia t={t} em={2.3} icono={k.icono} />} titulo={k.texto} />
            </div>
          ))}
        </div>
      </Lienzo>
    )
  }
  return (
    <ConEscena t={t} r={r} url={r.escenas.foto4} titular={f4.titular} subtitulo={f4.subtitulo}
      abajo={(_, panel) => (
        <Bloque x={panel ? 110 : 60} y={panel ? 1330 : 1390} w={1150} h={panel ? 560 : 550} max={46} gap=".5em" extra={{ justifyContent: 'flex-end' }}>
          {(f4.claves ?? []).map((c, i) => <Tarjeta key={i} t={t} sobreFoto unaLinea={false} izq={<Insignia t={t} em={2.5} icono={c.icono} />} titulo={c.texto} />)}
        </Bloque>
      )} />
  )
}

function Detalles({ plan, d, r, composicion }: Props) {
  const t = tema(d)
  const f3 = plan.foto3
  const c = composicion ?? d.detalles
  const etiquetas = (f3.etiquetas ?? []).slice(0, c === 'lista' ? 5 : 6)
  const mini = (q: Plan['foto3']['etiquetas'][number], em: number, borde: string) => {
    const u = r.minis[claveMini(q.foto, q.caja)]
    return u
      ? <div style={{ width: `${em}em`, height: `${em}em`, borderRadius: '50%', backgroundImage: `url('${u}')`, backgroundSize: 'cover', backgroundPosition: 'center', border: `.1em solid ${borde}`, flex: 'none', boxShadow: t.sombra('0 .1em .3em rgba(0,0,0,.15)') }} />
      : <Insignia t={t} em={em} icono="lupa" />
  }
  const datos = (f3.datos ?? []).map((x) => ({ icono: x.icono, texto: `${x.valor} · ${x.etiqueta}` }))
  if (c === 'lupas') {
    // El producto arriba y cada pieza en un círculo grande, como una lupa, con su nombre y para qué sirve
    const n = etiquetas.length, cols = n <= 4 ? Math.max(2, n) : 3, filas = Math.ceil(n / cols)
    const anchoCelda = Math.floor(1880 / cols), lado = filas > 1 ? Math.min(300, anchoCelda - 120) : Math.min(400, anchoCelda - 70)
    return (
      <Lienzo ancho={2000} alto={2000} t={t}>
        <Titular t={t} texto={f3.titular} x={80} y={70} ancho={1840} tam={112} alinear="center" sub={f3.subtitulo} subTam={42} />
        <Producto t={t} img={r.heroe} x={560} y={430} w={880} h={filas > 1 ? 420 : 560} />
        <div style={{ ...abs(60, filas > 1 ? 900 : 1000, 1880, filas > 1 ? 1060 : 640), display: 'grid', gridTemplateColumns: `repeat(${cols}, 1fr)`, rowGap: 30 }}>
          {etiquetas.map((q, i) => {
            const u = r.minis[claveMini(q.foto, q.caja)]
            return (
              <div key={i} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center', padding: '0 24px' }}>
                <div style={{ width: lado, height: lado, borderRadius: '50%', border: `10px solid ${t.p.acento}`, boxShadow: t.sombra(`0 18px 40px ${t.p.oscuro}33`), background: u ? `url('${u}') center / cover` : t.sup, position: 'relative' }}>
                  <div style={{ ...t.tit, position: 'absolute', right: -8, top: -8, width: 74, height: 74, borderRadius: '50%', background: t.p.oscuro, color: '#FFFFFF', fontSize: 34, textTransform: 'none', ...centro }}>{String(i + 1).padStart(2, '0')}</div>
                </div>
                <div data-ajustar="1" data-fs={52} style={{ ...t.tit, fontSize: 52, maxWidth: anchoCelda - 40, whiteSpace: 'nowrap', marginTop: 22, color: t.tinta }}>{q.texto}</div>
                <div data-ajustar="2" data-fs={31} style={{ fontSize: 31, lineHeight: 1.3, fontWeight: 500, color: t.tinta2, width: anchoCelda - 60, marginTop: 8, overflow: 'hidden' }}>{q.detalle}</div>
              </div>
            )
          })}
        </div>
        {filas === 1 && <Franja t={t} items={datos} y={1690} alto={250} />}
      </Lienzo>
    )
  }
  if (c === 'mosaico') {
    // Tarjetas con la pieza en grande arriba y su explicación debajo; la franja de datos al pie
    const n = etiquetas.length, cols = n <= 4 ? 2 : 3, filas = Math.ceil(n / cols)
    return (
      <Lienzo ancho={2000} alto={2000} t={t}>
        <Titular t={t} texto={f3.titular} x={80} y={70} ancho={1840} tam={112} alinear="center" sub={f3.subtitulo} subTam={42} />
        <div style={{ ...abs(60, 430, 1880, 1180), display: 'grid', gridTemplateColumns: `repeat(${cols}, 1fr)`, gridTemplateRows: `repeat(${filas}, 1fr)`, gap: 28 }}>
          {etiquetas.map((q, i) => {
            const u = r.minis[claveMini(q.foto, q.caja)]
            return (
              <div key={i} style={{ borderRadius: t.rad(32), overflow: 'hidden', background: t.oscuro ? 'rgba(255,255,255,.06)' : '#FFFFFF', boxShadow: t.sombra(`0 14px 34px ${t.p.oscuro}1F`), display: 'flex', flexDirection: filas > 1 ? 'row' : 'column', minHeight: 0 }}>
                <div style={{ flex: filas > 1 ? '0 0 44%' : '0 0 58%', background: u ? `url('${u}') center / cover` : t.sup, borderBottom: filas > 1 ? undefined : `6px solid ${t.p.acento}`, borderRight: filas > 1 ? `6px solid ${t.p.acento}` : undefined }} />
                <div data-llenar={56} style={{ flex: 1, minWidth: 0, minHeight: 0, overflow: 'hidden', padding: '.6em .7em', display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: '.2em' }}>
                  <div style={{ ...t.tit, fontSize: '1em', color: t.tinta }}>{q.texto}</div>
                  <div style={{ fontSize: '.6em', lineHeight: 1.3, fontWeight: 500, color: t.tinta2 }}>{q.detalle}</div>
                </div>
              </div>
            )
          })}
        </div>
        <Franja t={t} items={datos} y={1660} alto={270} />
      </Lienzo>
    )
  }
  if (c === 'alrededor' && r.pieza) {
    const pz = r.pieza
    // El recorte de la foto principal, centrado; las piezas a izquierda y derecha según dónde caen, con una línea hasta la pieza
    const bx = 600, by = 480, bw = 800, bh = 1080
    const esc = Math.min(bw / pz.ancho, bh / pz.alto), dw = pz.ancho * esc, dh = pz.alto * esc, ox = bx + (bw - dw) / 2, oy = by + (bh - dh) / 2
    const [cx0, cy0, cx1, cy1] = pz.caja
    const enRecorte = (fx: number, fy: number): [number, number] => [(fx - cx0) / Math.max(0.01, cx1 - cx0), (fy - cy0) / Math.max(0.01, cy1 - cy0)]
    const conPunto = etiquetas.map((q) => {
      if (q.foto !== pz.foto || q.caja?.length !== 4) return { q, punto: null as [number, number] | null }
      const [a0, b0] = enRecorte(q.caja[0], q.caja[1]), [a1, b1] = enRecorte(q.caja[2], q.caja[3])
      const [px, py] = puntoSobreElProducto(pz.puntos, (a0 + a1) / 2, (b0 + b1) / 2, [a0, b0, a1, b1])
      return { q, punto: [ox + px * dw, oy + py * dh] as [number, number] }
    })
    const izq = conPunto.filter((c) => c.punto && c.punto[0] < 1000).sort((a, b) => a.punto![1] - b.punto![1])
    const der = conPunto.filter((c) => c.punto && c.punto[0] >= 1000).sort((a, b) => a.punto![1] - b.punto![1])
    for (const c of conPunto.filter((x) => !x.punto)) (izq.length <= der.length ? izq : der).push(c)
    const pilas = [izq, der].map((lista, lado) => lista.slice(0, 3).map((c, i) => {
      const n = Math.min(3, lista.length)
      const alto = 220, hueco = (1100 - n * alto) / (n + 1)
      const y = by + hueco + i * (alto + hueco)
      const x = lado === 0 ? 50 : 1420
      return { ...c, x, y, alto }
    }))
    return (
      <Lienzo ancho={2000} alto={2000} t={t}>
        <Titular t={t} texto={f3.titular} x={80} y={80} ancho={1780} tam={116} sub={f3.subtitulo} subTam={44} />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={pz.url} alt="" style={{ ...abs(ox, oy, dw, dh), filter: d.sombras ? 'drop-shadow(0 30px 30px rgba(0,0,0,.22))' : undefined }} />
        <svg width={2000} height={2000} style={{ position: 'absolute', inset: 0 }}>
          {pilas.flat().filter((c) => c.punto).map((c, i) => {
            const [ax, ay] = c.punto!
            const sx = c.x < 1000 ? c.x + 530 : c.x
            const sy = c.y + c.alto / 2
            return (
              <g key={i}>
                <polyline points={`${sx},${sy} ${(sx + ax) / 2},${sy} ${ax},${ay}`} fill="none" stroke={t.p.acento} strokeWidth={5} />
                <circle cx={ax} cy={ay} r={16} fill="#FFFFFF" stroke={t.p.acento} strokeWidth={7} />
              </g>
            )
          })}
        </svg>
        {pilas.flat().map((c, i) => (
          <Bloque key={i} x={c.x} y={c.y} w={530} h={c.alto} max={48}>
            <Tarjeta t={t} unaLinea={false} izq={mini(c.q, 3, t.p.acento)} titulo={c.q.texto} texto={c.q.detalle} />
          </Bloque>
        ))}
        <Franja t={t} items={datos} y={1650} alto={280} />
      </Lienzo>
    )
  }
  return (
    <Lienzo ancho={2000} alto={2000} t={t}>
      <Titular t={t} texto={f3.titular} x={80} y={80} ancho={1780} tam={116} sub={f3.subtitulo} subTam={44} />
      <Producto t={t} img={r.heroe} x={960} y={470} w={1000} h={1080} />
      <Bloque x={60} y={470} w={900} h={1110} max={70}>
        {etiquetas.map((q, i) => <Tarjeta key={i} t={t} izq={mini(q, 3.3, '#FFFFFF')} titulo={q.texto} texto={q.detalle} />)}
      </Bloque>
      <Franja t={t} items={datos} y={1640} alto={280} />
    </Lienzo>
  )
}

function Comparativa({ plan, d: d0, r, composicion }: Props) {
  const d = composicion ? { ...d0, comparativa: composicion as Diseno['comparativa'] } : d0
  const t = tema(d)
  const { p } = t
  const f5 = plan.foto5
  const filas = f5.filas ?? []
  const gris = t.oscuro ? 'rgba(255,255,255,.07)' : '#EEEEEE'
  const grisTexto = t.oscuro ? 'rgba(255,255,255,.6)' : '#777777'
  const generico = r.escenas.generico
  const imgGenerico = (w: number, h: number) => generico
    // eslint-disable-next-line @next/next/no-img-element
    ? <img src={generico} alt="" style={{ width: w, height: h, objectFit: 'contain', filter: 'grayscale(1) opacity(.7)' }} />
    : <div style={{ width: Math.min(w, h) * 0.7, height: Math.min(w, h) * 0.7, borderRadius: '50%', background: t.oscuro ? 'rgba(255,255,255,.08)' : '#E2E2E2', ...centro }}><IconoListing nombre="caja" tam={Math.min(w, h) * 0.3} color="#A5A5A5" grosor={1.4} /></div>
  const heroeEn = (w: number, h: number) => r.heroe && (
    <div style={{ width: w, height: h, position: 'relative', ...centro }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={r.heroe.url} alt="" style={{ width: w, height: h, objectFit: 'contain', ...(r.heroe.render ? { mixBlendMode: 'multiply' } : { filter: d.sombras ? 'drop-shadow(0 24px 24px rgba(0,0,0,.22))' : undefined }) }} />
    </div>
  )
  const etiqueta = (texto: string, nuestra: boolean, tam: number, max: number): ReactNode => (
    <div data-ajustar="1" data-fs={tam} style={{ ...t.tit, fontSize: tam, maxWidth: max, whiteSpace: 'nowrap', padding: '.06em .32em', borderRadius: `${(0.16 * d.radio) / 40}em`, background: nuestra ? `linear-gradient(100deg, ${p.acento}, ${p.acentoClaro})` : '#9A9A9A', color: nuestra ? p.sobreAcento : '#FFFFFF', boxShadow: nuestra ? t.sombra(`0 .08em .25em ${p.acento}55`) : undefined }}>{texto}</div>
  )
  const check = <Insignia t={t} em={1.9} icono="check" />
  const equis = <div style={{ width: '1.7em', height: '1.7em', borderRadius: '50%', background: '#C9C9C9', flex: 'none', ...centro }}><IconoListing nombre="equis" tam="1em" color="#FFFFFF" grosor={3} /></div>
  const titular = <Titular t={t} texto={f5.titular} x={80} y={70} ancho={1840} tam={112} alinear="center" sub={f5.subtitulo} subTam={42} />

  if (d.comparativa === 'tabla') {
    return (
      <Lienzo ancho={2000} alto={2000} t={t}>
        {titular}
        <div style={{ ...abs(60, 450, 1880, 1490), borderRadius: t.rad(40), overflow: 'hidden', background: t.oscuro ? 'rgba(255,255,255,.05)' : '#FFFFFF', boxShadow: t.sombra(`0 24px 60px ${p.oscuro}26`), display: 'flex', flexDirection: 'column' }}>
          <div style={{ display: 'flex', height: 440, flex: 'none' }}>
            <div style={{ flex: 1.25, minWidth: 0, background: `linear-gradient(160deg, ${p.suave}, #FFFFFF)`, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 18, borderBottom: `8px solid ${p.acento}` }}>
              {heroeEn(780, 300)}{etiqueta(f5.nosotros, true, 52, 960)}
            </div>
            <div style={{ flex: 0.75, minWidth: 0, background: t.oscuro ? 'rgba(255,255,255,.06)' : '#F1F1F1', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 18, borderBottom: '8px solid #B5B5B5' }}>
              {imgGenerico(420, 280)}{etiqueta(f5.ellos, false, 44, 660)}
            </div>
          </div>
          <div data-llenar={54} style={{ flex: 1, minHeight: 0, overflow: 'hidden', display: 'flex', flexDirection: 'column', justifyContent: 'space-evenly', padding: '10px 0' }}>
            {filas.map((f, i) => (
              <div key={i} style={{ display: 'flex', alignItems: 'center', padding: '.25em 0', borderTop: i ? `2px solid ${t.oscuro ? 'rgba(255,255,255,.08)' : '#EFEFEF'}` : undefined }}>
                <div style={{ flex: 1.25, minWidth: 0, display: 'flex', alignItems: 'center', gap: '.5em', padding: '0 .7em' }}>
                  {check}
                  <div style={flex1}>
                    <div className="una" style={{ ...t.tit, fontSize: '1em', ...una, color: t.oscuro ? '#FFFFFF' : p.oscuro }}>{f.nuestro}</div>
                    {f.detalle && <div style={{ fontSize: '.62em', lineHeight: 1.25, fontWeight: 500, color: t.tinta2 }}>{f.detalle}</div>}
                  </div>
                </div>
                <div style={{ flex: 0.75, minWidth: 0, display: 'flex', alignItems: 'center', gap: '.45em', padding: '0 .7em', alignSelf: 'stretch', background: t.oscuro ? 'rgba(255,255,255,.03)' : '#F7F7F7' }}>
                  {equis}<div style={{ ...flex1, fontSize: '.78em', fontWeight: 600, color: grisTexto, lineHeight: 1.2 }}>{f.suyo}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </Lienzo>
    )
  }

  if (d.comparativa === 'columnas') {
    return (
      <Lienzo ancho={2000} alto={2000} t={t}>
        {titular}
        <div style={{ ...abs(60, 450, 1100, 1490), borderRadius: t.rad(40), background: t.oscuro ? 'rgba(255,255,255,.06)' : '#FFFFFF', border: `6px solid ${p.acento}`, boxShadow: t.sombra(`0 20px 50px ${p.oscuro}22`), display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '40px 40px 30px' }}>
          {heroeEn(900, 440)}
          <div style={{ marginTop: 18 }}>{etiqueta(f5.nosotros, true, 54, 980)}</div>
          <div data-llenar={52} style={{ flex: 1, minHeight: 0, width: '100%', marginTop: 24, overflow: 'hidden', display: 'flex', flexDirection: 'column', justifyContent: 'space-evenly' }}>
            {filas.map((f, i) => (
              <div key={i} style={{ display: 'flex', alignItems: 'center', gap: '.5em' }}>
                {check}
                <div style={flex1}>
                  <div className="una" style={{ ...t.tit, fontSize: '1em', ...una }}>{f.nuestro}</div>
                  {f.detalle && <div style={{ fontSize: '.6em', lineHeight: 1.25, fontWeight: 500, color: t.tinta2 }}>{f.detalle}</div>}
                </div>
              </div>
            ))}
          </div>
        </div>
        <div style={{ ...abs(1200, 450, 740, 1490), borderRadius: t.rad(40), background: gris, display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '40px 36px 30px' }}>
          <div style={{ height: 440, ...centro }}>{imgGenerico(560, 400)}</div>
          <div style={{ marginTop: 18 }}>{etiqueta(f5.ellos, false, 44, 660)}</div>
          <div data-llenar={46} style={{ flex: 1, minHeight: 0, width: '100%', marginTop: 24, overflow: 'hidden', display: 'flex', flexDirection: 'column', justifyContent: 'space-evenly' }}>
            {filas.map((f, i) => (
              <div key={i} style={{ display: 'flex', alignItems: 'center', gap: '.45em' }}>
                {equis}<div style={{ ...flex1, fontSize: '.85em', fontWeight: 600, color: grisTexto, lineHeight: 1.2 }}>{f.suyo}</div>
              </div>
            ))}
          </div>
        </div>
      </Lienzo>
    )
  }

  return (
    <Lienzo ancho={2000} alto={2000} t={t}>
      {titular}
      <div style={{ ...abs(60, 470, 1080, 600), borderRadius: t.rad(40), background: '#FFFFFF', border: `6px solid ${p.acento}`, boxShadow: t.sombra(`0 20px 50px ${p.oscuro}22`), display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
        <div style={{ marginTop: -34 }}>{etiqueta(f5.nosotros, true, 54, 980)}</div>
        <div style={{ marginTop: 20 }}>{heroeEn(860, 470)}</div>
      </div>
      <div style={{ ...abs(1180, 470, 760, 600), borderRadius: t.rad(40), background: t.oscuro ? 'rgba(255,255,255,.08)' : '#F2F2F2', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
        <div style={{ marginTop: -30 }}>{etiqueta(f5.ellos, false, 50, 700)}</div>
        <div style={{ marginTop: 40, height: 440, ...centro }}>{imgGenerico(560, 440)}</div>
      </div>
      <div style={{ ...abs(1050, 660, 230, 230), borderRadius: '50%', background: `linear-gradient(140deg, ${p.acento}, ${p.oscuro})`, border: '12px solid #FFFFFF', ...centro, boxShadow: t.sombra('0 18px 40px rgba(0,0,0,.3)') }}>
        <div style={{ ...t.tit, fontSize: 96, color: '#FFFFFF', fontStyle: 'italic', textTransform: 'none' }}>VS</div>
      </div>
      <Bloque x={60} y={1110} w={1880} h={830} max={54}>
        {filas.map((f, i) => (
          <div key={i} style={{ display: 'flex', gap: '.55em' }}>
            <div style={{ flex: 1.25, minWidth: 0, display: 'flex', alignItems: 'center', gap: '.5em', padding: '.32em .8em .32em .32em', borderRadius: `${(0.7 * d.radio) / 40}em`, background: t.sup }}>
              {check}
              <div style={flex1}>
                <div className="una" style={{ ...t.tit, fontSize: '1em', ...una }}>{f.nuestro}</div>
                {f.detalle && <div style={{ fontSize: '.64em', lineHeight: 1.25, fontWeight: 500, color: t.tinta2 }}>{f.detalle}</div>}
              </div>
            </div>
            <div style={{ flex: 0.75, minWidth: 0, display: 'flex', alignItems: 'center', gap: '.45em', padding: '.32em .7em .32em .32em', borderRadius: `${(0.7 * d.radio) / 40}em`, background: gris }}>
              {equis}<div style={{ ...flex1, fontSize: '.78em', fontWeight: 600, color: grisTexto, lineHeight: 1.2 }}>{f.suyo}</div>
            </div>
          </div>
        ))}
      </Bloque>
    </Lienzo>
  )
}

function Uso({ plan, d, r, composicion }: Props) {
  const t = tema(d)
  const { p } = t
  const f6 = plan.foto6
  const pasos = (f6.pasos ?? []).slice(0, 3)
  const foto = (i: number) => r.escenas.pasos?.[i]
  const fondoFoto = (i: number): CSSProperties => {
    const u = foto(i)
    return u ? { backgroundImage: `url('${u}')`, backgroundSize: 'cover', backgroundPosition: 'center' } : { background: `radial-gradient(70% 60% at 50% 55%, #FFFFFF, ${mezclar(p.acento, '#FFFFFF', 0.6)})` }
  }
  const numero = (i: number, tam: number): ReactNode => (
    <div style={{ ...t.tit, width: tam, height: tam, borderRadius: d.icono === 'cuadrado' ? tam * 0.26 : '50%', background: p.acento, color: p.sobreAcento, fontSize: tam * 0.52, ...centro, textTransform: 'none', boxShadow: t.sombra('0 8px 20px rgba(0,0,0,.25)') }}>{String(i + 1).padStart(2, '0')}</div>
  )
  const titular = <Titular t={t} texto={f6.titular} x={80} y={70} ancho={1840} tam={112} alinear="center" sub={f6.subtitulo} subTam={42} />
  const c = composicion ?? d.pasos

  if (c === 'linea') {
    // Una línea de tiempo: cada paso en un círculo grande, unidos por una línea, con su número, título y texto debajo
    // El bloque (círculo + título + texto) centrado en el alto que queda bajo el titular
    const lado = 560, arriba = 760, xs = pasos.map((_, i) => 60 + i * 633 + (600 - lado) / 2)
    return (
      <Lienzo ancho={2000} alto={2000} t={t}>
        {titular}
        <div style={{ ...abs(xs[0] + lado / 2, arriba + lado / 2 - 4, (xs[xs.length - 1] ?? xs[0]) - xs[0], 8), background: `repeating-linear-gradient(90deg, ${t.p.acento} 0 26px, transparent 26px 44px)` }} />
        {pasos.map((paso, i) => (
          <div key={i}>
            <div style={{ ...abs(xs[i], arriba, lado, lado), borderRadius: '50%', border: `12px solid ${t.oscuro ? 'rgba(255,255,255,.9)' : '#FFFFFF'}`, boxShadow: t.sombra(`0 24px 50px ${p.oscuro}40`), ...fondoFoto(i) }} />
            <div style={{ ...abs(xs[i] + lado - 130, arriba - 14) }}>{numero(i, 140)}</div>
            <div data-ajustar="1" data-fs={66} style={{ ...abs(60 + i * 633, arriba + lado + 50, undefined, undefined), ...t.tit, fontSize: 66, maxWidth: 600, width: 600, whiteSpace: 'nowrap', textAlign: 'center', color: t.tinta }}>{paso.titulo}</div>
            <div data-ajustar="4" data-fs={38} style={{ ...abs(80 + i * 633, arriba + lado + 150, 560, undefined), fontSize: 38, lineHeight: 1.35, fontWeight: 500, color: t.tinta2, textAlign: 'center', overflow: 'hidden' }}>{paso.texto}</div>
          </div>
        ))}
      </Lienzo>
    )
  }

  if (c === 'filas') {
    return (
      <Lienzo ancho={2000} alto={2000} t={t}>
        {titular}
        {pasos.map((paso, i) => {
          const y = 450 + i * 510
          return (
            <div key={i}>
              <div style={{ ...abs(60, y, 760, 480), borderRadius: t.rad(36), overflow: 'hidden', ...fondoFoto(i), boxShadow: t.sombra(`0 18px 40px ${p.oscuro}30`) }} />
              <div style={abs(80, y + 20)}>{numero(i, 110)}</div>
              <div style={{ ...abs(870, y + 40, 1070, 400), display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
                <div data-ajustar="1" data-fs={72} style={{ ...t.tit, fontSize: 72, maxWidth: 1070, whiteSpace: 'nowrap', color: t.tinta }}>{paso.titulo}</div>
                <div style={{ width: 120, height: 10, borderRadius: 5, background: p.acento, margin: '22px 0' }} />
                <div data-ajustar="3" data-fs={42} style={{ fontSize: 42, lineHeight: 1.3, fontWeight: 500, color: t.tinta2, width: 1040, overflow: 'hidden' }}>{paso.texto}</div>
              </div>
            </div>
          )
        })}
      </Lienzo>
    )
  }

  if (c === 'numeros') {
    return (
      <Lienzo ancho={2000} alto={2000} t={t}>
        {titular}
        {pasos.map((paso, i) => {
          const x = 60 + i * 633
          return (
            <div key={i}>
              <div style={{ ...abs(x, 410, 600, 260), ...t.tit, fontSize: 240, lineHeight: 1, color: p.acento, textTransform: 'none', opacity: 0.95 }}>{String(i + 1).padStart(2, '0')}</div>
              <div style={{ ...abs(x, 680, 600, 800), borderRadius: t.rad(36), overflow: 'hidden', ...fondoFoto(i), boxShadow: t.sombra(`0 18px 40px ${p.oscuro}30`) }} />
              <div data-ajustar="1" data-fs={60} style={{ ...abs(x, 1520, undefined, undefined), ...t.tit, fontSize: 60, maxWidth: 600, whiteSpace: 'nowrap', color: t.tinta }}>{paso.titulo}</div>
              <div data-ajustar="4" data-fs={36} style={{ ...abs(x, 1610, 600, undefined), fontSize: 36, lineHeight: 1.3, fontWeight: 500, color: t.tinta2, overflow: 'hidden' }}>{paso.texto}</div>
            </div>
          )
        })}
      </Lienzo>
    )
  }

  return (
    <Lienzo ancho={2000} alto={2000} t={t}>
      {titular}
      <div style={{ position: 'absolute', left: 60, right: 60, top: 480, bottom: 60, display: 'flex', gap: 28 }}>
        {pasos.map((paso, i) => (
          <div key={i} style={{ flex: 1, position: 'relative', borderRadius: t.rad(36), overflow: 'hidden', border: `5px solid ${p.acento}`, ...fondoFoto(i), boxShadow: t.sombra(`0 18px 40px ${p.oscuro}30`) }}>
            <div style={{ position: 'absolute', top: 22, right: 22 }}>{numero(i, 110)}</div>
            <div style={{ position: 'absolute', left: 0, right: 0, bottom: 0, padding: '28px 30px 32px', background: `linear-gradient(100deg, ${p.oscuro}F2, ${mezclar(p.oscuro, p.acento, 0.3)}E6)` }}>
              <div data-ajustar="1" data-fs={58} style={{ ...t.tit, fontSize: 58, color: '#FFFFFF', maxWidth: 520, whiteSpace: 'nowrap' }}>{paso.titulo}</div>
              <div data-ajustar="2" data-fs={31} style={{ fontSize: 31, lineHeight: 1.25, color: '#EEEEEE', width: 520, marginTop: 8, fontWeight: 500, overflow: 'hidden' }}>{paso.texto}</div>
            </div>
          </div>
        ))}
      </div>
    </Lienzo>
  )
}

function Cierre({ plan, d, r, composicion, idioma = 'es' }: Props) {
  const t = tema(d)
  const { p } = t
  const f7 = plan.foto7
  const central = composicion === 'central'
  const incluye = (f7.incluye ?? []).slice(0, central ? 4 : 5)
  const nPack = Math.max(1, ...incluye.slice(0, 1).map((x) => Number((x.cantidad || '').match(/\d+/)?.[0] ?? 1)))
  const [x, y, w, h] = central ? [460, 420, 1080, 820] : [1140, 460, 800, 1080]
  const fondoTarjeta = `radial-gradient(80% 70% at 50% 40%, #FFFFFF 0%, ${mezclar(p.oscuro, '#FFFFFF', 0.95)} 55%, ${mezclar(p.acento, '#FFFFFF', 0.7)} 100%)`
  let tarjeta: ReactNode
  const img = (im: ImagenLista, estilo: CSSProperties) => (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={im.url} alt="" style={{ ...estilo, objectFit: 'contain', ...(im.render ? { mixBlendMode: 'multiply' } : { filter: d.sombras ? 'drop-shadow(0 30px 30px rgba(0,0,0,.2))' : undefined }) }} />
  )
  if (!r.extras.length && nPack >= 2 && r.heroeRecto) {
    const k = Math.min(nPack, 5)
    const hr = r.heroeRecto
    const altoImg = Math.round(h * 0.78)
    const anchoPx = Math.round((altoImg * hr.ancho) / hr.alto)
    const solape = -Math.round(anchoPx * (anchoPx < w * 0.3 ? 0.55 : 0.75))
    tarjeta = (
      <div style={{ ...abs(x, y, w, h), borderRadius: t.rad(40), overflow: 'hidden', background: fondoTarjeta, border: '6px solid #FFFFFF', boxShadow: t.sombra(`0 24px 60px ${p.oscuro}33`), ...centro }}>
        <div style={{ display: 'flex', alignItems: 'flex-end' }}>
          {Array.from({ length: k }, (_, i) => (
            <div key={i} style={{ marginLeft: i ? solape : 0, transform: `rotate(${(i - (k - 1) / 2) * 8}deg)`, transformOrigin: '50% 100%', flex: 'none' }}>
              {img(hr, { height: altoImg, width: anchoPx })}
            </div>
          ))}
        </div>
        <div style={{ ...t.tit, position: 'absolute', right: 40, top: 40, width: 210, height: 210, borderRadius: '50%', background: p.acento, color: p.sobreAcento, ...centro, fontSize: 96, textTransform: 'none', boxShadow: t.sombra('0 14px 34px rgba(0,0,0,.25)') }}>×{nPack}</div>
      </div>
    )
  } else {
    tarjeta = (
      <div style={{ ...abs(x, y, w, h), borderRadius: t.rad(40), overflow: 'hidden', background: fondoTarjeta, border: '6px solid #FFFFFF', boxShadow: t.sombra(`0 24px 60px ${p.oscuro}33`), display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 30, padding: 50 }}>
        {r.heroe && img(r.heroe, { width: '100%', height: Math.round(h * (r.extras.length ? 0.55 : 0.85)) })}
        {r.extras.length > 0 && <div style={{ display: 'flex', gap: 40, alignItems: 'flex-end' }}>{r.extras.map((e, i) => <div key={i}>{img(e, { height: Math.round(h * 0.38), width: Math.round(w * 0.36) })}</div>)}</div>}
      </div>
    )
  }
  const rotulo = (texto: string) => (
    <div style={{ ...t.tit, fontSize: '1.15em' }}>
      <span style={{ display: 'inline-block', background: `linear-gradient(100deg, ${p.acento}, ${p.acentoClaro})`, color: p.sobreAcento, padding: '.06em .32em .02em', borderRadius: `${(0.16 * d.radio) / 40}em` }}>{texto}</span>
    </div>
  )
  const esenciales = incluye.length <= 2 ? (plan.foto3.datos ?? []).slice(0, 4) : []
  const cantidad = (it: (typeof incluye)[number]) => (
    <div style={{ width: '2.4em', height: '2.4em', borderRadius: '50%', background: '#FFFFFF', border: `.08em solid ${p.acento}`, flex: 'none', ...centro }}><span style={{ ...t.tit, fontSize: '.95em', color: p.oscuro, textTransform: 'none' }}>{it.cantidad}×</span></div>
  )
  if (central) {
    // El producto en una tarjeta grande en el centro, lo que trae en fila debajo y para quién es al pie
    const fila = incluye.length ? incluye.map((it) => ({ izq: cantidad(it), titulo: it.pieza, texto: it.para_que })) : []
    const relleno = fila.length <= 2 ? (plan.foto3.datos ?? []).slice(0, 4 - fila.length).map((x2) => ({ izq: <Insignia t={t} em={2.4} icono={x2.icono} />, titulo: x2.valor, texto: x2.etiqueta })) : []
    const todas = [...fila, ...relleno]
    return (
      <Lienzo ancho={2000} alto={2000} t={t}>
        <Titular t={t} texto={f7.titular} x={80} y={70} ancho={1840} tam={112} alinear="center" sub={f7.subtitulo} subTam={42} />
        {tarjeta}
        <div style={{ ...abs(60, 1280, 1880, 300), display: 'grid', gridTemplateColumns: `repeat(${Math.max(1, todas.length)}, 1fr)`, gap: 22 }}>
          {todas.map((it, i) => (
            <div key={i} data-llenar={50} style={{ overflow: 'hidden', minWidth: 0, display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
              <Tarjeta t={t} unaLinea={false} izq={it.izq} titulo={it.titulo} texto={it.texto} />
            </div>
          ))}
        </div>
        <Franja t={t} items={(f7.ideal_para ?? []).slice(0, 5).map((s) => ({ icono: 'check', texto: s }))} y={1630} alto={290} />
      </Lienzo>
    )
  }
  return (
    <Lienzo ancho={2000} alto={2000} t={t}>
      <Titular t={t} texto={f7.titular} x={80} y={70} ancho={1840} tam={112} alinear="center" sub={f7.subtitulo} subTam={42} />
      {tarjeta}
      <Bloque x={60} y={460} w={1040} h={1110} max={64}>
        {rotulo(ROTULOS[idioma].recibes)}
        {incluye.map((it, i) => (
          <Tarjeta key={i} t={t} titulo={it.pieza} texto={it.para_que}
            izq={<div style={{ width: '2.4em', height: '2.4em', borderRadius: '50%', background: '#FFFFFF', border: `.08em solid ${p.acento}`, flex: 'none', ...centro }}><span style={{ ...t.tit, fontSize: '.95em', color: p.oscuro, textTransform: 'none' }}>{it.cantidad}×</span></div>} />
        ))}
        {esenciales.length > 0 && rotulo(ROTULOS[idioma].esencial)}
        {esenciales.map((x2, i) => <Tarjeta key={`e${i}`} t={t} izq={<Insignia t={t} em={2.4} icono={x2.icono} />} titulo={x2.valor} texto={x2.etiqueta} />)}
      </Bloque>
      <Franja t={t} items={(f7.ideal_para ?? []).slice(0, 5).map((s) => ({ icono: 'check', texto: s }))} y={1620} alto={300} />
    </Lienzo>
  )
}

function Aplus1({ plan, d, r, composicion }: Props) {
  const t = tema(d)
  const a1 = plan.aplus1
  const datos = a1.datos ?? []
  const tarjeta = (x: (typeof datos)[number], i: number, tt: Tema = t) => <Tarjeta key={i} t={tt} blanca={!tt.oscuro} unaLinea={false} izq={<Insignia t={tt} em={2.1} contenido={String(i + 1).padStart(2, '0')} />} titulo={x.valor} texto={x.etiqueta} />
  if (composicion === 'centrado') {
    // El producto en el centro y los datos a los dos lados
    const mitad = Math.ceil(datos.length / 2)
    return (
      <Lienzo ancho={1940} alto={1200} t={t}>
        <Titular t={t} texto={a1.titular} x={170} y={60} ancho={1600} tam={92} alinear="center" sub={a1.subtitulo} subTam={34} />
        <MarcaTexto t={t} r={r} y={40} />
        <Producto t={t} img={r.heroe} x={640} y={380} w={660} h={760} />
        <Bloque x={70} y={400} w={560} h={720} max={60} gap=".5em">{datos.slice(0, mitad).map((x, i) => tarjeta(x, i))}</Bloque>
        <Bloque x={1310} y={400} w={560} h={720} max={60} gap=".5em">{datos.slice(mitad).map((x, i) => tarjeta(x, i + mitad))}</Bloque>
      </Lienzo>
    )
  }
  if (composicion === 'banda') {
    // Banda oscura a la izquierda con el titular y los datos; el producto sobre claro a la derecha
    const tOscuro: Tema = { ...t, oscuro: true, tinta: '#FFFFFF', tinta2: 'rgba(255,255,255,.78)', sup: 'rgba(255,255,255,.08)' }
    return (
      <Lienzo ancho={1940} alto={1200} t={t}>
        <div style={{ ...abs(0, 0, 1060, 1200), background: `linear-gradient(160deg, ${t.p.oscuro}, ${mezclar(t.p.oscuro, t.p.acento, 0.35)})` }} />
        <div style={{ ...abs(1060, 0, 10, 1200), background: t.p.acento }} />
        <Titular t={tOscuro} texto={a1.titular} x={80} y={80} ancho={900} tam={96} claro sub={a1.subtitulo} subTam={34} />
        <Bloque x={80} y={470} w={900} h={660} max={66} gap=".5em">{datos.map((x, i) => tarjeta(x, i, tOscuro))}</Bloque>
        <MarcaTexto t={t} r={r} y={40} />
        <Producto t={t} img={r.heroe} x={1150} y={150} w={720} h={960} />
      </Lienzo>
    )
  }
  const palabraLarga = Math.max(0, ...datos.flatMap((x) => `${x.valor} ${x.etiqueta}`.split(/\s+/).map((w) => w.length)))
  const rejilla = datos.length >= 4 && palabraLarga <= 11
  const tarjetas = datos.map((x, i) => <Tarjeta key={i} t={t} blanca={!t.oscuro} unaLinea={false} izq={<Insignia t={t} em={2.1} contenido={String(i + 1).padStart(2, '0')} />} titulo={x.valor} texto={x.etiqueta} />)
  return (
    <Lienzo ancho={1940} alto={1200} t={t}>
      <Titular t={t} texto={a1.titular} x={80} y={90} ancho={1000} tam={104} sub={a1.subtitulo} subTam={38} />
      <MarcaTexto t={t} r={r} y={40} />
      <Bloque x={80} y={450} w={1000} h={680} max={datos.length <= 3 ? 84 : 66}>
        {rejilla ? <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '.6em' }}>{tarjetas}</div> : tarjetas}
      </Bloque>
      <Producto t={t} img={r.heroe} x={1140} y={170} w={760} h={960} />
    </Lienzo>
  )
}

function Aplus2({ plan, d, r, composicion }: Props) {
  const t = tema(d)
  const { p } = t
  const a2 = plan.aplus2
  if (composicion === 'rejilla') {
    // Cuatro tarjetas con la pieza en grande, su número y su explicación
    const etis = (plan.foto3.etiquetas ?? []).slice(0, 4)
    return (
      <Lienzo ancho={1940} alto={1200} t={t}>
        <Titular t={t} texto={a2.titular} x={80} y={50} ancho={1780} tam={92} alinear="center" />
        <div style={{ ...abs(80, 290, 1780, 860), display: 'grid', gridTemplateColumns: `repeat(${Math.max(1, etis.length)}, 1fr)`, gap: 30 }}>
          {etis.map((q, i) => {
            const u = r.minis[claveMini(q.foto, q.caja)]
            return (
              <div key={i} style={{ borderRadius: t.rad(34), overflow: 'hidden', background: t.oscuro ? 'rgba(255,255,255,.06)' : '#FFFFFF', boxShadow: t.sombra(`0 16px 36px ${p.oscuro}22`), display: 'flex', flexDirection: 'column', minWidth: 0 }}>
                <div style={{ height: 430, flex: 'none', background: u ? `url('${u}') center / cover` : t.sup, position: 'relative' }}>
                  <div style={{ ...t.tit, position: 'absolute', left: 22, top: 22, width: 84, height: 84, borderRadius: '50%', background: p.acento, color: p.sobreAcento, fontSize: 38, textTransform: 'none', ...centro }}>{String(i + 1).padStart(2, '0')}</div>
                </div>
                <div style={{ height: 8, background: p.acento, flex: 'none' }} />
                <div data-llenar={50} style={{ flex: 1, minHeight: 0, overflow: 'hidden', padding: '.5em .6em', display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: '.2em' }}>
                  <div style={{ ...t.tit, fontSize: '1em', color: t.tinta }}>{q.texto}</div>
                  <div style={{ fontSize: '.62em', lineHeight: 1.3, fontWeight: 500, color: t.tinta2 }}>{q.detalle}</div>
                </div>
              </div>
            )
          })}
        </div>
      </Lienzo>
    )
  }
  const pz = r.pieza
  const bw = 820, bh = 900
  const esc = pz ? Math.min(bw / pz.ancho, bh / pz.alto) : 1
  const dw = pz ? pz.ancho * esc : 0, dh = pz ? pz.alto * esc : 0
  const ox = 1060 + (bw - dw) / 2, oy = 230 + (bh - dh) / 2
  const todas = plan.foto3.etiquetas ?? []
  const enPr = (q: (typeof todas)[number]) => !!pz && q.foto === pz.foto && q.caja?.length === 4
  const etis = [...todas.filter(enPr).sort((a, b) => (a.caja[1] + a.caja[3]) - (b.caja[1] + b.caja[3])), ...todas.filter((q) => !enPr(q))].slice(0, 4)
  const nLin = Math.max(1, etis.filter(enPr).length)
  let kLin = 0
  const lineas: ReactNode[] = []
  const pills = etis.map((q, i) => {
    const y = 300 + i * 210
    if (pz && enPr(q)) {
      const [cx0, cy0, cx1, cy1] = pz.caja
      const f = (v: number, a: number, b: number) => (v - a) / Math.max(0.01, b - a)
      const [x0, y0, x1, y1] = [f(q.caja[0], cx0, cx1), f(q.caja[1], cy0, cy1), f(q.caja[2], cx0, cx1), f(q.caja[3], cy0, cy1)]
      const cy = y0 + (y1 - y0) * ((y1 - y0) > 0.35 ? (kLin + 0.5) / nLin : 0.5)
      const cx = x0 + (x1 - x0) * ((x1 - x0) > 0.35 ? 0.12 : 0.5)
      const [px, py] = puntoSobreElProducto(pz.puntos, cx, cy, [x0, y0, x1, y1])
      const ax = ox + px * dw, ay = oy + py * dh
      lineas.push(
        <g key={i}>
          <polyline points={`880,${y + 80} ${(880 + ax) / 2},${y + 80} ${ax},${ay}`} fill="none" stroke={p.acento} strokeWidth={5} />
          <circle cx={ax} cy={ay} r={16} fill="#FFFFFF" stroke={p.acento} strokeWidth={7} />
        </g>,
      )
      kLin++
    }
    const u = r.minis[claveMini(q.foto, q.caja)]
    const radio = d.tarjeta === 'pildora' ? 999 : d.tarjeta === 'recta' ? 0 : t.rad(36)
    return (
      <div key={i} style={{ ...abs(80, y, 800, 160), borderRadius: radio, background: t.oscuro ? 'rgba(255,255,255,.08)' : `linear-gradient(100deg, ${p.oscuro}, ${mezclar(p.oscuro, p.acento, 0.35)})`, border: t.oscuro ? '2px solid rgba(255,255,255,.16)' : undefined, display: 'flex', alignItems: 'center', gap: 22, padding: '0 36px 0 14px', boxShadow: t.sombra(`0 10px 26px ${p.oscuro}33`) }}>
        {u ? <div style={{ width: 132, height: 132, borderRadius: '50%', backgroundImage: `url('${u}')`, backgroundSize: 'cover', backgroundPosition: 'center', border: `5px solid ${p.acento}`, flex: 'none' }} /> : <div style={{ fontSize: 60 }}><Insignia t={t} em={2.2} icono="lupa" sobreOscuro /></div>}
        <div style={{ ...t.tit, fontSize: 44, color: mezclar(p.acento, '#FFFFFF', 0.2), width: 70, flex: 'none', textTransform: 'none' }}>{String(i + 1).padStart(2, '0')}</div>
        <div style={{ minWidth: 0 }}>
          <div data-ajustar="1" data-fs={44} style={{ ...t.tit, fontSize: 44, color: '#FFFFFF', maxWidth: 500, whiteSpace: 'nowrap' }}>{q.texto}</div>
          <div data-ajustar="2" data-fs={25} style={{ fontSize: 25, lineHeight: 1.25, color: '#E6E6E6', width: 500, fontWeight: 500, overflow: 'hidden' }}>{q.detalle}</div>
        </div>
      </div>
    )
  })
  return (
    <Lienzo ancho={1940} alto={1200} t={t}>
      <Titular t={t} texto={a2.titular} x={80} y={50} ancho={1800} tam={96} />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {pz && <img src={pz.url} alt="" style={{ ...abs(ox, oy, dw, dh), filter: d.sombras ? 'drop-shadow(0 34px 34px rgba(0,0,0,.25))' : undefined }} />}
      <svg width={1940} height={1200} style={{ position: 'absolute', inset: 0 }}>{lineas}</svg>
      {pills}
    </Lienzo>
  )
}

function Aplus3({ plan, d: d0, r, composicion }: Props) {
  const d = composicion ? { ...d0, escena: composicion as Diseno['escena'] } : d0
  const t = tema(d)
  const { p } = t
  const a3 = plan.aplus3
  const url = r.escenas.aplus3 ?? r.escenas.foto4
  const puntos = (sobreFoto: boolean) => (a3.puntos ?? []).map((x, i) => (
    <Tarjeta key={i} t={t} sobreFoto={sobreFoto} unaLinea={false} izq={<Insignia t={t} em={2} contenido={String(i + 1).padStart(2, '0')} />} titulo={x} />
  ))
  const columna = (claro: boolean, x: number, w: number) => (
    <div style={{ ...abs(x, 80, w, 1040), display: 'flex', flexDirection: 'column' }}>
      <Titular t={t} texto={a3.titular} ancho={w} tam={90} claro={claro} sub={a3.texto} subTam={34} enFlujo />
      <div data-llenar={44} style={{ flex: 1, minHeight: 0, marginTop: 30, overflow: 'hidden', display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: '.45em' }}>{puntos(claro)}</div>
    </div>
  )
  if (d.escena === 'panel') {
    return (
      <Lienzo ancho={1940} alto={1200} t={t}>
        <Escena t={t} r={r} url={url} x={900} y={60} w={980} h={1080} posicion="60% 40%" radio={t.rad(44)} sombra={t.sombra(`0 24px 60px ${p.oscuro}33`)} />
        {columna(false, 70, 780)}
      </Lienzo>
    )
  }
  if (d.escena === 'banda') {
    return (
      <Lienzo ancho={1940} alto={1200} t={t} blanco>
        <Escena t={t} r={r} url={url} x={880} y={0} w={1060} h={1200} posicion="60% 40%" />
        <div style={{ ...abs(0, 0, 900, 1200), background: `linear-gradient(160deg, ${p.oscuro}, ${mezclar(p.oscuro, p.acento, 0.4)})` }} />
        {columna(true, 70, 760)}
      </Lienzo>
    )
  }
  return (
    <Lienzo ancho={1940} alto={1200} t={t} blanco>
      <Escena t={t} r={r} url={url} x={0} y={0} w={1940} h={1200} posicion="65% 40%" />
      <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(90deg, rgba(0,0,0,.82) 0%, rgba(0,0,0,.6) 42%, rgba(0,0,0,0) 66%)' }} />
      {columna(true, 80, 880)}
    </Lienzo>
  )
}

function Aplus4({ plan, d, r, composicion }: Props) {
  const t = tema(d)
  const { p } = t
  const a4 = plan.aplus4
  const sello = plan.marca.sello
  const radio = d.tarjeta === 'pildora' ? '.6em' : d.tarjeta === 'recta' ? 0 : `${(0.6 * d.radio) / 40}em`
  const pregunta = (q: (typeof a4.preguntas)[number], i: number) => (
    <div key={i} style={{ background: t.oscuro ? 'rgba(255,255,255,.08)' : '#FFFFFF', borderRadius: radio, padding: '.55em .8em', boxShadow: t.sombra(`0 .25em .6em ${p.oscuro}14`), borderLeft: `.28em solid ${p.acento}`, border: d.tarjeta === 'contorno' ? `.05em solid ${p.acento}` : undefined }}>
      <div style={{ ...t.tit, fontSize: '1em', lineHeight: 1.1 }}>{q.pregunta}</div>
      <div style={{ fontSize: '.72em', lineHeight: 1.35, fontWeight: 500, color: t.tinta2, marginTop: '.2em' }}>{q.respuesta}</div>
    </div>
  )
  if (composicion === 'columnas') {
    // El titular a lo ancho, las preguntas en dos columnas y el producto con el sello en una franja a la derecha
    const ps = a4.preguntas ?? []
    const mitad = Math.ceil(ps.length / 2)
    return (
      <Lienzo ancho={1940} alto={1200} t={t}>
        <Titular t={t} texto={a4.titular} x={80} y={60} ancho={1300} tam={92} />
        <Bloque x={80} y={330} w={640} h={820} max={50} gap=".5em">{ps.slice(0, mitad).map(pregunta)}</Bloque>
        <Bloque x={750} y={330} w={640} h={820} max={50} gap=".5em">{ps.slice(mitad).map((q, i) => pregunta(q, i + mitad))}</Bloque>
        <div style={{ ...abs(1450, 0, 490, 1200), background: `linear-gradient(170deg, ${p.oscuro}, ${mezclar(p.oscuro, p.acento, 0.35)})` }} />
        <Producto t={{ ...t, oscuro: true }} img={r.heroe} x={1490} y={90} w={410} h={560} />
        <div style={{ ...abs(1480, 720, 430), textAlign: 'center' }}>
          {d.marcaVisible && d.marcaModo === 'logo' && r.logo && <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 18 }}><Logo t={t} logo={r.logo} maxAncho={340} maxAlto={80} claro /></div>}
          <div data-ajustar="1" data-fs={38} style={{ ...t.tit, fontSize: 38, color: mezclar(p.acento, '#FFFFFF', 0.2), whiteSpace: 'nowrap', maxWidth: 400, margin: '0 auto' }}>{sello?.linea1}</div>
          <div data-ajustar="1" data-fs={60} style={{ ...t.tit, fontSize: 60, color: '#FFFFFF', whiteSpace: 'nowrap', maxWidth: 400, margin: '0 auto' }}>{sello?.linea2}</div>
          <div data-ajustar="1" data-fs={44} style={{ ...t.tit, fontSize: 44, color: mezclar(p.acento, '#FFFFFF', 0.2), whiteSpace: 'nowrap', maxWidth: 400, margin: '0 auto' }}>{sello?.linea3}</div>
        </div>
      </Lienzo>
    )
  }
  return (
    <Lienzo ancho={1940} alto={1200} t={t}>
      <div style={{ ...abs(80, 60, 1140, 1080), display: 'flex', flexDirection: 'column' }}>
        <Titular t={t} texto={a4.titular} ancho={1140} tam={96} enFlujo />
        <div data-llenar={56} style={{ flex: 1, minHeight: 0, marginTop: 34, overflow: 'hidden', display: 'flex', flexDirection: 'column', justifyContent: 'space-evenly', gap: '.5em' }}>
          {(a4.preguntas ?? []).map((q, i) => (
            <div key={i} style={{ background: t.oscuro ? 'rgba(255,255,255,.08)' : '#FFFFFF', borderRadius: radio, padding: '.55em .8em', boxShadow: t.sombra(`0 .25em .6em ${p.oscuro}14`), borderLeft: `.28em solid ${p.acento}`, border: d.tarjeta === 'contorno' ? `.05em solid ${p.acento}` : undefined }}>
              <div style={{ ...t.tit, fontSize: '1em', lineHeight: 1.1 }}>{q.pregunta}</div>
              <div style={{ fontSize: '.72em', lineHeight: 1.35, fontWeight: 500, color: t.tinta2, marginTop: '.2em' }}>{q.respuesta}</div>
            </div>
          ))}
        </div>
      </div>
      <Producto t={t} img={r.heroe} x={1300} y={120} w={560} h={560} />
      <div style={{ ...abs(1330, 760, 500), borderRadius: t.rad(40), padding: 34, background: `linear-gradient(140deg, ${p.oscuro}, ${mezclar(p.oscuro, p.acento, 0.35)})`, textAlign: 'center', boxShadow: t.sombra(`0 20px 50px ${p.oscuro}40`), border: t.oscuro ? '2px solid rgba(255,255,255,.16)' : undefined }}>
        {d.marcaVisible && d.marcaModo === 'logo' && r.logo && <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 14 }}><Logo t={t} logo={r.logo} maxAncho={400} maxAlto={86} claro /></div>}
        <div data-ajustar="1" data-fs={40} style={{ ...t.tit, fontSize: 40, color: mezclar(p.acento, '#FFFFFF', 0.2), whiteSpace: 'nowrap', maxWidth: 432, margin: '0 auto' }}>{sello?.linea1}</div>
        <div data-ajustar="1" data-fs={64} style={{ ...t.tit, fontSize: 64, color: '#FFFFFF', whiteSpace: 'nowrap', maxWidth: 432, margin: '0 auto' }}>{sello?.linea2}</div>
        <div data-ajustar="1" data-fs={48} style={{ ...t.tit, fontSize: 48, color: mezclar(p.acento, '#FFFFFF', 0.2), whiteSpace: 'nowrap', maxWidth: 432, margin: '0 auto' }}>{sello?.linea3}</div>
      </div>
    </Lienzo>
  )
}

const PLANTILLAS: Record<IdImagen, (p: Props) => JSX.Element> = {
  principal: Principal, beneficio: Beneficio, detalles: Detalles, lifestyle: Lifestyle, comparativa: Comparativa, uso: Uso, cierre: Cierre,
  aplus1: Aplus1, aplus2: Aplus2, aplus3: Aplus3, aplus4: Aplus4,
}

export function PlantillaDeImagen({ id, ...props }: Props & { id: IdImagen }) {
  const P = PLANTILLAS[id]
  return <P {...props} />
}
