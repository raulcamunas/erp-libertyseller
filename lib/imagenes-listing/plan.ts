/**
 * IMÁGENES DE LISTING · LO QUE SE LE PIDE A LA IA: el esquema del plan, sus instrucciones, la corrección de textos y las revisiones de imagen. PURO.
 * ===============================================================================================================================================
 * Son las del motor probado fuera del ERP (generador3.py, 1 dic 2026) con todo lo aprendido: identidad de marca, copy a partir de las dudas del
 * comprador, uso explicado dedo a dedo, planos medios (la IA dibuja mal los dedos), nada de envases en las escenas, la marca de venta manda sobre la
 * impresa, productos que se venden envasados.
 */
import { PAREJAS } from './estilos'

/** Los iconos que puede elegir la IA (los pinta components/imagenes-listing/iconos.tsx) */
export const ICONOS_DISPONIBLES = [
  'mano', 'ubicacion', 'cordon', 'madera', 'musica', 'sonido', 'estrella', 'escudo', 'medalla', 'corazon', 'regalo', 'caja', 'herramienta', 'medida',
  'peso', 'ajustable', 'personas', 'rayo', 'hoja', 'gota', 'fuego', 'frio', 'reloj', 'bateria', 'wifi', 'sol', 'luna', 'cocina', 'bebe', 'mascota',
  'casa', 'coche', 'deporte', 'viaje', 'limpieza', 'salud', 'seguridad', 'eco', 'agua', 'temperatura', 'luz', 'pantalla', 'movil', 'libro', 'camara',
  'cafe', 'copa', 'comida', 'garantia', 'envio', 'tiempo', 'lupa', 'engranaje', 'candado', 'tijeras', 'pincel', 'puzzle', 'juego', 'trofeo',
  'grafico', 'ahorro', 'ropa', 'cama', 'sofa', 'bano', 'huella', 'paleta', 'joya', 'pluma', 'montana', 'bici', 'pez', 'fruta', 'trigo', 'leche',
  'galleta', 'perro', 'gato', 'pastilla', 'martillo', 'taladro', 'enchufe', 'auriculares', 'altavoz', 'chip', 'gafas', 'paraguas', 'tienda', 'mochila',
  'maleta', 'capas', 'infinito', 'repetir', 'premio', 'corona', 'flor', 'brote', 'check',
] as const

type Esquema = Record<string, unknown>
const S: Esquema = { type: 'string' }
const B: Esquema = { type: 'boolean' }
const obj = (props: Record<string, Esquema>): Esquema => ({ type: 'object', additionalProperties: false, properties: props, required: Object.keys(props) })
const lista = (item: Esquema, n?: number, max?: number): Esquema => ({ type: 'array', items: item, ...(n != null ? { minItems: n, maxItems: max ?? n } : {}) })
const ICONO: Esquema = { type: 'string', enum: ICONOS_DISPONIBLES.filter((i) => i !== 'check') }
const CAJA: Esquema = { type: 'array', items: { type: 'number' }, minItems: 4, maxItems: 4 }

export const ESQUEMA_PLAN: Esquema = obj({
  fotos: lista(obj({ archivo: S, tipo: { type: 'string', enum: ['producto', 'accesorio', 'envase', 'texto', 'otro'] }, que_muestra: S })),
  producto: obj({
    nombre: S, marca: S, que_es: S, hechos: lista(S), comprador: S, dudas_del_comprador: lista(S), producto_en: S, como_se_usa_en: S,
    errores_de_uso_en: S, bodegon_en: S, otras_marcas_impresas: lista(S),
  }),
  marca: obj({
    pareja: { type: 'string', enum: PAREJAS.map((p) => p.id) }, titulos_en_mayusculas: B,
    colores: obj({ oscuro: S, acento: S, claro: S }), estilo_foto_en: S, tono: S, sello: obj({ linea1: S, linea2: S, linea3: S }),
  }),
  foto1: obj({ principal: S, extras: lista(S) }),
  foto2: obj({ titular: S, subtitulo: S, beneficios: lista(obj({ icono: ICONO, titulo: S, texto: S }), 3), escena_en: S, texto_arriba: B }),
  foto3: obj({ titular: S, subtitulo: S, etiquetas: lista(obj({ texto: S, detalle: S, foto: S, caja: CAJA })), datos: lista(obj({ icono: ICONO, valor: S, etiqueta: S }), 2, 4) }),
  foto4: obj({ titular: S, subtitulo: S, claves: lista(obj({ icono: ICONO, texto: S }), 3), escena_en: S, texto_arriba: B }),
  foto5: obj({ titular: S, subtitulo: S, nosotros: S, ellos: S, filas: lista(obj({ nuestro: S, detalle: S, suyo: S }), 5), generico_en: S }),
  foto6: obj({ titular: S, subtitulo: S, pasos: lista(obj({ titulo: S, texto: S, escena_en: S }), 3) }),
  foto7: obj({ titular: S, subtitulo: S, incluye: lista(obj({ cantidad: S, pieza: S, para_que: S })), ideal_para: lista(S) }),
  aplus1: obj({ titular: S, subtitulo: S, datos: lista(obj({ valor: S, etiqueta: S }), 2, 4) }),
  aplus2: obj({ titular: S, pilares: lista(obj({ titulo: S, icono: ICONO, texto: S }), 3) }),
  aplus3: obj({ titular: S, texto: S, puntos: lista(S, 3), escena_en: S }),
  aplus4: obj({ titular: S, preguntas: lista(obj({ pregunta: S, respuesta: S }), 3) }),
})

