/**
 * EL REGISTRO DE LOS PROCESOS AUTOMÁTICOS.
 *
 * Envuelve lo que hace cada ruta de cron y deja una fila en `cron_ejecuciones`
 * (migración 137) con cuándo arrancó, cuánto tardó y cómo acabó.
 *
 *
 * POR QUÉ EXISTE ESTO
 * -------------------
 * Los tres crones llevaban desde el primer día pidiendo a `localhost:3000`
 * cuando el servidor escucha en el 80, y contestaban HTTP 000 en cada pasada. El
 * catálogo se quedó en «refrescado hace 17 horas», los trabajos de plataforma
 * acumularon 0 pasadas y la agenda solo se sincronizaba a mano.
 *
 * Nada de eso dio un error en ninguna pantalla. Se descubrió mirando los
 * registros del contenedor de casualidad.
 *
 *
 * SE REGISTRA AUNQUE FALLE, Y ESO ES EL PUNTO
 * -------------------------------------------
 * La fila se abre ANTES de trabajar y se cierra en un `finally`. Si la tarea
 * revienta, queda con `ok = false` y su error. Si el proceso se muere a medias
 * —el contenedor se reinicia, se acaba el tiempo— la fila se queda con `ok` a
 * NULL, y eso también dice algo: arrancó y no llegó al final.
 *
 * Lo único que NO deja rastro es que la ruta no llegue a ejecutarse. Y ahí la
 * ausencia es la señal: la pantalla enseña cuánto hace de la última pasada, así
 * que un cron muerto se ve como un hueco que crece.
 *
 *
 * EL REGISTRO NO PUEDE TUMBAR EL CRON
 * -----------------------------------
 * Todo lo de aquí va en try/catch propio. Si la tabla no existe todavía —las
 * migraciones se lanzan a mano y el código puede llegar antes— o Supabase no
 * contesta, se sigue trabajando igual. Un sistema de observación que rompe lo
 * que observa es peor que no tenerlo.
 */

import { createServiceClient } from '@/lib/supabase/service'
import { textoDeError } from './error-texto'
import { TIEMPO_MAXIMO_DE_MUESTRA_MS, anotarMuestra, decidirPorPresion, estadoDeLaPresion, otraPesadaEnMarcha, type EstadoDePresion, type PrioridadDeTarea } from './presion'

