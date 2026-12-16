/**
 * BUY BOX · LA GUÍA DEL MÓDULO. PURO (solo datos): la pinta components/buybox/GuiaBuyBox.tsx y la comprueba guia.prueba.ts.
 *
 * 8 dic 2026, Raúl: «un log de cambios y mejoras… como un timelapse roadmap… un desglose de todas las funciones que hace este módulo y un
 * tutorial detallado de todo y cómo funciona», en un botón arriba a la derecha, donde se elige el cliente.
 *
 *   · NOVEDADES  lo que se ha ido haciendo, de lo más nuevo a lo más viejo, con su fecha y su commit. AL SUBIR ALGO DEL MÓDULO, AÑADIR AQUÍ
 *                una entrada arriba del todo (el botón avisa con un punto de lo que no se ha visto).
 *   · FUNCIONES  todo lo que hace el módulo, por áreas
 *   · TUTORIAL   de cero a motor encendido, paso a paso, y las preguntas de siempre
 *   · GLOSARIO   las palabras del módulo
 *   · LIMITES    lo que no hace (o no puede hacer) hoy, dicho claro
 */

export type TipoNovedad = 'nuevo' | 'mejora' | 'arreglo' | 'blindaje'

export const TIPOS_NOVEDAD: Record<TipoNovedad, { texto: string; tono: 'verde' | 'azul' | 'ambar' | 'violeta' }> = {
  nuevo: { texto: 'Nuevo', tono: 'verde' },
  mejora: { texto: 'Mejora', tono: 'azul' },
  arreglo: { texto: 'Arreglo', tono: 'ambar' },
  blindaje: { texto: 'Blindaje', tono: 'violeta' },
}

export interface Novedad {
  /** Único y estable: el botón recuerda el último visto por su id */
  id: string
  /** AAAA-MM-DD */
  fecha: string
  /** HH:MM (hora de España), si se sabe */
  hora?: string
  tipo: TipoNovedad
  titulo: string
  resumen: string
  puntos?: string[]
  commit?: string
}

