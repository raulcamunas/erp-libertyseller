'use client'
/**
 * IMÁGENES DE LISTING · EL PANEL DE DISEÑO: todo lo que cambia las 11 imágenes a la vez SIN GASTAR IA (tipografía, colores, estilos de cada pieza).
 */
import { useRef, useState } from 'react'
import { BookMarked, Copy, ImageUp, Link2Off, Loader2, RotateCcw, Save, Trash2 } from 'lucide-react'
import { Boton } from '@/components/ui-ls'
import {
  COMPARATIVAS, DETALLES, ESCENAS_ESTILO, FONDOS, FRANJAS, ICONOS_ESTILO, LOOKS, PALETAS, PAREJAS, PASOS, TARJETAS, TITULARES, disenoInicial, paletaLegible,
} from '@/lib/imagenes-listing/estilos'
import type { Diseno, EstiloTitular, KitDeMarca, Plan } from '@/lib/imagenes-listing/tipos'
import { Chips, CLASE_CAMPO, Deslizador, Interruptor, Seccion } from './piezas'

export interface LogoEnPanel {
  url: string
  vector: { d: string; ancho: number; alto: number } | null
}

const COLORES_LOGO = [
  { id: 'auto', nombre: 'Automático', detalle: 'Blanco sobre las fotos y oscuro sobre fondo claro' },
  { id: 'original', nombre: 'Sus colores' },
  { id: 'oscuro', nombre: 'Oscuro' },
  { id: 'acento', nombre: 'Acento' },
  { id: 'blanco', nombre: 'Blanco' },
]

/** El logo en pequeño sobre claro y sobre oscuro, del color elegido */
function MuestraLogo({ logo, color, fondo }: { logo: LogoEnPanel; color: string | null; fondo: string }) {
  return (
    <div className="flex h-16 flex-1 items-center justify-center rounded-[10px] p-2.5" style={{ background: fondo }}>
      {color && logo.vector ? (
        <svg viewBox={`0 0 ${logo.vector.ancho} ${logo.vector.alto}`} className="h-full max-w-full"><path d={logo.vector.d} fill={color} fillRule="evenodd" /></svg>
      ) : (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={logo.url} alt="Logo" className="max-h-full max-w-full object-contain" />
      )}
    </div>
  )
}

