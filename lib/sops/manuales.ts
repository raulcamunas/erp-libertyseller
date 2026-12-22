import type { AreaDeSop, Manual } from './tipos'
import { PARTE_1 } from './contenido/ppc/parte1'
import { PARTE_2 } from './contenido/ppc/parte2'
import { PARTE_3 } from './contenido/ppc/parte3'
import { PARTE_4 } from './contenido/ppc/parte4'
import { FBA } from './contenido/fba'
import { ENVIAR_FBA } from './contenido/enviar-fba'
import { MARCA_PRIVADA } from './contenido/marca-privada'
import { ARBITRAJE } from './contenido/arbitraje'
import { BUYBOX } from './contenido/buybox'
import { GESTION_Y_GROWTH } from './contenido/gestion-y-growth'
import { GROWTH_MARCA } from './contenido/growth-marca-privada'
import { GROWTH_ARBITRAJE } from './contenido/growth-arbitraje'

/** Las áreas de la biblioteca, en orden. Una sin manuales no se enseña */
export const AREAS: { id: AreaDeSop; texto: string; que: string }[] = [
  { id: 'cuentas', texto: 'Gestión de cuentas', que: 'Cómo se lleva la cuenta de un cliente, de principio a fin' },
  { id: 'growth', texto: 'Growth', que: 'Hacer crecer una cuenta: más ventas de lo mismo y productos nuevos' },
  { id: 'marketing', texto: 'Marketing', que: 'La publicidad de Amazon y nuestro motor' },
  { id: 'logistica', texto: 'Logística', que: 'Envíos a Amazon y lo que se pierde por el camino' },
]

const crudos: Manual[] = [
  {
    id: 'marca-privada',
    area: 'cuentas',
    titulo: 'Gestionar una cuenta de marca privada',
    corto: 'Marca privada',
    entradilla: 'El proyecto entero, de la fábrica a la reposición: qué se mira cada día, qué cada 21, qué avisa antes de romperse y qué no se decide solo.',
    para: 'Administrativos y gestores de cuenta.',
    version: 'Diciembre de 2026',
    app: 'cuentas',
    portada: 'mp-cuentas',
    partes: MARCA_PRIVADA,
  },
  {
    id: 'arbitraje',
    area: 'cuentas',
    titulo: 'Gestionar una cuenta de arbitraje',
    corto: 'Arbitraje',
    entradilla: 'Clientes que revenden marcas de otros: leer su Excel, subir y crear fichas, abrir marcas, cumplir la normativa y que lo que se vende tenga stock, precio y envío.',
    para: 'Administrativos y gestores de cuenta.',
    version: 'Diciembre de 2026',
    app: 'cuentas',
    portada: 'arb-buscar',
    partes: ARBITRAJE,
  },
  {
    id: 'buybox',
    area: 'cuentas',
    titulo: 'La Buy Box y su motor',
    corto: 'Buy Box',
    entradilla: 'Quién se lleva el botón de comprar, en qué se fija el motor para subir o bajar un precio, cómo se enciende, cómo se apaga y qué se revisa cada día.',
    para: 'Administrativos y gestores de cuenta.',
    version: 'Diciembre de 2026',
    app: 'buybox',
    portada: 'bb-hoy',
    partes: BUYBOX,
  },
  {
    id: 'gestion-y-growth',
    area: 'growth',
    titulo: 'Gestión y growth: qué es cada cosa',
    corto: 'Gestión y growth',
    entradilla: 'Qué acciones mantienen una cuenta y cuáles la hacen crecer, cuál va antes, quién decide cada una y qué manual abrir.',
    para: 'Administrativos y gestores de cuenta.',
    version: 'Diciembre de 2026',
    app: 'cuentas',
    portada: 'mp-cuentas',
    partes: GESTION_Y_GROWTH,
  },
  {
    id: 'growth-marca-privada',
    area: 'growth',
    titulo: 'Growth: hacer crecer una marca privada',
    corto: 'Growth: marca privada',
    entradilla: 'Vender más del mismo producto, llevarlo a otros países y añadir los que le pegan. Con un plan a varios meses y cómo proponerlo.',
    para: 'Administrativos y gestores de cuenta.',
    version: 'Diciembre de 2026',
    app: 'cuentas',
    portada: 'ppc-resultados',
    partes: GROWTH_MARCA,
  },
  {
    id: 'growth-arbitraje',
    area: 'growth',
    titulo: 'Growth: hacer crecer una cuenta de arbitraje',
    corto: 'Growth: arbitraje',
    entradilla: 'Más Buy Box, mejor coste, FBA, más países y marcas abiertas. Y de dónde salen los productos nuevos: catálogos, sus marcas y las que puede conseguir.',
    para: 'Administrativos y gestores de cuenta.',
    version: 'Diciembre de 2026',
    app: 'cuentas',
    portada: 'bb-fba',
    partes: GROWTH_ARBITRAJE,
  },
  {
    id: 'ppc',
    area: 'marketing',
    titulo: 'El PPC de Amazon y nuestro motor',
    corto: 'PPC',
    entradilla: 'Qué es la publicidad de Amazon, para qué sirve cada campaña y por qué el ERP hace lo que hace. Desde cero, con ejemplos y con las pantallas delante.',
    para: 'Administrativos y gestores de cuenta.',
    version: 'Diciembre de 2026',
    app: 'marketing-test',
    portada: 'ppc-inicio',
    partes: [...PARTE_1, ...PARTE_2, ...PARTE_3, ...PARTE_4],
  },
  {
    id: 'enviar-fba',
    area: 'logistica',
    titulo: 'Enviar un pedido a Amazon en paquetes individuales',
    corto: 'Enviar a FBA',
    entradilla: 'De la propuesta a la recogida de UPS: el OK del cliente, las etiquetas, el encajado, el manifiesto y el embalaje, el transporte en Seller Central y la recogida.',
    para: 'Administrativos y gestores de cuenta que lleven remesas.',
    version: 'Diciembre de 2026',
    app: 'remesas',
    portada: 'env-encajando',
    partes: ENVIAR_FBA,
  },
  {
    id: 'reclamar-fba',
    area: 'logistica',
    titulo: 'Reclamar lo que no llega a FBA',
    corto: 'Reclamar FBA',
    entradilla: 'Qué hacer cuando Amazon recibe menos unidades de las que mandó un cliente: cómo verlo, qué ha pasado, qué papeles pedir y cómo reclamarlo hasta cobrar.',
    para: 'Administrativos y gestores de cuenta que lleven remesas.',
    version: 'Diciembre de 2026',
    app: 'remesas',
    portada: 'fba-seguimiento',
    partes: FBA,
  },
]

/** Los manuales con las secciones ya numeradas («01», «02»…). Pesan: se importan solo desde el servidor (páginas y pruebas), nunca desde un componente de cliente */
export const MANUALES: Manual[] = crudos.map((m) => {
  let n = 0
  return { ...m, partes: m.partes.map((p) => ({ ...p, s: p.s.map((s) => ({ ...s, n: String(++n).padStart(2, '0') })) })) }
})
export const manualPorId = (id: string) => MANUALES.find((m) => m.id === id)
