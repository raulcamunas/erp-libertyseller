/**
 * LA PLANTILLA DEL MANIFIESTO DE AMAZON, TAL COMO LA PUBLICA AMAZON.
 *
 * Es el fichero «ManifestFileUpload_Template_MPL.xlsx» que Seller Central ofrece en
 * Cadena de suministro -> Enviar a Amazon -> Crear envío -> subir un archivo. Va
 * empotrado aquí, byte a byte, para que el ERP pueda ENTREGAR EL MANIFIESTO YA HECHO
 * sin pedirle antes a nadie que baje la plantilla vacía y la suba.
 *
 *
 * ============ POR QUÉ SE PUEDE EMPOTRAR ============
 *
 * La decisión anterior era no hacerlo («Amazon publica versiones nuevas y la plantilla
 * lleva grabada la cuenta»). Medido, no es así con ESTA plantilla: las 19 plantillas
 * vacías que hay descargadas —de febrero a junio de 2026, una por cada envío que se
 * ha preparado— son IDÉNTICAS byte a byte (13.101 bytes, MD5
 * 36b249da8f031c7c7f50d3c20d656565). No lleva ni cuenta ni envío. La que sí es
 * distinta en cada envío es la de EMBALAJE, y esa sigue entrando con la petición.
 *
 *
 * ============ LA CAMBIÓ: PLANTILLA DEL 5 DE JUNIO DE 2026 (cambiada aquí el 22 dic) ============
 *
 * Amazon dejó de preparar y etiquetar el 1 de julio de 2026 y quitó de la hoja de trabajo
 * las columnas por fila «Prep owner» y «Labeling owner» (C y D de la fila 8). Ahora la
 * cabecera es solo «Merchant SKU | Quantity». El ERP seguía entregando la de antes, con
 * esas dos columnas, y Seller Central rechazó el manifiesto del envío de ShoesF del 18 dic
 * (30 referencias y 112 unidades, todas bien). Los datos no tenían nada malo: la única
 * diferencia con la plantilla nueva eran esas dos columnas. Esta es la nueva: 12.766 bytes, MD5 105611bdafbd301a35dc7900e52804ef.
 * Lo demás («Default prep owner» y «Default labeling owner» = Seller en B3/B4, las
 * instrucciones y las definiciones) sigue igual.
 *
 * Ojo, la lección: buscar por etiqueta NO avisa de esto. Las etiquetas seguían en su sitio
 * y el fichero salía «bien»; lo que avisa es la comparación con la descargada de
 * `manifiesto.prueba.ts`. Cada vez que alguien baje una plantilla nueva, lanzar la prueba.
 *
 *
 * ============ SI AMAZON LA CAMBIA ============
 *
 * Si mueve o renombra las etiquetas, `rellenarManifiesto` lo nota (busca «Merchant SKU»,
 * «Default prep owner»… y, si no las encuentra, no escribe nada y lo dice). Si QUITA
 * columnas, como en junio de 2026, no: eso solo lo ve la prueba al compararla con la
 * descargada. Y la pantalla deja subir una plantilla propia para ese caso (la ruta
 * `manifiesto` la usa en lugar de esta si llega). Para actualizar esta copia: bajar la
 * nueva, sustituir las líneas de abajo y el SHA-256 y lanzar `manifiesto.prueba.ts`.
 *
 * NO SE EDITA A MANO: son los bytes del .xlsx en base64.
 */

/** SHA-256 de los bytes de abajo. La prueba lo comprueba: un cambio sin querer salta */
export const PLANTILLA_MANIFIESTO_SHA256 = '9bcd6f7bbbb38e1dae46ea56f3d8c6e3d8f2d5faac26c2eb2c4f467c826b21e2'
export const PLANTILLA_MANIFIESTO_BYTES = 12766

const BASE64 = [
  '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',
].join('')

let cache: Uint8Array | null = null

/** Los bytes de la plantilla vacía de Amazon. Una copia nueva en cada llamada: quien la recibe puede tocarla */
export function plantillaDelManifiesto(): Uint8Array {
  if (!cache) {
    const binario = atob(BASE64)
    const bytes = new Uint8Array(binario.length)
    for (let i = 0; i < binario.length; i += 1) bytes[i] = binario.charCodeAt(i)
    cache = bytes
  }
  return cache.slice()
}
