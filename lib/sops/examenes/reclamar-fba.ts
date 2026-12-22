import type { Examen } from '../examen'

export const EXAMEN_RECLAMAR_FBA: Examen = {
  manual: 'reclamar-fba',
  version: '2026-12-22',
  preguntas: [
    {
      id: 'cuantas', ver: 'reglas',
      t: '¿Cuántas reclamaciones admite Amazon por cada envío?',
      ok: 'Una. Todos los SKU con diferencias van en la misma solicitud.',
      mal: ['Una por cada SKU que tenga diferencias.', 'Hasta tres, si la primera se rechaza por falta de papeles.', 'Las que hagan falta mientras no pasen 6 meses.'],
      por: 'Las siguientes se rechazan. Lo que falte después se responde dentro del mismo caso.',
    },
    {
      id: 'cuando', ver: 'reglas',
      t: '¿Cuándo se puede reclamar un envío con unidades de menos?',
      ok: 'Cuando está «Cerrado» y el producto sale como «Toma medidas».',
      mal: ['En cuanto el ERP pone la etiqueta «2 no llegaron».', 'Mientras el envío está «En proceso de recepción» en Seller Central.', 'Cuando el transportista marca las cajas como entregadas.'],
      por: 'Antes de eso se rechaza por prematura, y Amazon lleva la cuenta.',
    },
    {
      id: 'plazo', ver: 'reglas',
      t: '¿Hasta cuándo deja Amazon reclamar las unidades que faltan de un envío?',
      ok: 'Hasta 6 meses desde la entrega verificada en el centro logístico.',
      mal: ['Hasta 60 días desde que se creó el envío en Seller Central, sin excepciones.', 'Hasta 30 días desde que el envío pasa a «Cerrado».', 'No hay plazo mientras el cliente tenga la factura.'],
    },
    {
      id: 'paga', ver: 'reglas',
      t: 'Si Amazon reembolsa una unidad perdida, ¿cuánto paga?',
      ok: 'El coste de compra o de producción, con un máximo de 2.000 € por unidad.',
      mal: ['El precio de venta en Amazon, sin las tarifas de FBA.', 'El coste de compra más el envío hasta Amazon y los aranceles que pagó el cliente.', 'El precio medio de venta de los últimos 30 días.'],
    },
    {
      id: 'csv', ver: 'erp',
      t: '¿Para qué sirve el botón «CSV para reclamar» del ERP?',
      ok: 'Para preparar la reclamación y pedir los papeles al cliente.',
      mal: ['Para subirlo a Amazon como prueba de lo que se envió.', 'Para mandarlo a Amazon como justificante de que se entregó.', 'Para adjuntarlo junto a la factura en la reclamación.'],
      por: 'Amazon no acepta documentos editables ni hechos por nosotros.',
    },
    {
      id: 'plazo_erp', ver: 'erp',
      t: 'El ERP dice que el plazo para reclamar un envío cerrado con faltantes ya ha pasado. ¿Qué haces?',
      ok: 'Compruebas en Seller Central si de verdad ha vencido antes de darlo por perdido.',
      mal: ['Lo das por perdido y lo apuntas en Tareas de clientes.', 'Abres una reclamación nueva con otro ID de envío para que el plazo vuelva a empezar.', 'Lo reclamas en el portal de defectos de inventario.'],
      por: 'El ERP cuenta 60 días desde el cierre; Amazon da hasta 6 meses desde la entrega.',
    },
    {
      id: 'negativa', ver: 'diagnostico',
      t: 'En el libro mayor, la recepción llegó al total y días después aparece otra de −1 con el mismo envío. ¿Qué ha pasado?',
      ok: 'Amazon la contó y la perdió dentro de su red: es el caso más fuerte.',
      mal: ['El cliente mandó una unidad de menos y hay que conciliarla.', 'Una devolución de un comprador que Amazon ha restado del envío por error.', 'Un error del ERP al leer el envío, que se corrige solo.'],
    },
    {
      id: 'variante', ver: 'diagnostico',
      t: 'Faltan unidades en un SKU y sobran las mismas en otra variante del mismo producto. ¿Qué haces?',
      ok: '«Unidades no enviadas» en el que falta y «adicionales enviadas» en el que sobra.',
      mal: ['«Investigar las unidades que faltan» en el que falta.', 'Reclamar el dinero de las unidades que faltan y vender las que sobran como propias.', 'Nada: Amazon lo concilia solo y paga la diferencia.'],
    },
    {
      id: 'reconoce', ver: 'diagnostico',
      t: 'El cliente reconoce que metió menos unidades en las cajas de las que puso en el envío. ¿Qué se hace?',
      ok: 'Se marca «Unidades no enviadas». Nunca se reclama.',
      mal: ['Se reclama igual, porque el plan de envío decía otra cosa.', 'Se reclama solo si son más de 5 unidades.', 'Se marca «Investigar unidades adicionales».'],
    },
    {
      id: 'found', ver: 'diagnostico',
      t: 'Aparece un SKU que empieza por «Amazon.Found.B…» en la cuenta. ¿Qué es?',
      ok: 'Unidades sin etiqueta que Amazon ha asignado a la cuenta: son del cliente.',
      mal: ['Unidades de otro vendedor que hay que devolverle abriendo un caso en soporte.', 'Un producto prohibido que Amazon va a retirar.', 'Unidades dañadas que Amazon ya ha reembolsado.'],
      por: 'Se pueden vender creando la oferta de ese SKU.',
    },
    {
      id: 'proforma', ver: 'documentos',
      t: 'El cliente compra a un proveedor. ¿Qué documento sirve como prueba de titularidad?',
      ok: 'La factura definitiva, con fecha anterior al envío.',
      mal: ['La factura proforma, que lleva los mismos productos.', 'El CSV del ERP con las unidades enviadas.', 'Un Excel del cliente con el inventario del almacén.'],
    },
    {
      id: 'sociedad', ver: 'documentos',
      t: 'La cuenta de Amazon está a nombre de una sociedad y quien compra la mercancía es otra. ¿Qué vale?',
      ok: 'La factura a la sociedad titular de la cuenta.',
      mal: ['Cualquier factura del grupo, si los productos coinciden.', 'Un documento interno entre las dos sociedades.', 'La factura de la otra sociedad, con una carta firmada.'],
    },
    {
      id: 'camion', ver: 'documentos',
      t: 'Un envío fue en palés, en camión. ¿Qué justificante de entrega hace falta?',
      ok: 'El documento de recogida con cajas y peso, sellado por el centro.',
      mal: ['El número de seguimiento de cada caja del palé.', 'Una foto de los palés antes de salir del almacén.', 'La factura del transportista con el importe pagado.'],
    },
    {
      id: 'rechazo_doc', ver: 'seguimiento',
      t: 'Amazon rechaza la reclamación porque falta un documento. ¿Qué haces?',
      ok: 'Respondes en el mismo caso con el documento bueno.',
      mal: ['Abres otra reclamación del mismo envío con el documento.', 'Lo das por perdido y cierras el caso en Tareas.', 'Esperas 60 días y lo reclamas en el portal de defectos.'],
    },
    {
      id: 'almacen', ver: 'otras',
      t: 'Unas unidades se pierden en el almacén días después de que Amazon las recibiera. ¿Dónde se reclaman?',
      ok: 'En el portal «Defecto de inventario y reembolso», en 60 días.',
      mal: ['En la pestaña Contenido del envío, igual que las que faltan.', 'En la misma reclamación del envío en el que llegaron.', 'No se reclaman: entran en las mermas de FBA.'],
    },
    {
      id: 'caso_real', ver: 'caso',
      t: 'En el caso de la unidad suelta del manual, ¿de dónde salió el argumento para reclamar?',
      ok: 'Del libro mayor de Amazon, no de los papeles del cliente.',
      mal: ['De la factura del proveedor del cliente.', 'De las fotos de las cajas que mandó el cliente.', 'Del CSV que descarga el ERP.'],
    },
  ],
}