/** De lo más nuevo a lo más viejo */
export const NOVEDADES: Novedad[] = [
  {
    id: 'rediseno-hoy-y-cuentas', fecha: '2026-12-16', hora: '22:35', tipo: 'nuevo',
    titulo: 'Rediseño: todas las cuentas de un vistazo y la pestaña «Hoy»',
    resumen: 'El inicio de Buy Box enseña cada cuenta vigilada con su % de Buy Box, su curva de 30 días, el estado del motor y lo de las últimas 24 horas. Dentro de cada cliente, «Panel» pasa a llamarse «Hoy».',
    puntos: [
      '«Dónde está cada producto»: una barra de colores con cada producto en un tramo (la tenemos, se gana bajando, no es el precio, bajo nuestro suelo, sin coste, sin stock…). Al pulsar un tramo, Productos enseña justo esos.',
      '«El motor»: lo que ha hecho hora a hora en 24 horas (precios, ganadas, perdidas y fallos) y lo que necesita a una persona.',
      'La curva del % de Buy Box es ahora la media por producto, la misma cuenta que el anillo. Antes pesaban más los productos que más se leen y salía más alta de lo real.',
      '«Puesta en marcha» se queda plegada en cuanto el motor está activo, con los que quedan por encender en la misma línea.',
    ],
    commit: '9de826e4',
  },
  {
    id: 'sin-freno-de-stock', fecha: '2026-12-09', hora: '19:50', tipo: 'mejora',
    titulo: 'El precio dinámico sigue aunque quede poco stock',
    resumen: 'El freno «Quedan 1 unidad: con tan poco stock no se baja» venía puesto a 2 unidades y dejaba quietos los productos con 1 o 2 unidades. Ahora está apagado de partida (0) y se ha quitado en las tres cuentas que vigilan la Buy Box.',
    puntos: [
      'Sigue en Ajustes › Blindaje › «Stock mínimo para bajar», por si en alguna cuenta se quiere volver a poner.',
      'Los perfiles de la puesta en marcha (prudente, equilibrado y agresivo) ya no lo vuelven a encender.',
    ],
  },
  {
    id: 'al-mismo-precio', fecha: '2026-12-09', hora: '19:35', tipo: 'arreglo',
    titulo: '«Ya vamos más baratos» ya no sale cuando vamos al mismo precio, y avisa si Amazon pide bajar',
    resumen: 'En Productos, bajo la Buy Box de otro, salía «ya vamos más baratos» también cuando íbamos unos céntimos más caros (45,44 frente a 33,42 + 12,00). Ahora dice «al mismo precio» si la diferencia es de un 0,05 % o menos, y «ya vamos más baratos» solo cuando lo somos de verdad.',
    puntos: [
      'Si Amazon (FOEP) dice que la destacada sería la nuestra a un precio más bajo que el de ahora, la etiqueta añade «Amazon pide bajar» en ámbar: ahí el precio SÍ es lo que falla y el motor baja hasta ese precio si el margen lo permite.',
    ],
  },
  {
    id: 'mandar-a-fba-en-remesas', fecha: '2026-12-09', hora: '10:50', tipo: 'nuevo',
    titulo: '«Mándalo a FBA» también en Remesas, y de ahí sale la propuesta de la remesa',
    resumen: 'El estudio de FBA o FBM › «Qué mandar a FBA» (visitas de Amazon, Keepa, Buy Box, coste de compra, comisión y tarifa FBA, stock del almacén) está ahora en Remesas a FBA › «Mandar a FBA» de cada cuenta que vigila la Buy Box. Allí se marcan los productos y «Crear propuesta» hace el borrador de la remesa con sus unidades.',
    puntos: [
      'Van marcados de partida los «Mándalo» del país de la remesa (España en Europa). Los de Alemania, Francia o Italia también se pueden marcar: entran por España y necesitan Pan-EU para venderse allí con Prime (la tarjeta lo dice).',
      'Si el ASIN ya tiene un SKU por FBA (reponer), la línea lleva ese SKU; si no, el de FBM, y la propuesta lleva una nota: al crear el envío en Seller Central hay que pasarlo a FBA.',
      'Solo lo ve la agencia, con permiso para editar las remesas de ese cliente.',
    ],
  },
  {
    id: 'precio-automatico-amazon', fecha: '2026-12-09', hora: '10:10', tipo: 'nuevo',
    titulo: 'El precio automático de Amazon, producto a producto: se ve, se quita con un botón (comprobado) y pasa al motor',
    resumen: 'Si un producto está en una regla de «Automatizar precios» de Amazon (por ejemplo, «Precio competitivo con la Buy Box»), en Productos sale el botón «Amazon» en vez del interruptor del dinámico. Al pulsarlo se le pide a Amazon que lo quite, se comprueba que de verdad lo ha quitado y, solo entonces, se enciende el dinámico de aquí. Migración 381.',
    puntos: [
      'Se mira una vez al día en qué regla de Amazon está cada oferta con stock (en segundo plano, sin quitar cupo al motor). Filtro nuevo «Precio de Amazon» en Productos y aviso en Puesta en marcha.',
      'Amazon aplica el cambio con retraso: con un producto se espera hasta ~25 s; si no le da tiempo, queda «Quitando…» y el cron lo confirma en cuanto Amazon lo aplique (lo reenvía una vez a los 10 min y a los 45 se rinde con un aviso en el Registro). El dinámico no se enciende hasta que está comprobado.',
      'Blindaje: si un producto en dinámico sigue en una regla de Amazon, el motor no escribe (se pisarían) y lo dice. «Activar» y el encendido automático tampoco encienden los que Amazon mueve.',
      'En la ficha: con qué regla lo mueve Amazon y «Quitárselo y pasar al motor»; si se le quitó desde aquí, «Devolver a Amazon» (apaga el dinámico y lo vuelve a meter en su regla con el mínimo y el máximo que tenía).',
      'La oferta para empresas (B2B) no se puede quitar desde aquí: Amazon no lo deja por la API. Se dice en la ficha.',
    ],
  },
  {
    id: 'foep-para-todos', fecha: '2026-12-08', hora: '23:05', tipo: 'mejora',
    titulo: '«Para ganar» con el precio que da Amazon (FOEP) también sin el dinámico, y el FOEP como prueba de que FBM puede ganar',
    resumen: 'Hasta hoy el FOEP solo se pedía para los productos con el dinámico encendido, y no había ninguno: todos los «Para ganar» eran estimados con los precios de los rivales. Ahora se pide también para los que tienen stock y no tienen la Buy Box.',
    puntos: [
      'El motor pide el FOEP con el cupo que dejan los dinámicos: hasta 40 productos cada ~35 s por cuenta (de 2.400 a 4.800 por hora, según lo que dure cada pasada), sin esperar nunca al cupo de Amazon. Los dinámicos, cada 30 min; el resto, cada 6 h. ShoesF se cubre en un par de horas.',
      'En Productos, «Para ganar» lleva la marca «Amazon» cuando es el precio que da Amazon; sin ella, es estimado. «Ganables», «Sin remedio», «No es el precio» y la curva de margen usan ese precio.',
      'Para mover un precio solo vale un FOEP de menos de 45 min. Uno de hace horas sirve para analizar, pero nunca pide un precio más alto que lo que dicen los rivales de ahora.',
      'Si Amazon contesta que la oferta no puede ser la destacada a ningún precio (OFFER_NOT_ELIGIBLE, OFFER_NOT_FOUND, ASIN_NOT_ELIGIBLE), el producto pasa a «No es el precio» con ese motivo y el motor no baja ni iguala: no serviría de nada.',
      'FBA o FBM: si Amazon da un FOEP para nuestra oferta FBM, FBM puede ganar aunque todos los rivales vayan con Prime. El estudio «Mándalo a FBA» compara FBA con «FBM bajando» a ese precio (barra nueva en la tarjeta) y no con lo de hoy; si por FBM se deja lo mismo o más, dice que no compensa mandarlo.',
    ],
  },
  {
    id: 'graficas-a-tamano-real', fecha: '2026-12-08', hora: '22:35', tipo: 'arreglo',
    titulo: 'Las gráficas se dibujan a su tamaño real: texto legible y etiquetas que no se pisan',
    resumen: 'La curva de «¿Y si cambio el margen mínimo?» se dibujaba pequeña y se estiraba a todo el ancho, así que en una pantalla grande los números y los nombres salían al doble o al triple de tamaño y se montaban sobre la curva.',
    puntos: [
      'La curva de margen, la evolución del Panel y el historial de un producto miden el ancho que tienen y se dibujan a ese tamaño: el texto es siempre de 11 px, en un portátil y en un monitor grande.',
      'Las marcas de la curva van en una franja encima de la gráfica, una sola etiqueta cuando coinciden («Hoy · Equilibrado») y en una segunda fila si no caben.',
      'El eje de la curva usa números redondos (0, 20, 40, 60, 80) y la ficha al pasar el ratón se pone al lado contrario del cursor para no tapar la curva.',
      'La frase de debajo ya no dice «(+0)» cuando el perfil agresivo no ganaría ninguna más.',
    ],
  },
  {
    id: 'no-es-el-precio', fecha: '2026-12-08', hora: '16:50', tipo: 'arreglo',
    titulo: '«Ganables» solo cuenta lo que se gana de verdad (con stock y bajando): grupo nuevo «No es el precio»',
    resumen: 'Si ya vamos más baratos que el precio de ganar (nadie tiene la Buy Box y somos los más baratos, o la tiene otro más caro puesto en casa), bajar no la trae y el motor no lo hace. Esos productos salían como «ganables» con el margen de un precio más alto que el nuestro: ShoesF 161 y COMERCIAL ARGI 19, con 25–35 €/ud de margen que no existe.',
    puntos: [
      '«Ganables con margen», la curva de margen, la lista de las más rentables, los rivales, el Panel y la puesta en marcha usan ya el mismo criterio: con stock, y se gana bajando (o quedándose), nunca subiendo. Sin stock no hay oferta que ganar: en ShoesF eran 546 de 1.735 «ganables» y la mitad del dinero «en juego».',
      'Filtro y tarjeta nuevos «No es el precio» («Ya somos los más baratos y no la tenemos»), separados en tres: la oferta que Amazon no enseña en ese país (el precio sale del listing: oferta inactiva o plantilla de envío que no llega allí), sin Buy Box de nadie (precio de referencia o ficha) y la tiene otro más caro (Prime, valoraciones o plazo de entrega).',
      'Lo que salió al mirarlo con datos reales: en ShoesF, unas 2.000 ofertas de Italia, Francia, Alemania y también España en las que vamos más baratos que la Buy Box y Amazon no devuelve nuestra oferta. Hay que mirarlas en Seller Central.',
      'En Productos, «Para ganar» dice «no es el precio» en esas filas y no se ordenan arriba por un margen que no existe.',
      'Decisiones › A quién se la perdemos: columna «Gana sin precio» (en cuántas nos la quita aunque vamos más baratos). En Competencia, la pastilla «No es el precio» en sus productos.',
    ],
  },
  {
    id: 'decisiones-y-guia', fecha: '2026-12-08', hora: '16:30', tipo: 'nuevo',
    titulo: 'Pestaña «Decisiones», guía del módulo y Competencia con el dinero en juego',
    resumen: 'Una pestaña nueva que dice qué hacer ahora con cada grupo de productos, la curva de «¿y si cambio el margen mínimo?», a qué distancia estamos de cada Buy Box, a quién se la perdemos y cada país de un vistazo. Y esta guía.',
    puntos: [
      '«Qué hacer ahora»: con pérdidas, datos raros, ganables con el dinámico apagado, Buy Box que se pueden subir sin perderlas, sin coste, repartidas y sin remedio. Cada tarjeta abre Productos ya filtrado.',
      'Curva de margen: cuántas Buy Box se ganarían con cada margen mínimo (del 0 al 30 %, o de 0 a 10 € por unidad), con las marcas de los perfiles prudente, equilibrado y agresivo.',
      'Distancia a la Buy Box puesta en casa (precio + envío por los dos lados), en tramos: hasta un 2 %, del 2 al 5 %, etc.',
      'A quién se la perdemos: cada rival con los productos que nos quita, cuántos se le pueden ganar, el margen medio si se ganan y si tiene repricer.',
      'Productos: filtros nuevos «Ganables sin dinámico», «Puede subir sin perderla», «Se la reparte» y «Con pérdidas».',
      'Competencia: columna «Ganables» y «€ en juego», rivales nuevos de la semana y los que se han ido, y al abrir un rival, sus productos con nuestro precio frente al suyo.',
      '«Más caros que la Buy Box» compara ya puesto en casa por los dos lados (antes no contaba nuestro envío en los FBM).',
      'El «hoy» del Panel solo cuenta las lecturas de hoy (antes sumaba el último día de los productos que aún no se habían leído hoy).',
      'Botón «Guía» arriba a la derecha con las novedades, todas las funciones, el tutorial y el glosario.',
    ],
  },
  {
    id: 'asin-otro-pais', fecha: '2026-12-08', hora: '14:40', tipo: 'arreglo', commit: 'e76d3fe0',
    titulo: 'El ASIN que falta se toma del mismo SKU en otro país',
    resumen: 'Francia de ShoesF tenía 2.264 productos sin ASIN: Amazon no lo manda con las ofertas de esos SKU y el catálogo no lo tenía. Sin ASIN no hay Keepa, estudio FBA ni enlace al producto. Ahora, si el mismo SKU tiene un único ASIN en otro país, se usa ese.',
  },
  {
    id: 'dinamico-fail-closed', fecha: '2026-12-08', hora: '14:16', tipo: 'blindaje', commit: '940850c6',
    titulo: 'Shoplamp y Entrais no mandan precios si no se sabe qué lleva el motor de Buy Box',
    resumen: 'Los repricers de Shoplamp y Entrais se saltan los SKU que lleva este motor. Si la lista no se podía leer (un fallo de la base), salía vacía y podían pisar precios del motor. Ahora, sin la lista, no mandan nada en esa pasada.',
  },
  {
    id: 'keepa-1000', fecha: '2026-12-08', hora: '14:13', tipo: 'arreglo', commit: 'dc18e4a2',
    titulo: 'Keepa no vuelve a pagar ASIN que ya están al día',
    resumen: 'La comprobación de qué estaba fresco se cortaba en 1.000 filas: los que quedaban fuera parecían caducados y se volvían a pedir (y a pagar en tokens). Ahora va por país y de 300 en 300; si no se puede leer, no se pide nada.',
  },
  {
    id: 'reparto', fecha: '2026-12-08', hora: '14:12', tipo: 'nuevo', commit: '5bfb7ad8',
    titulo: 'Reparto de la Buy Box: ni bajar ni subir cuando Amazon ya la turna',
    resumen: 'Cuando Amazon reparte la Buy Box entre varios, mover el precio suele empeorarlo.',
    puntos: [
      'Sin ella: si hoy ha sido nuestra al menos el 30 % de las lecturas a este mismo precio y el otro va como mucho un 3 % más barato, no se baja (bajar solo haría que baje él también).',
      'Con ella a ratos: si hoy ha sido nuestra menos del 80 % de las veces y hay un rival más barato, no se sube (se perdería del todo).',
      'Solo cuenta con 4 lecturas o más del día, con el precio quieto todo el día y sin cambios de manos en las últimas 3 horas.',
    ],
  },
  {
    id: 'subida-con-fin', fecha: '2026-12-08', hora: '14:05', tipo: 'blindaje', commit: 'b6c49438',
    titulo: 'Con la Buy Box, la subida tiene fin',
    resumen: 'El techo automático incluía nuestro propio precio: con la Buy Box y nadie por encima, cada subida movía el techo (simulado: de 20 a 324 € en 4 días).',
    puntos: [
      'Sin nadie por encima ni FOEP: como mucho el rival más caro + el extra del techo; si nadie más vende, no se sube solo (con un techo a mano, sí, hasta él).',
      'Tope del día: con la Buy Box no se sube más de un 10 % sobre el precio más bajo de hoy.',
      'Simulación de tres semanas en 6 escenarios y dos reglas nuevas en la prueba al azar de 300.000 situaciones.',
    ],
  },
  {
    id: 'fallo-mitad-pasada', fecha: '2026-12-08', hora: '14:02', tipo: 'blindaje', commit: '2f6a3791',
    titulo: 'Un fallo a mitad de pasada ya no pierde lo mandado a Amazon',
    resumen: 'Cada producto va por separado: si uno falla, los demás siguen y lo que ya se mandó se apunta (hora del cambio, precio enviado, bajadas del día). Si la base no deja apuntarlo, la cuenta pasa 15 min sin escribir para no repetir cambios a ciegas.',
  },
  {
    id: 'varias-ofertas-nuestras', fecha: '2026-12-08', hora: '14:00', tipo: 'arreglo', commit: 'a40e9046',
    titulo: 'Varios SKU nuestros en el mismo producto: cada uno lee SU oferta',
    resumen: 'Amazon devuelve todas nuestras ofertas del ASIN sin decir de qué SKU es cada una (ShoesF tiene 116 productos así). Ahora se reconocen por canal y, si no basta, por precio; si nada las distingue, el motor no toca ese SKU. Y si la Buy Box la tiene otra oferta nuestra, no se compite contra uno mismo.',
  },
  {
    id: 'barrera-final', fecha: '2026-12-08', hora: '13:57', tipo: 'blindaje', commit: 'c183057f',
    titulo: 'Barrera final antes de escribir en Amazon y aviso de motor parado',
    resumen: 'Justo antes de mandar un precio se vuelve a comprobar todo, sin fiarse de la decisión: precio válido y en céntimos, entre suelo y techo, que «bajar» baja y «subir» sube, que no salta más del cambio máximo y que una bajada no lo deja a menos de la mitad de la Buy Box. Lo que no pasa se queda en «Dato raro» con el motivo.',
    puntos: [
      'Comprobada con 300.000 situaciones al azar (no para ninguna decisión buena del motor) y 19 casos directos.',
      'Un 429 o un fallo de red al escribir ya no cuenta para el freno de emergencia: se deja de escribir en esa pasada y sigue en la siguiente.',
      'Salud del motor: aviso si una cuenta lleva 20 min sin leer nada.',
    ],
  },
  {
    id: 'pequenos-8dic', fecha: '2026-12-08', hora: '13:40', tipo: 'arreglo', commit: '4456fe78',
    titulo: 'Cinco arreglos del estudio FBA y de los datos raros',
    resumen: 'El ASIN se toma de la respuesta de ofertas si el catálogo no lo tiene; la tarifa «si fuera FBA» no se pierde por un fallo de Amazon; «No compensa» ya no enseña «0 uds → 0 €»; «Dato raro» solo donde el motor miraría y dice qué no cuadra; el motivo de Amazon para no dar la tarifa FBA sale una vez y no en cada pasada.',
  },
  {
    id: 'puesta-en-marcha', fecha: '2026-12-08', hora: '13:20', tipo: 'nuevo', commit: '026ace89',
    titulo: 'Puesta en marcha de un clic, estudio «Mándalo a FBA», freno de emergencia y datos raros',
    resumen: 'Una cuenta nueva se pone en marcha desde el Panel, paso a paso, y el motor se blinda contra los datos que no cuadran.',
    puntos: [
      'Perfiles prudente, equilibrado y agresivo; simular o activar con confirmación.',
      'Encendido automático (opcional) de lo que ya tiene coste y comisiones. Lo que una persona apaga no se vuelve a encender solo.',
      'Estudio FBA: cruza las visitas de Amazon con Keepa (quién se llevó la Buy Box en 30 días y si iba por FBA) y dice qué mandar, cuántas unidades, cuánto deja el envío y en cuántos días se vende. CSV «Lista para el envío».',
      'Freno de emergencia: 30 min sin escribir si Amazon rechaza 5 precios seguidos.',
      'Datos raros: un coste, comisión o tarifa que no cuadra deja el producto en «revisar» en vez de cambiar el precio.',
      'Migración 380.',
    ],
  },
  {
    id: 'envio-comprador', fecha: '2026-12-07', hora: '18:12', tipo: 'arreglo', commit: '0f452b2f',
    titulo: 'El margen FBM cuenta el envío que paga el comprador',
    resumen: 'Solo se restaba nuestro coste de envío y no se sumaba lo que paga el comprador por la plantilla de envío: un producto a 6,90 € + 3,50 € de envío salía en pérdidas.',
  },
  {
    id: 'usabilidad', fecha: '2026-12-04', hora: '19:13', tipo: 'mejora', commit: '5bae8bed',
    titulo: 'Repaso de usabilidad',
    resumen: 'Tarjetas del panel de clientes con las cifras sin cortar, los países con nombre y los rótulos sin partir palabras.',
  },
  {
    id: 'envio-buybox-ficha', fecha: '2026-12-02', hora: '19:12', tipo: 'mejora', commit: 'ae29ae5e',
    titulo: 'La ficha enseña el envío de la Buy Box',
    resumen: '«80,99 + 2,99 envío»: por eso «Para ganar» puede quedar por encima del precio de la Buy Box.',
  },
  {
    id: 'tarifa-fba-canal', fecha: '2026-12-02', hora: '19:06', tipo: 'arreglo', commit: 'e44ffe4c',
    titulo: 'La tarifa FBA se pide con el canal de la oferta',
    resumen: 'El listing dice «DEFAULT» en ofertas FBA y la tarifa salía mal: el margen y el suelo de esas ofertas salían unos 5 € más altos de lo real. La que falta se vuelve a pedir a la hora.',
  },
  {
    id: 'ganancia-eur', fecha: '2026-12-02', hora: '18:28', tipo: 'nuevo', commit: '414efa2d',
    titulo: 'El suelo puede ser una ganancia mínima en euros por unidad',
    resumen: '«El suelo es ganar 7 € por producto sin importar el precio». En Ajustes, «O ganancia mínima por unidad (€)», que manda sobre el %; y en cada producto se elige cuenta, % o €. Migración 371.',
  },
  {
    id: 'envio-fbm-tasa', fecha: '2026-12-02', hora: '17:06', tipo: 'arreglo', commit: '12a62c08',
    titulo: 'El margen FBM cuenta el «Costo de envío» y la tasa digital',
    resumen: 'Shoplamp salía con 0 € de envío y 9,73 € de margen en un producto que le cuesta 3,60 € mandar. Sin envío propio en Ajustes, cada SKU toma el del tablero de ventas; y la comisión y la logística llevan la tasa digital (3 % en España, Francia e Italia; 2 % en Reino Unido).',
  },
  {
    id: 'varias-destacadas', fecha: '2026-12-02', hora: '17:00', tipo: 'arreglo', commit: '3310246c',
    titulo: 'Varias ofertas destacadas: se elige la principal, y «Nuestra · compartida»',
    resumen: 'Amazon devolvía vendedores repetidos y tres «ganadoras» (la de «Recíbelo más rápido» incluida). Ahora se juntan, la principal es la más barata puesta en casa y, si la compartimos al mismo precio, el motor ni sube ni baja.',
  },
  {
    id: 'freno-suelo', fecha: '2026-11-29', hora: '17:13', tipo: 'blindaje', commit: '2f2d29a8',
    titulo: 'El freno de la bajada del día también vale al ponerse en el suelo',
    resumen: 'Con «si no alcanza, ponerse en el suelo» el motor bajaba directo al suelo saltándose el freno diario. Lo encontró la prueba a fuerza bruta nueva: 20.000 situaciones al azar que comprueban que nunca baja del suelo ni sube del techo.',
  },
  {
    id: 'lista-ligera', fecha: '2026-11-28', hora: '22:34', tipo: 'mejora', commit: '4757307b',
    titulo: 'La lista pesa la mitad y el refresco solo trae lo nuevo',
    resumen: 'La lista viaja como tabla (12,9 → 6,3 MB) y el refresco de cada minuto pide solo lo leído desde la última vez (~0,4 MB). Ordenar por margen, distancia, stock o antigüedad; exportar a CSV; textos con el nombre de la tienda en vez de su ID.',
  },
  {
    id: 'historial-ficha', fecha: '2026-11-28', hora: '22:07', tipo: 'nuevo', commit: '8ed96eb2',
    titulo: 'Historial de cada producto en su ficha',
    resumen: 'Cada pedido como un punto a su precio sobre la banda de la Buy Box, «a qué precio se vende», resumen de ventas y la competencia del producto (quién entra y quién sale).',
  },
  {
    id: 'revision-motor', fecha: '2026-11-28', hora: '21:55', tipo: 'blindaje', commit: '9cbf8529',
    titulo: 'Cola por prioridad, blindajes y salud del motor',
    resumen: 'Primero se leen los dinámicos sin la Buy Box. Bajadas máximas al día, bajada máxima del día, stock mínimo, tope de precios por pasada; no se manda otro precio mientras Amazon no aplica el anterior; una sola pasada por cuenta a la vez; simulador «¿y si lo pongo a…?» y «Salud del motor» en el Panel. Migración 360.',
  },
  {
    id: 'guardar-y-rivales', fecha: '2026-11-28', hora: '20:49', tipo: 'arreglo', commit: '4f2acbe7',
    titulo: 'Las lecturas se guardan completas, nombres de rivales y panel de todos los clientes',
    resumen: 'Una fila incompleta tumbaba el lote (387 leídos, 0 guardados). Nombre y valoración de cada rival desde Keepa (migración 359) y /dashboard/buybox sin cliente con todos a vista de pájaro.',
  },
  {
    id: 'lanzamiento', fecha: '2026-11-28', hora: '19:38', tipo: 'nuevo', commit: 'a25a5406',
    titulo: 'Nace el módulo Buy Box: motor de precios dinámicos propio',
    resumen: 'Para dejar los repricers de Amazon. Motor puro con margen con IVA por país, suelo y techo automáticos y precio para ganar (FOEP o estimado); pasada cada minuto que lee por prioridad y escribe el precio con mínimo y máximo de Amazon; modo simulación; Panel, Productos, FBA o FBM, Competencia, Registro y Ajustes. Migración 358.',
  },
  {
    id: 'foep-interruptor', fecha: '2026-08-25', hora: '19:50', tipo: 'mejora', commit: 'dd7fbc23',
    titulo: 'El interruptor del FOEP, con un sitio donde tocarlo',
    resumen: 'Antes del motor: el FOEP (el precio al que Amazon daría la oferta destacada) se enciende o apaga por cliente desde Ingesta.',
  },
  {
    id: 'monitor-15min', fecha: '2026-08-10', hora: '21:52', tipo: 'nuevo', commit: '3a7a07ec',
    titulo: 'El monitor de Buy Box cubre todo el catálogo con stock cada 15 minutos',
    resumen: 'El origen: saber si se gana la oferta destacada de todo lo que tiene stock, cada cuarto de hora, sin pasarse del cupo de Amazon. El FOEP, que es lo caro, va por cola y una vez al día.',
  },
]

