import type { Parte } from '../tipos'
import { BLACK, BOX, CAP, CHECK, CITA, COPIAR, FIG, FLOW, H2, KPI, OL, P, PARTE, QA, S, T, UL } from '../dsl'

/**
 * GROWTH: MARCA PRIVADA (21 dic 2026). Dictado por Raúl: crecimiento vertical (vender más del mismo producto, en su país y en otros mercados) y horizontal (catálogo
 * nuevo relacionado o de la tienda, almacén o fábrica del cliente), mejores fotografías, una tienda por país y un escalado a varios meses. El orden de los seis meses y
 * las listas de «está listo» son propuesta nuestra sobre esa idea. Pan-EU (Países Bajos desde el 3 sep 2026, Bélgica desde el 26 feb 2027), de la ayuda de Seller Central.
 */
export const GROWTH_MARCA: Parte[] = [
  PARTE('La idea', 'Dos direcciones para crecer, y cuándo se puede empezar', [
    S('palancas', 'De qué va', 'Vertical y horizontal', [
      P('Gestionar una cuenta es que lo que hay funcione. **Growth** es que haya más. Una cuenta que ya vende bien solo puede crecer en dos direcciones:'),
      FIG('palancasmarca', 'Hacia arriba, el mismo producto vende más. Hacia la derecha, hay más productos.'),
      T([22, 39, 39], ['', 'Vertical', 'Horizontal'], [
        ['Qué es', 'Vender más de lo que ya se vende.', 'Añadir productos al catálogo.'],
        ['Cómo', 'Mejor ficha, mejores fotos, más publicidad que rinda. Y el mismo producto en otros países.', 'Variaciones, complementos y otros productos de la tienda o la fábrica del cliente.'],
        ['Cuánto tarda', 'Semanas en su país. Uno o dos meses en uno nuevo.', 'De 4 a 6 meses, contando la fábrica.'],
        ['Qué cuesta', 'Trabajo y algo de publicidad.', 'Un pedido entero, fotos y un lanzamiento.'],
        ['Qué se arriesga', 'Poco: el producto ya ha demostrado que se vende.', 'Más: puede no gustar.'],
      ]),
      BLACK('Primero hacia arriba', 'Un producto que vende 10 al día en España y no está en Alemania es la venta más barata que hay: está fabricado, tiene fotos y sabemos que gusta. Los productos nuevos se preparan a la vez, porque tardan meses, pero lo que da dinero antes es exprimir lo que ya funciona.'),
      P('Si dudas de si algo es gestión o growth, {m:gestion-y-growth/diferencia|aquí está la diferencia}, con una lista de cada cosa.'),
    ]),
    S('listo', 'Antes de empezar', '¿Está lista la cuenta?', [
      P('Crecer sobre algo que cojea multiplica el problema. Si un producto se queda sin stock cada dos meses en España, en cuatro países se quedará sin stock cuatro veces.'),
      CHECK([
        'El estado de la cuenta está en verde, sin nada abierto.',
        'No hay fichas paradas de los productos que queremos hacer crecer.',
        'El producto gana dinero después de anuncios, con los costes bien puestos.',
        'Hay stock para 45 días y el siguiente pedido a fábrica está encargado o pensado.',
        'Las opiniones son buenas. Ninguna queja que se repita sin arreglar.',
        'Las cinco campañas llevan un tiempo estables, cerca de su ACoS objetivo.',
        'El cliente sabe que crecer cuesta dinero antes de darlo, y está de acuerdo.',
      ]),
      P('Lo que falle se arregla primero. Es gestión, y está en {m:marca-privada/recorrido|el manual de marca privada}.'),
    ]),
  ]),

  PARTE('Vertical: vender más de lo mismo', 'En el país donde ya se vende', [
    S('cuenta', 'La cuenta', 'De dónde salen las ventas', [
      P('Las ventas de un producto son tres números multiplicados: **cuánta gente entra**, **cuánta compra** y **cuánto paga**. Todo lo que hagamos mueve uno de los tres.'),
      KPI([['3.000', 'visitas al mes'], ['8 %', 'compra'], ['25 €', 'por pedido'], ['6.000 €', 'al mes']]),
      P('La **conversión** es de cada 100 visitas a la ficha, cuántas acaban en un pedido. Está en los informes de negocio de Seller Central, por producto, como «porcentaje de sesiones con pedido». En la mayoría de categorías está entre el 5 y el 15 %. Más importante que el número es si sube o baja después de cada cambio.'),
      P('Si entra un 20 % más de gente y la conversión pasa del 8 al 10 %:'),
      KPI([['3.600', 'visitas al mes'], ['10 %', 'compra'], ['25 €', 'por pedido'], ['9.000 €', 'al mes']]),
      P('Son dos mejoras normales, nada espectacular. Juntas son ==un 50 % más==, porque se multiplican.'),
      BLACK('Se empieza por la conversión', 'Traer gente a una ficha que no convence es pagar por clics que se van. Primero se arregla la ficha y luego se sube la publicidad. Al revés sale caro.'),
    ]),
    S('fotos', 'Que compren más', 'Mejores fotografías y mejor ficha', [
      P('Las fotos son lo que más cambia una ficha, y lo que más clientes tienen flojo. En el móvil la gente ve la foto, el precio y las estrellas. El texto casi no se lee.'),
      T([26, 74], ['Foto', 'Qué tiene que contar'], [
        ['1. La principal', 'El producto entero, en fondo blanco, ocupando casi toda la foto. ==Es la que decide el clic.=='],
        ['2. En uso', 'Una persona usándolo en un sitio de verdad.'],
        ['3. Medidas', 'Con cotas, o al lado de algo que todos conocen. Evita la mitad de las devoluciones.'],
        ['4. Lo que lo hace distinto', 'Tres ventajas, con un dibujo y pocas palabras.'],
        ['5. El detalle', 'El material, el cierre, la costura. De cerca.'],
        ['6. Qué viene en la caja', 'Todo, colocado.'],
        ['7. Para quién es', 'O para quién no. Una comparación con los otros de la marca.'],
      ]),
      P('Amazon pone reglas a la primera foto: fondo blanco puro, solo el producto (sin textos ni sellos) y que ocupe al menos el 85 % del cuadro. Todas deberían tener como mínimo 1.000 píxeles por el lado más largo: por debajo, no se puede hacer zoom, y en el móvil la gente amplía mucho. Las demás fotos pueden llevar fondo, textos y dibujos.'),
      P('Los textos de las fotos van **en el idioma de cada país**. Una foto en español en Amazon Alemania dice «esto no es para ti».'),
      H2('Lo demás de la ficha'),
      UL([
        '**Contenido A+**: el bloque con imágenes de la descripción. Gratis con la marca registrada.',
        '**Un vídeo** corto: el producto funcionando. No hace falta que sea de cine.',
        '**El título y los puntos clave**, con las palabras que de verdad venden ({m:marca-privada/seo|la revisión de SEO}).',
        '**Las preguntas que se repiten**, contestadas en la ficha.',
        '**Opiniones.** Con pocas, el programa Vine de Amazon manda unidades a probadores. Cuesta dinero y las opiniones son sinceras: solo se usa con un producto del que estamos seguros.',
      ]),
      BOX('De una en una', 'Un cambio, 21 días y se mide. Amazon tiene además «Gestiona tus experimentos», que enseña dos versiones a la vez y dice cuál vende más. Con productos que tienen muchas visitas es la mejor forma de elegir la foto principal.'),
    ]),
    S('visitas', 'Que entre más gente', 'Marketing y SEO', [
      P('Con la ficha convenciendo, toca que la vea más gente. Por este orden:'),
      OL([
        '**Quitar los topes a lo que ya rinde.** Una campaña con buen ACoS que se queda sin presupuesto a las cinco de la tarde está dejando ventas en la mesa. {m:ppc/presupuesto|Cuándo se sube}.',
        '**Ganar posición en las cinco búsquedas que más venden.** Para eso está la campaña de DOMINIO. {m:ppc/dominio|Cómo funciona}.',
        '**Abrir búsquedas nuevas.** Un Cerebro reciente enseña por dónde venden los rivales y nosotros no.',
        '**Aparecer en las fichas de los rivales**, donde somos mejores o más baratos.',
        '**La marca.** Sponsored Brands y vídeo, cuando hay varios productos. {m:ppc/brands|Brands y Display}.',
      ]),
      CAP('ppc-resultados', 'Los resultados de los cambios, en PPC.', [
        'De todo lo que se cambió, cuánto mejoró y cuánto empeoró.',
        'Las ventas al día, antes y después.',
        'Lo que se dejó de gastar en búsquedas que no venden.',
        'Lo que empeoró, para volver atrás.',
      ]),
      P('Todo esto cuesta dinero antes de traerlo. Por eso se sube de un paso a la vez, mirando que el ACoS de cada campaña siga cerca de su objetivo. Si para vender un 20 % más hay que gastar el doble en anuncios, no es crecer: es comprar ventas.'),
      P('El número que dice si estamos creciendo de verdad es el **TACoS**. Si las ventas suben y el TACoS se mantiene o baja, es crecimiento. Si suben las dos cosas a la vez, estamos comprando ventas. {m:ppc/acos|ACoS y TACoS}.'),
    ]),
    S('valor', 'Que cada pedido valga más', 'Packs, cantidad y promociones', [
      T([28, 72], ['Palanca', 'Cuándo sirve'], [
        ['Un pack de 2 o de 3', 'Lo que se gasta o se usa en más de un sitio. Se envía una vez y se paga la comisión una vez, así que el margen por unidad mejora. Lleva su propio EAN.'],
        ['Descuento por cantidad', 'Para empresas y para quien compra varios. No baja el precio de quien compra uno.'],
        ['Cupón', 'Para un empujón corto: un lanzamiento, una bajada de ventas. La etiqueta verde atrae clics.'],
        ['Suscripción', 'Lo que se repone cada mes. Asegura ventas futuras.'],
        ['Ofertas de Amazon', 'Prime Day, Black Friday. Se piden con semanas y ==se necesita mucho más stock==.'],
        ['Subir el precio', 'Con buenas opiniones y buena posición, a veces cabe. Un 5 % y se mira tres semanas.'],
      ]),
      BOX('Las promociones se avisan', 'Cualquier descuento lo aprueba el cliente, con la cuenta hecha: lo que queda por unidad con el descuento, la comisión y los anuncios. Dos promociones a la vez se suman, y ahí es donde se vende perdiendo.'),
    ]),
    S('tienda', 'La casa de la marca', 'Una tienda por país', [
      P('Con la marca registrada, Amazon deja montar una **tienda**: una página solo con los productos del cliente, sin rivales al lado. Es gratis, y hay que hacer ==una en cada país donde venda==, en su idioma.'),
      UL([
        'Los anuncios de Sponsored Brands pueden llevar a ella.',
        'El nombre de la marca, debajo del título del producto, enlaza ahí.',
        'Quien entra a por uno ve los demás. Con tres productos o más ya merece la pena.',
        'Da sus propios datos: cuánta gente entra, de dónde y qué compra.',
      ]),
      CHECK([
        'Portada con lo que hace la marca, en una frase y una foto.',
        'Los productos que más venden, arriba.',
        'Una página por tipo de producto, si hay más de seis.',
        'Comprobada en el móvil.',
        'Traducida de verdad, con las fotos en ese idioma.',
        'Se repasa cada trimestre: un producto agotado en la portada queda mal.',
      ]),
    ]),
  ]),

  PARTE('Vertical: otros mercados', 'El mismo producto, en más países', [
    S('mercados', 'Adónde ir', 'Qué país primero', [
      P('El producto ya existe y ya gusta. Venderlo en otro país es la palanca con más recorrido, pero ==cada país nuevo es una cuenta nueva que hay que llevar==: su ficha, su publicidad, su stock y sus normas.'),
      T([20, 30, 50], ['Mercado', 'Dificultad', 'Lo que hay que saber'], [
        ['Alemania', 'Media', 'El más grande de la Unión. Comprador exigente: medidas, material y certificados. Pide registro de envases y, según el producto, de aparatos y pilas.'],
        ['Francia', 'Media', 'Se parece mucho a España en gustos. Pide los números de registro de envases y otros residuos.'],
        ['Italia', 'Baja', 'Sensible al precio. Buena para probar.'],
        ['Países Bajos, Bélgica, Polonia, Suecia, Irlanda', 'Baja', 'Pequeños. Se abren cuando los grandes ya van bien, con el mismo stock.'],
        ['Reino Unido', 'Alta', 'Fuera de la Unión: aduana, IVA británico, otra moneda y la marca registrada allí. La mercancía se manda aparte.'],
        ['Estados Unidos', 'Muy alta', 'El más grande del mundo y el más peleado. Otra cuenta, aduana, seguro, otras medidas y otros enchufes. Los anuncios cuestan más.'],
        ['México', 'Alta', 'Crece mucho. Otra cuenta, aduana, fiscalidad propia y normas de etiquetado en español.'],
      ]),
      P('Lo normal es empezar por la Unión Europea, que se hace desde la misma cuenta y con la mercancía de España. Reino Unido, Estados Unidos y México son un proyecto cada uno, y los decide el cliente con el manager.'),
      BOX('Cómo se elige', 'Tres preguntas por país: ¿cuánta gente lo busca allí? (Helium 10 lo dice, cambiando de mercado), ¿a qué precio se vende allí? y ¿cuánto queda con su IVA, su envío y sus anuncios? Se empieza por el que mejor contesta a la tercera, no por el más grande.'),
    ]),
    S('abrir', 'Paso a paso', 'Abrir un país', [
      OL([
        '**La cuenta del margen**, con el IVA de allí, el envío y un precio realista mirando a los rivales de ese país.',
        '**Los papeles.** IVA e impuestos los lleva la gestoría del cliente. Los registros de envases, el manager. Tardan semanas: ==se piden lo primero==.',
        '**Elegir de uno a tres productos.** Los que mejor van en España, no el catálogo entero.',
        '**La ficha, hecha para ese país.** No es traducir: se buscan sus palabras con un Cerebro de allí, y se escribe con ellas.',
        '**Las fotos** con los textos en su idioma, y el A+.',
        '**La mercancía** ({s:enviar}).',
        '**Las cinco campañas**, con los archivos de Helium 10 de ese país.',
        '**La tienda** ({s:tienda}).',
        '**A la vuelta de la mañana.** Desde el primer día, ese país se mira como los demás ({m:marca-privada/paises|cada país es un mundo}).',
      ]),
      BOX('Los impuestos, en dos líneas', 'Cuando un cliente vende a particulares de otros países de la Unión más de 10.000 € al año en total, paga el IVA de cada país de destino; su gestoría suele hacerlo con la ventanilla única (OSS). Y si guarda mercancía en almacenes de otro país, necesita además un número de IVA allí. No lo llevamos nosotros, pero sí avisamos antes de que haga falta.'),
      P('El ACoS de los primeros dos meses será alto. Es un lanzamiento: empieza sin historial y sin opiniones, aunque en España tenga quinientas. {m:ppc/vida|Qué esperar en cada etapa}.'),
      BLACK('Un país cada vez', 'Abrir cuatro a la vez parece ir más rápido. Son cuatro lanzamientos sin que nadie los mire bien. Se abre uno, se estabiliza y se abre el siguiente, que ya sale más fácil.'),
    ]),
    S('enviar', 'La mercancía', 'Desde dónde se envía', [
      T([25, 38, 37], ['Forma', 'Cómo funciona', 'Cuándo'], [
        ['Desde España, con FBA', 'Todo el stock está en España y Amazon lo envía al resto de Europa.', 'Para empezar. No hace falta IVA en otro país por el almacén. Sale algo más caro por envío y tarda más.'],
        ['Programa Paneuropeo', 'Amazon reparte el stock por sus almacenes de varios países.', 'Cuando ya se vende bien fuera. Entrega rápida y tarifa local, pero ==hace falta número de IVA en cada país donde guarde mercancía==.'],
        ['Desde el almacén del cliente', 'Envía él a todos los países.', 'Productos grandes o de poca venta. La entrega es más lenta.'],
        ['Stock allí', 'Se manda un envío a ese país.', 'Reino Unido, Estados Unidos y México. No hay otra buena.'],
      ]),
      P('La primera forma, en Seller Central, se llama **Red de Logística Europea** (EFN). Amazon cobra un poco más por cada pedido que cruza la frontera, pero no hace falta tener stock fuera. Es la manera de probar si un país funciona sin comprometer mercancía allí.'),
      P('Para entrar en el Paneuropeo, el producto tiene que estar a la venta en Alemania, Francia, Italia, España y, desde septiembre de 2026, Países Bajos. Desde el 26 de febrero de 2027, también en Bélgica.'),
      BOX('Más países, más stock', 'Antes de abrir, se rehacen las cuentas del pedido a fábrica. Un país nuevo que funciona vacía el almacén de España, y entonces se caen los dos. {m:marca-privada/fabrica|Los dos relojes}.'),
    ]),
  ]),

  PARTE('Horizontal: más productos', 'Qué añadir, cómo elegirlo y cómo lanzarlo', [
    S('nuevos', 'Qué añadir', 'De lo más cercano a lo más lejano', [
      P('Un producto nuevo es una apuesta. Cuanto más se parezca a lo que ya se vende, más barata sale:'),
      T([25, 40, 35], ['Qué', 'Por qué es fácil', 'Ejemplo: vende una esterilla de yoga'], [
        ['1. Una variación', 'Va en la misma ficha y comparte las opiniones.', 'Otro color, o la versión más gruesa.'],
        ['2. Un pack', 'No hay que fabricar nada nuevo.', 'Esterilla con su bolsa.'],
        ['3. Un complemento', 'Lo compra la misma persona, a veces el mismo día.', 'Bloques, cinta de estirar.'],
        ['4. De la tienda del cliente', 'Ya lo tiene, sabe comprarlo y sabe si se vende.', 'Lo que más sale en su web.'],
        ['5. De la misma fábrica', 'El proveedor ya es de confianza, y viaja en el mismo contenedor.', 'Rodillos de espuma.'],
        ['6. Algo distinto', 'No es fácil. Se empieza de cero.', 'Una lámpara.'],
      ]),
      BLACK('Que tenga relación', 'Quien compra una esterilla vuelve a por los bloques, y no a por una lámpara. Los productos que se relacionan se anuncian juntos, se venden juntos y llenan la tienda de la marca. Por eso se sube por la lista de uno en uno y al 6 no se llega casi nunca.'),
      H2('De dónde salen las ideas'),
      UL([
        '**Las opiniones.** «Ojalá viniera con…» es una idea gratis. Las de los rivales, también.',
        '**Las búsquedas.** En SEO y en PPC salen palabras de cosas que no vendemos y la gente busca.',
        '**«Comprados juntos habitualmente»**, en la ficha del producto.',
        '**El cliente.** Se le pide la lista de lo que más vende en su tienda, y el catálogo de su fábrica.',
      ]),
    ]),
    S('elegir', 'El filtro', 'Cómo se elige', [
      P('Con la lista de ideas se hace una tabla y se puntúa. Si una de estas falla con claridad, se descarta, aunque la idea guste mucho:'),
      T([28, 36, 36], ['Pregunta', 'Buena señal', 'Mala señal'], [
        ['¿Se busca?', 'Varias búsquedas con volumen, todo el año.', 'Una sola palabra, o solo en Navidad.'],
        ['¿Se puede entrar?', 'En la primera página hay productos con pocas opiniones que venden.', 'Todos tienen miles, o son marcas conocidas.'],
        ['¿Queda dinero?', 'El margen aguanta la publicidad de un lanzamiento. {m:ppc/equilibrio|La cuenta}.', 'Solo salen los números si nadie baja el precio.'],
        ['¿Podemos ser mejores?', 'Hay una queja repetida en los rivales que sabemos arreglar.', 'Sería uno igual que los demás.'],
        ['¿Es fácil de enviar?', 'Pequeño, ligero y no se rompe.', 'Grande, frágil o con pilas.'],
        ['¿Pide papeles?', 'Ninguno especial.', 'Juguetes, cosmética, eléctricos o contacto con alimentos: se puede, pero con certificados **antes** de fabricar.'],
        ['¿Es de alguien?', 'No hay marca ni patente.', 'El diseño está registrado. Se deja.'],
      ]),
      P('El análisis lo hacemos nosotros; la decisión es del cliente, y el pedido lo lleva ==el manager responsable de las importaciones a China==.'),
      BOX('Se prueba con poco', 'El primer pedido es el mínimo que acepte la fábrica, o el que se venda en dos o tres meses. Sale algo más caro por unidad y mucho más barato que mil unidades que no se mueven.'),
    ]),
    S('lanzar', 'Que salga bien', 'Lanzar un producto nuevo', [
      FLOW(['Muestra', 'Certificados', 'Pedido corto', 'Ficha y fotos', 'Llega a Amazon', 'Campañas', 'Primeras opiniones']),
      UL([
        'Las fotos se hacen con la **muestra**, mientras se fabrica. Si se espera a que llegue el pedido, se pierde un mes de ventas.',
        'La ficha está terminada y revisada el día que el stock se puede comprar.',
        'Si es una variación, va en la misma ficha que el padre, para que herede las opiniones.',
        'Se cargan el Cerebro y el Grabber y se crean las cinco campañas. {m:marca-privada/ppc|La lista}.',
        'Se anuncia también en la ficha de los productos que ya tenemos. Son la mejor entrada.',
        'A los 90 días se decide: se repone, se corrige o se liquida. ==Se decide con una fecha, no cuando moleste.==',
      ]),
      P('**Corregir** es cambiar algo concreto (la foto principal, el precio, las palabras de las campañas) y darle otros 30 días. **Liquidar** es vender lo que queda aunque sea con menos margen, con un cupón o en Amazon Outlet, para recuperar el dinero y dejar de pagar almacenaje. Lo decide el cliente con la cuenta delante; nosotros le traemos los números.'),
    ]),
  ]),

  PARTE('El plan', 'Varios meses, un paso cada vez', [
    S('meses', 'El calendario', 'Un escalado a seis meses', [
      P('Esto no se hace en un mes, y conviene decírselo así al cliente desde el principio. Es un ejemplo para una cuenta con un par de productos que ya funcionan en España. Se adapta a cada uno:'),
      T([12, 44, 44], ['Mes', 'Vertical', 'Horizontal'], [
        ['1', 'Que la cuenta esté lista ({s:listo}). Fotos nuevas del producto principal.', 'Lista de ideas, con el cliente.'],
        ['2', 'Título, A+ y vídeo, de uno en uno. Se piden los papeles del primer país.', 'Se eligen dos y se piden muestras.'],
        ['3', 'Más presupuesto donde rinde. Tienda de España.', 'Pedido corto del elegido. Fotos con la muestra.'],
        ['4', 'Se abre el primer país, con uno a tres productos.', 'La ficha se deja escrita.'],
        ['5', 'Se estabiliza ese país. Su tienda.', 'Llega la mercancía. Se lanza.'],
        ['6', 'Se mide. Si va bien, segundo país.', 'Se mide a los 60 días. Se prepara el siguiente.'],
      ]),
      P('Fíjate en que el producto nuevo ==se empieza el primer mes aunque se venda en el quinto==. Es el error más común: acordarse de la fábrica cuando ya hace falta.'),
      BLACK('Se para si algo se rompe', 'Si en mitad del plan el producto principal se queda sin stock o la cuenta se pone en ámbar, se para el crecimiento y se arregla. Un país nuevo puede esperar un mes. El producto que paga las facturas, no.'),
    ]),
    S('proponer', 'Al cliente', 'Cómo se propone', [
      P('Crecer es dinero del cliente antes de ser beneficio. La propuesta se hace corta, con cifras y con lo que pasa si sale mal:'),
      COPIAR('Propuesta de crecimiento', [
        'Dónde estamos: [producto] vende [n] al mes en [país] y deja [x] € por unidad después de anuncios.',
        '',
        'Qué proponemos: [abrir Alemania con estos dos productos / añadir el tamaño grande].',
        'Por qué: [allí se busca n veces al mes y los rivales venden a x €].',
        'Qué hace falta: [n] unidades, [papeles], [fotos], [x] € de publicidad al mes durante [n] meses.',
        'Qué esperamos: [n] ventas al mes al tercer mes. Los dos primeros no darán beneficio.',
        'Cómo sabremos si funciona: [ACoS por debajo de x / n ventas al día] el [fecha].',
        'Si no funciona: [la mercancía vuelve a venderse en España / se liquida a x €].',
      ]),
      CITA('Un cliente acepta mejor un plan que tarda seis meses que una promesa que tarda uno.'),
    ]),
    S('medir', '¿Está funcionando?', 'Qué se mide', [
      T([34, 33, 33], ['Qué', 'Está creciendo si…', 'No, si…'], [
        ['Beneficio total, no solo ventas', 'Sube.', 'Suben las ventas y el beneficio se queda igual.'],
        ['TACoS', 'Se mantiene o baja.', 'Sube tres meses seguidos.'],
        ['Conversión tras cambiar la ficha', 'Mejora a los 21 días.', 'Igual o peor: se vuelve atrás.'],
        ['Cuánto pesa el producto principal', 'Baja: hay otros que venden.', 'Sigue siendo el 90 % de todo.'],
        ['Cada país nuevo, al tercer mes', 'Cubre sus propios gastos.', 'Sigue pidiendo dinero. Se corrige o se cierra.'],
        ['Días sin stock', 'Cero.', 'Crecer ha vaciado el almacén.'],
      ]),
      P('Se mira una vez al mes, en el informe mensual, comparando con el mismo mes del año pasado. En una marca con temporada, comparar con el mes anterior engaña.'),
    ]),
    S('repaso', 'Para comprobar', 'Repaso', [
      P('Contesta antes de abrir la respuesta.'),
      QA([
        ['Un cliente quiere vender su producto en Alemania. ¿Es vertical u horizontal?', 'Vertical. Es el mismo producto, en otro mercado.'],
        ['¿Y añadir el mismo producto en azul?', 'Horizontal, pero el más fácil: es una variación y comparte las opiniones.'],
        ['La ficha convierte poco. ¿Subimos el presupuesto?', 'No. Traeríamos más gente a una ficha que no convence. Primero las fotos y el texto.'],
        ['¿Qué es lo primero que se pide al abrir un país?', 'Los papeles: IVA y registros. Tardan semanas y sin ellos no se puede vender.'],
        ['Las ventas suben un 40 % y el TACoS pasa del 10 al 18 %. ¿Estamos creciendo?', 'Estamos comprando ventas. Hay que mirar el beneficio: puede haber bajado.'],
        ['¿Se puede traducir la ficha española y listo?', 'No. Se buscan las palabras que se usan allí. Una traducción literal no aparece en las búsquedas.'],
        ['El cliente quiere abrir cinco países este mes. ¿Qué le dices?', 'Que empecemos por uno, con la cuenta hecha, y que el siguiente salga cuando ese se sostenga.'],
        ['¿Cuándo se empieza a buscar el producto nuevo?', 'Ya. Entre elegir, la muestra, la fábrica y el viaje pasan de 4 a 6 meses.'],
      ], true),
    ]),
  ]),
]