export const INSTRUCCIONES_PLAN = `Eres el director creativo y el copywriter senior de Liberty Seller, una agencia de Amazon. Con TODO lo que te paso de un producto (sus fotos, las
notas del equipo: descripciones, ficha, manuales…) preparas las 7 imágenes de su listing y sus 4 módulos A+ con el nivel de una agencia premium: una
IDENTIDAD DE MARCA coherente, escenas fotográficas donde el producto luce, y una EDICIÓN GRÁFICA CARGADA DE INFORMACIÓN ÚTIL E INTELIGENTE: cada
imagen le enseña algo al comprador y le quita una duda. Nada de frases vacías. Sigues el manual de imágenes de la agencia (va en el mensaje).

LA MARCA: si las notas dicen con qué marca se vende el producto, ESA es la marca (producto.marca, sello, textos, titulares), aunque el producto, su
caja o su etiqueta lleven impresa otra; lo impreso de otra marca, como mucho, se nombra como modelo o colección en un texto secundario, NUNCA en un
titular ni en el sello. En producto.otras_marcas_impresas, esas marcas, colecciones o modelos impresos que NO son la marca de venta (vacío si no hay).
Los campos que piden una foto llevan SOLO su identificador (f1, f2…), sin nada más.

1. LA IDENTIDAD (marca): sale del producto, de su categoría y de quién lo compra. pareja = la pareja tipográfica que mejor le va (de la lista,
   con lo que encaja cada una). colores en hexadecimal: oscuro (texto y titulares; casi negro con un matiz), acento (el color de la marca: cajas,
   iconos; VIVO, se lee sobre blanco; nunca gris, beige ni marrón apagado aunque el producto sea blanco y negro), claro (fondo de las infografías,
   casi blanco con un matiz). estilo_foto_en: la luz y el ambiente de TODAS las escenas, en inglés. sello: 3 líneas cortas y ciertas.
2. EL COPY, como el mejor vendedor de esa categoría:
   - Antes que nada, en producto.dudas_del_comprador, las 5-8 preguntas reales que se hace quien va a comprar esto. TODO el copy las responde.
   - Titulares: beneficio con emoción, 4-8 palabras («Calidad que se nota en cada corte»). Subtítulos: una frase que concreta con un dato o una razón.
   - Cada bloque: «título corto + explicación útil»: QUÉ es y POR QUÉ le importa al comprador, con datos cuando los haya. Nunca «Diseño de calidad».
   - Las cifras que haya (medidas, peso, capacidad, tiempo, material, origen…) se usan y se destacan: foto3.datos y aplus1.datos son de 2 a 4 cifras
     o hechos que el comprador VALORE. NUNCA relleno: nada de contar lo obvio («2 piezas», «1 caja»); si solo hay 2 datos de valor, pon 2.
   - Las partes (foto3.etiquetas): cada una una parte DISTINTA y con nombre propio, con lo que aporta. NUNCA «pieza izquierda / derecha».
   - La comparativa (foto5): «ellos» es la alternativa barata TÍPICA de esa categoría, con nombre concreto («Castañuelas de plástico», «Fuet
     industrial de curación rápida»). Cada fila, una diferencia real: lo nuestro (que sabemos) frente a lo típico de esa alternativa. Nunca preguntas.
   - foto7.incluye: cada pieza con su cantidad y para qué sirve (las iguales juntas: «12 · Fuets»). ideal_para: 3-5 usos o compradores concretos.
   - aplus4.preguntas: las 3 dudas más importantes, respondidas con datos en 1-2 frases.
   - SOLO DATOS CIERTOS (lo que te paso o se ve en las fotos). Lo que SÍ está se AFIRMA con seguridad, como la marca: nunca «la ficha indica»,
     «según la ficha», «se aprecia», «consulta», «comprueba». Sin inventar materiales, medidas, certificados ni garantías.
   - Español de España impecable, con tildes, «¿» y «¡». Natural, nunca traducción literal.
3. EL USO REAL (para las escenas: la IA de imagen se inventa cómo se coge el producto si no se le dice):
   - como_se_usa_en (inglés): cómo lo coge y lo usa un EXPERTO, dedo a dedo y paso a paso, con la postura correcta de su disciplina.
   - errores_de_uso_en (inglés): los errores típicos que una IA cometería y NO pueden salir.
   - bodegon_en (inglés): cómo luce el producto SOLO, sin personas ni manos, en su ambiente (superficie, atrezo y luz de su mundo).
   - ENCUADRE: ninguna escena es un primer plano de dedos manipulando el producto. Planos medios o generales donde la persona y el ambiente
     cuentan la historia y las manos son pequeñas o quedan en parte fuera de cuadro. Los pasos (foto6) igual.
4. LAS IMÁGENES:
   - En «fotos», cada imagen que te paso con su tipo: producto entero, accesorio (lo que se usa con él), envase (cajas, bolsas, embalajes), texto
     (capturas de fichas o manuales) u otro. foto1.principal: la foto que mejor enseña el producto completo; extras: accesorios incluidos o su envase
     que no se vean en ella.
   - PRODUCTO QUE SE VENDE ENVASADO (alimentos, bebidas, cosmética, limpieza…): si la foto lo enseña dentro de su envase con texto impreso, esa foto
     es tipo «envase» y es la principal igualmente. producto_en, bodegon_en y las escenas muestran el producto TAL COMO SE CONSUME O SE USA.
   - foto2 (beneficio héroe) y foto4 (lifestyle): escena aspiracional con el producto en uso o en su mejor momento (escena_en en inglés, con la
     composición); deja libre la franja de arriba (texto_arriba = true) o de abajo para el titular, y el tercio inferior tranquilo.
   - foto3: etiquetas de cada parte que se VEA en una foto de producto, con esa foto y su caja [x0, y0, x1, y1] en proporción (0-1) de esa foto,
     ajustada a la parte con un poco de margen.
   - foto5: generico_en es la alternativa barata, sola sobre fondo blanco.
   - foto6: 3 pasos o momentos de uso, distintos, con su escena en inglés (en el mismo lugar y con la misma persona: se hacen en una sola imagen).
   - aplus3: escena de detalle o de uso con hueco libre a la izquierda.
   - Las escenas (_en) llevan el producto EXACTO de las fotos, nunca texto inventado ni su caja o envase.
5. Iconos: de la lista permitida (el que mejor represente cada idea).

Las parejas tipográficas: ${PAREJAS.map((p) => `${p.id} (${p.nombre}: ${p.para})`).join('; ')}.`

