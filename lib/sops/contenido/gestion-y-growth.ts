import type { Parte } from '../tipos'
import { BLACK, BOX, CHECK, CITA, FIG, FLOW, H2, P, PARTE, QA, S, T, UL } from '../dsl'

/**
 * GESTIÓN Y GROWTH: QUÉ ES CADA COSA (21 dic 2026). Raúl: «¿Qué acciones son de gestión de cuentas y qué acciones son de growth? En el glosario estaría bien una guía de
 * todo esto en general». Es corta a propósito: la regla, la tabla para consultar y a qué manual ir. Lo demás está en los otros cuatro.
 */
export const GESTION_Y_GROWTH: Parte[] = [
  PARTE('La diferencia', 'Dos trabajos distintos en la misma cuenta', [
    S('diferencia', 'En una frase', 'Mantener y hacer crecer', [
      P('**Gestionar** una cuenta es que lo que hay funcione cada día: que nada esté parado, que haya stock, que los anuncios rindan y que las cifras cuadren. **Growth** es que dentro de seis meses haya más: más ventas de lo mismo, más países o más productos.'),
      T([22, 39, 39], ['', 'Gestión', 'Growth'], [
        ['Pregunta', '¿Va todo bien?', '¿Qué más podemos vender?'],
        ['Cada cuánto', 'Todos los días.', 'Por proyectos, de semanas o meses.'],
        ['Si no se hace', 'La cuenta empeora.', 'La cuenta se queda igual.'],
        ['Quién lo decide', 'Quien lleva la cuenta.', 'El manager y el cliente: suele costar dinero.'],
        ['Cómo se sabe si ha ido bien', 'No ha pasado nada raro.', 'Un número ha subido.'],
      ]),
      BLACK('La prueba', 'Hazte esta pregunta: «si dejo de hacer esto un mes, ¿qué pasa?». Si la cuenta empeora, es gestión. Si se queda igual que estaba, es growth.'),
      P('Reponer un producto que se acaba es gestión. Traer un producto nuevo es growth. Las dos cosas son un pedido a fábrica, y no se parecen en nada.'),
      P('Otro ejemplo: revisar el SEO de una ficha cada tres semanas es gestión, porque si se deja, el producto va perdiendo búsquedas poco a poco sin que nadie lo note. Rehacer las fotos del producto que más vende es growth: si no se hace, la ficha sigue vendiendo como hasta ahora; si se hace, puede vender más.'),
    ]),
    S('orden', 'Cuál va antes', 'Primero gestión', [
      P('Un cliente paga por crecer, pero ==no se puede hacer crecer una cuenta que se cae==. Con el producto principal parado, abrir Alemania es trabajo tirado.'),
      FLOW(['La cuenta está sana', 'Se mantiene sola un mes', 'Se propone crecer', 'Lo nuevo pasa a gestión']),
      P('Fíjate en el último paso. ==Todo lo que nace como growth acaba siendo gestión.== Abrir un país es un proyecto; a los dos meses, ese país se revisa cada mañana como los demás. Por eso una cuenta que crece da más trabajo de gestión, y hay que contar con ello.'),
      CHECK([
        'El estado de la cuenta está en verde.',
        'No hay fichas paradas de lo que más se vende.',
        'Hay stock y se repone a tiempo.',
        'Los costes están puestos y la cuenta gana dinero.',
        'La vuelta de la mañana se hace todos los días y en su tiempo.',
      ]),
      P('Si las cinco se cumplen, es momento de proponer. Si falla una, esa es la tarea: se arregla primero y se le cuenta al cliente por qué el crecimiento espera. Lo entiende mejor que un proyecto nuevo que sale mal porque la base no aguantaba.'),
    ]),
  ]),

  PARTE('Qué es cada cosa', 'La lista, para consultarla', [
    S('tabla', 'Por áreas', 'De quién es cada acción', [
      T([18, 41, 41], ['Área', 'Es gestión', 'Es growth'], [
        ['**Cuenta**', 'Estado, avisos, normativa, casos con el soporte de Amazon.', 'Pedir acceso a marcas, categorías o programas nuevos.'],
        ['**Fichas**', 'Que no se caigan. Corregir errores. La revisión de SEO de cada tres semanas.', 'Rehacer las fotos, el A+ y el vídeo. La tienda de la marca.'],
        ['**Precio**', 'Mirar que el motor de la Buy Box va bien, los costes y los datos raros.', 'Encender el motor en una cuenta o en un país. Conseguir mejor coste.'],
        ['**Publicidad**', 'Revisar campañas, subir archivos de Helium 10, vigilar ACoS y presupuesto.', 'Subir la inversión para ganar posición. Lanzar un producto. Brands y vídeo.'],
        ['**Stock**', 'Reponer lo que ya se vende. Pedidos a fábrica de siempre.', 'Mandar por primera vez un producto a FBA. Más stock por un país nuevo.'],
        ['**Países**', 'Revisar cada uno, todos los días.', 'Abrir uno.'],
        ['**Catálogo**', 'Subir lo que manda el cliente. Arreglar lo que no sube.', 'Pedir más catálogos, buscar productos y marcas.'],
        ['**Cifras**', 'Contabilidad, costes, informes.', 'La cuenta de cuánto dejaría algo nuevo.'],
      ]),
      BOX('Hay cosas en medio', 'La publicidad es el mejor ejemplo. Mantener el ACoS es gestión. Gastar más durante dos meses para subir de la página 3 a la 1 es growth, y se avisa al cliente porque esos dos meses ganará menos. La diferencia es que se decide a propósito y con una fecha.'),
    ]),
    S('direcciones', 'Hacia dónde se crece', 'Vertical y horizontal', [
      P('Solo hay dos direcciones, sea cual sea el tipo de cuenta:'),
      FIG('palancas', 'Las dos palancas del crecimiento.'),
      UL([
        '**Crecimiento vertical:** vender más de lo mismo. En el mismo país o en otros.',
        '**Crecimiento horizontal:** añadir productos.',
      ]),
      P('Lo vertical suele ir primero. Es más barato y más rápido, porque el producto ya existe, ya tiene opiniones y ya sabemos que se vende. Lo horizontal pide dinero y meses de fábrica en una marca privada, y autorizaciones y compras en una de arbitraje.'),
      H2('Cambia según la cuenta'),
      T([20, 40, 40], ['', 'Marca privada', 'Arbitraje'], [
        ['**Vertical**', 'Mejores fotos y ficha, SEO, publicidad, tienda por país. El mismo producto en Alemania, Francia, Italia, Reino Unido, Estados Unidos o México.', 'Buy Box y precios dinámicos, mejor coste de compra y de envío, FBA, marcas autorizadas en más países.'],
        ['**Horizontal**', 'Variaciones, complementos y otros productos de su tienda, almacén o fábrica.', 'Catálogos sin subir, productos buenos de sus marcas, marcas y proveedores nuevos.'],
        ['**Lo que frena**', 'El tiempo de fábrica y el dinero de cada pedido.', 'Las autorizaciones y el precio de compra.'],
        ['**El manual**', '{m:growth-marca-privada/palancas|Growth: marca privada}', '{m:growth-arbitraje/palancas|Growth: arbitraje}'],
      ]),
    ]),
    S('donde', 'Dónde seguir', 'Qué manual abrir', [
      T([50, 50], ['Si tienes que…', 'Abre'], [
        ['Llevar el día a día de una marca propia', '{m:marca-privada/recorrido|Gestionar una cuenta de marca privada}'],
        ['Llevar el día a día de un revendedor', '{m:arbitraje/que|Gestionar una cuenta de arbitraje}'],
        ['Entender por qué ha cambiado un precio', '{m:buybox/idea|La Buy Box y su motor}'],
        ['Entender qué hacen las campañas', '{m:ppc/resumen|El PPC de Amazon y nuestro motor}'],
        ['Preparar y mandar un envío a Amazon', '{m:enviar-fba/fases|Enviar un pedido a Amazon en paquetes individuales}'],
        ['Reclamar unidades que Amazon ha perdido', '{m:reclamar-fba/objetivo|Reclamar lo que no llega a FBA}'],
        ['Proponer cómo crecer', 'Los dos manuales de growth, según la cuenta.'],
      ]),
      P('Hay clientes que son las dos cosas: tienen marca propia y revenden. Se mira producto a producto, y cada uno va por su manual.'),
    ]),
  ]),

  PARTE('En la práctica', 'Cómo conviven', [
    S('tiempo', 'El reparto', 'Que lo urgente no se coma lo otro', [
      P('La gestión siempre tiene algo para hoy. El growth nunca es urgente, y por eso ==es lo que se queda sin hacer==. Lo que ayuda:'),
      UL([
        'La gestión va **por la mañana**, con su tiempo. {m:marca-privada/manana|La vuelta de la mañana}.',
        'El growth va en **un hueco fijo a la semana** por cuenta, apuntado en la tarjeta del cliente como una tarea más.',
        'Una cosa de growth a la vez en cada cuenta. Terminada una, la siguiente.',
        'Lo que se empieza se apunta con su fecha y con la cifra que debería moverse (las ventas de un país, la conversión de una ficha). Así, a los tres meses, se puede decir si ha funcionado sin depender de la memoria.',
        'Cada mes, en el informe, una línea: qué se ha hecho para crecer y qué se ha notado.',
      ]),
      BOX('Si un cliente pregunta «¿qué estáis haciendo?»', 'La gestión, si va bien, no se ve: nadie agradece la ficha que no se cayó. El growth sí se ve. Por eso conviene contar las dos cosas, y tener siempre a mano lo que se está moviendo.'),
    ]),
    S('decide', 'Quién dice que sí', 'Quién decide cada cosa', [
      T([44, 56], ['Qué', 'Quién'], [
        ['El día a día', 'Quien lleva la cuenta. No hay que preguntar.'],
        ['Cambiar una ficha que se vende', 'El manager lo ve antes. El cliente, si cambia lo que dice de su producto.'],
        ['Subir el presupuesto de publicidad', 'El cliente, con la cifra.'],
        ['Encender el motor de la Buy Box', 'El manager. El cliente lo sabe antes.'],
        ['Abrir un país', 'El cliente, con el manager. Los impuestos, su gestoría.'],
        ['Un producto o una marca nuevos', 'El cliente: es su dinero. Nosotros le damos la cuenta hecha.'],
        ['Un pedido a fábrica', 'El manager responsable de las importaciones a China, con el cliente.'],
      ]),
      CITA('Gestionar es que no se note. Crecer es que se note.'),
    ]),
    S('dudas', 'Para comprobar', '¿Gestión o growth?', [
      P('Piensa cada una antes de abrir la respuesta.'),
      QA([
        ['Un producto se ha quedado sin stock y se manda más a Amazon.', 'Gestión. Ya se vendía: si no se hace, la cuenta empeora.'],
        ['Se manda a FBA un producto que siempre ha enviado el cliente.', 'Growth, la primera vez. Reponerlo después es gestión.'],
        ['Se cambian los puntos clave porque han perdido búsquedas.', 'Gestión. Es la revisión de SEO de cada tres semanas.'],
        ['Se encargan siete fotos nuevas del producto que más se vende.', 'Growth. Si no se hace, todo sigue igual.'],
        ['Ha saltado un aviso de normativa en Alemania.', 'Gestión, y para hoy.'],
        ['Se pide la autorización de una marca para venderla en Francia.', 'Growth. Abre algo que antes no había.'],
        ['El cliente manda una lista con cincuenta productos nuevos para subir.', 'Subirlos es gestión. Haberle pedido la lista, y filtrarla, es growth.'],
        ['Se sube la puja de una palabra que va bien.', 'Gestión, y casi siempre lo hace el motor solo.'],
      ], true),
    ]),
  ]),
]
