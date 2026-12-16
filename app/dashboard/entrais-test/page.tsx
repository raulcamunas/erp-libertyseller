import { APP_ENTRAIS, exigirCasillaEnPagina } from '@/lib/usuarios/acceso-por-casilla'
import { EntraisTest } from '@/components/entrais/EntraisTest'

/**
 * /dashboard/entrais-test — ENTRAIS TEST. Un administrador o quien tenga su casilla (desde el 16 dic 2026).
 *
 * Un cliente compra a este proveedor y nos han dado acceso a su API para sacar
 * sus productos, precios y stock. Esto es el banco de pruebas: se llama, se mira
 * el JSON y ya. Nada se guarda todavía.
 *
 * Solo admin porque aquí se usan las credenciales de un cliente contra el
 * sistema de su proveedor, y porque desde aquí se ven los precios de compra de
 * ese cliente — que es de lo más sensible que hay en su negocio.
 */
export const dynamic = 'force-dynamic'

export default async function EntraisTestPage() {
  // Un administrador, o un empleado con la casilla (lib/usuarios/acceso-por-casilla.ts, desde el 16 dic 2026)
  await exigirCasillaEnPagina([APP_ENTRAIS])

  return <EntraisTest />
}