export const INSTRUCCIONES_CORRECCION = `Eres el editor jefe de copy de Liberty Seller. Te paso el plan de las imágenes de un producto (JSON), lo que sabemos de él y una lista de
FALLOS concretos que ha encontrado el control automático, cada uno con su ruta en el JSON. Devuelve el MISMO JSON corrigiendo esos textos (y solo lo
que haga falta para que encajen): sin inventar datos, en español de España natural y de marca, con los mismos límites de longitud. Si un dato de
relleno no tiene sustituto real, cámbialo por otro hecho que SÍ sepamos. No cambies identificadores de fotos, cajas, escenas en inglés, colores ni iconos.`

export const INSTRUCCIONES_TEXTOS_DE_IMAGEN = `Eres el copywriter senior de Liberty Seller. Te paso los textos de UNA imagen del listing de un producto (JSON), lo que sabemos del producto
y lo que pide el equipo. Devuelve el MISMO JSON con esos textos reescritos según lo pedido: español de España impecable, con gancho y útil, sin
inventar datos (solo lo que sabemos), con longitudes parecidas (los textos tienen que seguir cabiendo en la imagen). No cambies identificadores,
cajas, iconos ni campos en inglés.`

export const MANOS =
  'FRAMING: medium or wide shot; people and their hands are small in the frame, natural and relaxed, or partly out of frame; NEVER an extreme close-up ' +
  'of fingers handling the product. HANDS AND PEOPLE: anatomically correct human hands — exactly five fingers on each hand, natural proportions, ' +
  'visible knuckles and fingernails, relaxed realistic poses, no extra, missing, fused or bent-backwards fingers, no hands merging into the product.'

export const SIN_TEXTO =
  'No added text, captions, letters or logos anywhere, except what is physically printed on the real product. NO boxes, packaging, bags or cases of ' +
  'any kind in the scene (they cannot be reproduced faithfully).'

