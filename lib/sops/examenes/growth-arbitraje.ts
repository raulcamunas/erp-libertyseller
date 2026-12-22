import type { Examen } from '../examen'

export const EXAMEN_GROWTH_ARBITRAJE: Examen = {
  manual: 'growth-arbitraje',
  version: '2026-12-22',
  preguntas: [
    {
      id: 'dinamicos', ver: 'palancas',
      t: 'Encender los precios dinámicos en una cuenta de arbitraje, ¿qué es?',
      ok: 'Crecimiento vertical; revisarlos cada día después ya es gestión.',
      mal: ['Crecimiento horizontal, porque cambian los precios de todo el catálogo.', 'Gestión desde el primer día.', 'Ninguna de las dos: es cosa del manager.'],
    },
    {
      id: 'suma', ver: 'palancas',
      t: '¿Cómo crece una cuenta de arbitraje?',
      ok: 'Por suma: crecen quinientos productos un poco.',
      mal: ['Con un producto que despega y tira del resto.', 'Con la publicidad de los que más venden.', 'Mejorando las fichas de las marcas que revende.'],
    },
    {
      id: 'euro', ver: 'coste',
      t: 'El cliente consigue comprar un producto un euro más barato. ¿Por qué nos importa tanto?',
      ok: 'Porque baja el suelo: puede ser la diferencia entre ganar la Buy Box o no.',
      mal: ['Porque es exactamente un euro más de beneficio en cada unidad que se vende.', 'Porque Amazon cobra menos comisión.', 'Porque el motor sube el precio un euro.'],
    },
    {
      id: 'lista_coste', ver: 'coste',
      t: '¿Qué se le pasa al cliente para que compre mejor?',
      ok: 'Una lista con el coste de hoy y el que haría falta para ganar la Buy Box.',
      mal: ['Una lista de proveedores más baratos que el suyo para los mismos productos.', 'Todos los productos que pierden dinero.', 'Una propuesta para bajar el margen mínimo.'],
    },
    {
      id: 'envio_erp', ver: 'envio',
      t: 'El envío de un producto baja de 3,50 € a 2,90 €. ¿Cuándo se nota en la Buy Box?',
      ok: 'Cuando se corrige el coste en la contabilidad: hasta entonces el suelo es el de antes.',
      mal: ['Al momento: el motor lo lee de la factura del transportista.', 'A los 30 días, cuando el motor recalcula los suelos con las facturas del transportista.', 'Nunca: el envío no cuenta para el suelo.'],
    },
    {
      id: 'hora_corte', ver: 'envio',
      t: '¿Por qué ayuda que lo pedido antes de las 14:00 salga el mismo día?',
      ok: 'Mejora la fecha de entrega que ve el comprador, y Amazon la mira para la Buy Box.',
      mal: ['Porque Amazon cobra menos comisión a los envíos rápidos.', 'Porque así el transportista hace descuento por recoger todos los paquetes a la vez.', 'Porque baja el porcentaje de devoluciones.'],
    },
    {
      id: 'no_fba', ver: 'fba',
      t: '¿Qué productos NO se mandan a FBA?',
      ok: 'Los que se venden una vez al mes o tienen el margen justo.',
      mal: ['Los que ya se venden bien enviándolos el cliente.', 'Los que tienen la Buy Box de otro por poco.', 'Los pequeños y ligeros.'],
    },
    {
      id: 'empresas', ver: 'empresas',
      t: 'Los precios para empresas y los tramos por cantidad, ¿quién los mueve?',
      ok: 'Se revisan a mano: el motor no los toca.',
      mal: ['El motor de la Buy Box, igual que el resto.', 'Amazon, según el volumen de cada empresa.', 'Nadie: se ponen una vez y no cambian.'],
    },
    {
      id: 'autorizacion_pais', ver: 'paises',
      t: 'Una marca está autorizada en España. ¿Se puede vender en Italia?',
      ok: 'No necesariamente: la autorización es de cada país.',
      mal: ['Sí: una autorización de marca vale para toda la Unión.', 'Sí, si se vende desde el almacén de España.', 'Solo si se manda a FBA.'],
    },
    {
      id: 'oss', ver: 'paises',
      t: 'El cliente va a vender en más países de Europa. ¿Qué le decimos del IVA?',
      ok: 'Que lo hable antes con su gestoría.',
      mal: ['Cómo darse de alta en la ventanilla única (OSS).', 'Que no hace falta mientras venda desde España.', 'Que lo gestiona Amazon en su nombre.'],
    },
    {
      id: 'misma_factura', ver: 'marcas',
      t: 'Amazon rechazó una solicitud de marca por la factura. ¿Qué haces?',
      ok: 'Corriges lo que señaló Amazon o esperas a la siguiente compra.',
      mal: ['Vuelves a mandar la misma factura, explicando en el caso que es correcta.', 'Mandas un tique de tienda de esa marca.', 'Mandas la factura de otro país.'],
    },
    {
      id: 'tique', ver: 'marcas',
      t: '¿Qué factura vale para pedir una marca cerrada?',
      ok: 'La del fabricante o un distribuidor, de los últimos 180 días.',
      mal: ['El tique de una tienda donde se compró.', 'La compra a otro vendedor de Amazon, si se ve bien la marca y la referencia.', 'Cualquiera, aunque ponga «varios».'],
    },
    {
      id: 'primero_almacen', ver: 'catalogos',
      t: '¿Qué se sube primero: lo que tiene parado en el almacén o una marca nueva?',
      ok: 'Lo que tiene parado: ya está pagado.',
      mal: ['La marca nueva: tiene más recorrido.', 'Lo que pida el cliente, sin orden.', 'Las otras marcas del mismo proveedor.'],
    },
    {
      id: 'ocho_mil', ver: 'filtrar',
      t: 'El proveedor manda 8.000 referencias. ¿Las subimos todas y vemos cuáles se venden?',
      ok: 'No: se filtran y se sube lo que pasa el filtro.',
      mal: ['Sí: Amazon se encarga de enseñar las que venden.', 'Sí, en tandas de mil.', 'Solo las que tienen foto.'],
    },
    {
      id: 'hueco', ver: 'hueco',
      t: '¿Cómo se buscan los productos buenos de una marca que el cliente ya trabaja?',
      ok: 'En su tienda de Amazon, ordenando por más vendidos y quitando lo que ya vende.',
      mal: ['Pidiéndole a la marca su lista de novedades.', 'Mirando las búsquedas de Helium 10 de la categoría y las que más crecen este año.', 'Subiendo todo su catálogo y viendo qué vende.'],
    },
    {
      id: 'cerrada', ver: 'nuevas',
      t: 'El cliente quiere comprar 4.000 € de una marca cerrada en su cuenta. ¿Qué le dices?',
      ok: 'Que compre lo mínimo para tener factura, pedimos la autorización y luego el resto.',
      mal: ['Que compre todo de una vez: con una factura así de grande Amazon la abre seguro.', 'Que no la compre: las marcas cerradas no se abren.', 'Que la venda por FBA, que no pide autorización.'],
    },
    {
      id: 'unidades', ver: 'probar',
      t: '¿Cuántas unidades se compran de un producto nuevo?',
      ok: 'Las de unos 30 días; si funciona, se repone con más.',
      mal: ['Las de tres meses, para que salga más barato.', 'Una sola, para probar.', 'Lo que pida el proveedor como mínimo, siempre.'],
    },
    {
      id: 'noventa', ver: 'probar',
      t: 'A los 90 días, un producto nuevo no se ha vendido. ¿Qué se hace?',
      ok: 'Se liquida, no se vuelve a comprar y se apunta.',
      mal: ['Se baja el margen mínimo hasta que venda.', 'Se manda a FBA para ver si así sale.', 'Se espera otros 90 días.'],
    },
    {
      id: 'doble', ver: 'medir',
      t: 'Hay el doble de productos subidos y las mismas ventas. ¿Hemos crecido?',
      ok: 'No: más trabajo para lo mismo. Hay que revisar el filtro.',
      mal: ['Sí: el catálogo es más grande.', 'Sí, porque bajan los costes por producto.', 'Sí, si el porcentaje de Buy Box se mantiene con más catálogo.'],
    },
  ],
}
