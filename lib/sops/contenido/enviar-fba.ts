import type { Parte } from '../tipos'
import { BOX, CAP, CHECK, FLOW, H2, OL, P, PARTE, S, T, UL } from '../dsl'

/**
 * ENVIAR UN PEDIDO A AMAZON EN PAQUETES INDIVIDUALES (FBA). Raúl, 22 dic 2026: el tutorial del envío entero, de la propuesta a la recogida de UPS,
 * con sus capturas de ese día (envío de ShoesF del 18/12: el enlace del cliente y su dirección van difuminados; la tabla de seguimiento del envío
 * FBA15N4M89Q4). Por la tarde se amplió con el transporte, las etiquetas de caja, el seguimiento y la recogida de UPS («con toda esta info ya puedes
 * hacer el SOP de cómo hacer un envío a Amazon de paquetes individuales; ya haremos el de palés»). El de palés compartirá la primera parte.
 *
 * Los pasos y los textos de los botones salen de lib/fba/flujo.ts, components/remesas/propuestas (PlantillasAmazon, EspacioPropuesta) y
 * components/remesas/recogida/RecogidaUps.tsx; los campos de UPS, de su formulario (lib/fba/recogida-ups.ts). Si cambian allí, se cambian aquí.
 * El camino de Seller Central es el del menú clásico (sus capturas); en el nuevo es Cadena de suministro › Enviar a Amazon.
 */
