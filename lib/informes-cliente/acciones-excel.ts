import { Libro, type Estilo, type Hoja } from '@/lib/fba/excel/escritor'
import { LOGO_ALTO_PX, LOGO_ANCHO_PX, logoPng } from '@/lib/fba/excel/logo-marca'
import { COLOR, COLOR_PESTANA, FUENTE } from '@/lib/fba/excel/marca'
import { fechaCorta, fechaLarga, lineasDe } from '@/lib/fba/propuesta-excel'
import { NOMBRE_ACCION, ORDEN_ACCIONES, motivoSinGestor, type AccionPpc, type TipoAccion } from './acciones'

/**
 * EL EXCEL DE LAS ACCIONES DE PUBLICIDAD, CON LA MARCA.
 * ====================================================
 * Puro: entran las acciones, salen los bytes. Lo descarga el cliente desde su informe, así que lleva la misma marca que los Excel de FBA
 * (lib/fba/excel/marca.ts): la franja naranja, la banda oscura con el logo, Sora en los títulos, Inter en el cuerpo y las tablas con la
 * cabecera oscura.
 *
 * Cada acción lleva el color de su grupo (recortar gasto, impulsar lo que vende, captar búsquedas nuevas, ordenar las campañas, montar
 * campañas nuevas), y el resumen explica qué es cada color. Sin «quién»: para el cliente lo hacemos siempre nosotros (Raúl, 11 dic 2026).
 *
 *   RESUMEN   las cifras, y cuántas acciones de cada tipo, agrupadas por color y con lo que significa cada grupo.
 *   ACCIONES  una fila por acción, con filtro y la cabecera congelada.
 *
 * Todo son valores, no fórmulas.
 */

type IdGrupo = 'recorte' | 'impulso' | 'captacion' | 'orden' | 'montaje'

interface Grupo {
  id: IdGrupo
  nombre: string
  explica: string
  /** El color fuerte: la tira de la fila y el texto de la acción */
  color: string
  /** El mismo, muy claro: el fondo de la acción */
  fondo: string
}

const GRUPOS: readonly Grupo[] = [
  { id: 'recorte', nombre: 'Recortar gasto', explica: 'Para que el anuncio no gaste donde no vende: búsquedas y fichas excluidas (sin ventas o que no son del producto), pujas y presupuestos bajados y segmentaciones pausadas.', color: 'D9542B', fondo: 'FCEBE4' },
  { id: 'impulso', nombre: 'Impulsar lo que vende', explica: 'Más puja o presupuesto, o una campaña propia, para lo que ya está vendiendo.', color: '3C9A5F', fondo: 'E5F3EA' },
  { id: 'captacion', nombre: 'Captar búsquedas nuevas', explica: 'Palabras clave nuevas y fichas de la competencia donde interesa que salga el anuncio.', color: '2F7BBF', fondo: 'E3EEF8' },
  { id: 'orden', nombre: 'Ordenar las campañas', explica: 'Exclusiones y ajustes para que nuestras campañas no compitan entre sí por la misma búsqueda.', color: 'B8860B', fondo: 'F8F0DA' },
  { id: 'montaje', nombre: 'Montar campañas nuevas', explica: 'Las campañas, grupos y anuncios creados para poner en marcha un producto.', color: '8256B8', fondo: 'EFE8F7' },
]

const GRUPO_DE: Record<TipoAccion, IdGrupo> = {
  negativa: 'recorte',
  'negativa-producto': 'recorte',
  'puja-baja': 'recorte',
  pausa: 'recorte',
  'presupuesto-baja': 'recorte',
  'puja-sube': 'impulso',
  'presupuesto-sube': 'impulso',
  activa: 'impulso',
  promovida: 'impulso',
  'keyword-nueva': 'captacion',
  'producto-nuevo': 'captacion',
  'negativa-orden': 'orden',
  segmentacion: 'orden',
  'campana-nueva': 'montaje',
  estructura: 'montaje',
}
const grupoDe = (t: TipoAccion): Grupo => GRUPOS.find((g) => g.id === GRUPO_DE[t]) ?? GRUPOS[0]

