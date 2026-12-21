import { apps, GRUPOS_DEL_MENU, APPS_DEL_PORTAL, APPS_OCULTAS_A_ADMIN, APPS_SOLO_ADMIN } from '@/lib/config/apps'
import type { Herramienta } from './tipos'

/**
 * PARA QUÉ SIRVE CADA HERRAMIENTA DEL ERP. El nombre, el icono y la ruta salen de lib/config/apps.ts: aquí solo va lo que se cuenta de cada una. Si una aplicación del menú no
 * está aquí, la prueba (sops.prueba.ts) lo dice.
 */
export const HERRAMIENTAS: Herramienta[] = [
  /* ---- el día a día ---- */
  { id: 'home', para: 'Es lo primero que ves al entrar: tus aplicaciones y lo que tienes para hoy.', haces: ['Abrir cualquiera de tus aplicaciones.', 'Ver tu plan del día y apuntar tareas. Si empiezas con «/», la tarea se crea en el tablero de un cliente.'], cuando: 'Al empezar la mañana.' },
  { id: 'tareas-clientes', para: 'El tablero de tareas de cada cliente: qué hay que hacer, quién lo lleva y para cuándo.', haces: ['Crear tareas, moverlas de columna, asignarlas y comentarlas.', 'Verlas en tablero, tabla, cronograma o calendario.', 'Dejar por escrito lo que se decide de un cliente, para que lo encuentre cualquiera.'], cuando: 'Todo el día. Si algo no está aquí, para el equipo no existe.' },
  { id: 'chat', para: 'Las conversaciones del equipo, sin salir del ERP.', haces: ['Escribir en canales, en privado o en hilos.', 'Entrar en la junta de voz.', 'Programar mensajes, guardar los importantes y ponerte recordatorios.'], cuando: 'Para lo rápido. Lo que haya que hacer, a Tareas de clientes.' },
  { id: 'correo', para: 'Tu buzón de trabajo dentro del ERP.', haces: ['Leer y contestar, con las conversaciones ordenadas por hilos.', 'Pedir a la IA un borrador y corregirlo antes de enviar.', 'Ver las secuencias de seguimiento y quién ha contestado.'], cuando: 'Cada día.' },
  { id: 'vacaciones', para: 'Tus días y los de los demás.', haces: ['Ver cuántos días te quedan.', 'Pedir días y seguir si están aprobados.', 'Saber quién está fuera antes de contar con esa persona.'], cuando: 'Antes de planear nada que dependa de otro.' },
  { id: 'contenido', para: 'Qué se publica en redes, quién lo publica y qué día.', haces: ['Ver lo de cada día con su fichero y su texto.', 'Consultar el texto que toca en cada red.'], cuando: 'El día que te toque publicar.' },
  { id: 'juegos', para: 'La sala de juegos del equipo.', haces: ['Jugar por turnos contra otra persona o contra la máquina.', 'Desbloquear logros y diseños.'], cuando: 'En el descanso.' },
  /* ---- comercial ---- */
  { id: 'web-leads', para: 'Los leads que llegan solos desde la web.', haces: ['Ver quién ha rellenado el formulario y qué ha contado.', 'Llevarlo por sus fases hasta la cita.'], cuando: 'En cuanto entra uno: cuanto antes se llame, mejor.' },
  { id: 'agenda', para: 'El calendario de citas del equipo, sincronizado con Google Calendar.', haces: ['Agendar una cita y ver los huecos de cada persona.', 'Ver la hora de España, México y Colombia a la vez.'], cuando: 'Al cerrar una cita y antes de proponer una hora.' },
  { id: 'crm', para: 'Cada cliente en un solo sitio, desde la reunión hasta que firma.', haces: ['Ver en qué fase está, qué se habló en la reunión y la propuesta que tiene.', 'Marcar si la cita fue cualificada, semi-cualificada o no.', 'Guardar sus documentos.'], cuando: 'Después de cada reunión con un posible cliente.' },
  { id: 'cold-calling', para: 'La cartera de vendedores a los que llamar.', haces: ['Llamar, escribir por WhatsApp y mandar correo desde la misma ficha.', 'Cambiar el estado y dejar apuntado lo hablado.', 'Trabajar por listas y ver qué toca hoy.'], cuando: 'Es la pantalla de trabajo de un comercial.' },
  { id: 'horas', para: 'Tus horas y lo que llevas ganado este mes.', haces: ['Apuntar las horas de cada día.', 'Ver el salario y las comisiones por citas, al momento.'], cuando: 'Al terminar el día. No lo dejes para fin de mes.' },
  { id: 'rendimiento', para: 'Tu actividad comercial en números.', haces: ['Ver tus llamadas, mensajes, correos y citas por día, semana o mes.', 'Escuchar tus grabaciones y leer su transcripción.'], cuando: 'Al acabar la semana, para saber qué ha funcionado.' },
  /* ---- gestión de cuentas ---- */
  { id: 'cuentas', para: 'Todos los clientes que llevas, con lo que pide atención en cada uno.', haces: ['Ver qué toca esta semana en cada cuenta, según su ciclo.', 'Mirar de un vistazo su PPC, su SEO, su cumplimiento y sus remesas.', 'Saltar desde ahí a la herramienta que haga falta.'], cuando: 'Es el punto de partida de un gestor de cuenta, cada mañana.' },
  { id: 'informes-clientes', para: 'Los informes que ve el cliente.', haces: ['Ver en el calendario qué informe toca y a quién.', 'Montar el informe por módulos y escribir el correo que lo acompaña.', 'Publicarlo para que el cliente lo vea en su portal.'], cuando: 'Cuando el ciclo de la cuenta lo marque.' },
  { id: 'remesas', para: 'Qué se manda a los almacenes de Amazon, cuándo y cuánto queda de cada envío.', haces: ['Ver qué se va a agotar y cuándo tiene que salir el próximo envío.', 'Preparar la propuesta, encajarla y sacar las etiquetas y los ficheros para Seller Central.', 'Seguir lo que ya ha salido: recibido, vendido y lo que no ha llegado.'], cuando: 'Cada semana por cliente, y siempre que algo se acerque a la rotura.', manual: 'reclamar-fba' },
  { id: 'marketing-test', para: 'La publicidad de Amazon de cada cliente y el agente que la lleva.', haces: ['Ver cómo va cada campaña y cada producto.', 'Leer qué ha hecho el agente, por qué y si ha salido bien.', 'Lanzar un producto con sus cinco campañas y cargarle Helium 10.'], cuando: 'Para auditar: entrar, mirar, entender y avisar cuando toca.', manual: 'ppc' },
  { id: 'seo-test', para: 'Que cada producto salga en las búsquedas sin pagar.', haces: ['Ver qué hacer hoy, ordenado por las ventas que hay en juego.', 'Mirar las búsquedas de Brand Analytics y las palabras que faltan en la ficha.', 'Preparar título, puntos clave y backend, a mano o con IA, y ver el efecto de cada cambio.'], cuando: 'Al optimizar una ficha. Y luego se deja reposar: no se toca cada semana.' },
  { id: 'cumplimiento', para: 'Que las fichas sigan vivas ante Amazon.', haces: ['Ver qué productos no se venden y por qué.', 'Seguir las incidencias con plazo y la normativa que falta (GPSR, RAP).', 'Llevar los casos abiertos con Amazon, con su número.'], cuando: 'Todos los días, un minuto por cliente. Un plazo vencido puede tirar un producto.' },
  { id: 'buybox', para: 'Ganar la Buy Box sin regalar margen.', haces: ['Ver quién la tiene, a qué precio y qué costaría ganarla.', 'Poner el suelo y el techo de cada producto y dejar que el precio se mueva solo.', 'Consultar el registro de cada cambio de precio.'], cuando: 'En clientes que revenden marcas. En marca propia casi nunca hace falta.' },
  /* ---- contabilidad Amazon ---- */
  { id: 'ventas', para: 'Lo que gana de verdad un cliente en Amazon.', haces: ['Ver ventas, tarifas, publicidad, devoluciones y ganancia neta por día, producto y país.', 'Comparar periodos y ver el pronóstico del mes.'], cuando: 'Antes de hablar con un cliente de resultados. Aquí está el beneficio, no solo la facturación.' },
  { id: 'ventas-productos', para: 'El coste y el beneficio por unidad de cada producto.', haces: ['Poner o corregir el coste de cada producto.', 'Ver cuáles ganan, cuáles pierden y cuáles no tienen coste puesto.'], cuando: 'Al dar de alta un cliente y cada vez que cambie un coste de compra.' },
  { id: 'ventas-envio', para: 'Lo que cuesta mandar los pedidos que envía el propio cliente.', haces: ['Definir perfiles de envío y asignarlos a sus productos.'], cuando: 'En clientes con FBM. Sin esto, su beneficio sale más alto de lo que es.' },
  { id: 'ventas-flujo', para: 'El dinero que entra y sale: cada liquidación de Amazon y lo apuntado a mano.', haces: ['Ver qué ha pagado Amazon en cada liquidación.', 'Apuntar otras entradas y salidas.'], cuando: 'Cuando el cliente pregunta por qué no le cuadra lo cobrado con lo vendido.' },
  { id: 'ventas-resenas', para: 'Pedir reseñas de forma automática.', haces: ['Crear las reglas de petición de cada cliente.', 'Ver la cola y lo que se ha pedido cada día.'], cuando: 'Se configura una vez y se revisa de vez en cuando.' },
  { id: 'portal-clientes', para: 'Dar a un cliente su usuario para entrar al ERP.', haces: ['Crear el usuario y elegir qué apartados ve.', 'Cortarle el acceso.'], cuando: 'Al incorporar a un cliente.' },
  { id: 'ventas-configuracion', para: 'Cómo se calcula el beneficio de cada cuenta.', haces: ['Ajustar el IVA, el coste de preparación de los pedidos propios y el margen.'], cuando: 'Al dar de alta una cuenta. Después casi no se toca.' },
  /* ---- herramientas agencia ---- */
  { id: 'telefonos', para: 'Los números de teléfono de la empresa y para qué es cada uno.', haces: ['Consultar qué número se usa para qué.'], cuando: 'Cuando no sepas desde qué número llamar o a cuál derivar.' },
  { id: 'growth', para: 'Lo que hacemos crecer en la cuenta de un cliente.', haces: ['Comprobar que el stock de su tienda y el de Amazon coinciden.', 'Ver qué productos convendría pasar a FBA.', 'Ajustar precios mínimos y máximos.'], cuando: 'En los clientes que tienen este servicio.' },
  { id: 'amazon-api', para: 'Las conexiones del ERP con Amazon.', haces: ['Ver el estado de cada cuenta conectada y de dónde sale cada dato.'], cuando: 'Cuando a un cliente le falta un dato o no se actualiza.' },
  { id: 'marketing-ads', para: 'Los informes de Amazon Ads de un cliente, en Excel.', haces: ['Descargar el informe de un cliente y un periodo.'], cuando: 'Cuando haga falta el dato en bruto fuera del ERP.' },
  { id: 'trafico', para: 'Una página con clave para que un cliente vea su tráfico y su conversión.', haces: ['Crear el enlace y agrupar sus productos.'], cuando: 'Cuando un cliente o su agencia necesita el dato al día.' },
  { id: 'imagenes-listing', para: 'Las fotos de una ficha y de su A+.', haces: ['Crear las imágenes de un producto con IA a partir de sus fotos.', 'Retocarlas en el editor: textos, colores y composición.', 'Descargarlas listas para subir. El ERP no las sube a Amazon.'], cuando: 'Al montar o renovar una ficha.' },
  { id: 'sops', para: 'Este apartado: los manuales, el glosario y para qué sirve cada herramienta.', haces: ['Leer un manual por partes; el ERP recuerda por dónde ibas.', 'Buscar una palabra que no conoces.'], cuando: 'Al empezar en un puesto y cada vez que dudes de cómo se hace algo.' },
  /* ---- contabilidad ---- */
  { id: 'contabilidad', para: 'La contabilidad de la empresa de un vistazo.', haces: ['Ver bancos, cobros, vencidos y equipo.'], cuando: 'Para dirección.' },
  { id: 'tesoreria', para: 'Los ingresos por cliente, los gastos y el beneficio, mes a mes.', haces: ['Apuntar lo que se cobra y lo que se paga.', 'Ver qué facturas están enviadas y cobradas.'], cuando: 'Durante el cierre del mes y al apuntar un gasto.' },
  { id: 'facturacion', para: 'Las facturas, de principio a fin.', haces: ['Crear y enviar la factura en Zoho con la plantilla de cada cliente.', 'Registrar cobros y gastos.', 'Subir los extractos del banco y cruzarlos.'], cuando: 'A principio de mes y cuando entra un cobro.' },
  { id: 'empleados', para: 'Las horas contratadas, los sueldos y las subidas.', haces: ['Ver y ajustar las condiciones de cada persona.', 'Preparar los pagos del mes.'], cuando: 'Para dirección.' },
  { id: 'tracker', para: 'Las horas y la actividad del equipo, con la aplicación de Windows.', haces: ['Ver quién está trabajando y sus horas.', 'Consultar la actividad y las capturas.'], cuando: 'Para quien supervisa.' },
  { id: 'commissions', para: 'Las comisiones de los clientes que pagan por resultados.', haces: ['Calcular la liquidación del mes.'], cuando: 'En el cierre del mes.' },
  { id: 'tax-reports', para: 'El fichero fiscal de cada cliente, mes a mes.', haces: ['Ver qué está puesto y qué falta.'], cuando: 'En el cierre del mes.' },
  /* ---- entrais ---- */
  { id: 'entrais-test', para: 'El precio al que publicar cada referencia de Entrais en Amazon.', haces: ['Ver el coste del proveedor y el precio que sale.', 'Consultar su catálogo, sus pedidos y sus facturas.'], cuando: 'Si llevas esa cuenta.' },
  { id: 'entrais-pccomponentes', para: 'La tienda de Entrais en PcComponentes.', haces: ['Ver ofertas, precios, stock y ventas.', 'Subir productos.'], cuando: 'Si llevas esa cuenta.' },
  /* ---- administración ---- */
  { id: 'users', para: 'Las personas del ERP y lo que ve cada una.', haces: ['Crear usuarios y marcar sus casillas.'], cuando: 'Cuando alguien entra o cambia de puesto.' },
  { id: 'actividad', para: 'Cuándo entra cada persona al ERP y qué usa.', haces: ['Ver inicios de sesión, pantallas y tiempo activo.'], cuando: 'Para quien supervisa.' },
]