/* ------------------------------------------------------------------ */
/* Funciones, por áreas                                                 */
/* ------------------------------------------------------------------ */

export interface Funcion { titulo: string; texto: string; donde?: string }
export interface Area { id: string; titulo: string; resumen: string; funciones: Funcion[] }

export const FUNCIONES: Area[] = [
  {
    id: 'lectura', titulo: 'Lectura: qué ve el motor', resumen: 'Cada minuto se lee de Amazon lo que toca, por orden de importancia.',
    funciones: [
      { titulo: 'Quién tiene la Buy Box', texto: 'Las ofertas de cada SKU y país (getListingOffersBatch): la destacada, su precio y envío, su canal (FBA o FBM) y su vendedor. Si Amazon la turna entre varios al mismo precio sale «Nuestra · compartida».' },
      { titulo: 'Cola por prioridad', texto: 'Dinámicos sin la Buy Box cada 5 min, dinámicos con ella cada 15, el resto cada 60 y lo agotado cada 6 h (se cambia en Ajustes › Frecuencias). Primero lo que más importa.', donde: 'Ajustes' },
      { titulo: 'FOEP', texto: 'El precio al que Amazon dice que la oferta destacada sería la nuestra. Si lo da, manda; si no, se estima con la Buy Box puesta en casa.' },
      { titulo: 'Comisiones y tarifas', texto: 'La comisión de referencia, la tarifa FBA (con el canal de la oferta) y la que costaría si fuera por FBA. Lo que falla se vuelve a pedir a la hora, no en cada pasada.' },
      { titulo: 'Coste', texto: 'El de Ventas › Productos (Sellerboard), el último lote o el puesto a mano en la ficha. En la moneda del país con el tipo de cambio del día.' },
      { titulo: 'Varias ofertas nuestras', texto: 'Si un ASIN tiene dos SKU nuestros, cada uno lee la suya por canal o precio. Si no se pueden distinguir, el motor no lo toca.' },
      { titulo: 'ASIN que falta', texto: 'Del catálogo, de la respuesta de ofertas o, si no, del mismo SKU en otro país.' },
      { titulo: 'Leer ahora', texto: 'El botón de arriba lee ya lo que toca de las cuentas visibles y, en los dinámicos, actúa.', donde: 'Arriba a la derecha' },
    ],
  },
  {
    id: 'motor', titulo: 'Motor: qué precio pone y por qué', resumen: 'Por cada SKU y país decide UNA cosa: a qué precio ponerlo, o dejarlo, y lo explica.',
    funciones: [
      { titulo: 'Estrategias', texto: '«Ganar y subir» (baja lo justo para ganar y luego sube poco a poco), «Agresiva» (un 1 % más por debajo), «Igualar» (al precio de la Buy Box, sin subir), «Solo subir» (nunca baja) y «Proteger margen» (suelo al doble del margen mínimo).', donde: 'Productos' },
      { titulo: 'Margen real', texto: 'Precio sin IVA − coste − comisión − tarifa FBA − otras − envío propio + el envío que paga el comprador, con la tasa digital del país. Las mismas cuentas en el motor, en la ficha y en Decisiones.' },
      { titulo: 'Suelo automático', texto: 'El precio al que queda exactamente el margen mínimo (en % o en € por unidad). Nunca se vende por debajo. Se puede poner a mano por producto.' },
      { titulo: 'Techo automático', texto: 'El mayor de Buy Box, nuestro precio y el máximo de 30 días + un 25 % (Ajustes). Sin nadie por encima no sube solo.' },
      { titulo: 'Cómo se mueve', texto: 'Un cambio cada 10 min como mucho, subidas cada 45, bajadas de hasta un 15 % de golpe (más, en varios pasos). Sube un 2 % cada vez con la Buy Box en la mano hasta el FOEP, el techo o justo por debajo del siguiente rival.' },
      { titulo: 'Reparto', texto: 'Si Amazon ya la turna con nosotros a este precio, no baja por un rival casi igual; si la tenemos a ratos y hay uno más barato, no sube.' },
      { titulo: 'Amazon vendiendo', texto: 'Con «No competir con Amazon», si Amazon vende el producto no se baja (hace falta su ID de vendedor en Ajustes).', donde: 'Ajustes › Vendedores' },
      { titulo: 'Simulación', texto: 'En modo simulación se lee y se decide igual, se apunta lo que haría («Simulados» en el Registro), pero no se escribe nada en Amazon.', donde: 'Ajustes' },
    ],
  },
  {
    id: 'blindajes', titulo: 'Blindajes: lo que impide un desastre', resumen: 'Frenos que paran al motor aunque las demás reglas digan que se mueva.',
    funciones: [
      { titulo: 'Bajadas máximas al día', texto: 'Por producto y país (6 de partida). Si un rival responde a cada bajada, a la sexta se para hasta mañana.' },
      { titulo: 'Bajada máxima del día', texto: 'Sobre el precio más alto de hoy (25 %). Aunque el suelo lo permita, no baja más que esto en un día.' },
      { titulo: 'Subida máxima del día', texto: 'Con la Buy Box, no más de un 10 % sobre el precio más bajo de hoy.' },
      { titulo: 'Subir y perderla', texto: 'Si al subir se pierde la Buy Box, se recupera bajando y ese producto no vuelve a subir hasta mañana. Tampoco sube si Amazon dice (FOEP) que más arriba la perdemos.' },
      { titulo: 'Stock mínimo', texto: 'Apagado de partida (0): el precio dinámico sigue aunque quede una unidad. Si se pone un número en Ajustes, con esas unidades o menos no se baja.' },
      { titulo: 'Tope por pasada', texto: '150 precios por minuto como mucho: si algo va mal, el daño queda acotado.' },
      { titulo: 'Dato raro', texto: 'Coste a cero o disparatado, comisión fuera de rango, tarifa FBA rara o suelo muy por encima del mercado: el producto se queda en «revisar» y no se toca.' },
      { titulo: 'Barrera final', texto: 'Justo antes de escribir se vuelve a comprobar todo (suelo, techo, dirección, salto máximo, céntimos, moneda). Lo que no pasa, no se manda.' },
      { titulo: 'Freno de emergencia', texto: 'Si Amazon rechaza 5 precios seguidos, 30 min sin escribir en la cuenta (sale el aviso rojo arriba con «Quitar el freno»). Los 429 y cortes de red no cuentan.' },
      { titulo: 'Esperar a Amazon', texto: 'No se manda otro precio mientras Amazon no aplica el anterior (suele tardar de 15 a 60 min); avisa si no lo aplica en 75 min o si alguien lo cambia fuera del motor. Mandar otra vez el mismo precio no cuenta como otra bajada.' },
      { titulo: 'Una pasada por cuenta', texto: 'El cron y «Leer ahora» no se cruzan. Si un producto falla, los demás siguen y lo mandado se apunta.' },
      { titulo: 'Shoplamp y Entrais', texto: 'Sus repricers se saltan lo que lleva este motor; si no se puede saber qué lleva, no mandan nada.' },
    ],
  },
  {
    id: 'puesta', titulo: 'Puesta en marcha de una cuenta', resumen: 'De cero a motor encendido, con garantías.',
    funciones: [
      { titulo: 'Lista de pasos', texto: 'Vigilar, costes, comisiones, envío FBM, datos raros y freno: qué está hecho, qué falta y cuántas Buy Box se podrían ganar con margen.', donde: 'Panel' },
      { titulo: 'Perfiles', texto: 'Prudente (15 % de margen mínimo), equilibrado (10 %) y agresivo (6 %), de un clic. Ninguno toca una ganancia mínima en euros si la cuenta la tiene.' },
      { titulo: 'Encendido automático', texto: 'Cada 20 min pasa a dinámico lo que se vigila con stock, coste y comisiones. Lo que alguien apaga no se vuelve a encender solo.', donde: 'Ajustes' },
    ],
  },
  {
    id: 'panel', titulo: 'Panel', resumen: 'Cómo va la cuenta de un vistazo.',
    funciones: [
      { titulo: '% de Buy Box', texto: 'El anillo: en cuántos productos leídos es nuestra, y el % de hoy de todas las lecturas.' },
      { titulo: 'Ganables y sin remedio', texto: 'Cuántas se pueden ganar sin bajar del suelo y cuántas no.' },
      { titulo: 'Evolución', texto: 'El % de Buy Box de cada día, 30 días.' },
      { titulo: 'Por país, por marca y últimos movimientos', texto: 'Dónde se gana y dónde no, y lo último que ha pasado.' },
      { titulo: 'Salud del motor', texto: 'Si una cuenta lleva 20 min sin leer, los parados por la barrera y los fallos.' },
    ],
  },
  {
    id: 'decisiones', titulo: 'Decisiones', resumen: 'Qué hacer ahora y con qué dinero en juego.',
    funciones: [
      { titulo: 'Qué hacer ahora', texto: 'Tarjetas por urgencia: con pérdidas, datos raros, ganables sin dinámico, se puede subir sin perderla, sin coste, se la reparte, ya somos los más baratos (no es el precio) y sin remedio. Cada una abre Productos filtrado para actuar en bloque.' },
      { titulo: '¿Y si cambio el margen mínimo?', texto: 'La curva de cuántas Buy Box se ganarían con cada mínimo, en % o en € por unidad, con el margen medio que dejarían.' },
      { titulo: 'Distancia a la Buy Box', texto: 'Cuántos productos están a cada distancia (puesto en casa) y cuántos de cada tramo se pueden ganar con margen.' },
      { titulo: 'A quién se la perdemos', texto: 'Cada rival con los productos que nos quita ahora, los que se le pueden ganar, el margen en juego, en cuántos gana sin ser más barato, la distancia media y su canal.' },
      { titulo: 'Subir sin perderla', texto: 'Los productos donde el rival más barato va muy por encima: hasta dónde se puede subir y cuánto margen se gana.' },
      { titulo: 'País por país', texto: 'Una tabla con % de Buy Box, ganables, sin remedio, subidas posibles, repartidas, con pérdidas, dinámicos y margen medio.' },
    ],
  },
  {
    id: 'productos', titulo: 'Productos', resumen: 'Cada producto y país, con todo lo que el motor sabe.',
    funciones: [
      { titulo: 'Filtros', texto: 'La tenemos, la tiene otro, ganables con margen, sin remedio, dinámicos, sin coste, dato raro; y para decidir: ganables sin dinámico, puede subir sin perderla, se la reparte, con pérdidas y no es el precio. Además país, marca, búsqueda y orden.' },
      { titulo: 'Dinámico en bloque', texto: 'Marca uno, la página o todos los de la vista y activa, desactiva o cambia la estrategia. También «Activar toda la marca».' },
      { titulo: 'Ficha', texto: 'Las ofertas de ese momento, el desglose del margen línea a línea, el simulador «¿y si lo pongo a…?», el suelo y el techo a mano, el mínimo propio, el coste y el historial (ventas a su precio, precio frente a Buy Box y su competencia).' },
      { titulo: 'Exportar', texto: 'La vista actual a CSV (Excel), con sus filtros.' },
    ],
  },
  {
    id: 'canales', titulo: 'FBA o FBM', resumen: 'Por qué canal compensa cada producto.',
    funciones: [
      { titulo: 'Mándalo a FBA', texto: 'Para lo que va por FBM: si compensa mandarlo a FBA, cuántas unidades, cuánto deja el envío y en cuántos días se vende, cruzando las visitas de Amazon con Keepa. CSV «Lista para el envío».' },
      { titulo: 'Comparación por unidad', texto: 'El margen por FBA y por FBM de cada producto y el canal que más deja.' },
    ],
  },
  {
    id: 'competencia', titulo: 'Competencia', resumen: 'El patrón de cada rival, de lo que el motor ve en cada lectura.',
    funciones: [
      { titulo: 'Rivales', texto: 'Nombre y valoración (Keepa), productos en los que compite, en cuántos nos la quita ahora, su % de Buy Box, su precio frente al nuestro, su canal y sus horas fuertes.' },
      { titulo: 'Repricer', texto: 'Si baja justo después de que bajemos (3 veces o más), tiene repricer: no compensa una guerra con él.' },
      { titulo: 'Dinero en juego', texto: 'En cuántos de los que nos quita se le puede ganar con margen y cuánto margen hay en juego.' },
      { titulo: 'Nuevos y desaparecidos', texto: 'Las tiendas que han entrado en nuestros productos esta semana y las que no se ven desde hace 3 días.' },
    ],
  },
  {
    id: 'registro', titulo: 'Registro', resumen: 'Todo lo que pasa, con su porqué.',
    funciones: [
      { titulo: 'Eventos', texto: 'Gana, pierde, cambio de precio, simulado, fallo, aviso, rival que entra o sale y cambios a mano, con el motivo del motor tal cual.' },
      { titulo: 'Filtros', texto: 'Todo, gana o pierde, precios, simulados, fallos, rivales y a mano.' },
    ],
  },
  {
    id: 'ajustes', titulo: 'Ajustes (por cuenta)', resumen: 'Las reglas del motor de cada cuenta.',
    funciones: [
      { titulo: 'Vigilar y modo', texto: 'Vigilar (leer) y modo activo o simulación.' },
      { titulo: 'Países', texto: 'Dónde se vigila y se compite; cada uno con su Buy Box, moneda e IVA.' },
      { titulo: 'Margen', texto: 'Margen mínimo en % o ganancia mínima en €, techo extra, envío FBM propio, comisiones con IVA, IVA por país.' },
      { titulo: 'Movimientos', texto: 'Paso de bajada, paso de subida, cambio máximo, ventaja Prime, si no alcanza (mantener o suelo), no competir con Amazon, esperas.' },
      { titulo: 'Blindaje', texto: 'Bajadas al día, bajada máxima del día, stock mínimo, cambios por pasada.' },
      { titulo: 'Frecuencias', texto: 'Cada cuánto se lee cada grupo.' },
      { titulo: 'Vendedores', texto: 'Rivales a ignorar (venden bajo coste, cuentas propias) e IDs de Amazon.' },
    ],
  },
  {
    id: 'clientes', titulo: 'Todos los clientes', resumen: 'Buy Box sin cliente elegido.',
    funciones: [
      { titulo: 'Vista de pájaro', texto: 'Cada cliente con su % de Buy Box, cuántas le quitan, cuántas se pueden ganar con margen, dinámicos, margen y avisos. Pulsa uno para entrar.' },
    ],
  },
]

