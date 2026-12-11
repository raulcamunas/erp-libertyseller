/**
 * AMAZON ADS · LA ESTRUCTURA DE CAMPAÑAS DE UN PRODUCTO (SOP v5, secciones 03, 04, 08 y 09).
 *
 * Funciones PURAS: de un producto, un presupuesto y una puja salen las campañas que hay que crear, con su nombre, su presupuesto, su puja y su configuración. No habla con Amazon ni con la base:
 * lo mismo que enseña la VISTA PREVIA es lo que luego se manda a crear, porque las dos salen de aquí.
 *
 *
 * ============ LAS CAMPAÑAS ============
 *
 *   AUTO RADAR                    descubre       no se apaga nunca
 *   MANUAL AMPLIA                 amplifica      solo entra lo que venga de un dato de la Automática
 *   MANUAL EXACTA / DOMINIO       gana posición  las 5 búsquedas que más venden del producto (lib/ads/dominio.ts las mantiene), pujas agresivas
 *   MANUAL EXACTA / ESTABILIDAD   sostiene       lo que la cosecha trae y no está entre esas 5, pujas moderadas
 *   ATAQUE ASIN                   ocupa fichas   en paralelo al embudo
 *
 * El botón crea las CINCO desde el primer día (Raúl, 11 dic 2026). Antes ESTABILIDAD se dejaba para cuando hubiera historial, pero nada la creaba después y la
 * cosecha, sin ella, caía en DOMINIO: de las 33 cosechas aplicadas hasta entonces, 22 acabaron en DOMINIO con la puja agresiva que es solo para las 5 primeras.
 *
 *
 * ============ NOMBRES: «ASIN | SKU | RESUMEN TÍTULO | ESTRATEGIA» ============
 *
 * Sin excepciones, y el RESUMEN es idéntico en todas las campañas del mismo producto para poder filtrarlas juntas.
 *
 *
 * ============ VALORES DE ARRANQUE ============
 *
 * Los porcentajes de reparto y los factores de puja son los «VALOR DE ARRANQUE PROPUESTO» del SOP (o, donde el SOP dice «reducida» o «agresiva» sin número, uno razonable marcado como tal en
 * `nota`). Se convierten en doctrina cuando se firma la ficha de cuenta; mientras tanto la vista previa los enseña antes de crear nada.
 */

import { partesDeNombre } from './reglas'

export const ROLES = ['AUTO RADAR', 'MANUAL AMPLIA', 'MANUAL EXACTA / DOMINIO', 'MANUAL EXACTA / ESTABILIDAD', 'ATAQUE ASIN'] as const
export type Rol = (typeof ROLES)[number]

/** Las que crea el botón el primer día: las cinco */
export const ROLES_DE_ARRANQUE: readonly Rol[] = ROLES

/** El máximo que admite Amazon para el nombre de una campaña */
export const LARGO_MAXIMO_NOMBRE = 128

/** El presupuesto diario mínimo de una campaña (Amazon no admite menos de 1 en la moneda de la cuenta) */
export const PRESUPUESTO_MINIMO_CAMPANA = 1

/** La puja mínima que acepta Amazon por clic */
export const PUJA_MINIMA = 0.02

/** Los tipos de segmentación automática de Amazon y cómo se llaman en Seller Central */
export type TipoDeTargetAuto = 'QUERY_HIGH_REL_MATCHES' | 'QUERY_BROAD_REL_MATCHES' | 'ASIN_SUBSTITUTE_RELATED' | 'ASIN_ACCESSORY_RELATED'

export interface TargetAuto {
  tipo: TipoDeTargetAuto
  /** El nombre en Seller Central */
  nombre: string
  activo: boolean
  /** Multiplicador sobre la puja base */
  factorDePuja: number
}