export const POR_ID = new Map(HERRAMIENTAS.map((h) => [h.id, h]))

/** Las que no se cuentan: las del portal del cliente y las retiradas del menú */
const FUERA = new Set<string>([...APPS_DEL_PORTAL.keys(), ...APPS_OCULTAS_A_ADMIN])

export interface GrupoDeHerramientas { id: string; nombre: string; ids: string[] }
/**
 * Los grupos, en el orden del menú. A quien no es administrador no se le enseñan las que son solo de administradores.
 */
export function gruposDeHerramientas(esAdmin: boolean): GrupoDeHerramientas[] {
  const vale = (id: string) => apps.some((a) => a.id === id) && !FUERA.has(id) && POR_ID.has(id) && (esAdmin || !(APPS_SOLO_ADMIN.has(id) || id === 'users' || id === 'actividad'))
  const enGrupo = new Set(GRUPOS_DEL_MENU.flatMap((g) => g.apps))
  const sueltas = HERRAMIENTAS.map((h) => h.id).filter((id) => !enGrupo.has(id))
  const orden = ['gestion-de-cuentas', 'comercial', 'sellerboard', 'herramientas-agencia', 'contabilidad', 'herramientas-entrais']
  const grupos = [...GRUPOS_DEL_MENU].sort((a, b) => (orden.indexOf(a.id) + 99) % 99 - ((orden.indexOf(b.id) + 99) % 99))
  return [
    { id: 'dia', nombre: 'El día a día', ids: sueltas.filter((id) => id !== 'users' && id !== 'actividad') },
    ...grupos.map((g) => ({ id: g.id, nombre: g.name, ids: g.apps })),
    { id: 'administracion', nombre: 'Administración', ids: ['users', 'actividad'] },
  ]
    .map((g) => ({ ...g, ids: g.ids.filter(vale) }))
    .filter((g) => g.ids.length > 0)
}
/** Las aplicaciones del menú que se quedarían sin contar: lo usa la prueba */
export const sinContar = () => apps.filter((a) => !FUERA.has(a.id) && !POR_ID.has(a.id)).map((a) => a.id)