export const ENVIAR_FBA: Parte[] = [
  PARTE('Del pedido a las cajas', 'La propuesta, las etiquetas y el encajado', [
    S('fases', 'El camino', 'Las cinco fases de un envío', [
      P('**FBA** es la Logística de Amazon: el cliente manda su mercancía a los almacenes de Amazon, y Amazon la guarda, la envía a cada comprador, atiende sus dudas sobre la entrega y gestiona las devoluciones. A cada uno de esos envíos del cliente a Amazon lo llamamos **remesa**. Si una remesa llega tarde o mal, el producto se queda sin stock y deja de venderse, así que es de los trabajos que más se notan.'),
      P('Este manual es para los envíos en **paquetes individuales**: cajas sueltas, cada una con su etiqueta, que recoge UPS en el almacén del cliente. Los envíos en palés tendrán su propio manual.'),
      P('Un envío a FBA pasa por cinco fases y en cada una el turno es de alguien: de la agencia o del cliente. El ERP las enseña arriba de cada propuesta, en **Remesas a FBA**, y no deja avanzar hasta que la fase anterior está bien hecha.'),
      FLOW(['Propuesta', 'Aprobada', 'Encajando', 'Lista para enviar', 'Envío en Amazon']),
      T([22, 14, 64], ['Fase', 'Turno de', 'Qué pasa'], [
        ['Propuesta', 'Agencia', 'Montamos qué se manda y cuánto de cada cosa. El cliente lo revisa desde su enlace, lo corrige si quiere y pulsa «Acepto» ({s:propuesta}).'],
        ['Aprobada', 'Cliente', 'Imprimimos las etiquetas de producto y el cliente pega una en cada unidad ({s:etiquetas}).'],
        ['Encajando', 'Cliente', 'Mete la mercancía en cajas y dice qué va en cada una, con medidas y peso ({s:encajar}).'],
        ['Lista para enviar', 'Agencia', 'Sacamos los dos Excel del ERP, creamos el envío en Seller Central ({s:dosarchivos}) y pedimos a UPS que pase a recogerlo ({s:recogida}).'],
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
      P('Las cantidades no se ponen a ojo. Salen de lo que vende cada producto y de cuántos días de stock queremos que tenga en Amazon: {m:marca-privada/reponer|La reposición a FBA} explica de dónde salen los 45 y los 90 días. Y los **múltiplos** existen porque el cliente prepara por cajas: si mete las zapatillas de 6 en 6, una propuesta de 7 pares le obliga a abrir una caja y rehacerla.'),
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
      P('El **FNSKU** es el código con el que Amazon sabe que esa unidad es de este cliente y no de otro vendedor del mismo producto. Si el escáner de Amazon lee otro código (el EAN de la caja, por ejemplo), la unidad puede quedarse sin identificar y tardar semanas en aparecer, o no aparecer. Por eso la etiqueta va en una cara plana, sin arrugas, sin cinta brillante encima y tapando cualquier otro código.'),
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
      P('Las medidas y los pesos no son un trámite. Con ellos Amazon calcula lo que cobra por el transporte y decide a qué almacén va cada caja. Si las cajas de verdad pesan o miden otra cosa, el transportista puede cobrar la diferencia o rechazarlas. Se miden con la caja ya cerrada y se pesan en báscula, sin redondear a ojo.'),
      P('Si falta algo, el ERP no deja terminar y dice qué es. También se puede encajar desde el ERP: cada caja enseña lo que lleva y lo que aún queda por repartir, con un botón «+N» para meter lo que falta.'),
      H2('Las cajas que Amazon no acepta'),
      UL([
        'Las de más de **23 kg**, salvo que lleven un solo artículo que ya pese más.',
        'Las que pasan de **63,5 cm** por cualquiera de sus lados.',
        'Las de más de **15 kg** se aceptan, pero tienen que ir marcadas como «Carga pesada» ({s:etiquetascaja}).',
      ]),
      BOX('Uno a la vez', 'Si el cliente y la agencia tocan las cajas a la vez, gana lo último que se guarde. Antes de corregir nada, pulsa «Ver lo encajado».'),
      BOX('El enlace es una llave', 'Quien lo tenga puede tocar las cajas de ese envío. Solo se le manda al cliente, y con «Desactivar» deja de funcionar.'),
    ]),
  ]),
  PARTE('En Seller Central', 'Los dos Excel, el transporte y las etiquetas de caja', [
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
      H2('5. Si un SKU pide la categoría de preparación'),
      P('Puede salir algún SKU con **«Falta la categoría de preparación»**. Púlsalo, elige la que le toca (casi siempre «No necesita preparación»), guarda y pulsa «Confirmar SKU». Hay que hacerlo con cada uno. Con todos listos, sigue con **«Embalaje de unidades individuales»**.'),
    ]),
    S('embalaje', 'Paso a paso', 'Subir el embalaje', [
      P('Con el manifiesto dentro, Amazon pregunta cómo va empaquetado. Nuestras cajas llevan referencias mezcladas, así que se le da el contenido de cada caja con su plantilla:'),
      OL([
        'En «Embalaje de unidades individuales», elige **«Se necesitarán varias cajas»** y confirma.',
        'Elige **«Subir archivo de Excel»**. Cuando pregunte cuántas cajas, pon las del ERP: el paso **2 · Embalaje** lo dice en grande. Con otro número la plantilla sale mal.',
        'Descarga la plantilla de Amazon. Es de ese envío y trae sus referencias: por eso el ERP no la puede tener hecha.',
        'Arrástrala al recuadro del paso **2 · Embalaje** del ERP (o púlsalo para elegirla) y pulsa **«Descargar el Excel relleno»**.',
        'En Seller Central, súbelo con **«Subir y validar el archivo»**.',
      ]),
      BOX('Si el ERP avisa de descuadres', 'Lo que Amazon espera en ese envío no coincide con las cajas. Casi siempre es que alguien cambió cantidades en Seller Central después de subir el manifiesto. Hay que dejarlo igual en los dos sitios antes de seguir.'),
      BOX('Cajas de más de 15 kg', 'El ERP dice cuáles pasan de 15 kg. Amazon pide marcarlas como «Carga pesada» arriba y en los laterales: díselo al cliente al mandarle las etiquetas de caja ({s:etiquetascaja}).'),
    ]),
    S('confirmar', 'Paso a paso', 'El transporte: paquetes individuales con UPS', [
      P('Con el embalaje validado, Amazon pregunta cómo y cuándo sale la mercancía. Aquí se elige el transporte:'),
      T([24, 76], ['Lo que pide', 'Qué poner'], [
        ['Fecha de envío', 'El día en que las cajas saldrán del almacén del cliente. Pregúntaselo si no lo sabes: es el día que pedirás a UPS que pase ({s:recogida}).'],
        ['Modo de envío', '**Paquetes individuales**: cajas sueltas, cada una con su etiqueta. Los palés son otro procedimiento.'],
        ['Transportista', 'El **transportista asociado de Amazon**, que en paquetes individuales es **UPS**. Amazon calcula el precio con el peso y las medidas del embalaje y lo cobra de la cuenta del cliente.'],
      ]),
      P('Revisa el precio del transporte que calcula Amazon, acepta los cargos y confirma el envío.'),
      BOX('Antes de aceptar, revisa', 'Una vez aceptados, los cargos del transporte solo se pueden anular durante poco tiempo. Comprueba antes que el número de cajas, los pesos y la fecha son los buenos.'),
      BOX('Amazon puede partir el envío', 'A veces reparte las cajas entre varios almacenes. Entonces salen varios envíos, cada uno con su número FBA, sus etiquetas de caja y sus números de seguimiento, y lo que sigue se hace con cada uno. Avisa a tu responsable antes de marcar la remesa como enviada: el ERP la enlaza con un solo número ({s:enviada}).'),
      BOX('Si el cliente manda con su transportista', 'Este manual es con UPS a través de Amazon, lo normal en paquetes individuales. Si un cliente manda con su propio transportista, los números de seguimiento se ponen a mano en Seller Central y la recogida la organiza él.'),
    ]),
    S('etiquetascaja', 'Paso a paso', 'Las etiquetas de caja', [
      P('Al confirmar el envío, Amazon da las **etiquetas de caja**: una por caja, con el código de Amazon y la etiqueta de envío de UPS. No son las de producto, que ya van en cada unidad ({s:etiquetas}).'),
      OL([
        'Imprímelas en Seller Central, en el tamaño de papel que use el cliente.',
        'Mándaselas al cliente.',
        'El cliente pega cada una en su caja, en un lateral y entera: sin doblarla sobre una esquina ni taparla con cinta.',
        'Si la caja es reutilizada, quita o tapa las etiquetas y los códigos viejos.',
        'Las cajas de más de 15 kg llevan además «Carga pesada» arriba y en los laterales.',
      ]),
      BOX('Cada etiqueta es única', 'No se fotocopian ni se repiten: cada una dice qué caja es y lo que lleva. Si dos cajas se cambian la etiqueta, Amazon recibe en cada una lo que no espera.'),
    ]),
    S('seguimiento', 'Paso a paso', 'Los números de seguimiento', [
      P('Con el transportista asociado no hay que escribir nada: Amazon pone un número de seguimiento de UPS en cada caja. Están en el envío, en **Números de seguimiento**, y son lo que se copia en el ERP para pedir la recogida.'),
      CAP('env-seguimiento', 'Un envío de 9 cajas con UPS. Lo marcado en azul es lo que se copia.', [
        'El número de envío FBA. Es el que pide el ERP al marcar la remesa como enviada.',
        'El transportista: UPS, el asociado de Amazon.',
        'Un número de seguimiento de UPS por caja. Empiezan por **1Z**.',
        'El estado de cada caja. Antes de la recogida salen «Confirmado».',
        'Se selecciona desde el **1** de la primera caja…',
        '…hasta la **última dimensión** de la última. Se copia y se pega en el ERP ({s:recogida}).',
      ]),
      BOX('No hace falta que quede bonito', 'Al pegarlo, el «Confirmado» sale en otra línea y las columnas se descolocan. Da igual: el ERP lo lee bien. Lo único que no puede faltar es la columna de los números de seguimiento.'),
    ]),
  ]),
  PARTE('La recogida y el cierre', 'UPS pasa a por las cajas y la remesa queda enviada', [
    S('datosups', 'Una vez por cliente', 'Los datos de recogida del cliente', [
      P('UPS pide en cada recogida los mismos datos del almacén del cliente. Se guardan una vez, en la tarjeta «Recogida UPS» de su **Ficha**, y después salen solos. La Ficha está en Remesas a FBA, dentro de cada cliente.'),
      OL([
        'Pulsa **«Rellenar»**, o «Editar» si ya hay datos.',
        'Revisa lo que salga: si el cliente tiene guardada su dirección de Amazon, viene ya puesta.',
        'Completa lo que falte: desde qué hora están listas las cajas, hasta qué hora pueden pasar, por qué puerta, instrucciones para el conductor y los correos de aviso.',
        'Pulsa **«Guardar en la ficha»**.',
      ]),
      CAP('env-datos-ups', 'Los datos de recogida de un cliente, en su Ficha.', [
        'Cuántas letras lleva y cuántas admite UPS. Si no cabe, abrevia: «Distribuciones» como «Distrib.».',
        'Desde qué hora están listas las cajas y hasta qué hora puede pasar UPS.',
        'Por dónde se recogen. UPS da a elegir entre puerta principal, trasera, lateral, recepción…',
        'Los correos a los que UPS avisa de la recogida. Hasta cinco.',
        'Se guarda en la ficha del cliente y sirve para todos sus envíos.',
      ]),
      BOX('Los límites son los de UPS', 'La empresa admite 27 letras y el contacto 22; las líneas 2 y 3 de la dirección, 8 y 3, y las instrucciones, 57. El ERP no deja pasarse: así no hay sorpresas al pegar en UPS.'),
      P('También se pueden rellenar desde la tarjeta de la recogida, en el pedido: es la misma tarjeta y guarda en el mismo sitio.'),
    ]),
    S('recogida', 'Paso a paso', 'Pedir la recogida a UPS', [
      P('Con las etiquetas pegadas y las cajas listas, se pide a UPS que pase. En la propuesta, en «Lista para enviar», está la tarjeta **Recogida UPS**; también en la Ficha del cliente.'),
      OL([
        'Copia la tabla de números de seguimiento de Seller Central ({s:seguimiento}) y pégala en el recuadro de la tarjeta, o pulsa «Pegar». Sale cuántas cajas son, cuánto pesan y el número de envío: compruébalo con Seller Central.',
        'Pulsa **«Abrir UPS»**: el formulario de recogida de UPS se abre en otra pestaña.',
        'Rellena UPS de arriba abajo con la tarjeta al lado: los bloques van en el mismo orden y con los mismos nombres. Pulsa una fila para copiarla y pégala en su campo; se queda con una marca verde.',
        'Lo que no tiene botón de copiar se elige en UPS (un Sí o No, un desplegable, una casilla): la tarjeta dice qué elegir.',
        'Revisa el resumen de UPS y confirma la recogida.',
        'Apunta el número de confirmación que da UPS en las Anotaciones de la Ficha del cliente, y avísale del día y la franja en que pasará.',
      ]),
      CAP('env-recogida', 'La tarjeta Recogida UPS con la tabla del envío ya pegada.', [
        '«Abrir UPS»: el formulario de recogida, en otra pestaña.',
        'Aquí se pega la tabla de Seller Central.',
        'Lo que ha leído: cajas, kilos y número de envío. Tiene que cuadrar con Seller Central.',
        'Los números de seguimiento, ya separados por comas y sin espacios, como los pide UPS. Pulsa la fila para copiarlos.',
        'Los datos del cliente salen de su Ficha. «Editar» los cambia para siempre.',
        'Sin botón de copiar: en UPS se elige en un desplegable o una casilla.',
        'La referencia de la recogida: el número de envío FBA.',
      ]),
      H2('Lo que va en cada campo de UPS'),
      T([36, 64], ['En UPS', 'Qué poner'], [
        ['¿Dispone de etiquetas de envío de UPS preimpresas?', '**Sí**. Las etiquetas de caja de Amazon ya llevan la de UPS.'],
        ['Números de seguimiento', 'Todos los del envío, separados por comas y sin espacios. Copiados de la tarjeta ya van así.'],
        ['Empresa o nombre, contacto, dirección, ciudad, código postal y teléfono', 'Los de la ficha del cliente ({s:datosups}).'],
        ['Paquete(s) en la recogida', 'El número de cajas.'],
        ['Peso total de la recogida', 'La suma de las cajas, en kilos y redondeada hacia arriba.'],
        ['¿Algún artículo pesa más de 32 kg?', 'Lo dice la tarjeta. Con cajas para Amazon, casi siempre **No**.'],
        ['Opciones de recogida', '**UPS recogerá**.'],
        ['Fecha de recogida', 'La fecha de envío que pusiste en Seller Central, o la siguiente que deje UPS.'],
        ['Horas y punto de recogida', 'Los de la ficha: desde cuándo están listas las cajas, hasta cuándo pueden pasar y por qué puerta.'],
        ['Referencia de recogida', 'El número de envío FBA. Así se sabe a qué envío corresponde.'],
        ['Correos de aviso', 'Los de la ficha.'],
      ]),
      BOX('Si UPS pide pagar', 'Al poner los números de seguimiento, UPS comprueba si la recogida ya está pagada. Si dice que es una recogida prepagada, no hay que pagar nada más. Si pide un número de cuenta o una forma de pago, no pongas ninguno: para y pregunta a tu responsable.'),
      BOX('Más de 30 cajas', 'UPS admite 30 paquetes por recogida. Con más, la tarjeta los parte en tandas de 30 y hay que pedir una recogida con cada una.'),
      BOX('Si el cliente prefiere llevarlas', 'También puede dejar las cajas en un punto de UPS (UPS Access Point). Entonces no se pide recogida.'),
    ]),
    S('enviada', 'Fase 5', 'Marcar como enviada', [
      P('Cuando UPS se ha llevado las cajas, en el ERP se pulsa **«Marcar como enviada»**. Pide el **número de envío FBA** (empieza por FBA15…) y lo comprueba con Amazon antes de guardarlo.'),
      UL([
        'La remesa pasa de «Propuestas» a **«Envíos»**, enlazada con su envío de Amazon.',
        'Desde ahí el ERP sigue solo su estado y las unidades que Amazon va recibiendo.',
        'Si cuando Amazon lo cierra falta algo, sigue el manual {m:reclamar-fba/erp|Reclamar lo que no llega a FBA}.',
      ]),
      P('Después de la recogida, Amazon tarda unos días en recibir: primero llegan las cajas y luego se cuentan las unidades. De octubre a diciembre todo va más despacio, porque los almacenes reciben mucho más, y en el ERP contamos con la mitad de tiempo más. Mientras tanto, lo que va en camino no se puede vender: por eso la propuesta se hace antes de que el stock se acabe, no cuando ya se ha acabado.'),
      BOX('Si se marcó por error', '«Volver atrás» la devuelve a «Lista para enviar» mientras no haya salido.'),
      P('Cuando Amazon termina de recibir, «Cerrar» la deja quieta.'),
    ]),
    S('errores', 'Si algo falla', 'Cuando algo no sale', [
      T([32, 68], ['Lo que pasa', 'Qué hacer'], [
        ['Amazon rechaza el manifiesto entero.', 'Lo más probable es que **Amazon haya cambiado su plantilla**. Pasó en diciembre de 2026: el ERP seguía usando la de antes de junio, a la que le sobraban dos columnas, y Amazon la rechazó. Mientras se arregla, baja la plantilla vacía en el Paso 1 de Amazon («Genera y descarga la plantilla») y en el ERP pulsa «¿Amazon ha cambiado la plantilla? Usa la tuya»: el manifiesto se rellena sobre esa. Y avisa para que se actualice la del ERP.'],
        ['Dice que un SKU no es válido.', 'Comprueba en Seller Central que ese SKU existe en la cuenta y en ese país, y que está en Logística de Amazon. Se arregla la oferta y se vuelve a subir.'],
        ['Más de 1.500 referencias.', 'Amazon no acepta un archivo más largo. Hay que partir el envío en dos.'],
        ['Las referencias o las unidades no coinciden con el ERP.', 'No sigas. Mira si la propuesta cambió después de bajar el manifiesto y bájalo otra vez.'],
        ['El embalaje descuadra.', 'Ver {s:embalaje}.'],
        ['La tarjeta de UPS no encuentra números de seguimiento.', 'Lo copiado no lleva la columna de los números de seguimiento. Vuelve a seleccionar desde el «1» de la primera caja hasta la última dimensión ({s:seguimiento}).'],
        ['A una caja le falta el peso.', 'No se copió entera su fila y el total no la cuenta. Vuelve a copiar la tabla.'],
        ['Faltan los datos de recogida.', 'Se rellenan una vez en la Ficha del cliente ({s:datosups}).'],
        ['UPS no deja elegir hoy.', 'Ya ha pasado su hora límite de ese día. Elige el siguiente y avisa al cliente.'],
        ['UPS no ha pasado.', 'Llama a UPS con el número de confirmación de la recogida y pide que pasen otro día.'],
      ]),
    ]),
    S('repaso', 'Antes de darlo por enviado', 'Lista de comprobación', [
      CHECK([
        'El cliente ha aceptado la propuesta (o ha dado el OK por otra vía) y está aprobada.',
        'Las etiquetas de producto son de la última versión y van en cada unidad.',
        'Las cajas cuadran, ninguna está vacía, todas tienen medidas y peso y ninguna pasa de 23 kg ni de 63,5 cm.',
        'En Seller Central, «SKU listos para enviar» coincide con el manifiesto del ERP.',
        'El embalaje está subido y sin descuadres.',
        'El envío es de paquetes individuales con el transportista asociado (UPS) y los cargos están aceptados.',
        'Las etiquetas de caja están en manos del cliente, y las cajas de más de 15 kg llevan «Carga pesada».',
        'La recogida de UPS está pedida con todos los números de seguimiento, y el cliente sabe qué día pasan.',
        'La remesa está marcada como enviada, con su número FBA.',
      ]),
    ]),
  ]),
]