/* ------------------------------------------------------------------ */
/* Tutorial                                                             */
/* ------------------------------------------------------------------ */

export interface PasoTutorial { titulo: string; texto: string[]; consejo?: string }

export const TUTORIAL: PasoTutorial[] = [
  {
    titulo: 'Elige el cliente',
    texto: [
      'Sin cliente, /dashboard/buybox enseña todos a vista de pájaro: % de Buy Box, cuántas le quitan, ganables y avisos. Pulsa uno para entrar.',
      'Dentro, el selector de arriba a la derecha cambia de cliente sin salir de la pestaña. Si el cliente tiene varias cuentas, debajo de las pestañas se elige una o todas.',
    ],
  },
  {
    titulo: 'Vigila (sin tocar precios)',
    texto: [
      'En una cuenta nueva, el Panel enseña la puesta en marcha. El primer paso es vigilar: se leen cada pocos minutos los productos con stock de los países elegidos y no cambia ningún precio.',
      'Elige los países en Ajustes › Países. Cada país tiene su propia Buy Box, moneda e IVA.',
    ],
    consejo: 'Deja vigilando un día antes de activar nada: el Panel, Decisiones y Competencia se llenan con lo que se lee.',
  },
  {
    titulo: 'Pon los costes',
    texto: [
      'Sin coste no hay margen ni suelo, y el motor no toca ese producto. Los costes salen de Ventas › Productos (Sellerboard), del último lote o de la ficha del producto aquí.',
      'Productos › «Sin coste» (o la tarjeta de Decisiones) dice cuáles faltan.',
    ],
  },
  {
    titulo: 'Revisa los datos raros',
    texto: [
      'Productos › «Dato raro»: coste, comisión, tarifa FBA o suelo que no cuadran, y lo que paró la barrera final. Cada fila dice qué no cuadra.',
      'Mientras sigan raros, el motor los lee pero no les cambia el precio.',
    ],
  },
  {
    titulo: 'Elige un perfil y el margen mínimo',
    texto: [
      'Prudente (15 %), equilibrado (10 %) o agresivo (6 %). Se aplica de un clic desde la puesta en marcha y se puede afinar en Ajustes.',
      'Si prefieres una ganancia fija por unidad («ganar 7 € por producto»), ponla en «O ganancia mínima por unidad (€)»: manda sobre el %.',
      'Antes de decidir, mira en Decisiones la curva «¿Y si cambio el margen mínimo?»: cuántas Buy Box se ganarían con cada mínimo.',
    ],
  },
  {
    titulo: 'Simula',
    texto: [
      'Pon la cuenta en modo simulación y enciende el dinámico en unos productos: el motor decide igual pero no escribe en Amazon.',
      'En Registro › «Simulados» ves cada precio que habría puesto y por qué.',
    ],
    consejo: 'Busca en los simulados bajadas que te sorprendan: casi siempre son un coste o un suelo mal puesto.',
  },
  {
    titulo: 'Activa el dinámico',
    texto: [
      'Pasa la cuenta a activo. Enciende el dinámico producto a producto, por marca («Activar toda la marca») o marcando todos los de la vista.',
      'Lo más rentable para empezar: Decisiones › «Buy Box que se pueden ganar y nadie está peleando» → «Ver» → marcar los de la vista → «Activar».',
      'O deja el encendido automático en Ajustes: cada 20 min enciende lo que tiene stock, coste y comisiones.',
    ],
  },
  {
    titulo: 'Sigue el día a día',
    texto: [
      'Panel: el % de Buy Box, la evolución y la salud del motor.',
      'Decisiones: qué hacer ahora, por orden de urgencia.',
      'Registro: qué ha hecho el motor y por qué (gana, pierde, precios, fallos).',
      'Competencia: quién nos quita la Buy Box, si tiene repricer y cuánto dinero hay en juego.',
    ],
  },
  {
    titulo: 'Si algo va mal',
    texto: [
      'Freno de emergencia (aviso rojo arriba): Amazon rechazó 5 precios seguidos y la cuenta no escribe durante 30 min. Mira los fallos en el Registro antes de quitarlo.',
      'Para parar un producto: apaga su dinámico. Para parar una cuenta: modo simulación o deja de vigilar en Ajustes.',
    ],
  },
]

