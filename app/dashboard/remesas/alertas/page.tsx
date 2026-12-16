import { redirect } from 'next/navigation'

/**
 * ALERTAS FBA · LA RUTA DE SIEMPRE.
 *
 * La vista de Alertas de Remesas a FBA se quitó el 16 dic 2026 (Raúl). Esta dirección sigue existiendo para no romper los marcadores, la
 * campana ni los correos viejos: lleva a Remesas a FBA. Las alertas se siguen calculando (cron `fba-alertas`) y se ven en la ficha de cada
 * cuenta (Cuentas).
 */
export default function AlertasFbaPage(): never {
  redirect('/dashboard/remesas')
}