/** Los procesos que corren solos. El id es el que se guarda en la tabla */
export const TAREAS_CRON = [
  {
    id: 'amazon-sync',
    nombre: 'Catálogo de Amazon',
    ruta: '/api/amazon/cron-sync',
    cadaMinutos: 30,
    que:
      'Relee el catálogo de cada cuenta conectada —precios, stock y estado de los listings— y ' +
      'después ejecuta el ciclo de sincronismo de stock. Las dos cosas van en la misma pasada.',
  },
  {
    id: 'amazon-jobs',
    nombre: 'Trabajos de plataforma',
    ruta: '/api/amazon/cron-jobs',
    cadaMinutos: 10,
    que: 'Coge el siguiente trabajo de la cola —censo, atributos, BSR, inventario— y avanza un tramo.',
  },
  {
    /**
     * CADA SEIS HORAS, Y EL NÚMERO SALE DE UNA MEDIDA.
     *
     * España tiene precios dinámicos: un repricer la mueve sola. Medido sobre el
     * catálogo real, unas nueve referencias españolas cambian cada once horas, y
     * como España es la base de la regla, cada una arrastra hasta tres filas.
     *
     * Seis horas es el reparto entre dos costes: más a menudo es gastar cupo de
     * Amazon para no encontrar casi nada, y más espaciado es dejar a Francia,
     * Italia y Alemania colgando de un precio español que ya no existe durante
     * media jornada de ventas.
     *
     * Se cambia desde la pantalla de Sistema, no aquí.
     */
    id: 'shoplamp-precios',
    nombre: 'Precios de Shoplamp',
    ruta: '/api/precios-shoplamp/cron',
    cadaMinutos: 360,
    que:
      'Vuelve a aplicar la regla de España a Francia, Italia y Alemania y publica lo que haya ' +
      'cambiado. No limita cuánto sube o baja cada precio —eso es la regla del cliente—, solo se ' +
      'planta si de golpe cambian más de 400 referencias, que sería señal de que algo se ha roto.',
  },
  {
    /**
     * CADA 15 MINUTOS, Y SE PUEDE BAJAR A 10 DESDE SISTEMA.
     *
     * Lee en directo el stock de todos los listings de ShoesF (~14.000, unas 700
     * llamadas a Amazon: dos o tres minutos de cada cuarto de hora) y apunta
     * cuántos tienen y cuántos no. A 10 minutos son cuatro de cada diez con la
     * cola de lecturas ocupada, así que conviene mirar cómo va antes de bajarlo.
     */
    id: 'auditor-stock',
    nombre: 'Auditor de stock',
    ruta: '/api/auditor-stock/cron',
    cadaMinutos: 30,
    que:
      'Lee en directo el stock de todos los listings de ShoesF y guarda cuántos tienen y cuántos ' +
      'no, con el SKU, el ASIN y la cantidad de los que sí. No escribe nada en Amazon.',
  },
  {
    /**
     * NO TIENE RELOJ AQUÍ, Y ES A PROPÓSITO.
     *
     * `cadaMinutos: 1` porque la ruta corre cada minuto y no consulta
     * `tocaAhora()`: el intervalo de verdad —cada cuántas horas se recalcula y
     * se publica— vive en `publicar_cada_minutos` de la configuración del
     * motor de precios, que es donde se toca desde la pantalla.
     *
     * Correr cada minuto es lo que garantiza que no se quede ningún precio sin
     * mandar. Cuando una pasada deja pendientes no sella `publicado_at`, y la
     * del minuto siguiente los retoma. Estando dentro de amazon-sync —a quince
     * minutos— cada resto esperaba un cuarto de hora, y con 966 precios que
     * cambian eso era media hora para algo que cabe en una pasada.
     */
    id: 'entrais-precios',
    nombre: 'Precios de Entrais',
    ruta: '/api/entrais/cron-precios',
    cadaMinutos: 1,
    que:
      'Recalcula el precio de todo el catálogo con las reglas del motor y manda a Amazon los que ' +
      'han cambiado. La cadencia se ajusta en el motor de precios, no aquí.',
  },
  {
    // Buy Box: el motor de precios dinámicos propio (lib/buybox/servidor.ts). Cada minuto lee lo que toca de cada cuenta vigilada (lo disputado cada 5 min,
    // lo ganado cada 15, el resto cada hora) y mueve los precios de los productos en dinámico. Sin cuentas vigiladas contesta al momento sin hacer nada
    id: 'buybox',
    nombre: 'Buy Box: precios dinámicos',
    ruta: '/api/buybox/cron',
    cadaMinutos: 1,
    que:
      'Lee quién tiene la Buy Box de los productos de las cuentas vigiladas y, en los que tienen el precio dinámico encendido, baja lo justo para ' +
      'ganarla o sube poco a poco cuando la tiene, siempre entre el suelo y el techo. Lo apunta todo en el registro del módulo Buy Box.',
  },
  {
    // Precios dinámicos de Entrais en PcComponentes (lib/pccomponentes/dinamico-servidor.ts). El reloj está en su configuración (30 min por defecto)
    id: 'pcc-precios',
    nombre: 'Precios dinámicos de PcComponentes',
    ruta: '/api/pccomponentes/cron-precios',
    cadaMinutos: 1,
    que:
      'Compara las ofertas de Entrais en PcComponentes con las de las demás tiendas y las pone unos céntimos por debajo del más barato, ' +
      'nunca por debajo del margen mínimo. En ensayo solo apunta lo que haría. La cadencia se ajusta en su pantalla.',
  },
  {
    /**
     * VA APARTE DEL CICLO DE CATÁLOGO, Y ES EL MOTIVO DE QUE EXISTA.
     *
     * El stock FBA se leía dentro de `amazon-sync`, y solo si el tramo de
     * catálogo que tocaba en esa pasada contenía alguna referencia de FBA. Con
     * ShoesF —42.737 listings, de los que 1.756 son FBA, un 4 %— eso significa
     * que la lectura depende de por dónde vaya el barrido: puede tardar horas en
     * caer en un tramo con FBA, y mientras tanto el panel de remesas no tiene
     * con qué cuadrar.
     *
     * Aquí se pide el inventario de FBA DIRECTAMENTE, que devuelve solo lo que
     * está en los almacenes de Amazon sin recorrer el catálogo entero. Para
     * ShoesF son 1.756 referencias en vez de 42.737.
     *
     * Cada 4 horas (24 nov 2026; antes una vez al día). Una pasada cabe ~9 cuentas en sus 10 minutos y ya hay 15:
     * las que no cabían esperaban al día siguiente y, con el orden de antes, siempre eran las mismas (Portico
     * llevaba desde el 20 nov). Ahora la primera del día lee las más atrasadas y las de después solo lo que se
     * quedó fuera: lo ya leído hoy se salta (lib/fba/lectura-plan.ts), así que el resto de pasadas no gasta nada.
     */
    id: 'fba-remesas',
    nombre: 'Remesas a FBA',
    ruta: '/api/fba/cron-remesas',
    cadaMinutos: 240,
    que:
      'Trae el libro mayor de inventario de cada cuenta con remesas —entradas, ventas, ' +
      'devoluciones y mermas— y refresca el stock que Amazon tiene en sus almacenes. Es lo que ' +
      'descuenta las remesas y lo que permite cuadrarlas.',
  },
  {
    /**
     * CADA 5 MINUTOS: PIDE O RECOGE EL INFORME DE PEDIDOS DE CADA CUENTA (24 nov 2026).
     *
     * Las ventas por canal (FBA y FBM) para el plan de reposición: un ASIN que vende por FBM cuenta aunque en FBA no haya stock (lib/fba/pedidos.ts).
     * No espera a Amazon: en una pasada pide el informe y en otra lo recoge. Al día, cada cuenta se relee cada 6 horas. Solo lee de Amazon.
     */
    id: 'fba-pedidos',
    nombre: 'Ventas FBA y FBM (pedidos)',
    ruta: '/api/fba/cron-pedidos',
    cadaMinutos: 5,
    que:
      'Lee de Amazon los pedidos de cada cuenta con FBA y guarda cuántas unidades se venden al día de cada referencia, por FBA y por FBM ' +
      '(sin nada del comprador). Con eso el plan de reposición cuenta también lo que el cliente vende desde su almacén.',
  },
  {
    /**
     * CADA 5 MINUTOS: EL PANEL DE VENTAS (EL «SELLERBOARD» PROPIO, 26 nov 2026). Pedidos, movimientos de dinero y publicidad por producto de cada cuenta
     * dada de alta en `ventas_cuentas`, y el resumen por día. No espera a Amazon: pide en una pasada y recoge en otra. Solo lee de Amazon.
     */
    id: 'ventas',
    nombre: 'Ventas y beneficio (Sellerboard)',
    ruta: '/api/ventas/cron',
    cadaMinutos: 5,
    que:
      'Lee de Amazon los pedidos, el dinero (comisiones, reembolsos, tarifas) y la publicidad por producto de las cuentas del panel de ventas, y guarda ' +
      'una fila por producto y día. Sin nada del comprador.',
  },
  {
    /**
     * CADA 10 MINUTOS: RESEÑAS (Sellerboard propio, 26 nov 2026). Mete en la cola los pedidos de las cuentas con campaña activa y pide la reseña de Amazon
     * (Solicitations, el botón «Solicitar una reseña») de los que ya toca. ESCRIBE en Amazon: un correo de Amazon al comprador por pedido, una vez.
     */
    id: 'resenas',
    nombre: 'Reseñas (Sellerboard)',
    ruta: '/api/ventas/resenas/cron',
    cadaMinutos: 10,
    que:
      'Pide a Amazon la reseña de cada pedido de las cuentas con una campaña de reseñas activa, el número de días tras la entrega que diga la campaña ' +
      '(el mismo correo que el botón «Solicitar una reseña» de Seller Central). Una vez por pedido y sin datos del comprador.',
  },
  {
    id: 'fba-seguimiento',
    nombre: 'Seguimiento de envíos a FBA',
    ruta: '/api/fba/cron-seguimiento',
    cadaMinutos: 60,
    que:
      'Mira cada hora los envíos a FBA que siguen vivos: en qué estado están y cuántas unidades ' +
      'ha recibido Amazon. Apunta en el historial del envío cada vez que algo cambia. No escribe ' +
      'nada en Amazon.',
  },
  {
    /**
     * UNA VEZ AL DÍA, DESPUÉS DE LAS REMESAS.
     *
     * Lee de la base —no llama a Amazon— el inventario, los envíos y los ajustes de cada cliente conectado y decide qué merece un aviso:
     * rotura de stock según el plazo de reposición que haya puesto el equipo, envíos parados o recibidos de menos, descuadres, stock parado
     * y antiguo. Pesada porque recorre el libro mayor de cada cliente; el libro solo cambia una vez al día, así que más a menudo no aporta.
     */
    id: 'fba-alertas',
    nombre: 'Alertas de logística FBA',
    ruta: '/api/fba/cron-alertas',
    cadaMinutos: 1440,
    que:
      'Revisa cada cliente con Amazon conectado y avisa de lo que va mal en su logística FBA: productos que se quedan sin stock antes de ' +
      'que llegue una reposición, envíos parados o recibidos de menos, descuadres con Amazon y stock parado o demasiado antiguo. Los lunes ' +
      'manda el resumen semanal. Solo lee de la base del ERP.',
  },
  {
    /**
     * CADA 15 MINUTOS MIRA; SOLO CALCULA SI HAY ALGO NUEVO.
     *
     * El planificador de reposición FBA (spec remesas-pro D31): recalcula el plan de los clientes cuyo libro, remesas, envíos propuestos
     * o ajustes cambiaron desde su última pasada (o que no tienen pasada de hoy), reconcilia los envíos propuestos y avisa. Con el tiempo
     * que sobra, la IA revisa como mucho 3 planes. Lee de la base del ERP; no llama a Amazon. lib/fba/plan-datos.ts
     */
    id: 'fba-planificador',
    nombre: 'Planificador de reposición FBA',
    ruta: '/api/fba/cron-planificador',
    cadaMinutos: 15,
    que:
      'Calcula qué hay que enviar a Amazon, cuánto y antes de qué fecha para cada cliente con cambios desde la última vez, guarda los envíos ' +
      'propuestos y avisa al equipo de los urgentes. Después la IA revisa como mucho 3 planes. Solo lee de la base del ERP (no llama a Amazon).',
  },
  {
    /** 16 dic 2026: los envíos nuevos entran solos, sin «Importar pedidos». Qué se trae y qué no: lib/fba/envios-nuevos.ts y lib/fba/importar-solo.ts */
    id: 'fba-importar',
    nombre: 'Importar envíos a FBA',
    ruta: '/api/fba/cron-importar',
    cadaMinutos: 30,
    que:
      'Mira en la cuenta de Amazon de cada cliente los envíos a FBA que el ERP todavía no tiene y los importa solos (los que llevan fecha y son ' +
      'del periodo que el ERP ya sigue). Deja para «Importar pedidos» el historial, los que no llevan fecha y los que se parecen a una propuesta abierta.',
  },
  {
    /** 23 dic 2026: la pestaña «Almacenes» de Remesas tardaba uno o dos minutos cada vez (los informes de Amazon). Ver lib/fba/almacenes/servidor.ts */
    id: 'fba-almacenes',
    nombre: 'Almacenes de Amazon',
    ruta: '/api/fba/cron-almacenes',
    cadaMinutos: 60,
    que:
      'Lee de Amazon el stock de cada cliente en cada almacén (Europa, EE. UU. y México) y guarda la foto, para que la pestaña «Almacenes» ' +
      'de Remesas se abra al momento. Solo lee de Amazon; las fotos se guardan en Storage, no en la base.',
  },
  {
    /**
     * CADA 2 MINUTOS RECOGE; CADA 3 HORAS EMPIEZA UNA LECTURA NUEVA POR CUENTA.
     *
     * Trae de Amazon Ads el informe diario de campañas de cada cuenta de anunciante en uso y asignada y lo guarda (ads_rendimiento_diario), para que Marketing Test se abra al instante en vez de esperar
     * uno o dos minutos a Amazon. El informe tarda en estar listo, así que la pasada NO espera: pide, apunta los identificadores y los recoge en la pasada siguiente (lib/ads/sincronizar.ts). Solo LEE
     * de Amazon; no escribe nada en la cuenta del cliente.
     */
    id: 'ads-rendimiento',
    nombre: 'Rendimiento de Amazon Ads',
    ruta: '/api/ads/cron-rendimiento',
    cadaMinutos: 2,
    que:
      'Cada 3 horas trae de Amazon Ads el gasto, las ventas y los clics por día y campaña de cada cuenta de anunciante en uso, y los guarda para que Marketing Test se abra al instante. ' +
      'Vuelve a leer los últimos 14 días cada vez porque Amazon corrige las ventas atribuidas y, en las cuentas con el motor encendido, prepara las propuestas del día ' +
      '(las escribe en Amazon el agente o una persona, no esta tarea; solo en «piloto automático» aplica ella misma las negativas).',
  },
  {
    /**
     * CADA 5 MINUTOS, EL AGENTE PPC (lib/ads/agente/agente-cron.ts).
     *
     * En las cuentas con el agente encendido da hasta 3 pasos por cuenta (vigilar el gasto de hoy, aplicar, objetivos, cerebro con IA, resumen, efectos, términos de la semana,
     * calibrar) con 240 s por pasada. Va en su propio proceso, y no dentro de `ads-rendimiento`, porque el cerebro y las aplicaciones no caben en 90 s y porque ESCRIBE en Amazon.
     * Solo abre fila en el registro cuando hace algo (aplicar, ensayar, retener, deshacer, frenar, avisar o un error).
     */
    id: 'ads-agente',
    nombre: 'Agente PPC de Amazon Ads',
    ruta: '/api/ads/cron-agente',
    cadaMinutos: 5,
    que:
      'Cada 5 minutos, en las cuentas con el agente PPC encendido: mira el gasto de hoy contra los presupuestos, decide y APLICA cambios en Amazon Ads (negativas, pujas, presupuestos, pausas) ' +
      'con topes y freno, mide lo que hizo y avisa en #notificaciones-erp. ESCRIBE en la cuenta del cliente.',
  },
  {
    /**
     * CADA 3 MINUTOS MIRA; CADA DÍA LEE LAS FICHAS Y CADA SEMANA Y CADA MES, EL INFORME DE BRAND ANALYTICS.
     *
     * Para los productos que se siguen en SEO Test: el texto de su ficha y las búsquedas de Amazon donde aparecen (Search Query Performance), con la parte de impresiones, clics y compras que se
     * llevan. Pide el informe y lo recoge en la pasada siguiente (lib/seo/lectura.ts): nunca espera a Amazon. Solo LEE.
     */
    id: 'seo-lecturas',
    nombre: 'SEO de los productos',
    ruta: '/api/seo/cron',
    cadaMinutos: 3,
    que:
      'Para los productos seguidos en SEO Test, lee una vez al día el texto de su ficha y, cada semana y cada mes, el informe de Brand Analytics con las búsquedas de Amazon donde aparecen y la parte de ' +
      'impresiones, clics y compras que se llevan. Solo lee: no toca nada en la cuenta del cliente.',
  },
  {
    /**
     * EL TRÁFICO DE LOS CLIENTES CON ENLACE (migración 322). Un informe de Ventas y tráfico por día y cliente: recoge los terminados y pide los que faltan
     * (al crear un enlace rellena el histórico, ~30 días por hora). Si no hay enlaces activos, contesta sin abrir fila. lib/trafico/sincronizar.ts
     */
    id: 'trafico-cliente',
    nombre: 'Tráfico para clientes (enlace)',
    ruta: '/api/trafico/cron',
    cadaMinutos: 2,
    que: 'Lee de Seller Central, día a día y por ASIN, las sesiones, visitas, Buy Box, unidades y ventas de los clientes con enlace de tráfico, para su página. Solo lee de Amazon.',
  },
  {
    id: 'seo-competencia',
    nombre: 'Competencia de SEO (foto diaria)',
    ruta: '/api/seo/competencia-diaria',
    cadaMinutos: 60,
    que:
      'Una vez al día, la foto de cada ASIN de la competencia que se sigue en SEO Test (título, viñetas, imágenes, BSR y, con presupuesto, el precio y la Buy Box) y los cambios frente a la foto ' +
      'anterior. Solo lee: no toca nada en la cuenta del cliente.',
  },
  {
    id: 'stock-verificacion',
    nombre: 'Verificación del stock subido',
    ruta: '/api/stock-sync/cron-verificacion',
    cadaMinutos: 5,
    que:
      'Media hora después de subir el stock de un cliente con verificación (Lenobotics, Shoplamp), ' +
      'vuelve a leer en Amazon lo que ha quedado de cada SKU enviado, lo compara con lo que se mandó ' +
      'descontando las ventas, guarda el informe y avisa a Slack. No corrige nada: solo lee.',
  },
  {
    /**
     * CADA HORA, Y CADA PASADA REVISA SOLO UNA PARTE.
     *
     * Amazon solo deja leer las incidencias de veinte listings por llamada y comparte
     * el cupo con el catálogo y con el auditor. Una cuenta como ShoesF (43.800
     * listings en cuatro países) no se revisa entera cada hora: cada pasada coge los
     * más urgentes —con stock y sin revisar, o con problemas abiertos— y deja el resto
     * para la siguiente. El reparto vive en lib/cumplimiento/pendientes.ts.
     */
    id: 'cumplimiento',
    nombre: 'Cumplimiento de listings',
    ruta: '/api/cumplimiento/cron',
    cadaMinutos: 60,
    que:
      'Lee en Amazon las incidencias de los listings de cada cuenta —atributos que faltan, ' +
      'seguridad de producto, mercancías peligrosas, productos ocultos— empezando por los que ' +
      'tienen stock, y las guarda por cliente. No escribe nada en Amazon.',
  },
  {
    /**
     * CADA COMERCIAL TIENE SU CUENTA DE RINKEL, Y CADA UNA SE LEE POR SEPARADO.
     *
     * Cada persona vincula su clave de la API en su panel «Mi rendimiento» y esta tarea lee las llamadas nuevas
     * de TODAS las cuentas vinculadas, una detrás de otra, con un presupuesto de tiempo: la que no cabe en esta
     * pasada se retoma en la siguiente, empezando por la que lleva más tiempo sin leerse. Lo reciente cuesta una
     * o dos peticiones por cuenta; el histórico de una cuenta recién vinculada lo va completando por tramos
     * (lib/rendimiento/sincronizar.ts).
     *
     * Cada MINUTO (eran diez hasta el 23 oct 2026 y dos hasta el 28 oct, que Raúl pidió que lo que se habla llegue al ERP lo antes
     * posible): la lista de llamadas del día es lo que mira un supervisor para saber cómo va el equipo, y la transcripción
     * (`rinkel-transcribir`) necesita que la llamada ya esté aquí para empezar a los 45 s de colgar. Cuesta una o dos peticiones por cuenta
     * y unos 6 s por pasada con las cinco cuentas (medido: 0 fallos en 400 pasadas; Rinkel no publica límites y, si se pasara, contesta
     * 429 y la pasada sale en rojo en Sistema). Mientras alguien tiene Cold Calling abierto, su propia pantalla lee su cuenta cada 30 s
     * (components/cold-calling/useSincronizarRinkel.ts) y la llamada llega en unos 20 s. Se cambia desde Sistema sin tocar código.
     */
    id: 'rinkel-llamadas',
    nombre: 'Llamadas de Rinkel',
    ruta: '/api/rendimiento/cron',
    cadaMinutos: 1,
    que:
      'Lee de Rinkel las llamadas nuevas de cada comercial que ha vinculado su clave, con la grabación de ' +
      'las que la tienen, para el panel «Mi rendimiento». No escribe nada en Rinkel.',
  },
  {
    /**
     * DOS VECES POR MINUTO, Y ES EL INTERRUPTOR DEL GASTO.
     *
     * Pasa a texto las llamadas contestadas de Rinkel que ya tienen grabación y están enlazadas con un lead, y deja en la ficha del lead
     * el resumen, la línea de la conversación y el siguiente paso (lib/transcripcion/motor.ts). El gasto es casi todo el audio: unos
     * 0,0045 $ por minuto con `gpt-transcribe`, y con las 35–50 llamadas al día de hoy son unos 4–5 $ al mes. Apagar este proceso desde
     * Sistema detiene el gasto en el acto; el tope de minutos al día de la fila de ajustes (migración 244) lo vigila además por dentro.
     *
     * Empieza a los 45 s de colgar (ajuste `espera_tras_colgar_s`, migración 259; eran 90) y el script de crond (scripts/rinkel-transcribir.sh) la ofrece
     * cada 30 s: crond no baja de un minuto, así que el script llama dos veces por minuto y aquí «1 minuto» significa «cada 30 s». Antes pasaba cada dos
     * minutos y la espera de turno era de 53 s de mediana; con esto es de ~15 s: el resumen sale a ~1 min 15 s de colgar en vez de 2 min 38 s. Si en
     * Sistema se pone más de un minuto, el reloj de `tocaAhora` se queda con los avisos que le tocan (los minutos se redondean al medio minuto).
     * Una pasada vacía cuesta ~1 s y 4 consultas pequeñas; el gasto de IA no cambia: cada llamada se transcribe una vez.
     */
    id: 'rinkel-transcribir',
    nombre: 'Transcripción de llamadas',
    ruta: '/api/rendimiento/transcribir',
    cadaMinutos: 1,
    que:
      'Pasa a texto con IA las llamadas contestadas de Rinkel que tienen grabación y lead, y deja en la ficha el resumen, la ' +
      'línea de la conversación, el siguiente paso y quién habla en la transcripción entera. Empieza a los 45 s de colgar y mira ' +
      'cada 30 s. Cada llamada se transcribe una sola vez (unos 0,005 $ por minuto de audio). Apagarlo aquí detiene el gasto. ' +
      'Solo lee de Rinkel.',
  },
  {
    /**
     * CADA COMERCIAL TIENE SU BUZÓN, Y CADA UNO SE LEE POR SEPARADO.
     *
     * Cada persona conecta su buzón de Hostinger en «Correo» y esta tarea trae los mensajes nuevos de TODOS los
     * buzones conectados (Entrada y Enviados), uno detrás de otro y con un presupuesto de tiempo: el que no cabe en
     * esta pasada se retoma en la siguiente, empezando por el que lleva más tiempo sin leerse. Un buzón al que el
     * servidor rechaza la contraseña se deja de intentar hasta que su dueño la vuelva a escribir (seguir probando
     * acaba bloqueando la cuenta en el proveedor), y uno que falla por otra causa espera cada vez más entre intentos.
     *
     * Cada minuto porque es el correo de gente que habla con clientes (antes, cada tres: un correo tardaba hasta ese tiempo en llegar a
     * quien no tenía la pantalla abierta). Una pasada con 9 buzones dura ~12 s y mientras la anterior siga en marcha la siguiente no empieza.
     * Además, mientras alguien tiene Correo abierto, la propia pantalla pide una lectura al buzón que mira cada 30 s.
     */
    id: 'correo-sync',
    nombre: 'Correo de los comerciales',
    ruta: '/api/correo/cron',
    cadaMinutos: 1,
    que:
      'Trae a Correo los mensajes nuevos de cada buzón conectado, de Entrada y de Enviados, y recoge lo que se ' +
      'haya leído en el webmail. Solo lee: no envía, no borra ni marca nada en el servidor de correo.',
  },
  {
    /**
     * CADA MINUTO, Y EL INTERRUPTOR REAL ESTÁ EN CORREO → SECUENCIAS → AJUSTES.
     *
     * Es el motor de los seguimientos automáticos de correo (lib/correo/secuencias/motor.ts): vigila si algún lead ha contestado, reparte las horas,
     * y manda los seguimientos que ya llegan a su hora, repartidos entre todos los buzones de 9 a 18 (hora de Madrid) de lunes a viernes. NACE
     * APAGADO Y EN ENSAYO: aunque este proceso corra cada minuto, mientras el interruptor de las secuencias esté apagado cada pasada contesta «apagado»
     * y no toca nada. Apagarlo AQUÍ lo detiene del todo (ni vigila ni envía), pero lo normal es pararlo desde la pantalla de Secuencias.
     *
     * Cada minuto porque los envíos se reparten al segundo (nunca dos a la vez) y una respuesta del lead tiene que cortar la secuencia en cuanto entra.
     */
    id: 'correo-secuencias',
    nombre: 'Seguimientos de correo',
    ruta: '/api/correo/secuencias/cron',
    cadaMinutos: 1,
    que:
      'Manda los seguimientos automáticos de correo a su hora, desde el buzón de cada comercial y en el mismo hilo, entre las 9:00 y las 18:00 ' +
      '(hora de Madrid, de lunes a viernes). Antes de cada envío lee el buzón y la ficha del lead: si ha contestado, ha rebotado o se ha hablado con él, ' +
      'no sale. Con el interruptor de Correo → Secuencias apagado (o en ensayo) no envía nada.',
  },
  {
    /**
     * CADA TRES MINUTOS, Y NACE SIN PERMISOS: HASTA QUE SE AUTORICEN EN GOOGLE WORKSPACE NO HACE NADA (Y LO DICE).
     *
     * Lee de Gmail los correos de Gemini (las notas de las reuniones de Meet), abre el documento «Notas de Gemini» de las reuniones con clientes, las casa con su ficha del CRM
     * y pasa por la IA las que ya tienen cliente (lib/crm/gemini/). Hace falta autorizar `gmail.readonly` y `documents.readonly` a la cuenta de servicio de Google en la
     * delegación en todo el dominio, y activar las APIs de Gmail y de Docs en Google Cloud; mientras no estén, cada pasada sale en rojo con la frase de qué falta.
     *
     * El gasto es la IA: unos 0,08 $ por reunión con cliente (gpt-5.6-terra), y solo las reuniones con clientes: las internas del equipo no se abren ni se analizan. Apagar
     * este proceso desde Sistema lo detiene todo (ni lee ni gasta). Cada tres minutos porque una nota llega a los pocos minutos de acabar la reunión.
     */
    id: 'notas-gemini',
    nombre: 'Notas de reunión (Gemini)',
    ruta: '/api/crm/notas-gemini/cron',
    cadaMinutos: 3,
    que:
      'Lee de Gmail las notas que Gemini deja de cada reunión, abre el documento de las reuniones con clientes, las enlaza con su ficha del CRM y las analiza con IA ' +
      '(resumen, dolores, objeciones, respuestas del guion y propuesta sugerida). Las reuniones internas del equipo se ignoran: solo se apunta su título. Solo lee de Google.',
  },
  {
    /**
     * CADA DOS MINUTOS. LA PRIMERA VEZ SE HACE SOLO.
     *
     * Deduce en qué comunidad autónoma está cada lead (lib/ubicacion/) para avisar en su ficha de que ese día es festivo allí (lib/festivos/). En cuanto la migración 263 esté
     * lanzada, la primera pasada empieza por los ~35.000 leads que hay y las siguientes seis o siete acaban (unos 100 por segundo, para no cargar el tiempo real); después
     * solo coge los leads nuevos y los que cambian de ciudad, provincia, dirección, registro, teléfono o web. Con nada que hacer, cada pasada es una consulta de milisegundos.
     * Mientras falte la migración, cada pasada lo dice y no toca nada. Apagarlo desde Sistema no rompe nada: los avisos de festivos se quedan con lo ya ubicado.
     */
    id: 'ubicacion-leads',
    nombre: 'Ubicación de los leads',
    ruta: '/api/cold-calling/ubicacion/cron',
    cadaMinutos: 2,
    que:
      'Deduce la comunidad autónoma (y el municipio, si se sabe) de cada lead nuevo o cambiado a partir de su ciudad, provincia, dirección, registro mercantil, teléfono y web, ' +
      'para avisar de los festivos. Solo escribe esas columnas del lead.',
  },
  {
    /**
     * CADA DOS MINUTOS. SOLO RECOGE LO QUE NO ES DEL COMERCIAL EN LAS LISTAS DE CICLO.
     *
     * Desde el 30 oct 2026 las fases (Fase 2, Fase 3, «No responde») las PULSA LA PERSONA en la ficha (lib/cold-calling/ciclo-manual.ts) y este proceso ya no las hace avanzar: ni lee secuencias de
     * correo, ni leads en Fase 1, ni llamadas de Rinkel. Solo (1) quita la fase a quien ya salió del ritmo (la IA que cierra por «no me interesa» y la rellamada sola cambian el estado sin pasar por
     * la ficha) y (2) devuelve a Fase 1 a los de «No responde» cuando se cumplen sus 60 días. Solo ESCRIBE en cold_leads. Mientras falte la migración 264 cada pasada lo dice y no toca nada; con nada que
     * hacer es una consulta pequeña. Apagarlo desde Sistema deja las fases donde están: no rompe nada, pero nadie quitaría la fase a quien ya salió del ritmo ni devolvería a Fase 1 a los de «No responde».
     */
    id: 'ciclo-leads',
    nombre: 'Ciclo comercial',
    ruta: '/api/cold-calling/ciclo/cron',
    cadaMinutos: 2,
    que:
      'Desde el 30 oct 2026 las fases las pulsa la persona en la ficha. Este proceso solo quita la fase a los leads del ciclo que ya salieron del ritmo (En seguimiento, Cita, No le interesa…) y ' +
      'devuelve a Fase 1 a los de «No responde» a los 60 días. Solo escribe en el lead; no lee secuencias ni llamadas.',
  },
  {
    /**
     * CADA DOS MINUTOS. LA RED DE SEGURIDAD DEL WEBHOOK DE NOTION.
     *
     * El webhook de Notion llevaba activo sin recibir un solo evento (8 nov 2026), así que lo que se edita en Notion llega al ERP por esta pasada: manda lo pendiente del ERP, trae lo que cambió en
     * Notion desde la última vez y crea las tareas que se repiten. Una pasada que encuentra otra en marcha se salta sola (el turno de notion/sync.ts). Ligera: pregunta a Notion solo por lo editado
     * desde la última lectura de cada cliente.
     */
    id: 'tareas-notion',
    nombre: 'Tareas de clientes con Notion',
    ruta: '/api/tareas-clientes/notion/cron',
    cadaMinutos: 10,
    que:
      'Envía a Notion lo que se ha cambiado en el ERP, trae lo que se ha editado en Notion y crea las tareas que se repiten (plantillas recurrentes), sin que nadie tenga el ERP abierto.',
  },
  {
    /**
     * CADA DIEZ MINUTOS. LAS TAREAS QUE PROPONE LA IA TRAS UNA REUNIÓN CON UN CLIENTE.
     *
     * Parte de las notas de Gemini que el CRM dejó como «ignoradas» (reuniones que no son de venta) y cuyo título lleva el nombre de un cliente de tareas («Seguimiento Semanal | Solter»): abre
     * SOLO esas (correo y documento), le pide a la IA las tareas con las reglas de siempre (En progreso lo nuestro, Backlog lo del cliente) y las guarda como PROPUESTAS que el equipo acepta o
     * descarta en la página del cliente. Tres reuniones como mucho por pasada; sin nada que hacer es una consulta pequeña. Nada se crea solo. Solo LEE de Google.
     */
    id: 'tareas-reuniones',
    nombre: 'Tareas propuestas desde reuniones',
    ruta: '/api/tareas-clientes/reuniones/cron',
    cadaMinutos: 10,
    que:
      'Lee las notas de Gemini de las reuniones de seguimiento con clientes y propone a la IA las tareas que salen de ellas, para que el equipo elija las buenas en la página del cliente. No crea nada solo.',
  },
  {
    /**
     * CADA MINUTO, Y SIN NADA QUE HACER ES UNA CONSULTA PEQUEÑA.
     *
     * Manda como notificación al móvil o al ordenador los avisos NUEVOS de la campana (de los últimos diez minutos, sin leer) a quien haya activado los avisos push, según lo que haya
     * elegido recibir (solo tareas o todo). Solo escribe en `push_enviados` y en `push_suscripciones`; no toca los avisos.
     */
    id: 'push-avisos',
    nombre: 'Avisos push al móvil',
    ruta: '/api/push/cron',
    cadaMinutos: 1,
    que: 'Manda a los móviles y ordenadores con los avisos activados las notificaciones nuevas de la campana, aunque la app esté cerrada.',
  },
  {
    /**
     * CADA MINUTO, Y SIN NADA PENDIENTE ES UNA CONSULTA PEQUEÑA.
     *
     * Avisa por la campana (y el móvil) de los recordatorios del chat cuya hora ha llegado y envía los mensajes programados que ya tocan, como si su autor los escribiera entonces.
     * Cada uno se «reclama» antes de hacerlo (marcándolo como enviado), así que dos pasadas que se solapen no lo repiten.
     */
    id: 'chat-avisos',
    nombre: 'Chat: recordatorios y mensajes programados',
    ruta: '/api/chat/cron',
    cadaMinutos: 1,
    que: 'Avisa de los recordatorios del chat cuando llega su hora y envía los mensajes programados.',
  },
  {
    /**
     * UNA VEZ AL DÍA, EN HORARIO DE OFICINA DE UN DÍA LABORABLE.
     *
     * Lee de Zoho las facturas por cobrar y avisa en la campana de los administradores de las que llevan 3 días laborables o más vencidas
     * sin recordatorio (una vez por factura). No manda nada al cliente: el recordatorio se manda a mano desde Facturación → Cobros.
     */
    id: 'facturas-impagadas',
    nombre: 'Facturas sin pagar',
    ruta: '/api/facturacion/cron-impagadas',
    cadaMinutos: 1440,
    que:
      'Una vez al día, en horario de oficina, mira en Zoho las facturas vencidas y avisa en la campana de las que llevan 3 días laborables o más sin pagar y sin recordatorio. ' +
      'No manda nada al cliente.',
  },
  {
    /**
     * UNA VEZ AL DÍA, POR LA MAÑANA (DE 8 A 21 H DE ESPAÑA).
     *
     * Repasa los movimientos del banco sin categorizar (como el botón «Repasar sin casar» de Bancos) y busca en el Gmail de business@ las
     * facturas en PDF de los proveedores para adjuntarlas a su gasto en Zoho (Raúl, 28 dic 2026). lib/facturacion/facturas-gastos-servidor.ts
     */
    id: 'contabilidad-diaria',
    nombre: 'Banco y facturas de gastos',
    ruta: '/api/facturacion/cron-diaria',
    cadaMinutos: 1440,
    que:
      'Una vez al día, por la mañana: categoriza en Zoho los movimientos del banco que el ERP reconoce y adjunta a cada gasto la factura en PDF que el proveedor mandó a business@. ' +
      'Lo que no reconoce lo deja para revisar.',
  },
  {
    /**
     * CADA MINUTO, Y SIN SALDO EN KEEPA CONTESTA AL MOMENTO.
     *
     * Analiza con Keepa la siguiente tienda de la cola (bucket `analisis-keepa` de Storage) cuando hay saldo para una entera (~150 tokens; el
     * plan da 21 por minuto, así que una cada 6-7 minutos) y deja su informe en `analisis_amazon` con el lead marcado «Con informe».
     * Solo LEE de Keepa. lib/analisis-amazon/recogida.ts
     */
    id: 'analisis-keepa',
    nombre: 'Análisis de Amazon (Keepa)',
    ruta: '/api/analisis/cron',
    cadaMinutos: 1,
    que: 'Analiza con Keepa la siguiente tienda de las listas de vendedores de Amazon y deja su informe en la ficha del lead (casilla «Con informe»).',
  },
  {
    /**
     * UNA VEZ AL DÍA, LOS LUNES Y LOS JUEVES EN HORARIO DE OFICINA.
     *
     * Avisa en la campana al responsable de cada cuenta de cliente: el lunes, qué toca esa semana del ciclo S1–S4 y lo que ya espera (propuestas
     * de PPC, fichas con stock con problemas); el jueves, solo lo que le falta. Solo escribe en la campana. lib/cuentas/avisos.ts
     */
    id: 'cuentas-avisos',
    nombre: 'Avisos de las cuentas de clientes',
    ruta: '/api/cuentas/cron',
    cadaMinutos: 1440,
    que: 'Los lunes y los jueves avisa al responsable de cada cuenta de cliente de qué toca esa semana y de lo que le falta. Solo escribe en la campana.',
  },
  {
    id: 'calendario',
    nombre: 'Agenda con Google',
    ruta: '/api/appointments/cron-sync',
    /**
     * Cada minuto (eran 3). Una pasada dura ~1 s y solo pregunta a Google por lo que cambió desde la anterior, así que más seguido casi no cuesta nada; y ahora que la
     * agenda no deja agendar encima de un hueco de Google, que un hueco nuevo tarde minutos en llegar es dejar una puerta abierta a agendar encima. La ruta no deja que se
     * solapen dos pasadas (lib/correo/cron-solape.ts). OJO: este valor es el de por defecto; si en `cron_config` hay una fila de `calendario`, manda la de la tabla.
     */
    cadaMinutos: 1,
    que: 'Trae al ERP las citas creadas, movidas o canceladas directamente en Google Calendar.',
  },
] as const