export const PREGUNTAS: Array<{ p: string; r: string }> = [
  { p: '¿Puede el motor vender por debajo del coste?', r: 'No. Nunca escribe un precio por debajo del suelo, y el suelo es el precio que deja el margen mínimo después de coste, comisiones, tarifas, envío e IVA. Sin coste o sin comisiones no hay suelo y el producto no se toca. La barrera final lo comprueba otra vez antes de mandar.' },
  { p: '¿Por qué no baja si la Buy Box la tiene otro?', r: 'Mira el motivo en la fila o en la ficha. Lo normal: el precio para ganar está por debajo del suelo (sin remedio), ya ha bajado el máximo del día, queda poco stock, Amazon vende el producto, la Buy Box se la reparte con nosotros a este precio, o el precio no es lo que falla (vamos igual o más baratos y gana por Prime o valoraciones).' },
  { p: '¿Por qué sube un producto que no tiene rivales?', r: 'Con la Buy Box, el motor sube poco a poco hasta el FOEP, el techo o justo por debajo del siguiente rival. Sin nadie por encima y sin FOEP, solo hasta el rival más caro + el extra del techo; si nadie más vende, no sube solo. Y nunca más de un 10 % al día.' },
  { p: '¿Qué pasa si cambio un precio a mano en Seller Central?', r: 'El motor lo lee en la siguiente lectura y sigue desde ese precio. Si el producto está en dinámico, deja un aviso en el Registro («El precio ha cambiado fuera del motor») y puede volver a moverlo dentro de su suelo y techo: si quieres fijarlo, apaga su dinámico.' },
  { p: '¿Choca con los precios de Shoplamp o Entrais?', r: 'No: sus repricers se saltan lo que lleva este motor, y si no se puede saber qué lleva, no mandan nada en esa pasada.' },
  { p: '¿Cada cuánto se lee un producto?', r: 'Los dinámicos sin la Buy Box cada 5 min, con ella cada 15, el resto cada 60 y lo agotado cada 6 h. Se cambia en Ajustes › Frecuencias.' },
  { p: '¿Qué es «Nuestra · compartida»?', r: 'Amazon turna la Buy Box entre varios vendedores al mismo precio: unas veces sale la nuestra y otras la de otro. El motor la mantiene: subir la perdería y bajar empezaría una guerra.' },
  { p: '¿Por qué «Para ganar» está por encima del precio de la Buy Box?', r: 'Porque se compara puesto en casa: si la Buy Box lleva envío y nosotros no (o al revés), el precio de listing que gana puede ser más alto.' },
  { p: '¿De dónde salen los nombres de los rivales?', r: 'De Keepa, poco a poco y solo con los tokens que sobran (no se quitan a reseñas ni análisis). Mientras tanto sale su ID.' },
  { p: '¿Qué significa «Puede subir sin perderla»?', r: 'Tenemos la Buy Box (no compartida) y el rival más barato va por encima de nosotros al menos un 1 %. Se calcula hasta el FOEP si Amazon lo da o hasta un céntimo menos que ese rival (restando nuestro envío), sin pasar del techo. Es prudente: el envío del rival se toma como 0. Es un «hasta dónde», no un «sube ya»: con el dinámico en «Ganar y subir», el motor sube un 2 % cada vez y como mucho un 10 % al día.' },
]

