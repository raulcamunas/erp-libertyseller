import type { Parte } from '../tipos'
import { BOX, CAP, CHECK, FLOW, H2, OL, P, PARTE, S, T, UL } from '../dsl'

/**
 * ENVIAR UN PEDIDO A AMAZON (FBA). Raúl, 22 dic 2026: el tutorial del envío entero, de la propuesta al número FBA, con sus capturas de ese día (envío de
 * ShoesF del 18/12: el enlace del cliente y su dirección van difuminados). Los pasos y los textos de los botones salen de lib/fba/flujo.ts y de
 * components/remesas/propuestas: si cambian allí, se cambian aquí. El camino de Seller Central es el del menú clásico (sus capturas); en el nuevo es
 * Cadena de suministro › Enviar a Amazon.
 */
export const ENVIAR_FBA: Parte[] = [
  PARTE('Del pedido a las cajas', 'La propuesta, las etiquetas y el encajado', [
    S('fases', 'El camino', 'Las cinco fases de un envío', [
      P('Un envío a FBA pasa por cinco fases y en cada una el turno es de alguien: de la agencia o del cliente. El ERP las enseña arriba de cada propuesta, en **Remesas a FBA**, y no deja avanzar hasta que la fase anterior está bien hecha.'),
      FLOW(['Propuesta', 'Aprobada', 'Encajando', 'Lista para enviar', 'Envío en Amazon']),
      T([22, 14, 64], ['Fase', 'Turno de', 'Qué pasa'], [
        ['Propuesta', 'Agencia', 'Montamos qué se manda y cuánto de cada cosa. El cliente lo revisa desde su enlace, lo corrige si quiere y pulsa «Acepto» ({s:propuesta}).'],
        ['Aprobada', 'Cliente', 'Imprimimos las etiquetas de producto y el cliente pega una en cada unidad ({s:etiquetas}).'],
        ['Encajando', 'Cliente', 'Mete la mercancía en cajas y dice qué va en cada una, con medidas y peso ({s:encajar}).'],
        ['Lista para enviar', 'Agencia', 'Sacamos los dos Excel del ERP y creamos el envío en Seller Central ({s:dosarchivos}).'],
        ['Envío en Amazon', 'Agencia', 'Guardamos el número de envío FBA y la remesa pasa a «Envíos», donde el ERP sigue lo que va recibiendo Amazon ({s:enviada}).'],
      ]),
      CAP('env-encajando', 'Una propuesta en «Encajando»: el cliente ya ha repartido las 112 unidades en 9 cajas.', [
        'La fase en la que está. Las anteriores, en verde.',
        'El enlace del cliente. Es **uno solo para todo el envío**: con él revisa la propuesta y después encaja. «Copiar el enlace otra vez» lo alarga 30 días.',
        '«Ver lo encajado» recarga lo que ha guardado el cliente. Púlsalo antes de tocar nada.',
        'El cuadre: lo encajado frente a lo que se manda. Tiene que estar **en verde** para seguir.',
        'Cada caja, con sus medidas en centímetros, su peso en kilos y las unidades que lleva.',
      ]),
      BOX('Se puede volver atrás', 'Hasta que la mercancía sale, cada fase tiene su «Volver atrás». Si el cliente pide quitar una talla cuando ya está encajando, se retrocede hasta la propuesta, se cambia y se sigue, sin rehacer el envío. Eso sí: las etiquetas impresas dejan de valer ({s:etiquetas}).'),
    ]),
    S('propuesta', 'Fase 1', 'La propuesta y el OK del cliente', [
      P('La propuesta dice qué referencias se mandan y cuántas unidades de cada una. Se monta en **Remesas a FBA**, dentro del cliente: con «Nueva propuesta», a mano, o con «Propuesta a medida (IA)», que parte de sus ventas y su stock. Las cantidades salen en múltiplos de lo que el cliente manda por caja (pestaña «Múltiplos»).'),
      OL([
        'Revisa la propuesta: referencias, unidades y fecha de envío.',
        'En la tarjeta **«Mándale la propuesta por enlace»**, pulsa «Copiar enlace público» y pásaselo al cliente. Con él ve lo que proponemos, cambia cantidades, añade productos de su catálogo y pulsa **«Acepto»**.',
        'Cuando acepta, la propuesta sale como «El cliente ha aceptado: revisa y aprueba». Mira qué ha cambiado y pulsa **«Aprobar lo que pide el cliente»**.',
      ]),
      BOX('Si el OK llega por teléfono', 'Se puede aprobar sin el «Acepto» del cliente: el ERP lo pregunta antes con «¿Aprobar sin el «Acepto» del cliente?». Hazlo solo si te lo ha confirmado por otra vía.'),
      P('Si después de su «Acepto» hay que cambiar algo, «Volver a mandar la propuesta» toma lo que hay ahora como propuesta nueva y le vuelve a pedir el «Acepto».'),
    ]),
    S('etiquetas', 'Fase 2', 'Las etiquetas de producto', [
      P('Con la propuesta aprobada, y no antes, se imprimen las etiquetas de producto: una por unidad, con el **FNSKU** de cada referencia. Imprimir antes es tirar papel y, peor, pegar etiquetas de algo que luego no se manda.'),
      OL([
        'En la propuesta aprobada, elige la hoja en la que se van a imprimir y pulsa **«Imprimir etiquetas»**. Se abren en una pestaña nueva para revisarlas antes de mandarlas a la impresora.',
        'Mándaselas al cliente.',
        'El cliente pega una en cada unidad, tapando cualquier otro código de barras que lleve el producto.',
      ]),
      BOX('Amazon ya no etiqueta', 'Desde el 1 de julio de 2026 Amazon dejó de preparar y etiquetar. Todo lo que llega a FBA tiene que ir etiquetado y preparado por el cliente.'),
      BOX('Si la propuesta cambia, etiquetas nuevas', 'Al volver a borrador, las impresas dejan de valer y el ERP avisa: «Las etiquetas impresas son de una versión anterior». Hay que imprimirlas otra vez.'),
    ]),
    S('encajar', 'Fase 3', 'El cliente encaja', [
      P('Encajar es decir qué va en cada caja. Lo hace el cliente, que es quien tiene la mercancía y la báscula, desde **el mismo enlace** de la propuesta, sin usuario ni contraseña.'),
      OL([
        'Pulsa **«Empezar a encajar»**. Lo puede pulsar el cliente o la agencia.',
        'El cliente añade una caja por cada caja de verdad, reparte las unidades y pone medidas y peso. Se guarda solo.',
        'Cuando todo cuadra, pulsa **«He terminado de encajar»** y el turno vuelve a la agencia.',
      ]),
      H2('Qué tiene que estar bien para terminar'),
      UL([
        'El cuadre en verde: **ni una unidad de más ni de menos** en ninguna referencia.',
        'Ninguna caja vacía.',
        'Todas las cajas con largo, ancho, alto y peso.',
      ]),
      P('Si falta algo, el ERP no deja terminar y dice qué es. También se puede encajar desde el ERP: cada caja enseña lo que lleva y lo que aún queda por repartir, con un botón «+N» para meter lo que falta.'),
      BOX('Uno a la vez', 'Si el cliente y la agencia tocan las cajas a la vez, gana lo último que se guarde. Antes de corregir nada, pulsa «Ver lo encajado».'),
      BOX('El enlace es una llave', 'Quien lo tenga puede tocar las cajas de ese envío. Solo se le manda al cliente, y con «Desactivar» deja de funcionar.'),
    ]),
  ]),
  PARTE('En Seller Central', 'Los dos Excel y el envío en Amazon', [
    S('dosarchivos', 'Fase 4', 'Los dos archivos que da el ERP', [
      P('Cuando el envío está en «Lista para enviar», la propuesta enseña **«Preparar el envío en Seller Central»**. Son dos archivos y van en este orden:'),
      T([20, 42, 38], ['Archivo', 'Qué dice', 'De dónde sale'], [
        ['1 · Manifiesto', 'Qué referencias van y cuántas unidades de cada una. Con él Amazon carga el pedido entero de golpe.', 'Lo hace el ERP. Se descarga y se sube, sin más.'],
        ['2 · Embalaje', 'En qué caja va cada unidad, con medidas y peso.', 'La plantilla la da Amazon **después** de subir el manifiesto. El ERP la rellena con las cajas del cliente.'],
      ]),
      CAP('env-manifiesto', 'El paso 1 en el ERP.', [
        'Lo que lleva el manifiesto. Tiene que coincidir con la propuesta.',
        '«Descargar manifiesto»: el Excel ya relleno, listo para subir a Amazon.',
      ]),
    ]),
    S('manifiesto', 'Paso a paso', 'Subir el manifiesto', [
      P('Entra en Seller Central con la cuenta del cliente y el país al que va el envío.'),
      H2('1. Ir a Envíos'),
      P('Escribe «envíos» en el buscador del menú. Está en **Inventario › Logística de Amazon › Envíos**; en el menú nuevo, en **Cadena de suministro › Enviar a Amazon**.'),
      CAP('env-menu', 'El menú de Seller Central.', ['El buscador del menú.', 'Inventario › Logística de Amazon › **Envíos**.']),
      H2('2. Enviar a Amazon'),
      P('Arriba a la derecha, deja elegido **Enviar a Amazon**.'),
      CAP('env-pestana', 'Arriba a la derecha, en Envíos.', ['«Enviar a Amazon». «Gestor de capacidad» es otra cosa: no se toca.']),
      H2('3. Empezar de cero'),
      CAP('env-cero', 'Un envío nuevo o uno a medias.', ['«Procesos activos»: envíos empezados y sin terminar. Si este envío ya se empezó, se sigue desde ahí.', '«Empezar de cero»: un envío nuevo.']),
      H2('4. Subir el manifiesto'),
      CAP('env-paso1', 'Paso 1 de Amazon: qué inventario se envía.', [
        'Marca **Subir archivo**.',
        'El lugar de expedición: la dirección desde la que sale la mercancía. Tiene que ser la del almacén del cliente; si no lo es, «Enviar desde otra dirección».',
        'Generar la plantilla y rellenarla (los pasos 1 y 2 de Amazon) ya lo ha hecho el ERP: no hace falta.',
        'Amazon ya no prepara ni etiqueta ({s:etiquetas}). Por eso cambió su plantilla.',
        '**Subir fichero completado:** aquí va el manifiesto del ERP.',
        'Al procesarlo salen aquí las referencias y las unidades. **Tienen que ser las del ERP.**',
      ]),
      P('Si «SKU listos para enviar» dice las mismas referencias y unidades que el ERP (en el ejemplo, 30 y 112), se sigue. Si no, mira {s:errores}.'),
    ]),
    S('embalaje', 'Paso a paso', 'Subir el embalaje', [
      P('Con el manifiesto dentro, Amazon pide cómo va empaquetado. Las cajas llevan varias referencias mezcladas, así que hay que darle el contenido de cada caja con su plantilla.'),
      OL([
        'En Seller Central, al llegar a **«Información de embalaje de la caja»**, descarga la plantilla de Excel que da Amazon. Es de ese envío y trae sus referencias: por eso el ERP no la puede tener preparada.',
        'En el ERP, en el paso **2 · Embalaje**, elige ese archivo y descarga el Excel ya relleno con las cajas del cliente.',
        'Súbelo en Seller Central, en el mismo sitio.',
      ]),
      BOX('Si el ERP avisa de descuadres', 'Lo que Amazon espera en ese envío no coincide con las cajas. Casi siempre es que alguien cambió cantidades en Seller Central después de subir el manifiesto. Hay que dejarlo igual en los dos sitios antes de seguir.'),
      H2('Confirmar el envío'),
      P('Después Amazon pide confirmar el envío y al terminar da las **etiquetas de caja**. Se imprimen allí y se mandan al cliente, que pega una en cada caja. No son las de producto: esas ya van en cada unidad.'),
    ]),
    S('enviada', 'Fase 5', 'Marcar como enviada', [
      P('Cuando la mercancía sale de verdad, en el ERP se pulsa **«Marcar como enviada»**. Pide el **número de envío FBA** (empieza por FBA15…) y lo comprueba con Amazon antes de guardarlo.'),
      UL([
        'La remesa pasa de «Propuestas» a **«Envíos»**, enlazada con su envío de Amazon.',
        'Desde ahí el ERP sigue solo su estado y las unidades que Amazon va recibiendo.',
        'Si cuando Amazon lo cierra falta algo, sigue el manual {m:reclamar-fba/erp|Reclamar lo que no llega a FBA}.',
      ]),
      BOX('Si se marcó por error', '«Volver atrás» la devuelve a «Lista para enviar» mientras no haya salido.'),
      P('Cuando Amazon termina de recibir, «Cerrar» la deja quieta.'),
    ]),
    S('errores', 'Si algo falla', 'Cuando Amazon rechaza un archivo', [
      T([32, 68], ['Lo que pasa', 'Qué hacer'], [
        ['Amazon rechaza el manifiesto entero.', 'Lo más probable es que **Amazon haya cambiado su plantilla**. Pasó en diciembre de 2026: el ERP seguía usando la de antes de junio, a la que le sobraban dos columnas, y Amazon la rechazó. Mientras se arregla, baja la plantilla vacía en el Paso 1 de Amazon («Genera y descarga la plantilla») y en el ERP pulsa «¿Amazon ha cambiado la plantilla? Usa la tuya»: el manifiesto se rellena sobre esa. Y avisa para que se actualice la del ERP.'],
        ['Dice que un SKU no es válido.', 'Comprueba en Seller Central que ese SKU existe en la cuenta y en ese país, y que está en Logística de Amazon. Se arregla la oferta y se vuelve a subir.'],
        ['Más de 1.500 referencias.', 'Amazon no acepta un archivo más largo. Hay que partir el envío en dos.'],
        ['Las referencias o las unidades no coinciden con el ERP.', 'No sigas. Mira si la propuesta cambió después de bajar el manifiesto y bájalo otra vez.'],
        ['El embalaje descuadra.', 'Ver {s:embalaje}.'],
      ]),
    ]),
    S('repaso', 'Antes de darlo por enviado', 'Lista de comprobación', [
      CHECK([
        'El cliente ha aceptado la propuesta (o ha dado el OK por otra vía) y está aprobada.',
        'Las etiquetas de producto son de la última versión y van en cada unidad.',
        'Las cajas cuadran, ninguna está vacía y todas tienen medidas y peso.',
        'En Seller Central, «SKU listos para enviar» coincide con el manifiesto del ERP.',
        'El embalaje está subido y sin descuadres.',
        'Las etiquetas de caja están impresas y en manos del cliente.',
        'La remesa está marcada como enviada, con su número FBA.',
      ]),
    ]),
  ]),
]