export type TareaCron = (typeof TAREAS_CRON)[number]['id']

/**
 * CÓMO SE TRATA CADA PROCESO CUANDO LA BASE DE DATOS VA JUSTA (lib/sistema/presion.ts).
 *
 * `Record<TareaCron, …>` y no un objeto suelto: un proceso nuevo en TAREAS_CRON no compila hasta que se decide cuánto importa, que es justo la decisión que no se debe olvidar.
 *
 *   esencial  corre SIEMPRE. Leer las llamadas, el correo y la agenda, mandar los seguimientos y los precios: ligeros, y lo que no se puede dejar de hacer.
 *   normal    espera solo con la base casi sin contestar.
 *   baja      espera también con la base lenta (y con la lenta corre igualmente si lleva más de `ayunoMaxMin` sin hacerlo).
 *   pesada    dura minutos: no empieza si hay otra pesada en marcha (una a la vez).
 *
 * Medido el 29 oct 2026 sobre 24 h de cron_ejecuciones: el catálogo de Amazon (6 min de media cada 15), el auditor de stock (2,5 min cada 10) y los trabajos de plataforma (1 min cada 5)
 * eran el 66 % del trabajo automático; las llamadas de Rinkel y el correo, otro 25 %, pero con consultas pequeñas.
 */