export const GLOSARIO: Array<{ termino: string; def: string }> = [
  { termino: 'Buy Box', def: 'La oferta destacada de la ficha de Amazon («Añadir a la cesta»). Casi todas las ventas van a ella.' },
  { termino: 'FOEP', def: 'Featured Offer Expected Price: el precio al que Amazon dice que la oferta destacada sería la nuestra, tal como está la oferta hoy (por FBM, si va por FBM). Se pide para los dinámicos cada 30 min y para el resto sin la Buy Box cada 6 h. Para mover precios solo vale uno de menos de 45 min.' },
  { termino: 'Precio automático de Amazon', def: 'Las reglas de «Automatizar precios» de Seller Central: Amazon mueve el precio solo. Se mira una vez al día por oferta. Con el dinámico de aquí a la vez se pisarían, así que el motor no escribe en esos productos hasta que se le quita a Amazon (botón «Amazon» en Productos).' },
  { termino: 'Puesto en casa', def: 'Precio + envío: lo que paga de verdad el comprador. Es lo que se compara entre ofertas.' },
  { termino: 'Para ganar', def: 'El precio de listing al que la Buy Box sería nuestra: el FOEP (en Productos, con la marca «Amazon») o, sin él, la Buy Box puesta en casa menos un paso, menos nuestro envío (estimado).' },
  { termino: 'Suelo', def: 'El precio más bajo que puede poner el motor: el que deja exactamente el margen mínimo. Automático o a mano.' },
  { termino: 'Techo', def: 'El precio más alto que puede poner el motor. Automático (el mayor de Buy Box, nuestro precio y máximo de 30 días + un %) o a mano.' },
  { termino: 'Margen mínimo', def: 'Lo que tiene que dejar cada venta: un % sobre el precio sin IVA o una ganancia fija en € por unidad.' },
  { termino: 'Ganable con margen', def: 'Con stock, la tiene otro (o nadie) y se gana BAJANDO a «Para ganar» sin pasar del suelo, con margen positivo.' },
  { termino: 'No es el precio', def: 'Sin la Buy Box y ya somos los más baratos: bajar no la traería. O Amazon no enseña nuestra oferta en ese país, o no destaca a nadie, o gana otro por Prime, valoraciones o plazo.' },
  { termino: 'Sin remedio', def: 'Para ganarla habría que bajar del suelo.' },
  { termino: 'Dinámico', def: 'El motor puede cambiar el precio de ese producto. Apagado, solo lo lee.' },
  { termino: 'Estrategia', def: 'Cómo compite un producto: ganar y subir, agresiva, igualar, solo subir o proteger margen.' },
  { termino: 'Simulación', def: 'Modo de una cuenta en el que el motor decide pero no escribe en Amazon.' },
  { termino: 'Dato raro', def: 'Un coste, comisión, tarifa o suelo que no cuadra, o un precio que paró la barrera. El motor no toca el producto.' },
  { termino: 'Barrera final', def: 'La última comprobación antes de mandar un precio a Amazon.' },
  { termino: 'Freno de emergencia', def: '30 min sin escribir en una cuenta tras 5 rechazos seguidos de Amazon.' },
  { termino: 'Reparto', def: 'Amazon turna la Buy Box entre varios: hoy ha sido nuestra entre el 20 y el 80 % de las lecturas.' },
  { termino: 'Repricer', def: 'Programa que cambia el precio solo. Se nota en un rival que baja justo después de que bajemos.' },
  { termino: 'FBA / FBM', def: 'FBA: envía Amazon desde su almacén (Prime). FBM: envía el vendedor.' },
  { termino: 'Tasa digital', def: 'Lo que Amazon suma a sus tarifas en algunos países: 3 % en España, Francia e Italia; 2 % en Reino Unido.' },
  { termino: 'Prioridad', def: 'El orden en que se leen los productos: dinámicos sin la Buy Box, dinámicos, con stock y agotados.' },
]