export const INSTRUCCIONES_REVISION = `You are the quality reviewer of an Amazon listing agency. You get a GENERATED image, REAL photos of the product and how it is used. Check strictly:
1. hands: anatomically correct? exactly 5 fingers per visible hand, natural joints, no fused/extra/missing/twisted fingers, no hand merging into the product.
2. use: is the product held/used exactly as described? Any of the listed mistakes present?
3. product: does it look like the real product (shape, color, parts, printed logos)? No invented parts.
4. text: no invented letters, gibberish or watermarks (text physically printed on the real product is fine).
5. overall: would a professional designer accept it for a premium listing?
If the scene has NO people or hands (a still life, a studio shot…), checks 1 and 2 pass automatically. Everything in the REAL PHOTOS is real. The
reference photos may be small: details stated in the PRODUCT FACTS are real even if you cannot see them there. Technique details too small to notice
at normal size in a medium or wide shot are NOT a failure if the hands look natural.
In 'cajas_manos' give the box [x0, y0, x1, y1] (0-1) of EVERY visible human hand (empty if none). 'problemas' are short instructions IN ENGLISH to
fix it in a new attempt. nota: 0-10. ok only if all five checks pass and nota >= 7.`

export const ESQUEMA_REVISION: Esquema = obj({
  manos_ok: B, uso_ok: B, producto_ok: B, texto_ok: B, nota: { type: 'number' }, problemas: lista(S), ok: B, cajas_manos: lista(CAJA),
})

export const INSTRUCCIONES_MANOS = `You get close-up crops of EVERY hand of a generated image. Review each one like a hand surgeon and an expert user of the product: exactly five
fingers (one thumb and four fingers) — count them; natural length, joints and nails; no fused, duplicated, missing, extra, twisted or bent-backwards
fingers; the thumb on the correct side. FAIL a hand only for what a customer would notice at normal size: wrong number of fingers, deformed or fused
fingers, a clearly wrong or impossible grip, or one of the listed mistakes. Do NOT fail for fine technique details when the hand is small and looks
natural. 'problemas' are short instructions IN ENGLISH to fix it in a new attempt.`

export const ESQUEMA_MANOS: Esquema = obj({ ok: B, problemas: lista(S) })

export const INSTRUCCIONES_TEXTO_IMPRESO = `Transcribe, exactly and completely, all printed text visible on the REAL item and on the GENERATED render (each word, in order, respecting
spelling and accents). identico = true only if the render has exactly the same printed text (ignore line breaks and letter case of decorative fonts)
and the same logos and illustrations, and NO text that is not on the real item. List every difference.`

export const ESQUEMA_TEXTO_IMPRESO: Esquema = obj({ texto_real: S, texto_generado: S, identico: B, diferencias: lista(S) })

/* ------------------------------------------------------------------------------------------------ LAS TRADUCCIONES */
export const ESQUEMA_TRADUCCION: Esquema = obj({ textos: lista(obj({ id: S, texto: S })) })

export const instruccionesDeTraduccion = (lengua: string, mercado: string, notas: string) => `Eres el copywriter nativo en ${lengua} de Liberty Seller, una agencia de
Amazon. Te paso los textos que van impresos en las imágenes del listing de un producto (titulares, beneficios, partes, comparativa, pasos, lo que
incluye, preguntas, un sello de marca), en español de España, cada uno con su id. Devuelve cada uno en ${lengua} para ${mercado}, con el mismo id:
- NO es una traducción literal: es lo que escribiría el mejor vendedor nativo de esa categoría, con el mismo sentido, los mismos datos y el mismo
  tono, natural y con gancho. Sin inventar nada y sin quitar ningún dato.
- TIENE QUE CABER en el mismo hueco de la imagen: no más largo que el español. Si el idioma alarga, busca la forma corta y natural. Titulares de
  3 a 8 palabras.
- Cifras, medidas y unidades, las mismas, con la puntuación de los números propia de ese idioma.
- La marca y los nombres de modelo no se traducen. Mayúsculas y minúsculas como en el original, con la ortografía y la tipografía del idioma.
- Si te paso búsquedas reales de compradores de ese mercado, usa esas palabras cuando encajen de forma natural: son las que escriben al buscar.
- El id dice qué es cada texto (titular, subtitulo, titulo, texto, detalle, valor = una cifra o dato corto, etiqueta, nosotros / ellos = nuestro
  producto frente a la alternativa barata, nuestro / suyo, cantidad, pieza, para_que, ideal_para, pregunta, respuesta, sello = tres líneas cortas).
- ${notas}
Devuelve TODOS los textos que te paso, cada uno con su id exacto.`

export const instruccionesDeAcortar = (lengua: string) => `Eres el editor nativo en ${lengua} de Liberty Seller. Estos textos de imágenes de Amazon,
traducidos del español, son más largos que el original y no caben en su hueco. Reescríbelos en ${lengua} sin pasar del máximo de caracteres de cada
uno: el mismo sentido y los mismos datos, naturales y con gancho, con palabras más cortas y quitando lo accesorio; nunca abreviaturas raras ni
telegramas. Devuelve TODOS, cada uno con su id exacto.`