export const POLITICA_DE_CARGA: Record<TareaCron, { prioridad: PrioridadDeTarea; pesada?: true; ayunoMaxMin?: number }> = {
  'amazon-sync': { prioridad: 'baja', pesada: true, ayunoMaxMin: 45 },
  'amazon-jobs': { prioridad: 'baja', pesada: true, ayunoMaxMin: 60 },
  'shoplamp-precios': { prioridad: 'normal' },
  'auditor-stock': { prioridad: 'baja', pesada: true, ayunoMaxMin: 120 },
  'entrais-precios': { prioridad: 'esencial' },
  'pcc-precios': { prioridad: 'normal' },
  // Escribe precios y persigue la Buy Box: no puede quedarse parado aunque la base vaya justa (sus escrituras son pequeñas)
  buybox: { prioridad: 'esencial' },
  'fba-remesas': { prioridad: 'baja', pesada: true, ayunoMaxMin: 12 * 60 },
  'fba-seguimiento': { prioridad: 'normal' },
  'fba-pedidos': { prioridad: 'baja', ayunoMaxMin: 6 * 60 },
  ventas: { prioridad: 'baja', ayunoMaxMin: 60 },
  resenas: { prioridad: 'baja', ayunoMaxMin: 6 * 60 },
  'fba-alertas': { prioridad: 'baja', pesada: true, ayunoMaxMin: 30 * 60 },
  'fba-planificador': { prioridad: 'baja', pesada: true, ayunoMaxMin: 30 * 60 },
  // Pocas consultas a la base (casi todo es esperar a Amazon): que no pase de 3 h sin traer los envíos nuevos
  'fba-importar': { prioridad: 'baja', ayunoMaxMin: 3 * 60 },
  // Casi todo es esperar a Amazon (una consulta pequeña a la base por cuenta): que no pase de 3 h sin poner al día las fotos
  'fba-almacenes': { prioridad: 'baja', ayunoMaxMin: 3 * 60 },
  'ads-rendimiento': { prioridad: 'baja', ayunoMaxMin: 6 * 60 },
  // El agente PPC escribe en Amazon y vigila el gasto del día: no puede pasar más de media hora sin correr aunque la base vaya justa
  'ads-agente': { prioridad: 'normal', ayunoMaxMin: 30 },
  'seo-lecturas': { prioridad: 'baja', ayunoMaxMin: 12 * 60 },
  'seo-competencia': { prioridad: 'baja', ayunoMaxMin: 24 * 60 },
  'trafico-cliente': { prioridad: 'baja', ayunoMaxMin: 6 * 60 },
  'stock-verificacion': { prioridad: 'normal' },
  cumplimiento: { prioridad: 'baja', pesada: true, ayunoMaxMin: 180 },
  'rinkel-llamadas': { prioridad: 'esencial' },
  'rinkel-transcribir': { prioridad: 'esencial' },
  'correo-sync': { prioridad: 'esencial' },
  'correo-secuencias': { prioridad: 'esencial' },
  'notas-gemini': { prioridad: 'normal' },
  'ubicacion-leads': { prioridad: 'baja', ayunoMaxMin: 60 },
  'ciclo-leads': { prioridad: 'normal' },
  calendario: { prioridad: 'esencial' },
  'tareas-notion': { prioridad: 'normal' },
  'tareas-reuniones': { prioridad: 'normal' },
  'push-avisos': { prioridad: 'normal' },
  'chat-avisos': { prioridad: 'normal' },
  'facturas-impagadas': { prioridad: 'normal' },
  'contabilidad-diaria': { prioridad: 'normal' },
  'cuentas-avisos': { prioridad: 'normal' },
  // Casi todo es esperar a Keepa; en la base, unas pocas consultas por tienda
  'analisis-keepa': { prioridad: 'baja', ayunoMaxMin: 30 },
}

