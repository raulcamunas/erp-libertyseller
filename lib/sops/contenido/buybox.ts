import type { Parte } from '../tipos'
import { BLACK, BOX, CAP, CHECK, CITA, COPIAR, FLOW, H2, OL, P, PARTE, QA, S, T, UL } from '../dsl'

/**
 * GUÍA DE LA BUY BOX (21 dic 2026). La pidió Raúl: «algo sencillo de cómo funciona el motor… en qué se fija para subir y bajar… cómo traquea la competencia… cómo se
 * activa, cómo se desactiva, qué tienes que tener en cuenta y una revisión diaria». Todo lo del motor sale de lib/buybox/motor.ts, puesta-en-marcha.ts y
 * estudio-fba.ts (REGLAS_POR_DEFECTO): si cambia un número allí, se cambia aquí. Los precios del ejemplo los da el propio motor. Lo de Amazon, de su ayuda
 * («Cómo convertirte en la oferta destacada») leída ese día. La guía corta que va dentro del módulo (lib/buybox/guia.ts) es otra cosa: ahí están las novedades.
 */
export const BUYBOX: Parte[] = [
  PARTE('Qué es la Buy Box', 'Antes del motor, el botón', [
    S('que', 'De qué va', 'El botón de comprar', [
      P('Cuando varios venden el mismo producto en Amazon, comparten la ficha. Pero el botón de «Añadir a la cesta» lleva a **uno solo**. Ese sitio es la Buy Box. Amazon la llama «oferta destacada».'),
      P('Los demás siguen ahí, en una lista que casi nadie abre. Por eso ==quien tiene la Buy Box se lleva casi todas las ventas==, y quien la pierde deja de vender aunque tenga stock y buen precio. También se quedan sin salir los anuncios de ese producto.'),
      UL([
        'Es **de cada producto y de cada país**. Se puede tener en España y no en Francia.',
        '**Va cambiando.** Puede pasar de uno a otro varias veces al día, o repartirse entre dos.',
        'A dos compradores distintos les puede salir un vendedor distinto, según dónde vivan o si tienen Prime.',
        'A veces **no la tiene nadie**: Amazon cree que ninguna oferta es buena.',
      ]),
      P('En una marca privada el cliente está solo y debería tenerla siempre ({m:marca-privada/ventas|qué hacer si la pierde}). Donde hay que pelearla cada día es en {m:arbitraje/que|el arbitraje}, y para eso está nuestro motor.'),
    ]),
    S('amazon', 'Las reglas', 'En qué se fija Amazon', [
      T([32, 68], ['Lo que cuenta', 'Qué quiere decir'], [
        ['El precio total', 'Producto **más envío**. 24 € con 6 € de envío son 30 €.'],
        ['Que el envío sea gratis', 'Amazon prefiere 40 € con envío gratis a 35 € más 5 € de envío, aunque sumen lo mismo.'],
        ['La fecha de entrega', 'Cuanto antes llegue y más seguro sea, mejor.'],
        ['Cómo cumple el vendedor', 'Pedidos atrasados, cancelaciones, quejas y cargos devueltos.'],
        ['El stock', 'Que haya, y que no se acabe a cada rato.'],
      ]),
      H2('Y en qué no'),
      UL([
        '**Las estrellas y las opiniones del producto.** Son de la ficha, no del vendedor.',
        '**Usar FBA, por sí solo.** Si todo lo demás es igual, da lo mismo. Ayuda porque entrega antes, con envío gratis.',
        '**Lo que se gasta en publicidad.**',
      ]),
      BLACK('Bajar el precio no siempre la trae', 'Si ya somos los más baratos y la tiene otro, el problema es el envío, la entrega o la cuenta. Bajar otro euro solo sirve para ganar menos. El motor lo sabe y no lo hace. Nosotros tampoco.'),
    ]),
  ]),

  PARTE('El motor por dentro', 'Qué mira, qué calcula y qué hace con el precio', [
    S('idea', 'En una frase', 'Qué hace el motor', [
      P('Mira quién tiene la Buy Box y a qué precio, calcula cuánto nos quedaría si la ganáramos y ==pone el precio más alto con el que se gana==, sin bajar nunca del margen mínimo.'),
      FLOW(['Lee Amazon', 'Calcula el margen', 'Decide', 'Cambia el precio', 'Lo apunta']),
      P('Lo hace con cada producto y cada país por separado, todo el día. De cada producto sale una sola decisión: **este precio, o dejarlo como está**. Y siempre dice por qué.'),
      T([46, 54], ['El producto…', 'Se vuelve a mirar'], [
        ['Está en dinámico y la Buy Box la tiene otro', 'Cada 5 minutos.'],
        ['Está en dinámico y la tenemos', 'Cada 15 minutos.'],
        ['Solo se vigila', 'Cada hora.'],
        ['No tiene stock', 'Cada 6 horas.'],
      ]),
      P('**Dinámico** quiere decir que el motor puede mover su precio. Un producto que no está en dinámico se lee, pero su precio no lo toca nadie.'),
    ]),
    S('margen', 'Lo primero', 'Lo que queda en cada venta', [
      P('Antes de mover nada, el motor hace la cuenta del dinero. Es la misma que harías tú con una calculadora. Este es el producto que vamos a seguir en toda la guía:'),
      CAP('bb-margen', 'La cuenta, en la ficha del producto.', [
        'El precio de hoy (32,90 €) y el que ganaría la Buy Box (29,89 €).',
        'El IVA de ese país.',
        'La comisión de Amazon, la de verdad de esa categoría.',
        'Lo que cuesta mandarlo. Si lo envía Amazon, aquí sale 0 y se cuenta la tarifa FBA.',
        '**Lo que queda.** Hoy, 6,61 €. Ganando la Buy Box, 4,58 €.',
      ]),
      P('El porcentaje de margen se calcula sobre el precio **sin IVA**: 4,58 € son un 18,6 %.'),
      BOX('Sin coste no hay motor', 'Si falta el coste de compra, el motor no puede saber si gana o pierde, y no toca el precio. Un coste equivocado es peor: trabajará muy bien con un número falso. Los costes se ponen en Contabilidad Amazon.'),
    ]),
    S('suelo', 'Los límites', 'El suelo y el techo', [
      P('Cada producto tiene dos topes, y el motor se mueve entre ellos.'),
      T([20, 46, 34], ['', 'Qué es', 'En el ejemplo'], [
        ['**Suelo**', 'El precio con el que queda justo el margen mínimo. ==Nunca se vende por debajo.==', 'Con un 10 % de mínimo, **26,31 €**.'],
        ['**Techo**', 'Hasta dónde puede subir: un 25 % por encima del precio más alto entre el nuestro, la Buy Box y lo que ha llegado a valer en 30 días.', '**41,13 €**.'],
      ]),
      P('El margen mínimo es la decisión más importante de todas, porque mueve el suelo entero:'),
      T([34, 33, 33], ['Margen mínimo', 'Suelo', '¿Gana al rival de 29,90 €?'], [
        ['6 %', '24,91 €', 'Sí'],
        ['10 %', '26,31 €', 'Sí'],
        ['15 %', '28,29 €', 'Sí'],
        ['20 %', '30,60 €', 'No: el suelo queda por encima'],
      ]),
      P('También se puede poner en euros («que deje al menos 3 € por unidad»), para toda la cuenta o para un producto. Lo que se ponga en un producto manda sobre lo de la cuenta, y los euros mandan sobre el porcentaje.'),
    ]),
    S('baja', 'Para ganarla', 'Cuándo baja el precio', [
      P('Baja cuando se cumplen las tres cosas: **la tiene otro**, **se puede ganar bajando** y **el precio que hace falta está por encima del suelo**.'),
      P('En el ejemplo: vendemos a 32,90 € y un rival la tiene a 29,90 €. El motor pone ==29,89 €==, un céntimo menos, y la cuenta sale: 4,58 € por venta. En el registro escribe «Se baja a lo justo para ganar la Buy Box».'),
      H2('¿De dónde sale el precio para ganar?'),
      T([26, 74], ['', 'Cómo es'], [
        ['El que da Amazon', 'A veces Amazon dice a qué precio nos daría la Buy Box. En el ERP lleva la marca «Amazon» y se llama **FOEP**. Es el mejor dato, y solo se usa si es de hace menos de 45 minutos.'],
        ['El estimado', 'Si Amazon no lo dice, se calcula: lo que cuesta la Buy Box puesta en casa, menos un céntimo, menos nuestro envío.'],
      ]),
      H2('Si no llega'),
      P('El mismo producto, con el rival a 23,50 €. Para ganarle habría que poner 23,49 €, por debajo del suelo de 26,31 €. El motor **no baja**. Deja el precio como está y lo apunta. Perder esa Buy Box es lo correcto: ganarla costaría dinero en cada venta.'),
      CAP('bb-productos', 'Los productos, uno a uno.', [
        'Quién tiene la Buy Box, a qué precio y cuánto más caros vamos.',
        '**Para ganar:** el precio que hace falta y, debajo, lo que dejaría.',
        'El margen de hoy.',
        'El suelo y el techo. «Auto» es que los calcula el motor.',
        'La estrategia ({s:estrategias}).',
        'El interruptor del dinámico.',
        'Lo último que ha hecho y por qué.',
      ]),
    ]),
    S('sube', 'Para no regalar', 'Cuándo sube el precio', [
      P('Ganar la Buy Box es la mitad. La otra mitad es ==no venderla más barata de lo necesario==. Cuando es nuestra, el motor prueba a subir poco a poco:'),
      UL([
        'Solo sube **si tenemos la Buy Box**. Sin ella, subir no la trae.',
        'De **2 en 2 %**, y espera al menos 45 minutos entre una subida y otra.',
        'Como mucho, un **10 % en el día**.',
        'Si al subir la perdemos, baja para recuperarla y ==ese día no vuelve a intentarlo==.',
        'Se queda justo por debajo del siguiente rival, o donde Amazon dice que nos la mantiene.',
      ]),
      P('En el ejemplo: la tenemos a 27,50 € y Amazon dice que aguantaría hasta 29,40 €. El motor sube a **28,05 €**, y en un rato volverá a mirar.'),
      BOX('La excepción: por debajo del suelo', 'Si el precio está más bajo que el suelo, porque alguien lo cambió o porque ha subido el coste, el motor lo sube al suelo **de golpe**, tenga o no la Buy Box. Por eso, al corregir los costes de una cuenta activa, algunos precios saltan. Es lo que tiene que pasar.'),
      P('Si vendemos nosotros solos, no sube por su cuenta: no hay nadie con quien comparar, y un salto grande puede hacer que Amazon quite el botón.'),
    ]),
    S('quieto', 'A veces, nada', 'Cuándo no hace nada', [
      P('Un motor quieto no está roto. La mayoría de las veces, no tocar es lo correcto. Lo que dice y lo que significa:'),
      T([36, 38, 26], ['Lo que ves', 'Qué pasa', '¿Haces algo?'], [
        ['No es el precio', 'Ya somos los más baratos y la tiene otro, o nadie.', 'Sí. {s:sintomas}'],
        ['Bajo nuestro suelo', 'Ganarla sería perder dinero.', 'Solo si se puede comprar más barato.'],
        ['Se la reparte', 'Amazon la va turnando con un rival casi igual. Bajar solo haría que bajara él también.', 'No.'],
        ['Sin coste', 'No puede calcular el suelo.', 'Sí: pon el coste.'],
        ['Sin stock', 'No hay nada que vender.', 'Reponer.'],
        ['Datos raros', 'Un coste o un precio que no cuadra: por ejemplo, un coste de 1 € en algo que vale 80 €.', 'Sí: revísalo.'],
        ['Precio de Amazon', 'Lo está moviendo la herramienta «Automatizar precios» de Seller Central.', 'Sí: quítala con el botón «Amazon».'],
        ['Esperando', 'Acaba de cambiar el precio y Amazon tarda en enseñarlo.', 'No. Puede tardar más de una hora.'],
      ]),
    ]),
    S('frenos', 'Los seguros', 'Los frenos', [
      P('Un programa que cambia precios solo da respeto, y con razón. Por eso lleva frenos que mandan sobre todo lo demás:'),
      T([44, 56], ['El freno', 'Para qué'], [
        ['Nunca por debajo del suelo', 'No se vende perdiendo, pase lo que pase.'],
        ['Un cambio cada 10 minutos, como mucho', 'Para dar tiempo a ver el efecto.'],
        ['Bajadas de hasta un 15 % de golpe', 'Si hace falta más, va por pasos.'],
        ['6 bajadas y un 25 % al día, como mucho', 'Corta las guerras de precios: a la sexta se para hasta mañana.'],
        ['Amazon recibe el suelo y el techo', 'Si por un error saliera un precio imposible, Amazon lo rechaza.'],
        ['Si Amazon rechaza cinco cambios seguidos', 'El motor se para media hora y avisa.'],
        ['Con datos raros no escribe', 'Prefiere quedarse quieto a equivocarse.'],
      ]),
      BOX('Las guerras de precios', 'Si nosotros bajamos un céntimo y el rival baja otro, en una tarde los dos están vendiendo casi gratis. El suelo, el tope de bajadas y el margen mínimo están para que esa tarde la pierda él.'),
    ]),
    S('rivales', 'La competencia', 'Cómo sigue a los rivales', [
      P('Cada vez que lee un producto, apunta quién más lo vende, a qué precio, con qué envío y quién tiene la Buy Box. Con eso va sabiendo cómo es cada rival. Está en la pestaña **Competencia**:'),
      CAP('bb-competencia', 'Los rivales de la cuenta.', [
        'Sus valoraciones como vendedor.',
        '**Ahora:** en cuántos productos nos está quitando la Buy Box.',
        '**Ganables:** cuántos de esos se le pueden quitar con margen, y cuánto dejarían.',
        'Si vende más caro o más barato que nosotros, de media.',
        '**Reacciones:** las veces que ha bajado justo después de que bajáramos.',
        'Su costumbre, en una frase.',
      ]),
      H2('Los tipos de rival'),
      T([30, 36, 34], ['Cómo es', 'Cómo se nota', 'Qué conviene'], [
        ['Tiene un programa como el nuestro', 'Tres reacciones o más. Baja a los pocos minutos.', 'No pelear el céntimo. El motor se reparte la Buy Box o espera a que suba.'],
        ['Precio fijo', 'Lleva semanas sin moverse.', 'Se le gana una vez y se queda ganado.'],
        ['Usa los almacenes de Amazon', 'Canal «FBA».', 'Entrega antes. Mira si compensa mandar ese producto a FBA ({s:fba}).'],
        ['Está liquidando', 'Precio muy bajo y pocas unidades.', 'Esperar. Se acaba en unos días.'],
        ['Es Amazon', 'Vende Amazon.', 'No se compite. El motor no baja, si está activado en Ajustes.'],
      ]),
    ]),
  ]),

  PARTE('Encender, ajustar y apagar', 'Cómo se pone en marcha y cómo se para', [
    S('condiciones', 'Antes', 'Qué necesita un producto', [
      P('No se puede poner en dinámico cualquier cosa. El ERP no deja encenderlo si falta algo de esto, y dice qué:'),
      CHECK([
        'Tiene una oferta activa en ese país.',
        'Tiene stock.',
        'Tiene el coste de compra puesto.',
        'El motor ya ha leído su precio y las comisiones de Amazon.',
        'Si es de FBA, se conoce su tarifa.',
        'Los datos no son raros.',
        'No lo está moviendo ya «Automatizar precios» de Amazon.',
      ]),
      BOX('Dos motores en el mismo producto, nunca', 'Si Amazon y nosotros movemos el mismo precio, se pisan todo el día. El botón «Amazon» de la lista le quita la regla y, cuando está comprobado, enciende el nuestro.'),
    ]),
    S('encender', 'Paso a paso', 'Cómo se enciende', [
      P('Entre vigilar y mover precios hay varios pasos a propósito. ==Encender el motor en una cuenta lo decide el manager==; tú lo dejas preparado.'),
      OL([
        '**Vigilar.** Se eligen los países y se pulsa «Empezar a vigilar». Lee, pero no cambia ningún precio.',
        '**Costes.** Se ponen los que faltan. Es lo que más tarda, y lo que decide si sale bien.',
        '**Datos raros.** Se revisan uno a uno. Suele haber costes por caja en vez de por unidad.',
        '**Perfil.** Se elige cómo competir ({s:estrategias}). Para empezar, prudente o equilibrado.',
        '**Simular.** Unos días en «Simulación: solo apunta». El Registro enseña qué habría hecho.',
        '**Revisar.** ¿Los precios que propone tienen sentido? Se miran veinte, con el cliente si hace falta.',
        '**Activar.** Se pasa a «Activo: cambia precios» y se encienden los productos: uno a uno, una marca entera o todos los que estén en pantalla.',
      ]),
      CAP('bb-marcha', 'La puesta en marcha de una cuenta nueva.', [
        'Lo que falta para poder seguir. Se va tachando.',
        'Prudente: pide más margen y se mueve menos.',
        'Equilibrado: el normal.',
        'Agresivo: casi sin margen, para ganar a toda costa.',
        'Si se activa, cada producto al que se le ponga el coste se enciende solo.',
        'Este botón solo lee. No cambia ningún precio.',
      ]),
      COPIAR('Contárselo al cliente antes de activar', [
        'A partir del [día] vamos a activar los precios dinámicos en [marcas o países].',
        '',
        'El precio de esos productos subirá y bajará solo a lo largo del día para ganar el botón de comprar.',
        'Nunca bajará del margen que hemos acordado: [10 %] después de coste, comisión, envío e IVA.',
        'Para que salga bien, necesitamos que nos avises si cambia lo que te cuesta un producto.',
        'Si quieres que alguno se quede con un precio fijo, dinos cuál y lo sacamos.',
      ]),
    ]),
    S('ajustes', 'Los mandos', 'Los ajustes que importan', [
      P('Hay muchos, pero casi todos están bien como vienen. Estos son los que hay que entender:'),
      CAP('bb-ajustes', 'Ajustes de la cuenta.', [
        'Vigilar: leer Amazon. Si se apaga, se para todo.',
        '**Activo o simulación.** Lo que decide si cambia precios de verdad.',
        'Los países. Cada uno tiene su propia Buy Box.',
        'El margen mínimo de la cuenta.',
        'O una ganancia mínima en euros. Si se pone, manda sobre el porcentaje.',
        'Cuánto puede bajar de una vez.',
        'Qué hacer si para ganar hay que bajar del suelo: dejar el precio como está o quedarse justo en el suelo.',
      ]),
      BOX('Los ajustes no se tocan por un producto', 'Si uno necesita otro margen, se le pone en su ficha. Cambiar el de la cuenta mueve el suelo de todos a la vez, y con él cientos de precios.'),
    ]),
    S('estrategias', 'El carácter', 'Perfiles y estrategias', [
      P('El **perfil** es de la cuenta entera. Es el punto de partida:'),
      T([22, 26, 26, 26], ['', 'Prudente', 'Equilibrado', 'Agresivo'], [
        ['Margen mínimo', '15 %', '10 %', '6 %'],
        ['Bajada de golpe', 'hasta un 8 %', 'hasta un 15 %', 'hasta un 20 %'],
        ['Bajadas al día', '4', '6', '10'],
        ['Entre cambios', '20 minutos', '10 minutos', '5 minutos'],
        ['Para qué', 'Empezar, o productos delicados.', 'Lo normal.', 'Limpiar stock o entrar en una marca.'],
      ]),
      P('La **estrategia** es de cada producto:'),
      T([28, 72], ['Estrategia', 'Qué hace'], [
        ['Ganar y subir', 'Baja lo justo para ganarla y luego sube despacio. **La de casi siempre.**'],
        ['Agresiva', 'Se pone un poco más abajo que lo justo. Para stock que hay que mover.'],
        ['Igualar', 'Va al mismo precio que la Buy Box, sin quedar por debajo, y no sube cuando la gana. Cuando no conviene empezar una guerra.'],
        ['Solo subir', 'No baja nunca. Para productos que ya son nuestros.'],
        ['Proteger margen', 'Pide el doble del margen mínimo. Para lo que da mucho dinero por venta.'],
      ]),
    ]),
    S('apagar', 'Pararlo', 'Cómo se apaga', [
      P('Hay tres formas, de menos a más:'),
      T([32, 34, 34], ['Qué quieres', 'Qué se hace', 'Qué pasa después'], [
        ['Que un producto tenga un precio fijo', 'Se apaga su dinámico y se pone el precio.', 'El motor lo sigue leyendo, pero no lo toca. Lo apagado a mano no se vuelve a encender solo.'],
        ['Parar una marca o una lista', 'Se marcan y «Apagar».', 'Se quedan en el precio que tenían.'],
        ['Parar la cuenta entera', 'Ajustes › **Simulación**.', 'Deja de cambiar precios al momento. Sigue leyendo y apuntando.'],
      ]),
      BLACK('Cambiar el precio en Seller Central no lo apaga', 'El motor verá el precio nuevo y, si no es el que toca, lo volverá a mover. Si un cliente dice «lo he puesto a 35 y se me cambia solo», es esto. Primero se apaga el dinámico de ese producto y luego se pone el precio.'),
      P('Al apagar, los precios no vuelven a los de antes: se quedan donde estén. Si hay que volver a los de hace un mes, hacen falta esos precios.'),
    ]),
  ]),

  PARTE('El día a día', 'Se enciende y trabaja solo, pero se le echa un ojo', [
    S('pantallas', 'Dónde está cada cosa', 'Las pestañas', [
      T([22, 78], ['Pestaña', 'Para qué se usa'], [
        ['**Hoy**', 'La que se abre cada mañana. Cuántas tenemos, dónde está cada producto, qué hacer y qué ha hecho el motor.'],
        ['**Decisiones**', 'Lo mismo, agrupado por lo que se puede hacer. Y la curva de «¿y si cambio el margen mínimo?».'],
        ['**Productos**', 'La lista entera, con filtros. Aquí se encienden y se apagan. Al pulsar uno se abre su ficha.'],
        ['**FBA o FBM**', 'Qué productos ganarían más si los enviara Amazon.'],
        ['**Competencia**', 'Los rivales, uno a uno.'],
        ['**Registro**', 'Todo lo que ha pasado, con la hora y el porqué. ==Aquí se contesta a «¿por qué ha cambiado este precio?».=='],
        ['**Ajustes**', 'Los mandos. No se tocan sin hablarlo.'],
      ]),
      P('El botón **Guía**, arriba a la derecha, cuenta las novedades del módulo.'),
    ]),
    S('diaria', 'Cinco minutos', 'La revisión diaria', [
      P('El motor no necesita que nadie le lleve la mano. Lo que hay que mirar es si **tiene lo que necesita** y si hay algo que él no puede arreglar.'),
      CAP('bb-hoy', '1. El resumen.', [
        'El porcentaje de productos en los que tenemos la Buy Box.',
        'Los que están en dinámico. Si baja de golpe, alguien los ha apagado.',
        'La línea de 30 días. Lo que importa es hacia dónde va.',
        'Las nuestras.',
        'Las que se ganan bajando. El motor está en ello.',
        'No es el precio: te toca a ti ({s:sintomas}).',
        'Bajo nuestro suelo: se deja, o se compra mejor.',
        'Sin coste: te toca a ti.',
      ]),
      CAP('bb-quehacer', '2. Qué hacer hoy, y si el motor va bien.', [
        'Se pueden ganar y tienen el dinámico apagado. ¿Hay algún motivo? Si no, se encienden.',
        'Se puede subir. El motor lo hará en los que lleva.',
        'Costes que faltan.',
        'Las que no son cosa de precio.',
        'Los cambios de las últimas 24 horas. **Si pone 0 y hay productos en dinámico, algo pasa.**',
        'Si hay algo que necesita a una persona, sale aquí.',
      ]),
      CAP('bb-registro', '3. El registro, por encima.', [
        'Ganadas y perdidas. Lo normal es que haya de las dos.',
        'Los filtros. «Fallos» es el que se mira.',
        'De qué precio a qué precio.',
        'El motivo, escrito.',
        'Una perdida no es un problema. Diez seguidas del mismo rival, sí.',
      ]),
      CHECK([
        'La última lectura es de hace unos minutos.',
        'El motor ha hecho cambios en las últimas 24 horas.',
        'No hay fallos en el Registro, o sé de qué son.',
        'No hay productos nuevos sin coste.',
        'He abierto los de «No es el precio» que más venden.',
        'El porcentaje no se ha desplomado desde ayer, en ningún país.',
      ]),
      P('Una vez por semana, con más calma: la pestaña **Competencia** (¿hay alguien nuevo?), **FBA o FBM** (¿hay algo que mandar?) y los productos que llevan días en su suelo, para decírselo al cliente.'),
    ]),
    S('sintomas', 'Si algo no cuadra', 'Del síntoma a qué hacer', [
      T([34, 66], ['Qué ves', 'Qué miras y qué haces'], [
        ['Somos los más baratos y no la tenemos', 'Abre la ficha en Amazon, en ese país. ¿Sale nuestra oferta? Si no, la plantilla de envío no llega allí o el producto está parado. Si sale, compara la fecha de entrega con la del que la tiene: ahí suele estar.'],
        ['No la tiene nadie', 'El precio está muy por encima de lo que Amazon considera normal, o la ficha tiene un problema. Se mira «Estado de los precios» en Seller Central.'],
        ['Un producto se vende con pérdidas', 'Es el coste, el envío o el IVA mal puestos, no el motor. Se corrige el dato y el suelo se arregla solo.'],
        ['El precio cambia solo y no es el motor', 'En el Registro no sale nada. Puede ser «Automatizar precios», la copia automática desde España ({m:arbitraje/desconectar|cómo se quita}) o alguien a mano.'],
        ['El motor no ha hecho nada en todo el día', '¿Está en simulación? ¿Hay algún aviso en Hoy? Si no, se avisa al manager.'],
        ['El porcentaje ha caído de golpe', 'Primero, si hay stock y si la cuenta ha empeorado en envíos. Después, si ha entrado un rival nuevo.'],
        ['El cliente dice que vendemos muy barato', 'Se le enseña la ficha del producto con la cuenta. Si quiere más margen, se sube su mínimo y se le explica qué Buy Box se dejan de ganar.'],
      ]),
      P('Para lo último sirve la curva de **Decisiones**: dice cuántas Buy Box se ganarían con cada margen mínimo. Se decide viendo el número, no a ojo.'),
    ]),
    S('fba', 'Más allá del precio', 'Mándalo a FBA', [
      P('Hay productos en los que el rival gana porque entrega mañana y nosotros en tres días. Ahí el precio no arregla nada. La pestaña **FBA o FBM** calcula, uno a uno, qué pasaría si los enviara Amazon.'),
      CAP('bb-fba', 'El estudio de FBA.', [
        'Lo que se ganaría de más al mes, si se mantienen con stock.',
        'Lo que deja este envío y en cuántos días se vende.',
        'Cuánto fiarse: alta, media o baja, según los datos que haya.',
        'La diferencia con lo que gana hoy.',
      ]),
      T([26, 74], ['Lo que dice', 'Qué se hace'], [
        ['**Mándalo**', 'Compensa con claridad. Va en la próxima propuesta al cliente.'],
        ['**Prueba con pocas**', 'Puede salir bien. Unas pocas unidades y se mira.'],
        ['**No compensa**', 'La tarifa se come el margen, o ya se gana enviándolo el cliente.'],
        ['**Sin estudiar**', 'Falta un dato, casi siempre el coste.'],
      ]),
      P('Cómo se prepara ese primer envío está en {m:arbitraje/fba|FBA en una cuenta de arbitraje}.'),
    ]),
    S('cuidado', 'Lo que no hace', 'Lo que hay que tener en cuenta', [
      UL([
        '**No arregla lo que no es precio.** Ni una ficha parada, ni una entrega lenta, ni una cuenta con cancelaciones.',
        '**No repone.** Si vende más, el stock se acaba antes. Se vigila ({m:arbitraje/stock|el stock}).',
        '**No sabe que el proveedor ha subido.** Trabaja con el coste que tenga puesto.',
        '**No toca los precios para empresas** ni los descuentos por cantidad. Esos van a mano en Seller Central.',
        '**No compite contra nosotros mismos.** Si un producto tiene dos ofertas nuestras, una FBA y otra FBM, solo mueve una.',
        '**No es inmediato.** Amazon tarda en enseñar un precio nuevo: minutos, y a veces más de una hora.',
        '**No ve igual todos los países.** De Países Bajos, Suecia, Polonia, Bélgica e Irlanda hay menos historial de rivales.',
      ]),
      CITA('El motor pone el precio. Que haya algo que vender, a tiempo y con el coste bien puesto, lo ponemos nosotros.'),
    ]),
    S('repaso', 'Para comprobar', 'Repaso', [
      P('Contesta antes de abrir la respuesta.'),
      QA([
        ['Un rival tiene la Buy Box a 23,50 € y nuestro suelo es 26,31 €. ¿Qué hace el motor?', 'Nada. Bajar hasta ahí sería ganar menos del margen mínimo. Lo deja y lo apunta.'],
        ['¿Por qué no sube el precio cuando no tenemos la Buy Box?', 'Porque subir no la trae. Solo sube cuando ya es nuestra, para ganar más sin perderla.'],
        ['Un cliente cambia un precio en Seller Central y a los diez minutos vuelve a cambiar. ¿Por qué?', 'Ese producto está en dinámico. Para dejar un precio fijo, primero se apaga el dinámico.'],
        ['¿Qué es lo primero que se comprueba antes de encender una cuenta?', 'Los costes. Con un coste mal puesto, el motor trabaja muy bien con un número falso.'],
        ['¿Usar FBA da la Buy Box?', 'No por sí solo. Da una entrega rápida con envío gratis, y eso sí cuenta.'],
        ['El motor lleva horas sin tocar un producto que tenemos. ¿Está roto?', 'Seguramente no. Puede haber subido y perdido la Buy Box hoy, estar en su techo o vender solo. Se mira la última línea de ese producto.'],
        ['Tenemos la Buy Box del 45 % del catálogo. ¿Hay que llegar al 100 %?', 'No. Se busca una buena parte con margen. Para tenerlo todo habría que vender casi sin ganar.'],
        ['Hay que subir el margen mínimo de un solo producto. ¿Dónde se cambia?', 'En la ficha del producto. En Ajustes se cambiaría el de toda la cuenta.'],
      ], true),
    ]),
  ]),
]