export interface CampanaPlan {
  rol: Rol
  nombre: string
  targetingType: 'AUTO' | 'MANUAL'
  presupuestoDiario: number
  /** Porcentaje del presupuesto total del producto, ya normalizado a las campañas elegidas */
  repartoPct: number
  /** La puja por defecto del grupo de anuncios */
  pujaBase: number
  /** LEGACY_FOR_SALES = «puja dinámica: solo reducir», lo que pide el SOP en todas */
  estrategiaPuja: 'LEGACY_FOR_SALES'
  /** Ajuste de puja para el TOP de búsquedas, en % */
  topBusquedasPct: number
  grupo: string
  /** Solo en la automática: qué grupos de segmentación van encendidos y a qué puja */
  targetsAuto: TargetAuto[] | null
  /** Una línea para la vista previa: por qué esta configuración */
  nota: string
}

export interface ProductoParaEstructura {
  asin: string
  sku: string
  resumen: string
}

/** La campaña tal y como se llama en Seller Central */
export function nombreDeCampana(p: ProductoParaEstructura, rol: Rol): string {
  return `${p.asin.trim()} | ${p.sku.trim()} | ${p.resumen.trim()} | ${rol}`
}

const PALABRAS_VACIAS = new Set(['DE', 'DEL', 'LA', 'EL', 'LOS', 'LAS', 'Y', 'E', 'CON', 'PARA', 'POR', 'EN', 'UN', 'UNA', 'THE', 'OF', 'AND', 'FOR', 'WITH', 'A', 'PACK', 'SET'])

/**
 * Un RESUMEN corto en mayúsculas a partir del título del listing: las 2-3 primeras palabras con contenido, sin tildes ni signos. Es una PROPUESTA que la persona corrige: el SOP dice que el resumen
 * «no es el título del listing, es una descripción corta», y eso lo decide quien conoce el producto.
 */
export function resumenDesdeTitulo(titulo: string | null | undefined, maximoPalabras = 3, maximoCaracteres = 28): string {
  if (!titulo) return ''
  const limpio = titulo
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9 ]+/g, ' ')
  const palabras = limpio.split(/\s+/).filter((w) => w && !PALABRAS_VACIAS.has(w))
  let resumen = ''
  for (const w of palabras.slice(0, maximoPalabras)) {
    const siguiente = resumen ? `${resumen} ${w}` : w
    if (siguiente.length > maximoCaracteres) break
    resumen = siguiente
  }
  return resumen
}

/** El RESUMEN válido para un nombre de campaña: mayúsculas, sin el separador «|» (que rompería el filtro por estrategia) y sin saltos de línea */
export function resumenNormalizado(texto: string): string {
  return texto.replace(/[|\r\n\t]+/g, ' ').replace(/\s+/g, ' ').trim().toUpperCase()
}

/**
 * Cuánto pesa cada campaña en el reparto del presupuesto (SOP sección 09, «Reparto de presupuesto en lanzamiento»): AMPLIA 35 %, EXACTA 25 %, AUTO 15 %, ATAQUE 10 %.
 * La EXACTA se parte en Dominio y Estabilidad (15 + 10) si se piden las dos.
 */
function pesos(roles: readonly Rol[]): Map<Rol, number> {
  const conEstabilidad = roles.includes('MANUAL EXACTA / ESTABILIDAD')
  const base: Record<Rol, number> = {
    'MANUAL AMPLIA': 35,
    'MANUAL EXACTA / DOMINIO': conEstabilidad ? 15 : 25,
    'MANUAL EXACTA / ESTABILIDAD': 10,
    'AUTO RADAR': 15,
    'ATAQUE ASIN': 10,
  }
  return new Map(roles.map((r) => [r, base[r]]))
}

const redondear = (n: number) => Math.round(n * 100) / 100

/**
 * Reparte el presupuesto diario del producto entre las campañas elegidas. Cada una recibe primero el mínimo de Amazon y el resto se reparte según los pesos del SOP; el céntimo de redondeo
 * va a la de mayor presupuesto para que la suma sea EXACTAMENTE el total pedido. null si el total no da para el mínimo de todas.
 */