const esPesada = (tarea: string): boolean => POLITICA_DE_CARGA[tarea as TareaCron]?.pesada === true

/** Una pasada pesada que lleva más de esto sin terminar se da por muerta (el catálogo más largo midió 14 minutos) */
const TOPE_DE_PASADA_PESADA_MS = 25 * 60_000
/** Lo que dura el hueco que se reserva al decir «sí te toca»: si la ruta no llega a abrir su registro, el hueco se libera solo */
const DURACION_DE_LA_RESERVA_MS = 90_000
/** Las pasadas pesadas en marcha (las que ya abrieron su registro) y las que acaban de recibir el «sí» y todavía no. En memoria: el servidor es un solo proceso */
const enMarcha = new Map<string, number>()
const reservas = new Map<string, number>()
/** Los procesos que ya han avisado en el registro de que están aplazados (para avisar una vez y no cada minuto) */
const aplazadas = new Set<string>()

/** Cómo va la carga ahora mismo, para la pantalla de Sistema */
export function estadoDeLaCarga(): EstadoDePresion & { pesadasEnMarcha: string[] } {
  const ahora = Date.now()
  return { ...estadoDeLaPresion(ahora), pesadasEnMarcha: [...enMarcha].filter(([t, desde]) => esPesada(t) && ahora - desde < TOPE_DE_PASADA_PESADA_MS).map(([t]) => t) }
}

