import { APP_ENTRAIS_PCC, exigirCasillaEnPagina } from '@/lib/usuarios/acceso-por-casilla'
import { MiraklError, baseDePcc, faltaConfigurarPcc, leerCuenta } from '@/lib/pccomponentes/mirakl'
import { PanelPccomponentes, type EstadoDelPanel } from '@/components/entrais/PanelPccomponentes'

/**
 * /dashboard/entrais-pccomponentes — LA TIENDA DE ENTRAIS EN PCCOMPONENTES. Un administrador o quien tenga su casilla (desde el 16 dic 2026).
 *
 * PcComponentes vende sobre Mirakl y da a cada vendedor una API: aquí se lee todo lo que la tienda de Entrais tiene publicado —ofertas, precios, stock y
 * estado— y se puede probar la subida de una oferta suelta. El stock y los precios automáticos, como en Amazon, vienen después de comprobar esto.
 *
 * Solo admin por lo mismo que Entrais Amazon: la clave de API es de la tienda de un cliente y las ofertas son de cara al público, con pedidos reales detrás.
 * La clave vive en la variable ENTRAIS_PCCOMPONENTES del servidor y NO llega nunca a esta página ni al navegador.
 */
export const dynamic = 'force-dynamic'
export const maxDuration = 60

export default async function EntraisPccomponentesPage() {
  // Un administrador, o un empleado con la casilla (lib/usuarios/acceso-por-casilla.ts, desde el 16 dic 2026)
  await exigirCasillaEnPagina([APP_ENTRAIS_PCC])

  let estado: EstadoDelPanel
  const falta = faltaConfigurarPcc()
  if (falta) {
    estado = { tipo: 'sin_clave', mensaje: falta }
  } else {
    try {
      // Solo la cuenta: es la lectura que no tiene límite. La lista de ofertas la pide la pantalla aparte, con su propio reintento, porque PcComponentes admite
      // pocas lecturas de esa lista y no tiene que tumbar la pantalla entera
      const cuenta = await leerCuenta()
      estado = { tipo: 'ok', cuenta, leidoAt: new Date().toISOString(), servidor: new URL(baseDePcc()).host }
    } catch (e) {
      estado = { tipo: 'error', mensaje: e instanceof MiraklError ? `${e.message}${e.cuerpo ? ` (${e.cuerpo.slice(0, 160)})` : ''}` : 'No se ha podido leer la tienda de PcComponentes' }
    }
  }
  return <PanelPccomponentes estado={estado} />
}
