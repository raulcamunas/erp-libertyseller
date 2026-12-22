import type { Parte } from '../tipos'
import { BLACK, BOX, CAP, CHECK, CITA, COPIAR, FIG, FLOW, OL, P, PARTE, QA, S, T, UL } from '../dsl'

/**
 * GROWTH: ARBITRAJE (21 dic 2026). Dictado por Raúl: vertical (mejorar la Buy Box, precios dinámicos, bajar el coste de compra o de envío —eso lo hace el cliente, pero
 * abre la Buy Box—, más países, pedir acceso a marcas con facturas) y horizontal (pedir catálogos, lo bueno de las marcas que ya trabaja y no compra, marcas nuevas).
 * Los precios del ejemplo salen del motor de la Buy Box (coste 12 €, envío 3,50 €, comisión 15 % + tasa digital 3 %, IVA 21 %, margen mínimo 10 %). Facturas y plazos,
 * de la ayuda de Seller Central. El orden de los meses y los cortes de la tabla de marcas son propuesta nuestra.
 */
export const GROWTH_ARBITRAJE: Parte[] = [
  PARTE('La idea', 'Las mismas dos direcciones, con otras palancas', [
    S('palancas', 'De qué va', 'Vertical y horizontal', [
      P('En arbitraje las direcciones son las mismas que en {m:growth-marca-privada/palancas|marca privada}: vender más de lo que hay, o tener más cosas que vender. Cambian las palancas, porque aquí ==la ficha y la marca no son nuestras==. Lo que podemos mover es el precio, el coste, la entrega y el catálogo.'),
      FIG('palancasarbitraje', 'Hacia arriba, los mismos productos se venden más. Hacia la derecha, hay más productos.'),
      T([20, 40, 40], ['', 'Vertical', 'Horizontal'], [
        ['Qué es', 'Que lo que ya tiene en Amazon venda más.', 'Que haya más cosas en Amazon.'],
        ['Palancas', 'Buy Box, coste de compra, envío, FBA, empresas y más países.', 'Catálogos que aún no hemos subido, productos buenos de sus marcas y marcas nuevas.'],
        ['Quién pone qué', 'Nosotros, el motor y las cuentas. El cliente, la negociación.', 'El cliente, los catálogos y las compras. Nosotros, el análisis y la subida.'],
        ['Cuánto tarda', 'Días o semanas.', 'De semanas a un par de meses, según las autorizaciones.'],
      ]),
      BLACK('En arbitraje se gana por suma', 'Una marca privada crece con un producto que despega. Aquí no despega ninguno: crecen quinientos un poco. Por eso el trabajo es de listas, de filtrar bien y de no subir lo que no se va a vender.'),
      P('Si dudas de si algo es gestión o growth, {m:gestion-y-growth/diferencia|aquí está la diferencia}.'),
    ]),
    S('listo', 'Antes de empezar', '¿Está lista la cuenta?', [
      CHECK([
        'El estado de la cuenta está en verde: envíos a tiempo, pocas cancelaciones, nada de propiedad intelectual abierto.',
        'El stock se sincroniza solo y es de verdad. Con más catálogo, un stock mal puesto son más cancelaciones.',
        'Los costes están puestos y al día.',
        'El motor de la Buy Box lleva unas semanas y se entiende lo que hace ({m:buybox/que|la guía}).',
        'Sabemos qué productos dejan dinero y cuáles no.',
        'El cliente tiene dinero para comprar más, o ya tiene la mercancía parada.',
      ]),
      P('Lo que falte se arregla antes. Está en {m:arbitraje/que|el manual de arbitraje}.'),
    ]),
  ]),

  PARTE('Vertical: vender más de lo que ya tiene', 'Mismos productos, mejor colocados', [
    S('precios', 'La primera palanca', 'Buy Box y precios dinámicos', [
      P('Lo más rápido que se puede hacer. Hay productos que el cliente ya tiene, con stock y con margen, y que no se venden porque la Buy Box es de otro por veinte céntimos. Nadie puede estar cambiando dos mil precios a mano; el motor, sí.'),
      CAP('bb-quehacer', 'Dónde está ese dinero, cada mañana.', [
        'Productos que se pueden ganar con margen y que tienen el dinámico apagado. ==Es lo primero que se mira.==',
        'Productos que ya son nuestros y se están vendiendo más baratos de lo necesario.',
        'Productos sin coste: el motor no puede ayudar.',
        'Los que no son cosa de precio. Suelen ser de entrega.',
        'Lo que ha hecho el motor en 24 horas.',
        'Avisos que necesitan a una persona.',
      ]),
      UL([
        'Se enciende por partes: primero la marca que más vende, y luego las demás.',
        'Se compara la cuenta antes y después: ventas, beneficio y porcentaje de Buy Box, a los 30 días.',
        'Se mira la curva del margen mínimo en **Decisiones**. A veces, bajar del 12 al 10 % abre cien productos; otras, ninguno.',
      ]),
      P('Cómo funciona por dentro y cómo se enciende está en {m:buybox/encender|la guía de la Buy Box}.'),
    ]),
    S('coste', 'La palanca del cliente', 'Comprar mejor', [
      P('Comprar más barato lo hace el cliente, pero ==verlo es cosa nuestra==: somos quienes sabemos qué producto se pierde por un euro. Un euro menos de coste no es un euro más de beneficio; muchas veces es ganar la Buy Box o no ganarla.'),
      P('El **suelo** es el precio más bajo al que el motor está dispuesto a vender: el que deja justo el margen mínimo después de IVA, comisión y envío. Si el rival vende por debajo de nuestro suelo, el motor no le sigue, y ese producto no se vende. Bajar el coste baja el suelo.'),
      P('Un producto que cuesta 12 €, con 3,50 € de envío y un 10 % de margen mínimo. El rival tiene la Buy Box a 25,50 €:'),
      T([34, 20, 22, 24], ['Si…', 'Nuestro suelo', '¿Se gana?', 'Queda por venta'], [
        ['No cambia nada', '26,31 €', 'No', '0 €: no se vende'],
        ['Compra a 11 €', '24,61 €', 'Sí, a 25,49 €', '2,63 € (12,5 %)'],
        ['Envía por 2,90 €', '25,29 €', 'Sí, a 25,49 €', '2,23 € (10,6 %)'],
        ['Las dos cosas', '23,59 €', 'Sí, a 25,49 €', '3,23 € (15,3 %)'],
      ], { fuerte: [3] }),
      P('Sesenta céntimos en el envío cambian un producto que no se vende por uno que sí. Lo que hacemos:'),
      OL([
        'Sacar la lista de los productos que están **bajo nuestro suelo**, en la Buy Box.',
        'Calcular a qué coste se ganarían. Es el precio que hay que pedirle al proveedor.',
        'Ordenarla por lo que se vendería, no por lo que falta.',
        'Pasársela al cliente: veinte líneas, con el coste de hoy y el que haría falta.',
      ]),
      COPIAR('Al cliente, con la lista', [
        'Hola [nombre]:',
        '',
        'Estos [20] productos se venden bien en Amazon y ahora mismo no los estamos ganando por poco.',
        'En la última columna está el precio de compra con el que sí los ganaríamos, manteniendo tu margen.',
        '',
        '¿Puedes ver con [proveedor] si por volumen llega a esos precios? Con que salgan cinco ya se nota.',
        'Si alguno lo consigues, dinos el coste nuevo y lo cambiamos el mismo día.',
      ]),
    ]),
    S('envio', 'La otra mitad del coste', 'Enviar más barato y más rápido', [
      P('Con el envío pasa lo mismo, y tiene una ventaja: ==una tarifa mejor vale para todo el catálogo==, no para un producto.'),
      UL([
        '**Renegociar la tarifa** con Correos, UPS, GLS o quien use. Con más pedidos, hay más que pedir. Se le pasa al cliente el número de paquetes al mes, los pesos y los países.',
        '**Una empresa distinta para cada cosa.** La mejor para España no suele serlo para Alemania, ni la de un sobre para una caja grande.',
        '**El tamaño de la caja.** Muchos productos pagan por volumen. Una caja más pequeña baja el precio sin negociar nada.',
        '**La hora de corte.** Si lo que se pide antes de las 14:00 sale el mismo día, la fecha de entrega que ve el comprador mejora, y Amazon la tiene en cuenta para la Buy Box.',
        '**La plantilla.** Después de mejorar, se cambia en Seller Central. Si no, para Amazon no ha mejorado nada. {m:arbitraje/envios|Los envíos}.',
      ]),
      BOX('El coste nuevo se pone en el ERP', 'Un envío que baja de 3,50 a 2,90 € no cambia nada hasta que se corrige en la contabilidad y en la Buy Box. Hasta entonces, el motor sigue calculando el suelo con el de antes. Lo cambia quien lleve la contabilidad de la cuenta.'),
    ]),
    S('fba', 'La que más se nota', 'Mandar a FBA lo que lo merece', [
      P('En arbitraje, ==FBA es la palanca que más hace crecer una cuenta==. Un producto que ya se vende enviándolo el cliente llega antes, con el envío gratis y con Prime. Gana Buy Box que por precio no ganaría y no gasta horas de almacén.'),
      CAP('bb-fba', 'Por dónde se empieza: el estudio de FBA.', [
        'Lo que se ganaría de más al mes. Es la cifra para proponerlo.',
        'Lo que deja el envío que se propone y en cuántos días se vende.',
        'Cuánto fiarse. Se empieza por los de confianza alta.',
        'La diferencia con lo que gana hoy.',
      ]),
      UL([
        'El primer envío es corto: lo que se vende en 30 días, de los que dicen «Mándalo».',
        'Se mira a las cuatro semanas. Lo que ha funcionado se repone; lo que no, se deja vender y no se repite.',
        'Desde ahí es gestión: que no se quede a cero. {m:arbitraje/fba|FBA en arbitraje}.',
      ]),
      P('Lo que **no** se manda: lo que se vende una vez al mes, lo muy grande, lo que caduca pronto y lo que tiene el margen justo. La tarifa se lo come, y luego se paga almacenaje.'),
    ]),
    S('empresas', 'Un comprador distinto', 'Vender a empresas', [
      P('En Amazon también compran empresas, y compran de diez en diez. A un revendedor le cuesta poco aprovecharlo: ya tiene la mercancía.'),
      UL([
        'Se pone un **precio para empresas** y dos o tres tramos por cantidad: a partir de 3, de 5 y de 10.',
        'Cada tramo lleva su cuenta. Un envío de diez unidades cuesta mucho menos por unidad, y de ahí sale el descuento.',
        'Va bien con consumibles, papelería, limpieza, iluminación, ferretería y repuestos.',
        'Se revisa a mano cuando cambia el coste. ==El motor no toca estos precios.==',
      ]),
      P('Para vender a empresas, la cuenta tiene que estar dada de alta en el programa de Amazon Business, desde Seller Central. Las empresas necesitan **factura con el IVA desglosado** para poder deducirlo: antes de activarlo se comprueba con el cliente cómo va a hacerlas. Sin factura, las compras de empresa acaban en quejas.'),
    ]),
    S('paises', 'El mismo catálogo, más tiendas', 'Abrir más países', [
      P('Un catálogo de dos mil productos que solo está en España tiene cinco o seis mercados sin usar. El almacén es el mismo; cambian el IVA, el envío y los rivales.'),
      T([24, 38, 38], ['País', 'Lo que ayuda', 'Lo que frena'], [
        ['Francia, Italia', 'Cerca, y con precios parecidos.', 'En Francia, los registros de envases y residuos.'],
        ['Alemania', 'El que más vende de Europa.', 'Rivales con envío rápido y registros obligatorios.'],
        ['Países Bajos, Bélgica, Polonia, Suecia, Irlanda', 'Pocos rivales: a veces se gana sin tocar el precio.', 'Se busca menos. Salen los envíos sueltos caros.'],
        ['Reino Unido', 'Mercado grande.', 'Aduana en cada paquete. Pocas veces compensa enviando desde España.'],
      ]),
      P('El orden:'),
      OL([
        '**La cuenta**, país por país, con 20 productos de verdad. {m:arbitraje/paises|El mismo producto deja muy distinto según dónde se venda}.',
        '**La plantilla de envío** de ese país, con precio y plazo reales.',
        '**Los registros de envases y aparatos**, si los pide ese país. Sin ellos, los productos se paran a los pocos días ({m:arbitraje/cumplimiento|las fichas paradas}).',
        '**Las autorizaciones de marca.** ==Son por país==: que una marca esté abierta en España no la abre en Alemania ({s:marcas}).',
        '**Subir solo lo que sale a cuenta.** Copiar el catálogo entero llena el país de productos que se venden perdiendo.',
        '**Encender la Buy Box** en ese país, primero en simulación.',
        '**Mirarlo cada día**, como los demás.',
      ]),
      BOX('Lo que lleva la gestoría', 'Desde un volumen de ventas al resto de Europa, el IVA se paga en el país del comprador, con la ventanilla única (OSS). Si el cliente va a abrir países, que lo hable antes con su gestoría. No le decimos nosotros cómo hacerlo; le decimos que lo pregunte.'),
    ]),
    S('marcas', 'La llave', 'Abrir marcas con facturas', [
      P('Muchas marcas están cerradas: para venderlas, Amazon pide pruebas de que la mercancía es legítima. Quien consigue abrir una marca difícil compite con muy pocos. ==Es de las cosas que más valor tiene en arbitraje==, y casi nadie la trabaja con orden.'),
      FLOW(['Lista de marcas', 'Facturas del cliente', 'Solicitud por país', 'Respuesta en días', 'Subir el catálogo']),
      T([28, 72], ['Qué se le pide al cliente', 'Cómo tiene que ser'], [
        ['Facturas de compra', 'De los últimos 180 días, a nombre de la empresa de la cuenta, con la dirección igual que en Seller Central.'],
        ['Con esos productos', 'Que se lea la marca y la referencia. Un «varios» no sirve.'],
        ['De quien puede venderla', 'El fabricante o un distribuidor. Un tique de tienda o de otro vendedor de Amazon no vale.'],
        ['Una para cada país', 'La que ya se usó en España puede ser rechazada en Francia.'],
        ['Carta de autorización', 'Si la marca la da. Vale más que diez facturas.'],
        ['Sin tocar', 'Se manda tal cual, en PDF. Los precios se pueden tapar; lo demás, no.'],
      ]),
      P('Se lleva en una tabla, una línea por marca y país:'),
      T([22, 16, 22, 40], ['Marca', 'País', 'Estado', 'Qué falta'], [
        ['Marca A', 'España', 'Autorizada', 'Nada. Subir a Francia.'],
        ['Marca A', 'Francia', 'Enviada', 'Esperar. De 2 a 7 días laborables.'],
        ['Marca B', 'España', 'Rechazada', 'La factura no tenía la dirección. Pedir otra.'],
        ['Marca C', 'España', 'Sin pedir', 'El cliente no la ha comprado todavía.'],
      ]),
      BOX('No se insiste con lo mismo', 'Volver a mandar la misma factura da el mismo resultado. Se corrige lo que Amazon ha señalado o se espera a la siguiente compra. El paso a paso, con las pantallas, está en {m:arbitraje/marcas|autorizaciones de marca}.'),
    ]),
  ]),

  PARTE('Horizontal: más productos', 'De dónde salen y cómo se eligen', [
    S('catalogos', 'Lo primero', 'Pedir los catálogos', [
      P('Lo más fácil de vender es lo que el cliente **ya tiene en el almacén y no está en Amazon**. Suele ser más de lo que él mismo cree. Después viene lo que podría comprar mañana a quien ya le vende.'),
      T([10, 34, 56], ['', 'De dónde', 'Por qué en este orden'], [
        ['1', 'Lo que tiene en stock y no está en Amazon', 'Está comprado y pagado. No arriesga nada.'],
        ['2', 'Lo que tiene de sus marcas y se vendía antes', 'Fichas caídas o sin stock. Se recuperan.'],
        ['3', 'El resto del catálogo de sus marcas', 'La relación con el proveedor ya existe, y la marca puede estar autorizada.'],
        ['4', 'Otras marcas del mismo proveedor', 'Se piden en el mismo pedido.'],
        ['5', 'Marcas y proveedores nuevos', 'Hay que abrirlos, y suelen pedir un mínimo.'],
      ]),
      COPIAR('Pedirle los catálogos al cliente', [
        'Hola [nombre]:',
        '',
        'Queremos ampliar lo que vendes en Amazon. Para ver qué merece la pena, necesitamos:',
        '',
        '1. El stock completo de tu almacén, también lo que no está en Amazon.',
        '2. La tarifa de cada proveedor con el que trabajas, aunque no compres todo.',
        '3. Una lista de otras marcas que podrías conseguir.',
        '',
        'En Excel, con el código de barras (EAN) y tu precio de compra sin IVA. Con esas dos columnas ya podemos trabajar.',
        'Te devolvemos la lista con lo que compraríamos, cuánto y lo que dejaría.',
      ]),
      P('El Excel se limpia y se cruza con Amazon como cuenta {m:arbitraje/excel|leer el Excel del cliente}.'),
    ]),
    S('filtrar', 'De miles a unas decenas', 'Qué compramos y qué no', [
      P('Un proveedor manda una tarifa de 8.000 líneas. Salen a cuenta unas pocas, y la gracia está en encontrarlas sin mirar las 8.000:'),
      FLOW(['8.000 líneas', 'Con EAN y precio', 'Están en Amazon', 'Se venden', 'Dejan margen', 'Unas decenas']),
      T([27, 37, 36], ['Filtro', 'Pasa si…', 'Fuera si…'], [
        ['Está en Amazon', 'Hay ficha con ese EAN, y es ese producto.', 'No hay ficha: crearla solo si la marca nos autoriza.'],
        ['Se vende', 'La posición en ventas es buena y lleva meses así. Keepa lo enseña.', 'Vende a rachas, o hace un año que no.'],
        ['Deja dinero', 'Al precio de la Buy Box queda el margen mínimo.', 'Solo sale a cuenta si subiera el precio.'],
        ['Se puede ganar', 'Unos pocos vendedores, con precio estable.', 'Vende Amazon, o el precio lleva meses cayendo.'],
        ['Podemos venderlo', 'La marca está abierta, o podemos abrirla.', 'La marca persigue a los revendedores.'],
      ]),
      P('Cómo se lee cada gráfica de Keepa y dónde se mira cada cosa está en {m:arbitraje/oportunidades|oportunidades} y {m:arbitraje/compensa|¿compensa?}.'),
    ]),
    S('hueco', 'Lo que ya tiene a mano', 'Lo bueno de sus marcas que no vende', [
      P('El cliente trabaja con una marca y compra treinta referencias, las que compra desde siempre. La marca tiene doscientas. ==Puede que las que mejor se venden en Amazon no estén entre las treinta.== Buscarlas es media mañana de trabajo:'),
      OL([
        'Entra en la tienda de la marca en Amazon, o busca su nombre, y ordena por más vendidos.',
        'Quita lo que el cliente ya vende.',
        'Pasa el resto por el filtro de arriba, con la tarifa del proveedor.',
        'Apunta las que quedan: qué son, cuánto se venden al mes, a qué precio, cuánto dejarían y cuántas comprar.',
        'Se lo pasamos al cliente. Lo compra al mismo proveedor, en el pedido que iba a hacer igual.',
      ]),
      BLACK('Hay demanda, falta comprarlo', 'En estos productos la gente ya está buscando y ya está comprando, a otro. No hay que convencer a nadie ni hacer publicidad. Solo hace falta un buen precio de compra y estar allí.'),
    ]),
    S('nuevas', 'Ir a buscarlas', 'Marcas y proveedores nuevos', [
      P('Cuando lo que hay ya está exprimido. Primero se le pregunta al cliente **a qué más puede llegar**: por su sector conoce distribuidores que nosotros no.'),
      T([30, 35, 35], ['Una marca interesa si…', 'Buena señal', 'Mala señal'], [
        ['Tiene demanda', 'Varios productos con ventas todo el año.', 'Uno solo que tira de todos.'],
        ['Hay hueco', 'Pocos vendedores y precio estable.', 'Vende la propia marca, o Amazon.'],
        ['Se puede abrir', 'Pide facturas, y el proveedor las da bien.', '«No reúne los requisitos». No se puede reclamar.'],
        ['El mínimo es razonable', 'Un primer pedido que se vende en dos meses.', 'Piden 5.000 € para empezar.'],
        ['No da problemas', 'Fácil de enviar, sin certificados raros.', 'Muchas devoluciones, o normativa que no podemos justificar.'],
      ]),
      BOX('Primero la autorización, luego el dinero', 'Antes de que el cliente compre 3.000 € de una marca nueva, se comprueba si está abierta en su cuenta. Si está cerrada, se compra lo mínimo que piden para tener una factura válida, se solicita, y se compra el resto cuando la aprueban.'),
    ]),
    S('probar', 'Con cabeza', 'Probar con poco', [
      P('Un producto nuevo es una suposición hasta que se vende. Se compra poco, se mira y se repite lo que funciona.'),
      T([24, 76], ['Cuándo', 'Qué se hace'], [
        ['Primer pedido', 'Pocas unidades de muchas referencias. Lo que se vendería en 30 días.'],
        ['A los 30 días', 'Lo vendido se repone, con más cantidad. Lo que no se ha movido se mira: ¿es el precio, la Buy Box o la demanda?'],
        ['A los 60 días', 'Lo que ya se ha vendido dos veces se estudia para FBA.'],
        ['A los 90 días', 'Lo que no se ha vendido se liquida, y no se vuelve a comprar. Se apunta para no caer otra vez.'],
      ]),
      P('**Liquidar** en arbitraje suele ser una de tres cosas: devolverlo al proveedor si lo acepta, venderlo a precio de coste para recuperar el dinero, o venderlo en lote fuera de Amazon. Lo decide el cliente; nosotros le damos la lista de lo que no se mueve y lo que tiene parado en cada producto.'),
      P('Que falle una parte es normal y no es un problema. El problema es no mirarlo y que el almacén del cliente se vaya llenando de lo que no sale.'),
    ]),
  ]),

  PARTE('El plan', 'Varios meses, un paso cada vez', [
    S('meses', 'El calendario', 'Un escalado a seis meses', [
      P('Un ejemplo para una cuenta con el catálogo ya subido en España. Se adapta a cada cliente:'),
      T([12, 44, 44], ['Mes', 'Vertical', 'Horizontal'], [
        ['1', 'Costes al día. Motor de la Buy Box en simulación y, cuando esté claro, activo.', 'Se piden los catálogos y el stock completo.'],
        ['2', 'Lista de «a este coste, se gana». Tarifas de envío.', 'Se sube lo que ya estaba en el almacén.'],
        ['3', 'Primer envío a FBA, corto. Precios para empresas.', 'Lo bueno de las marcas que ya trabaja.'],
        ['4', 'Se abre el primer país. Autorizaciones de ese país.', 'Se repone lo que ha funcionado y se liquida lo que no.'],
        ['5', 'Se repone FBA y se amplía. Buy Box en el país nuevo.', 'Dos o tres marcas nuevas, con pedido mínimo.'],
        ['6', 'Se mide. Si va bien, segundo país.', 'Se mide marca por marca.'],
      ]),
      BLACK('Más catálogo, más vigilancia', 'Pasar de 500 a 3.000 productos multiplica por seis las fichas que se caen, los costes que caducan y los stocks que no cuadran. Si la vuelta de la mañana no da, no se sube más hasta que dé.'),
    ]),
    S('proponer', 'Al cliente', 'Cómo se propone', [
      P('A un cliente de arbitraje se le enseña la cuenta por unidad. Entiende de compras: con eso decide rápido.'),
      COPIAR('Propuesta de compra', [
        'Hemos revisado [la tarifa de la marca X]: de [n] productos, compraríamos [n].',
        '',
        'La lista va adjunta, con lo que cuesta, a cuánto se vende hoy y lo que deja cada uno.',
        'Compra total: [x] €. Vendido todo, dejaría [x] € después de comisiones, envío e IVA.',
        'Se vendería en unos [n] días al ritmo de los últimos meses.',
        '',
        'Lo que puede pasar: que entren más vendedores y baje el precio. Por eso empezamos con pocas unidades de cada uno.',
        'Si te parece bien, dinos cuándo llega y lo dejamos subido para ese día.',
      ]),
      CITA('No le proponemos marcas. Le proponemos una compra, con su cuenta hecha.'),
    ]),
    S('medir', '¿Está funcionando?', 'Qué se mide', [
      T([36, 32, 32], ['Qué', 'Está creciendo si…', 'No, si…'], [
        ['Beneficio total', 'Sube.', 'Suben las ventas y el beneficio no.'],
        ['Productos que venden algo al mes', 'Cada vez más.', 'Hay más productos subidos y venden los mismos.'],
        ['Porcentaje de Buy Box', 'Se mantiene con más catálogo.', 'Baja: se está subiendo lo que no se puede ganar.'],
        ['Marcas y países abiertos', 'Uno o dos más cada mes.', 'Llevan un mes «enviadas» y nadie las mira.'],
        ['Dinero parado en stock', 'Se vende en menos de 60 días.', 'Crece más rápido que las ventas.'],
        ['Cancelaciones y retrasos', 'Igual que antes.', 'Suben. Se para y se arregla.'],
      ]),
      P('Se mira una vez al mes, en el informe mensual, y se compara con el mismo mes del año pasado si la cuenta tiene temporada (iluminación en invierno, jardín en primavera). Para el beneficio se usa **Contabilidad Amazon**, con los costes al día: las ventas solas no dicen si se ha ganado dinero.'),
    ]),
    S('repaso', 'Para comprobar', 'Repaso', [
      P('Contesta antes de abrir la respuesta.'),
      QA([
        ['¿Encender los precios dinámicos es vertical u horizontal?', 'Vertical. Son los mismos productos vendiendo más. Encenderlos es growth; revisarlos cada día es gestión.'],
        ['El cliente consigue comprar un producto un euro más barato. ¿Por qué nos importa tanto?', 'Porque baja el suelo. Puede ser la diferencia entre no venderlo y tener la Buy Box.'],
        ['Una marca está autorizada en España. ¿Se puede vender en Italia?', 'No necesariamente. La autorización es de cada país. Se solicita también allí.'],
        ['¿Qué se sube primero, lo que tiene parado en el almacén o una marca nueva?', 'Lo que tiene parado. Ya está pagado.'],
        ['El proveedor manda 8.000 referencias. ¿Las subimos todas y vemos cuáles se venden?', 'No. Cada una puede caerse, venderse perdiendo o sin stock. Se filtra y se sube lo que pasa.'],
        ['¿Cuántas unidades se compran de un producto nuevo?', 'Las de unos 30 días. Si funciona, se repone con más.'],
        ['El cliente quiere comprar 4.000 € de una marca que está cerrada en su cuenta. ¿Qué le dices?', 'Que compre lo mínimo para tener una factura válida, pedimos la autorización y compra el resto cuando la den.'],
        ['Hay el doble de productos subidos y las mismas ventas. ¿Hemos crecido?', 'No. Hay más trabajo para lo mismo. Hay que revisar el filtro.'],
      ], true),
    ]),
  ]),
]