export interface ConfigCron {
  tarea: string
  cada_minutos: number
  activo: boolean
  /** true cuando sale del código y no de la tabla: la 138 no está lanzada */
  pordefecto?: boolean
}

/**
 * MARGEN AL COMPARAR EL INTERVALO.
 *
 * Sin él, un proceso «cada 15 minutos» acaba corriendo cada 16. El cron entra en
 * el segundo 0 de cada minuto, pero la pasada anterior arrancó en un segundo
 * cualquiera —pongamos las 10:00:05—: a las 10:15:00 han pasado 14 min 55 s, no
 * llega a 15, se salta, y le toca a las 10:16. Y como cada pasada empieza más
 * tarde que la anterior, el retraso se acumula solo.
 *
 * Con 59 segundos de margen se dispara en el primer minuto en que puede, que es
 * lo que uno espera al escribir «cada 15 minutos».
 */
const MARGEN_MS = 59_000

/**
 * Vive aquí y no en la ruta porque Next NO deja exportar constantes sueltas de
 * un fichero de ruta: solo los métodos HTTP y sus opciones. Compila igual y
 * revienta en `next build` con «is not a valid Route export field».
 */
export const FALTA_MIGRACION_CRON =
  'Falta la tabla del registro de procesos: lanza 137_cron_ejecuciones.sql en el editor SQL de Supabase.'