export function repartoDePresupuesto(total: number, roles: readonly Rol[]): Array<{ rol: Rol; presupuesto: number; pct: number }> | null {
  if (roles.length === 0 || !(total > 0)) return null
  if (total < roles.length * PRESUPUESTO_MINIMO_CAMPANA) return null
  const p = pesos(roles)
  const suma = [...p.values()].reduce((a, b) => a + b, 0)
  // Primero el mínimo a cada una y luego el resto, repartido por pesos: así NINGUNA baja del mínimo y la suma sale exacta
  const resto = total - roles.length * PRESUPUESTO_MINIMO_CAMPANA
  let filas = roles.map((rol) => ({ rol, presupuesto: redondear(PRESUPUESTO_MINIMO_CAMPANA + (resto * (p.get(rol) ?? 0)) / suma), pct: redondear(((p.get(rol) ?? 0) / suma) * 100) }))
  // El redondeo a céntimos puede dejar un céntimo de más o de menos: se lo lleva la de mayor presupuesto
  const desvio = redondear(total - filas.reduce((a, f) => a + f.presupuesto, 0))
  if (desvio !== 0) {
    const mayor = [...filas].sort((a, b) => b.presupuesto - a.presupuesto)[0]
    filas = filas.map((f) => (f === mayor ? { ...f, presupuesto: redondear(f.presupuesto + desvio) } : f))
  }
  return filas
}

export interface OpcionesDePlan {
  /** Presupuesto diario TOTAL del producto, en la moneda de la cuenta */
  presupuestoDiario: number
  /** La puja de referencia: de ella salen las de cada campaña */
  pujaBase: number
  roles?: readonly Rol[]
  /** Entre qué papeles se reparte el presupuesto (por defecto, los que se crean). Para crear SOLO los que faltan, con el reparto que tendría la estructura entera */
  repartoEntre?: readonly Rol[]
}

export type ResultadoDelPlan = { ok: true; campanas: CampanaPlan[] } | { ok: false; error: string }

/**
 * LAS CAMPAÑAS QUE HAY QUE CREAR PARA UN PRODUCTO, con su configuración del SOP sección 09.
 *
 * Valida lo que Amazon rechazaría después (nombre de más de 128 caracteres, presupuesto por debajo del mínimo, puja por debajo de 0,02) para decirlo ANTES de tocar la cuenta.
 */
