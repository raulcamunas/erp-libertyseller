import type { Examen } from '../examen'

export const EXAMEN_GESTION_Y_GROWTH: Examen = {
  manual: 'gestion-y-growth',
  version: '2026-12-22',
  preguntas: [
    {
      id: 'prueba', ver: 'diferencia',
      t: 'Para saber si una tarea es de gestión o de growth, ¿qué pregunta te haces?',
      ok: '«Si dejo de hacerla un mes, ¿la cuenta empeora o sigue igual?»',
      mal: ['«¿Cuánto tiempo me va a llevar hacerla esta semana?»', '«¿La ha pedido el cliente o ha salido de nosotros?»', '«¿Hay que pagarle algo a Amazon para poder hacerla?»'],
      por: 'Si la cuenta empeora, es gestión. Si se queda igual que estaba, es growth.',
    },
    {
      id: 'reponer', ver: 'diferencia',
      t: 'Reponer un producto que se acaba y traer un producto nuevo son, los dos, un pedido a fábrica. ¿Qué es cada uno?',
      ok: 'Reponer es gestión y traer el producto nuevo es growth.',
      mal: ['Los dos son gestión: los dos son un pedido a fábrica.', 'Los dos son growth: los dos le cuestan dinero al cliente.', 'Reponer es growth y traer el producto nuevo es gestión.'],
    },
    {
      id: 'proponer', ver: 'orden',
      t: '¿Cuándo es momento de proponerle growth a un cliente?',
      ok: 'Cuando se cumplen las cinco señales de cuenta sana.',
      mal: ['En cuanto lleva un mes con nosotros, para que vea algo.', 'Cuando él lo pide, aunque haya fichas paradas.', 'Cuando se cumplen tres de las cinco señales de cuenta sana.'],
      por: 'Si falla una de las cinco, esa es la tarea. No se puede hacer crecer una cuenta que se cae.',
    },
    {
      id: 'acaba_gestion', ver: 'orden',
      t: 'Has abierto un país nuevo para un cliente. ¿Qué pasa con ese país a los dos meses?',
      ok: 'Pasa a gestión: se revisa cada mañana como los demás.',
      mal: ['Sigue siendo growth mientras siga creciendo.', 'Lo revisa el manager una vez al mes, aparte del resto.', 'Se deja de revisar hasta que salte algún aviso.'],
      por: 'Todo lo que nace como growth acaba siendo gestión. Por eso una cuenta que crece da más trabajo de gestión.',
    },
    {
      id: 'publicidad', ver: 'tabla',
      t: 'Gastar más en publicidad durante dos meses para pasar de la página 3 a la 1, ¿qué es?',
      ok: 'Growth: se decide a propósito, con fecha, y se avisa al cliente.',
      mal: ['Gestión: es mantener el ACoS de las campañas como siempre.', 'Gestión: lo hace el motor solo y no hace falta avisar a nadie.', 'Growth, pero sin avisar al cliente porque luego venderá más.'],
      por: 'Mantener el ACoS es gestión. Gastar más para ganar posición es growth, y se avisa porque esos meses el cliente ganará menos.',
    },
    {
      id: 'vertical', ver: 'direcciones',
      t: '¿Qué es el crecimiento vertical?',
      ok: 'Vender más de lo mismo, en el mismo país o en otros.',
      mal: ['Añadir productos nuevos al catálogo de la cuenta.', 'Subir el precio de lo que ya se vende para ganar más.', 'Pasar todos los productos del cliente a FBA.'],
    },
    {
      id: 'horizontal', ver: 'direcciones',
      t: 'En una cuenta de marca privada, ¿cuál de estas es crecimiento horizontal?',
      ok: 'Añadir variaciones, complementos u otros productos de su fábrica.',
      mal: ['Llevar el mismo producto a Alemania y a Francia.', 'Rehacer las fotos y la ficha del producto principal.', 'Abrir la tienda de la marca en cada país donde vende.'],
    },
    {
      id: 'frena', ver: 'direcciones',
      t: '¿Qué es lo que más frena el growth en una cuenta de arbitraje?',
      ok: 'Las autorizaciones de marca y el precio de compra.',
      mal: ['El tiempo de fábrica y el dinero de cada pedido.', 'Las fotos y el contenido A+ de las fichas.', 'El presupuesto de publicidad del cliente.'],
    },
    {
      id: 'precio', ver: 'donde',
      t: 'Quieres entender por qué ha cambiado el precio de un producto. ¿Qué manual abres?',
      ok: 'La Buy Box y su motor.',
      mal: ['El motor de PPC.', 'Growth: arbitraje.', 'Gestionar una cuenta de marca privada.'],
    },
    {
      id: 'mixto', ver: 'donde',
      t: 'Un cliente tiene marca propia y además revende marcas de otros. ¿Cómo se lleva?',
      ok: 'Producto a producto: cada uno va por su manual.',
      mal: ['Todo por el manual de marca privada, que es el más completo.', 'Todo por el manual de arbitraje, que es lo que más vende.', 'Se le pide que elija un solo tipo de cuenta.'],
    },
    {
      id: 'hueco', ver: 'tiempo',
      t: '¿Cómo se consigue que el growth no se quede sin hacer?',
      ok: 'Con un hueco fijo a la semana por cuenta, apuntado como una tarea.',
      mal: ['Haciéndolo cada mañana, antes de la vuelta de la mañana.', 'Dejándolo para cuando no quede nada de gestión pendiente.', 'Llevando varias cosas de growth a la vez en cada cuenta.'],
    },
    {
      id: 'presupuesto', ver: 'decide',
      t: '¿Quién decide subir el presupuesto de publicidad?',
      ok: 'El cliente, con la cifra delante.',
      mal: ['Quien lleva la cuenta, sin preguntar.', 'El manager; el cliente lo ve en el informe.', 'El motor de PPC, él solo.'],
    },
    {
      id: 'fabrica', ver: 'decide',
      t: '¿Quién decide un pedido a fábrica?',
      ok: 'El manager de las importaciones a China, con el cliente.',
      mal: ['Quien lleva la cuenta, en cuanto ve que queda poco stock.', 'El cliente solo: nosotros no intervenimos en eso.', 'Quien lleva Remesas FBA, con el almacén.'],
    },
    {
      id: 'normativa', ver: 'dudas',
      t: 'Ha saltado un aviso de normativa en Alemania. ¿Qué es y para cuándo?',
      ok: 'Gestión, y para hoy.',
      mal: ['Growth, para la semana que viene.', 'Gestión, para la revisión del lunes.', 'Growth: es un país que se está abriendo.'],
    },
    {
      id: 'fba_primera', ver: 'dudas',
      t: 'Se manda a FBA, por primera vez, un producto que siempre había enviado el cliente. ¿Qué es?',
      ok: 'Growth la primera vez; reponerlo después ya es gestión.',
      mal: ['Gestión, porque es mandar stock a Amazon como siempre.', 'Growth siempre, también cada vez que se repone.', 'Ninguna de las dos: lo decide el almacén del cliente.'],
    },
  ],
}