export function tareaCron(id: string) {
  return TAREAS_CRON.find((t) => t.id === id) ?? null
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/**
 * Quién ha lanzado esta pasada. null = el cron.
 *
 * Lo pone /api/sistema/cron cuando alguien pulsa «Lanzar ahora», y viaja por
 * cabecera porque el botón no llama a la función: llama a la MISMA ruta que
 * llama el cron, a propósito, para probar el camino y no solo el código.
 *
 * Se valida la forma antes de devolverlo: la columna es una clave foránea a
 * auth.users y un texto cualquiera haría fallar la escritura del registro. Como
 * `abrir()` se traga sus errores, ese fallo no se vería en ningún sitio — la
 * pasada quedaría sin registrar y parecería que el proceso no ha corrido.
 */
export function lanzadoPorDe(headers: Headers): string | null {
  const valor = headers.get('x-lanzado-por')
  return valor && UUID.test(valor) ? valor : null
}

/**
 * A partir de cuánto se considera que un proceso está parado.
 *
 * TRES veces su cadencia, no una: una pasada puede tardar, el contenedor puede
 * estar reiniciándose, y avisar al primer minuto de retraso convierte esto en el
 * aviso que salta siempre y que nadie lee. Con tres vueltas, un hueco ya no es
 * mala suerte.
 */
export function estaParada(cadaMinutos: number, ultima: string | null): boolean {
  if (!ultima) return true
  const minutos = (Date.now() - new Date(ultima).getTime()) / 60_000
  return minutos > cadaMinutos * 3
}

/* ------------------------------------------------------------------ */
/* El horario                                                          */
/* ------------------------------------------------------------------ */

/**
 * Cada cuánto corre cada proceso.
 *
 * SI LA TABLA NO ESTÁ, SE DEVUELVEN LOS VALORES DEL CÓDIGO. Las migraciones de
 * este ERP se lanzan a mano en el editor de Supabase, así que el código puede
 * estar desplegado antes que la 138 — y de las tres cosas que podía hacer esta
 * función en ese hueco (fallar, no ejecutar nada, o seguir con los intervalos de
 * siempre) solo la última deja el sistema como estaba.
 */
/** El guardián pregunta la configuración cada vez que una ruta entra (unas quince veces por minuto): una copia de 30 segundos le ahorra casi todas esas consultas */
const VIDA_DE_LA_COPIA_MS = 30_000
let copiaDeLaConfig: { at: number; datos: ConfigCron[] } | null = null

export async function leerConfigCron(opciones: { copia?: boolean } = {}): Promise<ConfigCron[]> {
  if (opciones.copia && copiaDeLaConfig && Date.now() - copiaDeLaConfig.at < VIDA_DE_LA_COPIA_MS) return copiaDeLaConfig.datos
  const pordefecto: ConfigCron[] = TAREAS_CRON.map((t) => ({
    tarea: t.id,
    cada_minutos: t.cadaMinutos,
    activo: true,
    pordefecto: true,
  }))

  try {
    const service = createServiceClient()
    const { data, error } = await service
      .from('cron_config')
      .select('tarea, cada_minutos, activo')
      .abortSignal(AbortSignal.timeout(TIEMPO_MAXIMO_DE_MUESTRA_MS))
    if (error) throw error

    const guardado = new Map((data ?? []).map((f) => [f.tarea as string, f as ConfigCron]))
    // Se recorre TAREAS_CRON y no la tabla: un proceso nuevo en el código tiene
    // que aparecer con su valor por defecto sin necesidad de otra migración, y
    // una fila huérfana de un proceso que ya no existe no debe salir en la
    // pantalla como si algo estuviera corriendo.
    const datos = pordefecto.map((d) => {
      const fila = guardado.get(d.tarea)
      return fila ? { ...fila, pordefecto: false } : d
    })
    copiaDeLaConfig = { at: Date.now(), datos }
    return datos
  } catch {
    return pordefecto
  }
}

export interface Veredicto {
  toca: boolean
  /** Para el registro del contenedor. Vacío cuando toca */
  motivo?: string
}

/**
 * ¿LE TOCA CORRER A ESTE PROCESO?
 *
 * La llaman las tres rutas de cron nada más entrar. El crontab del contenedor
 * las despierta CADA MINUTO y es aquí donde se decide, porque así el intervalo
 * es un dato de la base y no una línea del Dockerfile que hay que redesplegar
 * para cambiar.
 *
 *
 * MIRA LA ÚLTIMA PASADA AUTOMÁTICA, NO LA ÚLTIMA DE TODAS
 * -------------------------------------------------------
 * Si contara también las lanzadas a mano, pulsar «Lanzar ahora» para comprobar
 * algo retrasaría el automatismo un intervalo entero. Peor: en un proceso que
 * uno anda depurando a botonazos, el cron podría no volver a entrar en toda la
 * tarde y no se notaría, porque las pasadas manuales llenarían el hueco. Es la
 * misma trampa que ya nos costó meses con la agenda.
 *
 *
 * ESTO TAMBIÉN IMPIDE QUE SE SOLAPEN
 * ----------------------------------
 * `conRegistro` abre la fila ANTES de trabajar, así que una pasada en curso ya
 * cuenta como «última». Un refresco de catálogo que tarde trece minutos no va a
 * ver arrancar otro encima en el minuto siguiente.
 *
 *
 * ANTE LA DUDA, SE EJECUTA
 * ------------------------
 * Si la consulta falla o la migración no está, devuelve `toca: true`. Un
 * guardián del que depende que las cosas corran tiene que fallar hacia el lado
 * de que corran: equivocarse por ejecutar de más cuesta una pasada, y
 * equivocarse por no ejecutar deja el ERP parado en silencio, que es justo el
 * fallo que llevamos toda la semana pagando.
 */
export async function tocaAhora(tarea: TareaCron): Promise<Veredicto> {
  const config = (await leerConfigCron({ copia: true })).find((c) => c.tarea === tarea)
  if (!config) return { toca: true }
  if (!config.activo) return { toca: false, motivo: 'apagado desde la pantalla de Sistema' }

  let medida = false
  // El cronómetro empieza JUSTO antes de la consulta de abajo: leer la configuración (que unas veces sale de la copia y otras de la base) no puede alargar la medida
  let arranque = Date.now()
  try {
    const service = createServiceClient()
    arranque = Date.now()
    const { data, error } = await service
      .from('cron_ejecuciones')
      .select('iniciado_at')
      .eq('tarea', tarea)
      .is('lanzado_por', null)
      .order('iniciado_at', { ascending: false })
      .limit(1)
      .abortSignal(AbortSignal.timeout(TIEMPO_MAXIMO_DE_MUESTRA_MS))
    // La consulta que el guardián ya hacía es el cronómetro de la base: cuánto tarda en contestar una pregunta pequeña dice cómo va (lib/sistema/presion.ts)
    anotarMuestra(Date.now() - arranque, Boolean(error))
    medida = true
    if (error) throw error

    const ultima = data?.[0]?.iniciado_at as string | undefined
    if (!ultima) return alcanzaPorLaCarga(tarea, Number.POSITIVE_INFINITY)

    const transcurrido = Date.now() - new Date(ultima).getTime()
    if (transcurrido + MARGEN_MS >= config.cada_minutos * 60_000) return alcanzaPorLaCarga(tarea, transcurrido)

    return {
      toca: false,
      motivo: `le toca cada ${config.cada_minutos} min y van ${Math.round(transcurrido / 60_000)}`,
    }
  } catch {
    // Ver la cabecera: ante la duda, se ejecuta. Lo único que cambia es que una base que no contesta (esta consulta se agotó o falló) ya cuenta como una muestra mala, y lo que se
    // aplaza por la carga es trabajo de fondo que se recupera solo: lo esencial corre igualmente
    if (!medida) anotarMuestra(Date.now() - arranque, true)
    return alcanzaPorLaCarga(tarea, 0)
  }
}

/**
 * Le toca por el reloj: ¿y por la carga? Con la base lenta se aplaza el trabajo de fondo (según su prioridad) y las pesadas no coinciden. `sinCorrerMs` = lo que lleva sin arrancar
 * (infinito si nunca ha corrido; 0 si no se sabe, que es lo más prudente con la base sin contestar).
 */
export function alcanzaPorLaCarga(tarea: TareaCron, sinCorrerMs: number): Veredicto {
  const politica = POLITICA_DE_CARGA[tarea]
  const ahora = Date.now()
  const porPresion = decidirPorPresion(politica.prioridad, estadoDeLaPresion(ahora).nivel, sinCorrerMs / 60_000, politica.ayunoMaxMin ?? 60)
  if (!porPresion.corre) {
    // Un solo aviso al empezar a aplazarse (no uno por minuto mientras dure)
    if (!aplazadas.has(tarea)) {
      aplazadas.add(tarea)
      console.warn(`[cron] ${tarea} aplazado: ${porPresion.motivo}`)
    }
    return { toca: false, motivo: porPresion.motivo ?? 'la base de datos va justa' }
  }
  if (politica.pesada) {
    const otra = otraPesadaEnMarcha(enMarcha, tarea, esPesada, ahora, TOPE_DE_PASADA_PESADA_MS) ?? otraPesadaEnMarcha(reservas, tarea, esPesada, ahora, DURACION_DE_LA_RESERVA_MS)
    if (otra) return { toca: false, motivo: `espera: ya está en marcha «${otra}» (una pesada a la vez)` }
    // El «sí» reserva el hueco ya: dos pesadas que les toque en el mismo minuto no pueden ver las dos «nadie en marcha»
    reservas.set(tarea, ahora)
  }
  aplazadas.delete(tarea)
  return { toca: true }
}

/** Para las pruebas: deja la carga como al arrancar */
export function reiniciarLaCargaParaPruebas(): void {
  enMarcha.clear()
  reservas.clear()
  aplazadas.clear()
}

/** Cambia el horario de un proceso. Devuelve la lista entera ya actualizada */
export async function guardarConfigCron(
  tarea: string,
  cambios: { cadaMinutos?: number; activo?: boolean },
  userId: string | null
): Promise<ConfigCron[]> {
  if (!tareaCron(tarea)) {
    throw new Error(`No existe el proceso «${tarea}»`)
  }

  /**
   * SE PARTE DE LO QUE YA HAY, no de los valores del código.
   *
   * Es un UPSERT y escribe la fila entera, así que rellenar los huecos con los
   * valores por defecto tenía una consecuencia que no se ve leyendo la línea:
   * pulsar «Apagar» —que solo manda `activo`— le devolvía a `cada_minutos` el
   * número del código. O sea que apagar y encender un proceso te borraba en
   * silencio el intervalo que hubieras puesto.
   */
  copiaDeLaConfig = null
  const actual = (await leerConfigCron()).find((c) => c.tarea === tarea)
  let cadaMinutos = actual?.cada_minutos ?? tareaCron(tarea)!.cadaMinutos
  let activo = actual?.activo ?? true

  if (cambios.cadaMinutos !== undefined) {
    const n = Math.round(cambios.cadaMinutos)
    // El mismo rango que el CHECK de la migración, comprobado también aquí: el
    // de la base es la garantía, este es el que da un mensaje que se entiende.
    if (!Number.isFinite(n) || n < 1 || n > 43_200) {
      throw new Error('El intervalo tiene que estar entre 1 minuto y 30 días')
    }
    cadaMinutos = n
  }
  if (cambios.activo !== undefined) activo = cambios.activo

  const service = createServiceClient()
  // UPSERT y no UPDATE: si la fila no existe —proceso añadido al código después
  // de la 138— guardar tiene que crearla, no fallar en silencio con 0 filas.
  const { error } = await service.from('cron_config').upsert(
    {
      tarea,
      cada_minutos: cadaMinutos,
      activo,
      actualizado_at: new Date().toISOString(),
      actualizado_por: userId,
    },
    { onConflict: 'tarea' }
  )
  if (error) throw error

  copiaDeLaConfig = null
  return await leerConfigCron()
}

interface Registro {
  id: string | null
}

/**
 * Envuelve una pasada de cron y la deja registrada.
 *
 * `lanzadoPor` es el usuario cuando se dispara a mano desde la pantalla, y null
 * cuando lo hace el cron. La distinción importa: una pasada lanzada a mano para
 * depurar NO demuestra que el automatismo funcione, que es exactamente lo que
 * nos tuvo semanas creyendo que la agenda se sincronizaba sola.
 */
export async function conRegistro<T>(
  tarea: TareaCron,
  lanzadoPor: string | null,
  faena: () => Promise<T>
): Promise<T> {
  const arranque = Date.now()
  // Desde aquí la pasada cuenta como «en marcha» (la reserva de `tocaAhora` ya no hace falta): es lo que impide que otra pesada arranque encima
  reservas.delete(tarea)
  enMarcha.set(tarea, arranque)
  const registro = await abrir(tarea, lanzadoPor)

  try {
    const salida = await faena()
    await cerrar(registro, {
      ok: true,
      resumen: resumirDe(salida),
      duracionMs: Date.now() - arranque,
    })
    return salida
  } catch (error) {
    await cerrar(registro, {
      ok: false,
      error: textoDeError(error),
      duracionMs: Date.now() - arranque,
    })
    throw error
  } finally {
    // Solo si sigue siendo la suya: una pasada que se dio por muerta y acaba tarde no puede borrar la de la que la sustituyó
    if (enMarcha.get(tarea) === arranque) enMarcha.delete(tarea)
  }
}

/**
 * Un resumen legible de lo que devolvió la tarea.
 *
 * Cada ruta devuelve una forma distinta, así que se buscan las claves que suelen
 * traer en vez de exigir un contrato común: obligar a las cuatro rutas a
 * devolver lo mismo sería tocarlas todas para poder mirarlas, y este módulo
 * existe justo para no cambiar lo que observa.
 */
function resumirDe(salida: unknown): string | null {
  if (!salida || typeof salida !== 'object') return null
  const o = salida as Record<string, unknown>
  for (const clave of ['resumen', 'mensaje', 'message', 'summary']) {
    const v = o[clave]
    if (typeof v === 'string' && v.trim() !== '') return v.slice(0, 500)
  }
  const numeros = ['procesados', 'creados', 'actualizados', 'sincronizadas', 'perfiles']
    .map((k) => (typeof o[k] === 'number' ? `${k}: ${o[k]}` : null))
    .filter(Boolean)
  return numeros.length > 0 ? numeros.join(' · ') : null
}

async function abrir(tarea: TareaCron, lanzadoPor: string | null): Promise<Registro> {
  try {
    const service = createServiceClient()
    const { data, error } = await service
      .from('cron_ejecuciones')
      .insert({ tarea, lanzado_por: lanzadoPor })
      .select('id')
      .single()
    if (error) throw error
    return { id: data?.id ?? null }
  } catch {
    // Ver la cabecera: el registro nunca puede impedir que el cron trabaje.
    return { id: null }
  }
}

async function cerrar(
  registro: Registro,
  fin: { ok: boolean; resumen?: string | null; error?: string; duracionMs: number }
): Promise<void> {
  if (!registro.id) return
  try {
    const service = createServiceClient()
    await service
      .from('cron_ejecuciones')
      .update({
        terminado_at: new Date().toISOString(),
        ok: fin.ok,
        resumen: fin.resumen ?? null,
        error: fin.error ?? null,
        duracion_ms: fin.duracionMs,
      })
      .eq('id', registro.id)

    /**
     * La limpieza, de vez en cuando y no siempre.
     *
     * El de calendario corre cada 3 minutos: hacer un DELETE con rango de fechas
     * en cada pasada son 480 barridos diarios para borrar nada el 99 % de las
     * veces. Una de cada cien pasadas basta y sobra para que la tabla no crezca.
     */
    if (Math.random() < 0.01) {
      await service.rpc('limpiar_cron_ejecuciones', { p_dias: 30 })
    }
  } catch {
    /* ver arriba */
  }
}