export function planDeEstructura(producto: ProductoParaEstructura, opciones: OpcionesDePlan): ResultadoDelPlan {
  const roles = opciones.roles ?? ROLES_DE_ARRANQUE
  if (!producto.asin.trim() || !producto.sku.trim() || !producto.resumen.trim()) return { ok: false, error: 'Faltan el ASIN, el SKU o el resumen del producto.' }
  if (/[|]/.test(producto.resumen)) return { ok: false, error: 'El resumen no puede llevar el carácter «|»: separa los campos del nombre.' }
  if (!(opciones.pujaBase >= PUJA_MINIMA)) return { ok: false, error: `La puja base mínima es ${PUJA_MINIMA.toFixed(2)}.` }

  const entre = opciones.repartoEntre ?? roles
  const repartoTodo = repartoDePresupuesto(opciones.presupuestoDiario, entre)
  if (!repartoTodo) return { ok: false, error: `Con ${entre.length} campañas el presupuesto diario mínimo es ${entre.length * PRESUPUESTO_MINIMO_CAMPANA}: Amazon pide al menos ${PRESUPUESTO_MINIMO_CAMPANA} por campaña.` }
  const reparto = repartoTodo.filter((f) => roles.includes(f.rol))

  const puja = (factor: number) => Math.max(PUJA_MINIMA, redondear(opciones.pujaBase * factor))
  const campanas: CampanaPlan[] = []

  for (const { rol, presupuesto, pct } of reparto) {
    const nombre = nombreDeCampana(producto, rol)
    if (nombre.length > LARGO_MAXIMO_NOMBRE) return { ok: false, error: `El nombre «${nombre.slice(0, 50)}…» pasa de ${LARGO_MAXIMO_NOMBRE} caracteres: acorta el resumen.` }
    const comun = { rol, nombre, presupuestoDiario: presupuesto, repartoPct: pct, estrategiaPuja: 'LEGACY_FOR_SALES' as const }

    switch (rol) {
      case 'AUTO RADAR':
        campanas.push({
          ...comun,
          targetingType: 'AUTO',
          pujaBase: puja(1),
          topBusquedasPct: 0,
          grupo: 'AUTO',
          targetsAuto: [
            { tipo: 'QUERY_HIGH_REL_MATCHES', nombre: 'Coincidencia cercana', activo: true, factorDePuja: 1 },
            { tipo: 'ASIN_SUBSTITUTE_RELATED', nombre: 'Sustitutos', activo: true, factorDePuja: 0.85 },
            { tipo: 'QUERY_BROAD_REL_MATCHES', nombre: 'Coincidencia amplia', activo: true, factorDePuja: 0.8 },
            { tipo: 'ASIN_ACCESSORY_RELATED', nombre: 'Complementarios', activo: false, factorDePuja: 1 },
          ],
          nota: 'Radar permanente. Cercana a la puja base, Sustitutos −15 %, Amplia reducida (−20 %, valor de arranque), Complementarios apagado. Top of Search 0 %.',
        })
        break
      case 'MANUAL AMPLIA':
        campanas.push({
          ...comun,
          targetingType: 'MANUAL',
          pujaBase: puja(1),
          topBusquedasPct: 0,
          grupo: 'GENERAL',
          targetsAuto: null,
          nota: 'Sale vacía: las keywords entran cuando la Automática dé un dato (frase por defecto, un grupo de anuncios por clúster). Puja de referencia = la base.',
        })
        break
      case 'MANUAL EXACTA / DOMINIO':
        campanas.push({
          ...comun,
          targetingType: 'MANUAL',
          pujaBase: puja(1.2),
          topBusquedasPct: 15,
          grupo: 'DOMINIO',
          targetsAuto: null,
          nota: 'Para las 5 búsquedas que más venden del producto, con pujas agresivas (+20 %, valor de arranque) y Top of Search al 15 % (el SOP pide 10-20 %). Nace vacía: entran las que el motor sube (o las semillas exactas de día 1).',
        })
        break
      case 'MANUAL EXACTA / ESTABILIDAD':
        campanas.push({
          ...comun,
          targetingType: 'MANUAL',
          pujaBase: puja(0.9),
          topBusquedasPct: 0,
          grupo: 'ESTABILIDAD',
          targetsAuto: null,
          nota: 'Para sostener lo que ya funciona: aquí cae la cosecha de la Automática y la Amplia, con pujas moderadas (−10 %, valor de arranque) y Top of Search 0 %. Nace vacía.',
        })
        break
      case 'ATAQUE ASIN':
        campanas.push({
          ...comun,
          targetingType: 'MANUAL',
          pujaBase: puja(0.6),
          topBusquedasPct: 0,
          grupo: 'FICHAS',
          targetsAuto: null,
          nota: 'Product targeting por bloques de ASINs rivales, con puja baja (−40 %, valor de arranque). Con menos de 25 reseñas el SOP pide bajarle el presupuesto al 5 %.',
        })
        break
    }
  }
  return { ok: true, campanas }
}

/**
 * Las campañas del plan que YA existen en la cuenta, comparando por nombre (sin mayúsculas ni espacios de más). Es lo que impide crear dos veces lo mismo si el botón se pulsa de nuevo o si una
 * creación quedó a medias.
 */
