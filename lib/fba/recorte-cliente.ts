import type { InventarioDeCliente } from './inventario'
import type { PlanCliente, PlanParaCliente } from './plan-tipos'

/**
 * LO QUE VE EL CLIENTE EXTERNO DEL PLAN (spec remesas-pro §11 D26).
 * PURA: sin base de datos ni red. Se comprueba con recorte-cliente.prueba.ts.
 *
 * `GET /api/fba/plan` con actor `cliente` devuelve esto, leído de la última pasada guardada (nunca calcula).
 * Se queda con lo que es SUYO: stock, ritmo, cobertura, fechas de rotura y los envíos que ya van de camino.
 * Se queda fuera lo que es de la agencia: €, prioridades, ajustes y plazos, la revisión de la IA, los envíos propuestos,
 * el porqué de cada línea (lleva € y prioridades) y los avisos internos.
 *
 * Cada objeto se construye campo a campo, sin `...`: un campo nuevo en `LineaPlan` no se cuela solo al navegador del cliente.
 */

/**
 * LOS AVISOS DE LOS DATOS SON DEL EQUIPO (21 dic 2026). Antes solo se quitaban los que hablaban de dinero, y ShoesF abría su stock con «La última
 * lectura de Amazon ha fallado» y «falta historia para el ritmo»: no puede hacer nada con eso y asusta. No le llega ninguno; si sus ventas van
 * atrasadas, la pantalla se lo dice con sus palabras a partir de `leidoHasta` y `diasAtraso` (notaParaCliente, estilo-plan.ts).
 */
export function inventarioParaCliente(inv: InventarioDeCliente): InventarioDeCliente {
  return {
    ...inv,
    avisos: [],
    lectura: inv.lectura ? { ...inv.lectura, error: null } : null,
    planificacion: { ...inv.planificacion, tabla: true, error: null },
  }
}

/** De la respuesta de ventas solo le llega si su cuenta no está conectada: la pantalla lo reconoce por el principio de la frase */
export function avisoParaCliente(aviso: string | null): string | null {
  return aviso && /^Sin API de Amazon/i.test(aviso) ? aviso : null
}

export function planParaCliente(plan: PlanCliente, calculadoAt: string | null): PlanParaCliente {
  return {
    clienteId: plan.clienteId,
    hoy: plan.hoy,
    calculadoAt,
    calidad: {
      libro: plan.calidad.libro,
      leidoHasta: plan.calidad.leidoHasta,
      diasAtraso: plan.calidad.diasAtraso,
      mercado: plan.calidad.mercado,
      avisos: [],
    },
    lineas: plan.lineas.map((l) => ({
      sku: l.sku,
      asin: l.asin,
      nombre: l.nombre,
      modelo: l.modelo,
      talla: l.talla,
      vendibles: l.vendibles,
      deCamino: l.deCamino,
      coberturaDias: l.coberturaDias,
      coberturaConLoQueViene: l.coberturaConLoQueViene,
      fechaRotura: l.fechaRotura,
      // Lo de la tabla de Stock (solo Amazon y lo enviado): las pasadas viejas no lo traen
      ...(l.roturaReal !== undefined ? { coberturaReal: l.coberturaReal ?? null, roturaReal: l.roturaReal, agotadoHasta: l.agotadoHasta ?? null, enviosDeCamino: l.enviosDeCamino ?? [] } : {}),
      ritmo: { base: l.ritmo.base, confianza: l.ritmo.confianza, explicacion: l.ritmo.explicacion },
    })),
    enCamino: plan.enCamino.map((c) => ({
      remesaId: c.remesaId,
      nombre: c.nombre,
      referenciaEnvio: c.referenciaEnvio,
      estadoAmazon: c.estadoAmazon,
      fechaEnvio: c.fechaEnvio,
      llegadaPrevista: c.llegadaPrevista,
      unidades: c.unidades,
      recibidas: c.recibidas,
      dudoso: c.dudoso,
    })),
    resumen: {
      referencias: plan.resumen.referencias,
      vendibles: plan.resumen.vendibles,
      deCamino: plan.resumen.deCamino,
      primeraRotura: plan.resumen.primeraRotura,
      coberturaMediana: plan.resumen.coberturaMediana,
    },
  }
}
