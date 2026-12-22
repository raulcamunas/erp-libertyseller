/** Contrato de pantallas del módulo Remesas (spec remesas-pro §11.6). Solo tipos. */
import type { SaludCliente } from '@/lib/fba/plan-tipos'

/** Hoy, Plan y Alertas se quitaron el 16 dic 2026: sus enlaces viejos los traduce lib/fba/vista-url.ts */
export type VistaRemesas = 'cliente' | 'tablero'
export type SeccionCliente = 'hoy' | 'como_vamos' | 'planificador' | 'resumen' | 'stock' | 'ventas' | 'reposicion' | 'fba' | 'envios' | 'lotes' | 'propuestas' | 'base' | 'ficha' | 'multiplos' | 'almacenes'

export interface SesionRemesas {
  usuarioId: string
  rol: 'admin' | 'employee' | 'cliente'
  actor: 'agencia' | 'cliente'
  esAgencia: boolean
  esAdmin: boolean
  /** null = todos los clientes */
  clientesPermitidos: string[] | null
  /** Clientes donde puede editar (null = todos los permitidos) */
  editables: string[] | null
}

export interface ClienteRemesas {
  id: string; nombre: string
  tieneCatalogo: boolean
  /** Mercado de la lectura elegida (de dónde se leen las ventas) */
  mercadoLectura: string | null
  /** Mercado con el que se crean remesas (D20) */
  mercadoRemesa: string
  /** Tiene stock de FBA en más de un país de Europa (Pan-UE): el stock y las ventas se llaman «Europa», no el país de la copia del libro */
  paneuropeo?: boolean
  moneda: string
  conectado: boolean
  salud: SaludCliente | null
  /** `listas` = propuestas encajadas (estado «lista»); opcional para no romper lo que construye el tipo a mano */
  contadores: { envios: number; propuestas: number; enviosNuevos: number; listas?: number }
  puedeEditar: boolean
  /** La Buy Box vigila su cuenta: tiene el estudio «Mandar a FBA» (solo la agencia lo ve). Cuentas de arbitraje y mixtas */
  estudioFba?: boolean
}

export type IrA = (vista: VistaRemesas, seccion?: SeccionCliente, params?: Record<string, string>) => void

export interface CallbacksRemesas {
  onAbrirEnvioPropuesto: (id: string) => void
  onIrA: IrA
  onPropuestaAMedida: (clienteId: string) => void
  onImportarPedidos: (clienteId: string) => void
}

export interface AjustesReposicionProps {
  clienteId: string; clienteNombre: string; puedeEditar: boolean; compacto?: boolean; alGuardar?: () => void
}

export interface PanelEnvioPropuestoProps {
  envioId: string | null; onCerrar(): void; onConvertida(remesaId: string, clienteId: string): void
}