export function yaExistentes(plan: readonly CampanaPlan[], nombresDeLaCuenta: readonly string[], asin?: string): Set<Rol> {
  const norm = (s: string) => s.replace(/\s+/g, ' ').trim().toUpperCase()
  const hay = new Set(nombresDeLaCuenta.map(norm))
  const ya = new Set(plan.filter((c) => hay.has(norm(c.nombre))).map((c) => c.rol))
  // Y las que SON de ese producto y de ese papel aunque se llamen de otra manera (el RESUMEN o el SKU distintos, «AUTO» en vez de «AUTO RADAR»…): crear otra sería duplicarla
  if (asin) for (const r of rolesDelProducto(nombresDeLaCuenta, asin)) ya.add(r)
  return new Set([...ya].filter((r) => plan.some((c) => c.rol === r)))
}

export interface CampanaParaDiagnostico {
  nombre: string
  estado: string
  presupuesto: number | null
}

export interface DiagnosticoDeProducto {
  existentes: Array<{ rol: Rol; nombre: string; estado: string; presupuesto: number | null }>
  /** De las 5 de arranque, las que no tiene (en el orden del embudo) */
  faltan: Rol[]
  /** El presupuesto diario que tendría la estructura entera, deducido de lo que ya gasta cada campaña según su peso en el SOP. null si no hay con qué deducirlo (ninguna campaña con presupuesto) */
  presupuestoTotalSugerido: number | null
}

/**
 * QUÉ LE FALTA A UN PRODUCTO. PURO. Mira las campañas de la cuenta que llevan su ASIN en la nomenclatura (las archivadas no cuentan) y compara con las 5 de arranque. El presupuesto sugerido para las
 * que faltan sale de proporción: si lo que ya tiene (p. ej. AMPLIA + DOMINIO = 50 de 85 puntos) suma 5,40 €/día, la estructura entera sería 5,40 × 85 / 50 y a cada nueva le toca su parte (mínimo 1).
 */
export function diagnosticoDeProducto(asin: string, campanas: readonly CampanaParaDiagnostico[]): DiagnosticoDeProducto {
  const a = asin.trim().toUpperCase()
  const existentes: DiagnosticoDeProducto['existentes'] = []
  for (const c of campanas) {
    if (c.estado === 'ARCHIVED') continue
    const p = partesDeNombre(c.nombre)
    if (p && p.asin.toUpperCase() === a) existentes.push({ rol: p.rol, nombre: c.nombre, estado: c.estado, presupuesto: c.presupuesto })
  }
  const tiene = new Set(existentes.map((e) => e.rol))
  const faltan = ROLES_DE_ARRANQUE.filter((r) => !tiene.has(r))
  const p = pesos(ROLES_DE_ARRANQUE)
  const suma = [...p.values()].reduce((x, y) => x + y, 0)
  const conPresupuesto = existentes.filter((e) => ROLES_DE_ARRANQUE.includes(e.rol) && e.presupuesto != null && e.presupuesto > 0)
  const pesoQueTiene = conPresupuesto.reduce((x, e) => x + (p.get(e.rol) ?? 0), 0)
  const gastoQueTiene = conPresupuesto.reduce((x, e) => x + (e.presupuesto ?? 0), 0)
  const total = pesoQueTiene > 0 ? Math.max(ROLES_DE_ARRANQUE.length * PRESUPUESTO_MINIMO_CAMPANA, redondear((gastoQueTiene * suma) / pesoQueTiene)) : null
  return { existentes, faltan, presupuestoTotalSugerido: total }
}

/** Los papeles del embudo que un producto ya tiene en la cuenta, mirando el ASIN y la estrategia del nombre de cada campaña (cualquiera de las nomenclaturas que conviven) */
export function rolesDelProducto(nombresDeLaCuenta: readonly string[], asin: string): Set<Rol> {
  const a = asin.trim().toUpperCase()
  const roles = new Set<Rol>()
  for (const n of nombresDeLaCuenta) {
    const p = partesDeNombre(n)
    if (p && p.asin.toUpperCase() === a) roles.add(p.rol)
  }
  return roles
}