function SeccionMarca({ d, plan, pon, onMarca, logo, onSubirLogo, onQuitarLogo }: {
  d: Diseno; plan: Plan; pon: (c: Partial<Diseno>) => void; onMarca: (m: string) => void
  logo: LogoEnPanel | null; onSubirLogo: (f: File) => Promise<void>; onQuitarLogo: () => Promise<void>
}) {
  const input = useRef<HTMLInputElement>(null)
  const [subiendo, setSubiendo] = useState(false)
  const modo = d.marcaModo ?? 'texto'
  const color = d.logoColor ?? 'auto'
  const p = paletaLegible(d.colores)
  const colorPara = (oscuro: boolean): string | null => {
    if (color === 'original') return null
    if (color === 'oscuro') return p.oscuro
    if (color === 'blanco') return '#FFFFFF'
    if (color === 'acento') return p.acento
    if (/^#[0-9a-f]{6}$/i.test(color)) return color
    return oscuro ? '#FFFFFF' : p.oscuro
  }
  const subir = async (f: File | undefined) => {
    if (!f) return
    setSubiendo(true)
    try { await onSubirLogo(f) } finally { setSubiendo(false) }
  }
  return (
    <Seccion titulo="Marca y logo" ayuda="Arriba a la derecha en las fotos con escena y en el A+ 1, y en el sello del A+ 4.">
      <Interruptor activo={d.marcaVisible} onCambio={(v) => pon({ marcaVisible: v })} texto="Mostrar la marca" />
      {d.marcaVisible && (
        <div className="mt-2 space-y-3">
          <Chips etiqueta="Marca" opciones={[{ id: 'texto', nombre: 'Texto' }, { id: 'logo', nombre: 'Logo' }]} valor={modo} onCambio={(v) => pon({ marcaModo: v })} />
          {modo === 'texto' && <input className={CLASE_CAMPO} value={plan.producto.marca} onChange={(e) => onMarca(e.target.value)} placeholder="Marca" maxLength={40} />}
          {modo === 'logo' && (logo ? (
            <>
              <div className="flex gap-2">
                <MuestraLogo logo={logo} color={colorPara(false)} fondo={p.claro} />
                <MuestraLogo logo={logo} color={colorPara(true)} fondo={p.oscuro} />
              </div>
              <div>
                <span className="mb-1.5 block text-[12px] font-medium text-[var(--ls-t3)]">Color</span>
                <div className="flex flex-wrap items-center gap-1.5">
                  <Chips etiqueta="Color del logo" opciones={COLORES_LOGO} valor={(COLORES_LOGO.some((c) => c.id === color) ? color : '') as string} onCambio={(v) => pon({ logoColor: v })} />
                  <label title="Otro color" className={`flex cursor-pointer items-center gap-1.5 rounded-full border px-2 py-1 text-[12.5px] ${/^#/.test(color) ? 'border-[var(--ls-acc-borde)] bg-[var(--ls-sel)] text-[var(--ls-t1)]' : 'border-[var(--ls-linea2)] bg-[var(--ls-sup2)] text-[var(--ls-t2)]'}`}>
                    <input type="color" value={/^#/.test(color) ? color : p.acento} onChange={(e) => pon({ logoColor: e.target.value.toUpperCase() })} className="h-5 w-6 cursor-pointer rounded border-0 bg-transparent p-0" />
                    Otro
                  </label>
                </div>
                {!logo.vector && color !== 'original' && <p className="mt-1.5 text-[11.5px] text-[var(--ls-e-ambar)]">Este logo es demasiado complejo para vectorizarlo: se usa con sus colores.</p>}
              </div>
              <Deslizador texto="Tamaño" valor={Math.round((d.logoTam ?? 1) * 100)} min={60} max={160} paso={5} formato={(v) => `${v} %`} onCambio={(v) => pon({ logoTam: v / 100 })} />
              <div className="flex gap-2">
                <Boton tamano="sm" variante="secundario" icono={ImageUp} cargando={subiendo} onClick={() => input.current?.click()}>Cambiar logo</Boton>
                <Boton tamano="sm" variante="fantasma" icono={Trash2} onClick={() => void onQuitarLogo()}>Quitar</Boton>
              </div>
            </>
          ) : (
            <button type="button" onClick={() => input.current?.click()} disabled={subiendo}
              className="flex w-full flex-col items-center gap-1 rounded-[12px] border-2 border-dashed border-[var(--ls-linea2)] bg-[var(--ls-sup2)] px-3 py-5 text-center hover:bg-[var(--ls-sup3)]">
              {subiendo ? <Loader2 size={20} className="animate-spin text-[var(--ls-acc-graf)]" /> : <ImageUp size={20} className="text-[var(--ls-t3)]" />}
              <span className="text-[13px] font-medium text-[var(--ls-t1)]">{subiendo ? 'Quitando el fondo y vectorizando…' : 'Sube el logo'}</span>
              <span className="text-[11.5px] text-[var(--ls-t4)]">PNG, JPG o SVG · se le quita el fondo y se vectoriza solo, para cambiarle el color</span>
            </button>
          ))}
          <input ref={input} type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml,.svg" className="hidden" onChange={(e) => { void subir(e.target.files?.[0]); e.target.value = '' }} />
        </div>
      )}
    </Seccion>
  )
}

function MuestraTitular({ estilo, d }: { estilo: EstiloTitular; d: Diseno }) {
  const p = paletaLegible(d.colores)
  const par = PAREJAS.find((x) => x.id === d.pareja) ?? PAREJAS[0]
  const b: React.CSSProperties = {
    caja: { background: p.acento, color: p.sobreAcento, padding: '0 .25em', borderRadius: '.15em' },
    'caja-inclinada': { background: p.acento, color: p.sobreAcento, padding: '0 .25em', borderRadius: '.15em', display: 'inline-block', transform: 'rotate(-3deg)' },
    subrayado: { boxShadow: `inset 0 -.18em 0 ${p.acento}` },
    marcador: { background: `linear-gradient(transparent 45%, ${p.acentoClaro} 45% 90%, transparent 90%)` },
    degradado: { backgroundImage: `linear-gradient(90deg, ${p.acento}, ${p.oscuro})`, WebkitBackgroundClip: 'text', color: 'transparent' },
    color: { color: p.acento },
    contorno: { color: p.acento },
    barra: { color: p.acento },
    limpio: {},
  }[estilo]
  const a: React.CSSProperties = estilo === 'contorno' ? { color: 'transparent', WebkitTextStroke: `1px ${p.oscuro}` } : {}
  return (
    <span className="block truncate text-[15px] leading-tight" style={{ fontFamily: `'${par.titulo.familia}'`, fontWeight: par.titulo.peso, color: p.oscuro, borderLeft: estilo === 'barra' ? `3px solid ${p.acento}` : undefined, paddingLeft: estilo === 'barra' ? 6 : 0, textTransform: d.mayusculas ? 'uppercase' : 'none' }}>
      <span style={a}>Hecho </span><span style={b}>a mano</span>
    </span>
  )
}

function SeccionKit({ kits, kit, enlaces, marca, onAplicar, onGuardar, onQuitarAmbiente }: {
  kits: KitDeMarca[] | null; kit: KitDeMarca | null; enlaces: Record<string, string>; marca: string
  onAplicar: (kid: string | null) => Promise<void>; onGuardar: (o: { nombre?: string; kitId?: string }) => Promise<void>; onQuitarAmbiente: (kid: string) => Promise<void>
}) {
  const [elegido, setElegido] = useState('')
  const [nombre, setNombre] = useState(marca)
  const [ocupado, setOcupado] = useState<string | null>(null)
  const hacer = async (que: string, f: () => Promise<void>) => { setOcupado(que); try { await f() } finally { setOcupado(null) } }
  return (
    <Seccion titulo="Kit de marca" ayuda="El diseño, el logo y el ambiente de un cliente: guárdalo una vez y todos sus productos salen iguales.">
      {kit ? (
        <div className="space-y-2.5">
          <div className="flex items-center gap-3 rounded-[12px] border border-[var(--ls-linea)] bg-[var(--ls-sup2)] p-2.5">
            {kit.ambiente && enlaces[kit.ambiente.ruta]
              // eslint-disable-next-line @next/next/no-img-element
              ? <img src={enlaces[kit.ambiente.ruta]} alt="Ambiente" className="h-14 w-14 flex-none rounded-[8px] object-cover" />
              : <span className="flex h-14 w-14 flex-none items-center justify-center rounded-[8px] bg-[var(--ls-sup3)] text-[var(--ls-t3)]"><BookMarked size={20} /></span>}
            <span className="min-w-0">
              <span className="block truncate text-[13.5px] font-semibold text-[var(--ls-t1)]">{kit.nombre}</span>
              <span className="block text-[11.5px] leading-snug text-[var(--ls-t3)]">{kit.ambiente ? `Ambiente de «${kit.ambiente.desde}»: las escenas nuevas salen en ese set` : 'Sin ambiente: en una escena que te guste, pulsa «Usar como ambiente de la marca»'}</span>
            </span>
          </div>
          <div className="flex flex-wrap gap-2">
            <Boton tamano="sm" variante="secundario" icono={Save} cargando={ocupado === 'guardar'} onClick={() => void hacer('guardar', () => onGuardar({ kitId: kit.id }))}>Guardar los cambios en el kit</Boton>
            {kit.ambiente && <Boton tamano="sm" variante="fantasma" icono={Trash2} cargando={ocupado === 'ambiente'} onClick={() => void hacer('ambiente', () => onQuitarAmbiente(kit.id))}>Quitar ambiente</Boton>}
            <Boton tamano="sm" variante="fantasma" icono={Link2Off} cargando={ocupado === 'quitar'} onClick={() => void hacer('quitar', () => onAplicar(null))}>Desvincular</Boton>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          {kits && kits.length > 0 && (
            <div className="flex gap-2">
              <select className={CLASE_CAMPO} value={elegido} onChange={(e) => setElegido(e.target.value)}>
                <option value="">Elige el kit de un cliente…</option>
                {kits.map((k) => <option key={k.id} value={k.id}>{k.nombre}</option>)}
              </select>
              <Boton variante="secundario" disabled={!elegido} cargando={ocupado === 'aplicar'} onClick={() => void hacer('aplicar', () => onAplicar(elegido))}>Aplicar</Boton>
            </div>
          )}
          <div className="flex gap-2">
            <input className={CLASE_CAMPO} value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="Nombre del kit (el cliente o la marca)" maxLength={80} />
            <Boton variante="secundario" icono={Save} disabled={!nombre.trim()} cargando={ocupado === 'nuevo'} onClick={() => void hacer('nuevo', () => onGuardar({ nombre: nombre.trim() }))}>Guardar como kit</Boton>
          </div>
        </div>
      )}
    </Seccion>
  )
}

function SeccionCopiarEstilo({ onCopiar }: { onCopiar: (f: File) => Promise<void> }) {
  const input = useRef<HTMLInputElement>(null)
  const [copiando, setCopiando] = useState(false)
  return (
    <Seccion titulo="Copiar el estilo de una imagen" ayuda="Sube un listing que te guste (de un competidor o de un diseñador) y el editor se ajusta a su estilo: tipografía, colores y piezas. ≈ 0,005 $.">
      <Boton variante="secundario" icono={copiando ? Loader2 : Copy} cargando={copiando} onClick={() => input.current?.click()}>{copiando ? 'Mirando la imagen…' : 'Subir imagen de ejemplo'}</Boton>
      <input ref={input} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={async (e) => {
        const f = e.target.files?.[0]
        e.target.value = ''
        if (!f) return
        setCopiando(true)
        try { await onCopiar(f) } finally { setCopiando(false) }
      }} />
    </Seccion>
  )
}

export function PanelDiseno({ d, plan, onCambio, onMarca, logo, onSubirLogo, onQuitarLogo, kits, kit, enlaces, onAplicarKit, onGuardarKit, onQuitarAmbiente, onCopiarEstilo }: {
  d: Diseno; plan: Plan; onCambio: (d: Diseno) => void; onMarca: (marca: string) => void
  logo: LogoEnPanel | null; onSubirLogo: (f: File) => Promise<void>; onQuitarLogo: () => Promise<void>
  kits: KitDeMarca[] | null; kit: KitDeMarca | null; enlaces: Record<string, string>
  onAplicarKit: (kid: string | null) => Promise<void>; onGuardarKit: (o: { nombre?: string; kitId?: string }) => Promise<void>; onQuitarAmbiente: (kid: string) => Promise<void>
  onCopiarEstilo: (f: File) => Promise<void>
}) {
  const pon = (c: Partial<Diseno>) => onCambio({ ...d, ...c })
  const ia = plan.marca.colores
  const paletas = [{ nombre: 'La de la IA', ...ia }, ...PALETAS]
  const mismo = (a: string, b: string) => a.toLowerCase() === b.toLowerCase()
  return (
    <div>
      <SeccionKit kits={kits} kit={kit} enlaces={enlaces} marca={plan.producto.marca} onAplicar={onAplicarKit} onGuardar={onGuardarKit} onQuitarAmbiente={onQuitarAmbiente} />
      <SeccionCopiarEstilo onCopiar={onCopiarEstilo} />
      <Seccion titulo="Estilo rápido" ayuda="Cambia varias piezas a la vez; la tipografía y los colores se quedan.">
        <div className="grid grid-cols-3 gap-1.5">
          {LOOKS.map((l) => (
            <button key={l.id} type="button" onClick={() => pon(l.cambios)} className="rounded-[10px] border border-[var(--ls-linea2)] bg-[var(--ls-sup2)] px-2 py-2 text-[12.5px] font-medium text-[var(--ls-t1)] transition hover:bg-[var(--ls-sup3)]">
              {l.nombre}
            </button>
          ))}
        </div>
      </Seccion>

      <Seccion titulo="Tipografía" ayuda={`${PAREJAS.length} parejas: una para titulares y otra para el texto. Se aplica a las 11 imágenes.`}>
        <div className="grid max-h-[300px] grid-cols-2 gap-1.5 overflow-y-auto pr-1">
          {PAREJAS.map((par) => {
            const activo = par.id === d.pareja
            return (
              <button key={par.id} type="button" title={`Para: ${par.para}`} onClick={() => pon({ pareja: par.id, mayusculas: par.mayusculas })}
                className={`rounded-[10px] border px-2.5 py-2 text-left transition ${activo ? 'border-[var(--ls-acc-borde)] bg-[var(--ls-sel)]' : 'border-[var(--ls-linea2)] bg-[var(--ls-sup2)] hover:bg-[var(--ls-sup3)]'}`}>
                <span className="block truncate text-[19px] leading-tight text-[var(--ls-t1)]" style={{ fontFamily: `'${par.titulo.familia}'`, fontWeight: par.titulo.peso, textTransform: par.mayusculas ? 'uppercase' : 'none' }}>Ritmo único</span>
                <span className="mt-0.5 block truncate text-[11.5px] text-[var(--ls-t3)]" style={{ fontFamily: `'${par.texto.familia}'` }}>{par.nombre}</span>
              </button>
            )
          })}
        </div>
        <div className="mt-2">
          <Interruptor activo={d.mayusculas} onCambio={(v) => pon({ mayusculas: v })} texto="Titulares en mayúsculas" />
          <Deslizador texto="Tamaño de los titulares" valor={Math.round(d.escalaTitular * 100)} min={75} max={125} paso={5} formato={(v) => `${v} %`} onCambio={(v) => pon({ escalaTitular: v / 100 })} />
        </div>
      </Seccion>

      <Seccion titulo="Colores" ayuda="El contraste se corrige solo: el acento siempre se lee sobre blanco y el texto sobre el fondo.">
        <div className="grid grid-cols-4 gap-1.5">
          {paletas.map((c) => {
            const activo = mismo(c.oscuro, d.colores.oscuro) && mismo(c.acento, d.colores.acento) && mismo(c.claro, d.colores.claro)
            return (
              <button key={c.nombre} type="button" title={c.nombre} onClick={() => pon({ colores: { oscuro: c.oscuro, acento: c.acento, claro: c.claro } })}
                className={`flex flex-col items-center gap-1 rounded-[10px] border p-1.5 transition ${activo ? 'border-[var(--ls-acc-borde)] bg-[var(--ls-sel)]' : 'border-[var(--ls-linea2)] bg-[var(--ls-sup2)] hover:bg-[var(--ls-sup3)]'}`}>
                <span className="flex h-6 w-full overflow-hidden rounded-[6px]">
                  <span className="flex-1" style={{ background: c.oscuro }} /><span className="flex-1" style={{ background: c.acento }} /><span className="flex-1" style={{ background: c.claro }} />
                </span>
                <span className="w-full truncate text-center text-[10.5px] text-[var(--ls-t3)]">{c.nombre}</span>
              </button>
            )
          })}
        </div>
        <div className="mt-3 grid grid-cols-3 gap-2">
          {([['oscuro', 'Textos'], ['acento', 'Acento'], ['claro', 'Fondo']] as const).map(([k, n]) => (
            <label key={k} className="block">
              <span className="mb-1 block text-[11.5px] text-[var(--ls-t3)]">{n}</span>
              <span className="flex items-center gap-1.5 rounded-[10px] border border-[var(--ls-linea2)] bg-[var(--ls-sup2)] px-1.5 py-1">
                <input type="color" value={d.colores[k]} onChange={(e) => pon({ colores: { ...d.colores, [k]: e.target.value.toUpperCase() } })} className="h-6 w-7 flex-none cursor-pointer rounded border-0 bg-transparent p-0" />
                <input value={d.colores[k]} onChange={(e) => /^#[0-9a-f]{6}$/i.test(e.target.value) && pon({ colores: { ...d.colores, [k]: e.target.value.toUpperCase() } })} className="w-full min-w-0 bg-transparent text-[11.5px] uppercase text-[var(--ls-t2)] outline-none" maxLength={7} />
              </span>
            </label>
          ))}
        </div>
      </Seccion>

      <Seccion titulo="Titular">
        <div className="grid grid-cols-2 gap-1.5">
          {TITULARES.map((o) => (
            <button key={o.id} type="button" title={o.detalle} onClick={() => pon({ titular: o.id })}
              className={`rounded-[10px] border px-2.5 py-2 text-left transition ${o.id === d.titular ? 'border-[var(--ls-acc-borde)] bg-[var(--ls-sel)]' : 'border-[var(--ls-linea2)] bg-white/95 hover:brightness-95'}`}>
              <MuestraTitular estilo={o.id} d={d} />
              <span className={`mt-1 block text-[11px] ${o.id === d.titular ? 'text-[var(--ls-t2)]' : 'text-neutral-500'}`}>{o.nombre}</span>
            </button>
          ))}
        </div>
      </Seccion>

      <Seccion titulo="Fondo de las infografías"><Chips etiqueta="Fondo" opciones={FONDOS} valor={d.fondo} onCambio={(v) => pon({ fondo: v })} /></Seccion>
      <Seccion titulo="Tarjetas y píldoras"><Chips etiqueta="Tarjetas" opciones={TARJETAS} valor={d.tarjeta} onCambio={(v) => pon({ tarjeta: v })} /></Seccion>
      <Seccion titulo="Iconos"><Chips etiqueta="Iconos" opciones={ICONOS_ESTILO} valor={d.icono} onCambio={(v) => pon({ icono: v })} /></Seccion>
      <Seccion titulo="Franja de iconos" ayuda="La banda de ventajas de las fotos 2, 3 y 7."><Chips etiqueta="Franja" opciones={FRANJAS} valor={d.franja} onCambio={(v) => pon({ franja: v })} /></Seccion>
      <Seccion titulo="Fotos con escena" ayuda="Cómo va el texto sobre las fotos de la IA (beneficio, lifestyle y A+ 3)."><Chips etiqueta="Escenas" opciones={ESCENAS_ESTILO} valor={d.escena} onCambio={(v) => pon({ escena: v })} /></Seccion>
      <Seccion titulo="Comparativa"><Chips etiqueta="Comparativa" opciones={COMPARATIVAS} valor={d.comparativa} onCambio={(v) => pon({ comparativa: v })} /></Seccion>
      <Seccion titulo="Pasos de uso"><Chips etiqueta="Pasos" opciones={PASOS} valor={d.pasos} onCambio={(v) => pon({ pasos: v })} /></Seccion>
      <Seccion titulo="Detalles" ayuda="«Alrededor» pone las piezas a los dos lados del producto, con una línea hasta cada una."><Chips etiqueta="Detalles" opciones={DETALLES} valor={d.detalles} onCambio={(v) => pon({ detalles: v })} /></Seccion>

      <Seccion titulo="Acabado">
        <Deslizador texto="Esquinas" valor={d.radio} min={0} max={60} paso={2} formato={(v) => (v === 0 ? 'Rectas' : `${v}`)} onCambio={(v) => pon({ radio: v })} />
        <Interruptor activo={d.sombras} onCambio={(v) => pon({ sombras: v })} texto="Sombras" />
        <Interruptor activo={d.inclinarAlargados} onCambio={(v) => pon({ inclinarAlargados: v })} texto="Inclinar los productos muy alargados" detalle="Un fuet o una botella alta se ponen en diagonal para que ocupen la foto." />
      </Seccion>

      <SeccionMarca d={d} plan={plan} pon={pon} onMarca={onMarca} logo={logo} onSubirLogo={onSubirLogo} onQuitarLogo={onQuitarLogo} />

      <div className="px-4 py-4">
        <Boton variante="fantasma" icono={RotateCcw} onClick={() => onCambio(disenoInicial(plan))}>Volver al diseño que propuso la IA</Boton>
      </div>
    </div>
  )
}