const capital = (t: string) => t.charAt(0).toUpperCase() + t.slice(1)
const entero = (n: number) => n.toLocaleString('es-ES')

/**
 * El nombre del producto, corto: los títulos de Amazon son de 200 caracteres («Creative Toys It’s a Dog’s Life Party Game | Autoconocimiento y
 * Eneagrama | Juego Mesa con 126 Cartas…»). Se queda la primera parte, que es el nombre, y como mucho 80 caracteres.
 */
function nombreCorto(t: string): string {
  const limpio = t.replace(/\s+/g, ' ').trim()
  const primera = limpio.split(/\s[|–—]\s|\s-\s/)[0]?.trim() || limpio
  return primera.length > 80 ? `${primera.slice(0, 79).replace(/[\s,.;:]+\S*$/, '')}…` : primera
}

export function excelDeAcciones(e: { cliente: string; periodo: string; acciones: readonly AccionPpc[]; hoy?: string }): Uint8Array {
  const hoy = e.hoy && /^\d{4}-\d{2}-\d{2}$/.test(e.hoy) ? e.hoy : new Date().toISOString().slice(0, 10)
  const acciones = [...e.acciones].sort((a, b) => a.fecha.localeCompare(b.fecha) || ORDEN_ACCIONES.indexOf(a.tipo) - ORDEN_ACCIONES.indexOf(b.tipo))
  const total = acciones.length

  const porTipo = new Map<TipoAccion, number>()
  for (const a of acciones) porTipo.set(a.tipo, (porTipo.get(a.tipo) ?? 0) + 1)
  const porGrupo = new Map<IdGrupo, number>()
  for (const a of acciones) porGrupo.set(GRUPO_DE[a.tipo], (porGrupo.get(GRUPO_DE[a.tipo]) ?? 0) + 1)
  const paises = [...new Set(acciones.map((a) => a.pais).filter((p): p is string => Boolean(p)))].sort()
  const productos = new Set(acciones.map((a) => nombreCorto(a.producto)).filter((p) => p && p !== '—'))
  const campanasNuevas = porTipo.get('campana-nueva') ?? 0
  // Los productos de las campañas nuevas, no todos los que tienen alguna acción
  const productosNuevos = new Set(acciones.filter((a) => a.tipo === 'campana-nueva').map((a) => nombreCorto(a.producto)).filter((p) => p && p !== '—'))

  const libro = new Libro()
  libro.titulo = `Acciones de publicidad · ${e.cliente}`
  libro.creado = `${hoy}T12:00:00Z`

  const banda: Estilo = { relleno: COLOR.banda }
  const pie = (hoja: Hoja, fila: number, col: number) => {
    hoja.altoFila(fila, 15)
    hoja.poner(fila, col, `Liberty Seller · Generado el ${fechaLarga(hoy)}`, { nombre: FUENTE.cuerpo, tam: 8, color: COLOR.discreto, v: 'center' })
  }

  /* ================================================================== */
  /* HOJA 1 · RESUMEN                                                    */
  /* ================================================================== */
  {
    const hoja = libro.hoja('Resumen')
    hoja.colorPestana = COLOR_PESTANA
    // La tira de color, el tipo de acción, cuántas y qué es
    const tira = 2
    const cTipo = 3
    const cCantidad = 4
    const cPct = 5
    const cQue = 6
    const ultima = cQue
    const margenDerecho = ultima + 1
    const anchos: Record<number, number> = { 1: 2.4, [tira]: 1.6, [cTipo]: 40, [cCantidad]: 13, [cPct]: 10, [cQue]: 62, [margenDerecho]: 2.4 }
    Object.entries(anchos).forEach(([c, a]) => hoja.anchoColumna(Number(c), a))

    /* ---------- la banda ---------- */
    hoja.pintar(1, 1, margenDerecho, { relleno: COLOR.naranja })
    hoja.altoFila(1, 6)
    ;[
      [2, 10],
      [3, 30],
      [4, 16],
      [5, 31],
      [6, 31],
      [7, 20],
      [8, 12],
    ].forEach(([f, a]) => {
      hoja.pintar(f, 1, margenDerecho, banda)
      hoja.altoFila(f, a)
    })
    const anchoLogo = 150
    hoja.imagen = {
      png: logoPng(),
      fila: 3,
      col: tira,
      desplazamientoX: 0,
      desplazamientoY: 5,
      anchoPx: anchoLogo,
      altoPx: Math.round((anchoLogo * LOGO_ALTO_PX) / LOGO_ANCHO_PX),
      descripcion: 'Liberty Seller',
    }
    hoja.poner(4, tira, 'ACCIONES DE PUBLICIDAD', { ...banda, nombre: FUENTE.titulo, tam: 9, negrita: true, color: COLOR.naranja, v: 'center' })
    hoja.poner(5, tira, 'El trabajo en la publicidad', { ...banda, nombre: FUENTE.titulo, tam: 20, negrita: true, color: COLOR.blanco, v: 'center' })
    hoja.poner(6, tira, e.cliente, { ...banda, nombre: FUENTE.titulo, tam: 20, negrita: true, color: COLOR.naranja, v: 'center' })
    hoja.poner(7, tira, [e.periodo, `${entero(total)} ${total === 1 ? 'acción' : 'acciones'}`, paises.length ? `Amazon ${paises.join(', ')}` : ''].filter(Boolean).join(' · '), {
      ...banda,
      nombre: FUENTE.cuerpo,
      tam: 9,
      color: COLOR.claro,
      v: 'center',
    })

    /* ---------- las tres tarjetas ---------- */
    hoja.altoFila(9, 14)
    const tarjetas = [
      { rotulo: 'ACCIONES EN TOTAL', valor: entero(total), nota: 'cada una, con su motivo, en la hoja Acciones', desde: tira, hasta: cTipo },
      { rotulo: 'PARA RECORTAR GASTO', valor: entero(porGrupo.get('recorte') ?? 0), nota: 'para que el anuncio no gaste donde no vende', desde: cCantidad, hasta: cPct },
      campanasNuevas > 0
        ? { rotulo: 'CAMPAÑAS NUEVAS', valor: entero(campanasNuevas), nota: productosNuevos.size ? `para ${entero(productosNuevos.size)} ${productosNuevos.size === 1 ? 'producto' : 'productos'}` : 'puestas en marcha en el periodo', desde: cQue, hasta: cQue }
        : { rotulo: 'PRODUCTOS TRABAJADOS', valor: entero(productos.size), nota: 'con alguna acción en sus campañas', desde: cQue, hasta: cQue },
    ]
    hoja.altoFila(10, 17)
    hoja.altoFila(11, 32)
    hoja.altoFila(12, 26)
    tarjetas.forEach((t, i) => {
      const separa = i < tarjetas.length - 1
      const base: Estilo = { relleno: COLOR.crema, h: 'left', v: 'center', sangria: 1 }
      const estilos: Estilo[] = [
        { ...base, nombre: FUENTE.cuerpo, tam: 7, color: COLOR.etiqueta, arriba: { estilo: 'thick', color: COLOR.naranja } },
        { ...base, nombre: FUENTE.titulo, tam: 19, negrita: true, color: COLOR.tinta },
        { ...base, nombre: FUENTE.cuerpo, tam: 8, color: COLOR.etiqueta, v: 'top', ajustar: true },
      ]
      const textos = [t.rotulo, t.valor, t.nota]
      ;[10, 11, 12].forEach((fila, k) => {
        for (let c = t.desde; c <= t.hasta; c += 1) {
          const estilo: Estilo = c === t.hasta && separa ? { ...estilos[k], derecha: { estilo: 'thick', color: COLOR.blanco } } : estilos[k]
          hoja.poner(fila, c, c === t.desde ? textos[k] : null, estilo)
        }
        if (t.hasta > t.desde) hoja.combinar(fila, t.desde, fila, t.hasta)
      })
    })
    hoja.altoFila(13, 16)

    /* ---------- la tabla por grupo y tipo ---------- */
    hoja.altoFila(14, 16)
    hoja.poner(
      14,
      tira,
      [
        { texto: '01', color: COLOR.naranja },
        { texto: '    QUÉ HEMOS HECHO', color: COLOR.etiqueta },
      ],
      { nombre: FUENTE.titulo, tam: 9, negrita: true, color: COLOR.etiqueta, v: 'bottom' }
    )
    hoja.altoFila(15, 26)
    hoja.poner(15, tira, 'Las acciones por tipo, y qué significa cada color', { nombre: FUENTE.titulo, tam: 15, negrita: true, color: COLOR.tinta, v: 'center', abajo: { estilo: 'medium', color: COLOR.naranja } })
    for (let c = tira + 1; c <= ultima; c += 1) hoja.poner(15, c, null, { abajo: { estilo: 'medium', color: COLOR.naranja } })
    hoja.altoFila(16, 8)

    const filaCabecera = 17
    hoja.altoFila(filaCabecera, 26)
    const cab: Estilo = { relleno: COLOR.banda, nombre: FUENTE.titulo, tam: 8, negrita: true, color: COLOR.blanco, v: 'center', sangria: 1, arriba: { estilo: 'medium', color: COLOR.naranja } }
    hoja.poner(filaCabecera, tira, null, cab)
    hoja.poner(filaCabecera, cTipo, 'Tipo de acción', { ...cab, h: 'left' })
    hoja.poner(filaCabecera, cCantidad, 'Cantidad', { ...cab, h: 'right' })
    hoja.poner(filaCabecera, cPct, '%', { ...cab, h: 'right' })
    hoja.poner(filaCabecera, cQue, 'Qué es', { ...cab, h: 'left' })

    let fila = filaCabecera + 1
    for (const g of GRUPOS) {
      const n = porGrupo.get(g.id) ?? 0
      if (!n) continue
      // La fila del grupo: su color, su nombre, cuántas y qué significa
      const base: Estilo = { relleno: g.fondo, v: 'center', sangria: 1, abajo: { estilo: 'thin', color: COLOR.blanco } }
      hoja.altoFila(fila, Math.max(24, lineasDe(g.explica, 66) * 12.5 + 9))
      hoja.poner(fila, tira, null, { relleno: g.color, abajo: { estilo: 'thin', color: COLOR.blanco } })
      hoja.poner(fila, cTipo, g.nombre.toUpperCase(), { ...base, nombre: FUENTE.titulo, tam: 9, negrita: true, color: g.color, h: 'left' })
      hoja.poner(fila, cCantidad, n, { ...base, nombre: FUENTE.titulo, tam: 11, negrita: true, color: g.color, h: 'right', formato: '#,##0' })
      hoja.poner(fila, cPct, total ? n / total : 0, { ...base, nombre: FUENTE.cuerpo, tam: 9, negrita: true, color: g.color, h: 'right', formato: '0\\ %' })
      hoja.poner(fila, cQue, g.explica, { ...base, nombre: FUENTE.cuerpo, tam: 9, color: COLOR.tinta, h: 'left', ajustar: true })
      fila += 1
      for (const t of ORDEN_ACCIONES.filter((x) => GRUPO_DE[x] === g.id && (porTipo.get(x) ?? 0) > 0)) {
        const cuantas = porTipo.get(t) ?? 0
        const b: Estilo = { nombre: FUENTE.cuerpo, tam: 9, color: COLOR.tinta, v: 'center', sangria: 1, abajo: { estilo: 'thin', color: COLOR.raya } }
        hoja.altoFila(fila, 20)
        hoja.poner(fila, tira, null, { relleno: g.color, abajo: { estilo: 'thin', color: COLOR.blanco } })
        hoja.poner(fila, cTipo, capital(NOMBRE_ACCION[t][cuantas === 1 ? 0 : 1]), { ...b, h: 'left', sangria: 2 })
        hoja.poner(fila, cCantidad, cuantas, { ...b, h: 'right', negrita: true, formato: '#,##0' })
        // «0 %» se lee como nada: lo que no llega al 1 % sale «<1 %»
        if (total && cuantas / total < 0.005) hoja.poner(fila, cPct, '<1 %', { ...b, h: 'right', color: COLOR.etiqueta })
        else hoja.poner(fila, cPct, total ? cuantas / total : 0, { ...b, h: 'right', color: COLOR.etiqueta, formato: '0\\ %' })
        hoja.poner(fila, cQue, null, b)
        fila += 1
      }
    }
    // El total
    hoja.altoFila(fila, 27)
    const fondo: Estilo = { relleno: COLOR.banda, v: 'center', sangria: 1 }
    hoja.pintar(fila, tira, ultima, fondo)
    hoja.poner(fila, cTipo, 'TOTAL', { ...fondo, nombre: FUENTE.titulo, tam: 9, negrita: true, color: COLOR.blanco, h: 'left' })
    hoja.poner(fila, cCantidad, total, { ...fondo, nombre: FUENTE.titulo, tam: 12, negrita: true, color: COLOR.naranjaClaro, h: 'right', formato: '#,##0' })
    fila += 2
    pie(hoja, fila, tira)
    hoja.vertical = false
  }

  /* ================================================================== */
  /* HOJA 2 · ACCIONES                                                   */
  /* ================================================================== */
  {
    const hoja = libro.hoja('Acciones')
    hoja.colorPestana = COLOR_PESTANA
    interface Col {
      id: string
      titulo: string
      ancho: number
      h: 'left' | 'center' | 'right'
    }
    const columnas: Col[] = [
      { id: 'fecha', titulo: 'Fecha', ancho: 11.5, h: 'center' },
      ...(paises.length > 1 || paises.length === 0 ? [{ id: 'pais', titulo: 'País', ancho: 7, h: 'center' as const }] : []),
      { id: 'producto', titulo: 'Producto', ancho: 34, h: 'left' },
      { id: 'campana', titulo: 'Tipo de campaña', ancho: 24, h: 'left' },
      { id: 'accion', titulo: 'Acción', ancho: 28, h: 'left' },
      { id: 'objeto', titulo: 'Sobre qué', ancho: 34, h: 'left' },
      { id: 'antes', titulo: 'Antes', ancho: 13, h: 'right' },
      { id: 'despues', titulo: 'Después', ancho: 20, h: 'right' },
      { id: 'motivo', titulo: 'Motivo', ancho: 52, h: 'left' },
    ]
    const tira = 2
    const primera = 3
    const ultima = primera + columnas.length - 1
    const margenDerecho = ultima + 1
    const colDe = (id: string) => primera + columnas.findIndex((c) => c.id === id)
    hoja.anchoColumna(1, 2.4)
    hoja.anchoColumna(tira, 1.6)
    columnas.forEach((c, i) => hoja.anchoColumna(primera + i, c.ancho))
    hoja.anchoColumna(margenDerecho, 2.4)

    /* ---------- una banda corta ---------- */
    hoja.pintar(1, 1, margenDerecho, { relleno: COLOR.naranja })
    hoja.altoFila(1, 5)
    hoja.pintar(2, 1, margenDerecho, banda)
    hoja.altoFila(2, 26)
    hoja.pintar(3, 1, margenDerecho, banda)
    hoja.altoFila(3, 16)
    hoja.poner(
      2,
      tira,
      [
        { texto: 'ACCIONES DE PUBLICIDAD', color: COLOR.naranja, tam: 9 },
        { texto: `     ${e.cliente}`, color: COLOR.blanco, tam: 13 },
      ],
      { ...banda, nombre: FUENTE.titulo, tam: 9, negrita: true, color: COLOR.naranja, v: 'center' }
    )
    hoja.poner(3, tira, `${e.periodo} · ${entero(total)} ${total === 1 ? 'acción' : 'acciones'}${paises.length === 1 ? ` · Amazon ${paises[0]}` : ''}`, {
      ...banda,
      nombre: FUENTE.cuerpo,
      tam: 8.5,
      color: COLOR.claro,
      v: 'center',
    })

    /* ---------- la leyenda de colores ---------- */
    hoja.altoFila(4, 8)
    hoja.altoFila(5, 20)
    const enUso = GRUPOS.filter((g) => (porGrupo.get(g.id) ?? 0) > 0)
    hoja.poner(
      5,
      tira,
      [
        { texto: 'COLORES     ', color: COLOR.etiqueta, negrita: true, tam: 7.5, nombre: FUENTE.titulo },
        ...enUso.flatMap((g) => [
          { texto: '■ ', color: g.color, tam: 11 },
          { texto: `${g.nombre}       `, color: COLOR.tinta, tam: 8.5 },
        ]),
      ],
      { nombre: FUENTE.cuerpo, tam: 8.5, color: COLOR.tinta, v: 'center' }
    )
    hoja.combinar(5, tira, 5, ultima)
    hoja.altoFila(6, 8)

    /* ---------- la cabecera ---------- */
    const filaCabecera = 7
    hoja.altoFila(filaCabecera, 28)
    hoja.poner(filaCabecera, tira, null, { relleno: COLOR.banda, arriba: { estilo: 'medium', color: COLOR.naranja } })
    columnas.forEach((c, i) => {
      hoja.poner(filaCabecera, primera + i, c.titulo, { relleno: COLOR.banda, nombre: FUENTE.titulo, tam: 8, negrita: true, color: COLOR.blanco, h: c.h, v: 'center', ajustar: true, sangria: 1, arriba: { estilo: 'medium', color: COLOR.naranja } })
    })

    /* ---------- las filas ---------- */
    const ancho = (id: string) => columnas.find((c) => c.id === id)?.ancho ?? 20
    acciones.forEach((a, i) => {
      const fila = filaCabecera + 1 + i
      const g = grupoDe(a.tipo)
      const relleno = i % 2 === 0 ? COLOR.crema : undefined
      const base: Estilo = { relleno, nombre: FUENTE.cuerpo, tam: 9, color: COLOR.tinta, v: 'center', sangria: 1, abajo: { estilo: 'thin', color: COLOR.raya } }
      const producto = nombreCorto(a.producto)
      const motivo = motivoSinGestor(a.motivo)
      const accion = capital(NOMBRE_ACCION[a.tipo][0])
      const lineas = Math.max(
        lineasDe(producto, Math.floor(ancho('producto') * 1.05)),
        lineasDe(motivo, Math.floor(ancho('motivo') * 1.05)),
        lineasDe(a.objeto, Math.floor(ancho('objeto') * 1.05)),
        lineasDe(accion, Math.floor(ancho('accion') * 1.05)),
        1
      )
      hoja.altoFila(fila, Math.max(19, Math.min(4, lineas) * 12.5 + 7))
      hoja.poner(fila, tira, null, { relleno: g.color, abajo: { estilo: 'thin', color: COLOR.blanco } })
      hoja.poner(fila, colDe('fecha'), fechaCorta(a.fecha), { ...base, h: 'center', color: COLOR.etiqueta })
      if (columnas.some((c) => c.id === 'pais')) hoja.poner(fila, colDe('pais'), a.pais ?? '', { ...base, h: 'center', color: COLOR.etiqueta })
      hoja.poner(fila, colDe('producto'), producto, { ...base, h: 'left', ajustar: true })
      hoja.poner(fila, colDe('campana'), a.campana, { ...base, h: 'left', color: COLOR.etiqueta, ajustar: true })
      hoja.poner(fila, colDe('accion'), accion, { ...base, relleno: g.fondo, h: 'left', negrita: true, color: g.color, ajustar: true })
      hoja.poner(fila, colDe('objeto'), a.objeto, { ...base, h: 'left', ajustar: true })
      hoja.poner(fila, colDe('antes'), a.antes ?? '', { ...base, h: 'right', color: COLOR.etiqueta })
      hoja.poner(fila, colDe('despues'), a.despues ?? '', { ...base, h: 'right', negrita: Boolean(a.despues) })
      hoja.poner(fila, colDe('motivo'), motivo, { ...base, h: 'left', ajustar: true })
    })
    const ultimaFila = filaCabecera + acciones.length
    hoja.congelar = { filas: filaCabecera }
    hoja.filtro = { fila: filaCabecera, desde: primera, hasta: ultima, hastaFila: Math.max(ultimaFila, filaCabecera) }
    pie(hoja, ultimaFila + 2, tira)
    hoja.vertical = false
  }

  return libro.empaquetar()
}
