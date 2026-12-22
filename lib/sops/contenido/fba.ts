import type { Parte } from '../tipos'
import { BLACK, BOX, CAP, CHECK, CITA, COPIAR, H2, OL, P, PARTE, S, T, UL } from '../dsl'

/**
 * RECLAMAR A AMAZON LO QUE NO LLEGA A FBA. Sale del SOP del 9 dic 2026, puesto al día con el Remesas de hoy (sin pestaña «Alertas»: los envíos llevan su
 * etiqueta «N no llegaron»). Reglas de Amazon consultadas en Seller Central España el 9 dic 2026: si Amazon las cambia, se cambian aquí (sección «reglas»).
 */
export const FBA: Parte[] = [
  PARTE('Antes de reclamar', 'Qué entra, qué dice Amazon y cómo saber qué ha pasado', [
    S('objetivo', 'Para qué sirve', 'Para qué sirve este procedimiento', [
      P('Cada unidad que un cliente manda a Amazon es dinero suyo. Amazon concilia algunas diferencias por su cuenta, pero no todas: el resto hay que **detectarlo, comprobarlo y reclamarlo**, con los documentos que pide y dentro de plazo.'),
      P('Y hay que hacerlo bien a la primera: Amazon ==solo admite una reclamación por envío==, y una mal hecha se rechaza.'),
      T([50, 50], ['Entra', 'No entra'], [
        ['Unidades enviadas a FBA que Amazon no ha dado por recibidas, **aunque sea una**.', 'Unidades perdidas o dañadas en el almacén **después** de recibirlas. Tienen otra reclamación y otro plazo ({s:otras}).'],
        ['Unidades de más, o recibidas con otro SKU, en el mismo envío.', 'Devoluciones de clientes y retiradas de inventario.'],
        ['Unidades que Amazon contó al recibirlas y después quitó de la recepción.', 'Envíos parados en tránsito: primero hay que saber si han llegado ({s:otras}).'],
      ]),
      H2('Quién hace qué'),
      T([30, 70], ['Quién', 'Qué hace'], [
        ['Gestor de la cuenta', 'La revisión semanal y el diagnóstico. Pide los documentos, presenta la reclamación y la sigue hasta que se cierra. Apunta cada caso en Tareas de clientes.'],
        ['Cliente', 'Confirma cuántas unidades metió de verdad en las cajas y aporta la factura o el albarán.'],
        ['Responsable de operaciones', 'Decide en los casos dudosos y en los rechazos que no se arreglan respondiendo en el caso.'],
      ]),
      BLACK('La regla de oro', 'Solo se reclama lo que el cliente mandó de verdad, y solo cuando Amazon lo permite. Las reclamaciones prematuras, poco investigadas o en masa pueden retrasar todos los casos de la cuenta y traer medidas sobre ella.'),
    ]),
    S('reglas', 'Lo que dice Amazon', 'Las reglas de Amazon', [
      P('Resumen de las páginas de ayuda de Seller Central España sobre conciliación de envíos y reembolso de inventario, consultadas el 9 de diciembre de 2026. __Si Amazon cambia algo, manda su página.__'),
      T([20, 42, 38], ['Tema', 'Qué dice Amazon', 'Qué significa para nosotros'], [
        ['Cuándo', 'Solo cuando el envío está «Cerrado» y el producto sale como «Toma medidas» en la pestaña Contenido. Suele tardar de 2 a 30 días; a veces, hasta 60.', 'Antes de eso no se reclama: se rechaza por prematura.'],
        ['Hasta cuándo', 'Como máximo, **6 meses** desde la fecha verificada de entrega en el centro logístico.', 'No esperamos: se reclama la misma semana en que aparece «Toma medidas».'],
        ['Cuántas', '**Una por envío.** Las siguientes se rechazan.', 'Todos los SKU con diferencias van en la misma solicitud. Lo que falte después se responde en el caso.'],
        ['Prueba de titularidad', 'Factura de un proveedor, recibo de otro vendedor o comprobante de envío firmado (solo si eres el fabricante).', 'La aporta el cliente ({s:documentos}).'],
        ['Justificante de entrega', 'Paquetes pequeños: el seguimiento de cada caja. Camión: documento con el número de cajas y el peso, sellado por el centro logístico.', 'Lo da el transportista. Sin él no hay reembolso.'],
        ['Formato', 'PDF, JPG, PNG o TIFF. Nada editable: ni Excel ni Word. Las proformas no valen.', 'El CSV del ERP no sirve como prueba.'],
        ['Cuánto paga', 'El **coste de abastecimiento**: lo que costó comprarlo o producirlo. Sin envío ni aranceles. Máximo 2.000 € por unidad.', 'No es el precio de venta. Conviene que el cliente tenga sus costes puestos en Seller Central ({s:seguimiento}).'],
      ]),
    ]),
    S('erp', 'En el ERP', 'Cómo te enteras', [
      P('En **Remesas a FBA**, entra en el cliente y abre **Pedidos › Enviados**. Los envíos con diferencias llevan una etiqueta:'),
      T([36, 64], ['Etiqueta', 'Qué quiere decir'], [
        ['«Cerrado con faltantes», en rojo', 'Amazon ha terminado de recibir y faltan 5 unidades o más, o más del 5 % del envío. **Es lo primero que hay que reclamar.**'],
        ['«2 no llegaron», en ámbar', 'Faltan unidades. Puede que el envío siga abierto y lleguen, o que Amazon ya lo haya cerrado y falten pocas. Mira su estado.'],
        ['«Envío dudoso»', 'Lleva demasiado de camino sin que Amazon haya recibido nada. Todavía no se reclama ({s:otras}).'],
      ]),
      CAP('fba-envios', 'Tres envíos con diferencias.', ['Aún se está recibiendo: se espera.', '**Cerrado con faltantes:** a reclamar.', 'Envío dudoso: primero hay que saber si ha llegado.']),
      BOX('Una unidad suelta también cuenta', 'Una sola unidad de menos no hace saltar ningún aviso grande: solo se ve en la etiqueta ámbar del envío. Por eso existe la revisión semanal ({s:rutina}).'),
      H2('Dentro del envío: Seguimiento'),
      UL([
        '**Historial:** cada cambio de estado que vio el ERP y las unidades recibidas en ese momento. El ERP mira cada envío abierto una vez por hora y, cuando se cierra con unidades de menos, cada 6 horas durante 60 días más.',
        '**Unidades recibidas a lo largo del tiempo:** lo que Amazon ha contado frente a lo enviado. Si la línea llega arriba y ==después baja==, Amazon las contó y luego las quitó. Es el caso más fuerte.',
        '**Unidades que no han llegado:** SKU por SKU, las enviadas, las recibidas y las que faltan. El botón «CSV para reclamar» descarga esa tabla.',
      ]),
      CAP('fba-seguimiento', 'Un envío de 120 unidades del que Amazon cerró 112.', ['El aviso, con los días que quedan según el ERP.', 'Lo recibido frente a lo enviado.', '**Aquí está la prueba:** llegaron las 120 y, seis días después, Amazon quitó 8.', 'La tabla, en CSV. Es para ti, no para Amazon.', 'Qué falta de cada producto.']),
      BOX('El CSV es para ti, no para Amazon', 'Sirve para preparar la reclamación y para pedir los documentos al cliente. Amazon no acepta documentos editables ni hechos por nosotros: no lo subas como prueba.'),
      BOX('Un envío cerrado todavía se mueve', 'Amazon da el envío por «Cerrado» y sigue cuadrando unidades unos días más. En un caso real faltaban 202 unidades el día del cierre y, dos días después, solo 129. Por eso el ERP lo sigue mirando y por eso ==se reclama lo que falta hoy, no lo que faltaba al cerrarse==. Antes de pedir los documentos al cliente, vuelve a mirar el número.'),
      BOX('El plazo que cuenta el ERP es más corto', 'En un envío cerrado con faltantes, el ERP cuenta 60 días desde el cierre. Amazon da hasta 6 meses desde la entrega ({s:reglas}). Trabaja con el del ERP y, si dice que ya ha pasado, compruébalo en Seller Central antes de darlo por perdido.'),
      P('En **Cuentas de clientes**, el apartado de Remesas de cada cuenta junta además los avisos de stock y de envíos.'),
    ]),
    S('diagnostico', 'Cinco minutos', 'El diagnóstico', [
      P('Antes de tocar nada en Seller Central hay que saber qué tipo de diferencia es. En este orden:'),
      OL([
        '**¿Está cerrado?** El envío tiene que estar «Cerrado» y el producto, en «Toma medidas». Si pone «En proceso de recepción», se espera. Si pone «Unidades localizadas», Amazon ya lo ha arreglado.',
        '**Pasa el cursor por las unidades localizadas** en la pestaña Contenido. Amazon explica ahí qué hizo: recibidas, conciliadas, reembolsadas, o recibidas en otro envío.',
        '**Mira el libro mayor:** Inventario › Informes de inventario › Libro mayor de inventario, vista detallada, filtrando por el SKU. Busca las recepciones con el ID del envío: cuántas, qué día, en qué centro, y si después hay una en negativo. El libro mayor es como el extracto del banco, pero de unidades: cada entrada, salida, venta, devolución o ajuste, con su fecha y su almacén.',
        '**Pregunta al cliente** cuántas unidades metió de verdad. Si reconoce que mandó menos, u otra talla o color, no se reclama: se concilia.',
      ]),
      H2('Qué hacer según lo que veas'),
      T([36, 27, 37], ['Lo que ves', 'Qué ha pasado', 'Qué haces'], [
        ['La recepción llegó al total y, días después, aparece otra en negativo (−1, −2…).', 'Amazon las contó y las perdió dentro de su red.', 'Reclamar con «Investigar las unidades que faltan». **Es el caso más fuerte:** cítalo en la descripción.'],
        ['La recepción nunca llegó al total.', 'Se perdieron antes de contarlas.', 'Reclamar igual. El justificante de entrega es clave.'],
        ['Faltan en un SKU y sobran en otro del mismo producto.', 'Se etiquetó mal o se metió otra variante.', '«Unidades no enviadas» en el que falta y «Unidades adicionales enviadas» en el que sobra. No se reclama dinero.'],
        ['Aparece un SKU «Amazon.Found.B…».', 'Unidades sin etiqueta que Amazon ha asignado a la cuenta.', 'Son del cliente. Se pueden vender creando la oferta de ese SKU.'],
        ['El cliente reconoce que mandó menos.', 'Un error al preparar el envío.', '«Unidades no enviadas». **Nunca se reclama.**'],
        ['«Investigación completada».', 'Amazon contó cajas y unidades al recibirlas.', 'Solo se puede reabrir con información nueva, a Atención al colaborador comercial.'],
        ['«El plazo de reclamación ha vencido».', 'Han pasado los 6 meses.', 'Nada que hacer. Apúntalo en Tareas de clientes.'],
      ]),
    ]),
  ]),
  PARTE('La reclamación', 'Los documentos, el formulario y el texto', [
    S('documentos', 'Los papeles', 'Qué pedir al cliente', [
      P('Amazon pide dos cosas: la prueba de que la mercancía es del cliente (**prueba de titularidad**) y la prueba de que llegó (**justificante de entrega**).'),
      T([26, 27, 47], ['Si el cliente…', 'Documento', 'Tiene que llevar'], [
        ['Compra a un proveedor', 'La factura del proveedor. La definitiva, no la proforma.', 'Fecha de compra anterior al envío, nombre de los productos y cantidad igual o mayor que la enviada. **El precio se puede tapar.**'],
        ['Compra a otro vendedor', 'El recibo de la compra.', 'Lo mismo: fecha, producto y cantidad.'],
        ['Es el fabricante', 'El albarán de envío firmado o sellado.', 'Fecha, ID del envío FBA o número de orden, productos, unidades y la firma o el sello.'],
      ]),
      P('El precio se puede tapar porque Amazon no necesita saber cuánto pagó el cliente para comprobar que la compra existe: le basta con ver quién vende, a quién, qué, cuántas unidades y cuándo. Lo que no se puede tapar ni cambiar es nada de eso. Un documento retocado se nota, y es peor que no mandar ninguno.'),
      BOX('Tiene que ser del titular de la cuenta', 'Si la cuenta de Amazon está a nombre de una sociedad distinta de la que compra o fabrica, lo que vale es la factura a esa sociedad, no un documento interno de la otra.'),
      H2('Si el nombre del producto no coincide'),
      P('Muchas facturas usan referencias del proveedor en vez del título de Amazon. Pide que lleve el EAN o el modelo, y __explica en la descripción qué línea de la factura corresponde a qué SKU__.'),
      H2('El justificante de entrega'),
      T([32, 68], ['Cómo se envió', 'Qué hace falta'], [
        ['Paquetes pequeños', 'El número de seguimiento activo de cada caja. Si no se pusieron al crear el envío, hay que añadirlos antes de reclamar.'],
        ['Camión o palés', 'El documento de recogida con el número de cajas y el peso total, sellado por el centro logístico. Lo da el transportista.'],
      ]),
      COPIAR('Mensaje para pedir los documentos', [
        'Hola, [nombre]:',
        '',
        'En el envío [FBA…], Amazon ha recibido [n] unidades menos de [producto] de las que se enviaron ([enviadas] enviadas, [recibidas] recibidas). Vamos a reclamarlas.',
        '',
        'Para hacerlo, Amazon pide:',
        '· [Si compra] La factura definitiva del proveedor de esas unidades, en PDF, con la fecha, el producto y la cantidad. Puedes tapar los precios.',
        '· [Si fabrica] El albarán de salida del envío, en PDF, firmado o sellado, con la fecha, el producto, las unidades y, si puede ser, el número de envío [FBA…].',
        '',
        '¿Nos confirmas también que en las cajas iban las [enviadas] unidades?',
        '',
        'Gracias.',
      ]),
    ]),
    S('presentar', 'Seller Central', 'Presentar la reclamación', [
      P('Con el diagnóstico hecho y los documentos en PDF o imagen:'),
      OL([
        'Entra en la cuenta del cliente y ve a **Inventario › Gestionar envíos**. Busca el envío por su ID (FBA…) y pulsa **«Seguimiento del envío»**.',
        'Abre la pestaña **«Contenido»**. Por producto verás las unidades previstas y localizadas, la discrepancia y el estado.',
        'En cada producto con **«Toma medidas»**, elige una opción del desplegable. Hay que elegir en todos antes de poder seguir.',
        'Sube los documentos con **«Seleccionar archivo»** y **«Subir»**. ==Todos a la vez==: la prueba de titularidad y el justificante de entrega.',
        'Escribe la información adicional con la plantilla de {l:descripcion}.',
        'Pulsa **«Vista previa de la solicitud»**, revísalo todo y pulsa **«Enviar solicitud»**.',
        'Copia el **número de caso** y apúntalo en Tareas de clientes.',
      ]),
      H2('Las cuatro opciones del desplegable'),
      T([38, 62], ['Opción', 'Cuándo se elige'], [
        ['Investigar las unidades que faltan', 'Se enviaron y Amazon no las tiene. Es la reclamación.'],
        ['Unidades no enviadas', 'El cliente confirma que no salieron, o que mandó otro producto.'],
        ['Unidades adicionales enviadas', 'El cliente mandó de más, o un producto que no estaba en el plan.'],
        ['Investigar unidades adicionales', 'Sobran unidades y el cliente no las mandó.'],
      ]),
      H2('Antes de pulsar «Enviar solicitud»'),
      CHECK([
        'El envío está «Cerrado» y el producto, en «Toma medidas».',
        'El cliente ha confirmado las unidades que iban en las cajas.',
        'Todos los productos con «Toma medidas» tienen su opción elegida.',
        'La prueba de titularidad es la factura definitiva o el albarán firmado, en PDF o imagen.',
        'La fecha del documento es anterior al envío.',
        'El producto y la cantidad se leen y cuadran con lo que falta.',
        'Va el justificante de entrega.',
        'La descripción lleva el envío, el SKU, las unidades y lo que dice el libro mayor.',
        'No va nada editable: ni el CSV del ERP, ni Excel, ni Word.',
      ]),
    ]),
    S('descripcion', 'El texto', 'Cómo escribir la descripción', [
      P('Corta y con datos. Amazon la usa para buscar la mercancía en el almacén, así que ==cuenta lo que ayude a encontrarla==:'),
      UL([
        'El ID del envío, el SKU y el ASIN o FNSKU, y las unidades enviadas, recibidas y que faltan.',
        'Lo que dice el libro mayor: fecha, centro y cantidad de cada recepción. Si hubo una en negativo, **dilo claro**.',
        'Cómo eran las cajas: color, tamaño, marcas, cinta especial.',
        'El EAN del producto, y que coincide con el de Seller Central.',
        'Qué documentos adjuntas y qué es cada uno.',
      ]),
      COPIAR('Plantilla de la descripción', [
        'Envío [FBA…], SKU [SKU] (ASIN [ASIN]). Enviamos [n] unidades y constan [m] recibidas: faltan [n − m].',
        '',
        '[Si el libro mayor lo muestra] Según el informe Libro mayor de inventario, el [fecha] se registró la recepción de [n] unidades en [centro]. El [fecha] aparece una recepción de −[x] en [centro] para este mismo envío. Las unidades llegaron y se contaron; la diferencia se produjo después, dentro de la red de Amazon.',
        '',
        'Las cajas eran [descripción]. El EAN del producto es [EAN] y coincide con el de Seller Central.',
        '',
        'Adjuntamos [la factura del proveedor / el albarán de envío firmado y sellado del fabricante] con la fecha, el producto y la cantidad, y [el justificante de entrega]. Solicitamos que se localicen las unidades o que se reembolsen.',
      ]),
    ]),
  ]),
  PARTE('Después', 'El seguimiento, lo que va por otro sitio y la rutina', [
    S('seguimiento', 'Hasta el cobro', 'Seguimiento hasta el cobro', [
      UL([
        '**Mira el caso cada dos o tres días** en el Registro de casos. Si Amazon pide algo, responde ==en ese mismo caso==, como mucho al día siguiente.',
        '**Revisa el importe.** Si el cliente tiene puesto su coste de abastecimiento en Seller Central, Amazon usa ese; si no, una estimación suya. Si no cuadra, se disputa en «Obtener ayuda».',
        '**Si la rechazan por un documento,** responde en el caso con el documento bueno. No abras otra reclamación.',
        '**Si las unidades aparecen después,** Amazon puede deshacer el reembolso y devolverlas al stock. Es normal.',
        '**Cierra el caso en Tareas de clientes** con el resultado y el importe cobrado.',
      ]),
      H2('Qué puede contestar Amazon'),
      T([32, 68], ['Mensaje', 'Qué significa'], [
        ['Conciliadas', 'Amazon investigó y sumó o quitó unidades del envío. No hay pago, pero si las encontró vuelven al stock.'],
        ['Unidades localizadas', 'Ya estaban recibidas y se han actualizado. Están a la venta.'],
        ['Recibidas en el envío FBA…', 'Llegaron, pero las han apuntado en otro envío del mismo vendedor.'],
        ['Reembolsadas', 'Amazon reconoce la pérdida y paga. El importe sale en Transacciones, en el informe de pagos.'],
        ['No aptas para reembolso', 'Rechazada. Mira el motivo en el caso.'],
      ]),
    ]),
    S('otras', 'Otras incidencias', 'Lo que no es una reclamación de envío', [
      P('Se parecen, pero se reclaman en otro sitio y con otro plazo:'),
      T([28, 48, 24], ['Incidencia', 'Dónde se reclama', 'Plazo'], [
        ['Perdidas o dañadas en el almacén después de recibirlas', 'Portal «Defecto de inventario y reembolso», con el ID de transacción, el FNSKU y la cantidad. Muchas las resuelve Amazon sola: mira primero «Resuelto».', '60 días desde que aparece en el portal o en el libro mayor.'],
        ['Envío parado, o entregado y sin recibir', 'Primero, el seguimiento del transportista. Si consta entregado, a Atención al colaborador comercial con el justificante. Cuando se cierre, se sigue este procedimiento.', 'Amazon cierra solos los envíos a los 90 días.'],
        ['Unidades no aptas para la venta', 'Retirada desde Seller Central o, si el daño es de Amazon, reembolso en el mismo portal.', '60 días si es daño en el almacén.'],
      ]),
    ]),
    S('rutina', 'Cada lunes', 'La rutina y los errores', [
      OL([
        '**Remesas a FBA, cliente por cliente:** Pedidos › Enviados. Mira los envíos cerrados en las dos últimas semanas y busca la etiqueta «no llegaron», ==aunque sea una unidad==.',
        '**Por cada diferencia:** el diagnóstico ({s:diagnostico}) y, si toca, pide los documentos ese mismo día.',
        '**Registro de casos** de cada cuenta: responde lo que Amazon haya pedido.',
        '**Tareas de clientes:** actualiza los casos abiertos.',
      ]),
      H2('Errores frecuentes'),
      T([42, 58], ['Error', 'Por qué es un problema'], [
        ['Reclamar con el envío todavía en recepción.', 'Se rechaza por prematura, y Amazon lleva la cuenta.'],
        ['Abrir una segunda reclamación del mismo envío.', 'Se rechaza: solo hay una. Lo que falte se responde en el caso.'],
        ['Subir el CSV del ERP o un Excel.', 'Amazon no acepta documentos editables.'],
        ['Usar la proforma.', 'No demuestra que la compra se completara.'],
        ['Reclamar lo que el cliente no mandó.', 'Pone en riesgo los reembolsos y la cuenta.'],
        ['Dejarlo para más adelante.', 'Cuanto más tarde, más difícil es que Amazon encuentre la mercancía y que el cliente tenga los papeles a mano.'],
      ]),
    ]),
    S('caso', 'De principio a fin', 'Un caso completo: una sola unidad', [
      P('Un fabricante manda 45 unidades: 15 de cada uno de tres productos. De uno de ellos, Amazon da 14 por recibidas. El caso es real; los datos del cliente están quitados.'),
      T([18, 54, 28], ['Cuándo', 'Qué pasó', 'Dónde se ve'], [
        ['Día 1', 'Amazon recibe el envío: 8 unidades, luego 21 y por fin 45 de 45.', 'Seguimiento, en el ERP'],
        ['Día 1', 'Recepción de **15 unidades** del producto en el primer centro.', 'Libro mayor de inventario'],
        ['Día 12', 'Recepción de **−1** en otro centro, con el mismo ID de envío. El envío pasa a 44 de 45.', 'Libro mayor y Seguimiento'],
        ['Día 16', 'Amazon cierra el envío con 14 de 15.', 'Seguimiento, en el ERP'],
      ]),
      P('Las 15 llegaron y se contaron. Once días después, en otro almacén, Amazon quitó una de la recepción: __la unidad se perdió dentro de su red__. Es el caso más fuerte posible, y va lo primero en la descripción.'),
      P('Como el cliente es el fabricante, no hay factura de compra: se le pidió el **albarán de salida firmado o sellado**, con la fecha, el producto, las 15 unidades y el ID del envío.'),
      CITA('El argumento no salió de los papeles del cliente, sino del libro mayor de Amazon. Mira siempre las dos cosas.'),
    ]),
  ]),
]
