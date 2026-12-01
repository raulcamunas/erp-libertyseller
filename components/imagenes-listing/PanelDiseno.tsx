'use client'
/**
 * IMÁGENES DE LISTING · EL PANEL DE DISEÑO: todo lo que cambia las 11 imágenes a la vez SIN GASTAR IA (tipografía, colores, estilos de cada pieza).
 */
import { RotateCcw } from 'lucide-react'
import { Boton } from '@/components/ui-ls'
import {
  COMPARATIVAS, DETALLES, ESCENAS_ESTILO, FONDOS, FRANJAS, ICONOS_ESTILO, LOOKS, PALETAS, PAREJAS, PASOS, TARJETAS, TITULARES, disenoInicial, paletaLegible,
} from '@/lib/imagenes-listing/estilos'
import type { Diseno, EstiloTitular, Plan } from '@/lib/imagenes-listing/tipos'
import { Chips, CLASE_CAMPO, Deslizador, Interruptor, Seccion } from './piezas'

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

export function PanelDiseno({ d, plan, onCambio, onMarca }: { d: Diseno; plan: Plan; onCambio: (d: Diseno) => void; onMarca: (marca: string) => void }) {
  const pon = (c: Partial<Diseno>) => onCambio({ ...d, ...c })
  const ia = plan.marca.colores
  const paletas = [{ nombre: 'La de la IA', ...ia }, ...PALETAS]
  const mismo = (a: string, b: string) => a.toLowerCase() === b.toLowerCase()
  return (
    <div>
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
        <Interruptor activo={d.marcaVisible} onCambio={(v) => pon({ marcaVisible: v })} texto="Marca arriba a la derecha" />
        {d.marcaVisible && <input className={`${CLASE_CAMPO} mt-1.5`} value={plan.producto.marca} onChange={(e) => onMarca(e.target.value)} placeholder="Marca" maxLength={40} />}
      </Seccion>

      <div className="px-4 py-4">
        <Boton variante="fantasma" icono={RotateCcw} onClick={() => onCambio(disenoInicial(plan))}>Volver al diseño que propuso la IA</Boton>
      </div>
    </div>
  )
}