export const LIMITES: string[] = [
  'El precio automático de la oferta para empresas (B2B) no se puede quitar ni poner desde aquí: Amazon no lo deja por la API. Se hace en Seller Central.',
  'Amazon no da la tarifa FBA de algunos ASIN («InvalidParameterValue»): en esos el estudio FBA no puede calcular el margen por FBA.',
  'Keepa no tiene Países Bajos, Suecia, Polonia, Bélgica ni Irlanda: ahí el estudio FBA usa solo las visitas de Amazon.',
  'Amazon no publica su ID de vendedor: para «No competir con Amazon» hay que ponerlo en Ajustes › Vendedores cuando se identifique en Competencia.',
  'El envío de cada rival no siempre se sabe: las comparaciones que lo necesitan lo toman como 0, que es lo prudente.',
  '«Se la reparte» y la cuota de hoy necesitan al menos 4 lecturas del día: a primera hora salen pocas.',
  'Los euros de Decisiones son por unidad vendida: no hay previsión de ventas por producto en la lista (la ficha sí tiene su historial).',
  '«Puede subir sin perderla» es hasta dónde: subir mucho de golpe puede hacer que Amazon deje de destacar la oferta (precio fuera de lo normal). El motor sube poco a poco y, si la pierde, vuelve a lo que funcionaba.',
]

/* ------------------------------------------------------------------ */
/* Búsqueda                                                             */
/* ------------------------------------------------------------------ */

/** Sin acentos y en minúsculas, para buscar «comision» y encontrar «comisión» */
export const normalizar = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

/** ¿Contiene el texto todas las palabras buscadas? */
export function casa(q: string, ...textos: Array<string | undefined | null>): boolean {
  const palabras = normalizar(q).split(/\s+/).filter(Boolean)
  if (palabras.length === 0) return true
  const todo = normalizar(textos.filter(Boolean).join(' '))
  return palabras.every((p) => todo.includes(p))
}

/** Cuántas novedades hay más nuevas que la última vista (por id). Sin ninguna vista: todas las de los últimos 14 días */
export function sinVer(ultimaVista: string | null, hoy = new Date().toISOString().slice(0, 10)): number {
  if (ultimaVista) {
    const i = NOVEDADES.findIndex((n) => n.id === ultimaVista)
    if (i >= 0) return i
  }
  const limite = new Date(Date.parse(`${hoy}T00:00:00Z`) - 14 * 86_400_000).toISOString().slice(0, 10)
  return NOVEDADES.filter((n) => n.fecha >= limite).length
}
