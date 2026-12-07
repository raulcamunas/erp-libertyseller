/**
 * AMAZON ADS · PEDIR LOS INFORMES DE SPONSORED BRANDS Y SPONSORED DISPLAY. SOLO SERVIDOR. Solo LEE (pedir un informe no toca la cuenta del cliente).
 *
 * Las columnas se piden DE MÁS (sbsd-calculo.ts · INFORMES_SBSD): Amazon no dice de antemano cuáles admite cada informe, pero cuando rechaza alguna contesta
 * con la lista («invalid values: (…)»). Se quitan esas y se vuelve a pedir, una vez. Si la rechazada es imprescindible (la fecha, la campaña, el gasto…),
 * el informe no se pide: mejor un error con nombre que filas cojas.
 */

import { llamarAds } from './datos'
import { AdsError } from './oauth'
import { columnasRechazadas, type ConfigDeInforme } from './sbsd-calculo'
import type { Periodo } from './rendimiento'

const TIPO_PETICION = 'application/vnd.createasyncreportrequest.v3+json'

async function pedir(conexionId: string, profileId: number, c: ConfigDeInforme, p: Periodo, columnas: string[]): Promise<string> {
  try {
    const res = await llamarAds<{ reportId?: string }>(conexionId, '/reporting/reports', {
      perfilId: profileId,
      metodo: 'POST',
      cabeceras: { Accept: TIPO_PETICION, 'Content-Type': TIPO_PETICION },
      cuerpo: {
        name: `erp ${c.clase} ${p.desde} ${p.hasta}`,
        startDate: p.desde,
        endDate: p.hasta,
        configuration: { adProduct: c.adProduct, groupBy: c.groupBy, columns: columnas, reportTypeId: c.reportTypeId, timeUnit: 'DAILY', format: 'GZIP_JSON' },
      },
    })
    if (!res.reportId) throw new AdsError('Amazon ha aceptado la petición pero no ha dado id.')
    return res.reportId
  } catch (error) {
    // 425 = «eso ya me lo has pedido»: trae el id del que ya existe
    const es425 = error instanceof AdsError && (error.estado === 425 || /"425"/.test(error.cuerpo ?? ''))
    if (es425) {
      const ya = (error as AdsError).cuerpo?.match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i)
      if (ya) return ya[0]
    }
    throw error
  }
}

/** Pide un informe de Brands o Display podando las columnas que Amazon rechace. Devuelve el id y las columnas quitadas */
export async function pedirInformeSbSd(conexionId: string, profileId: number, c: ConfigDeInforme, p: Periodo): Promise<{ id: string; podadas: string[] }> {
  try {
    return { id: await pedir(conexionId, profileId, c, p, c.columns), podadas: [] }
  } catch (error) {
    const cuerpo = error instanceof AdsError ? `${error.cuerpo ?? ''} ${error.message}` : ''
    const fuera = columnasRechazadas(cuerpo)
    if (!fuera) throw error
    const imprescindible = fuera.find((x) => c.imprescindibles.includes(x))
    if (imprescindible) throw new AdsError(`Amazon no admite la columna «${imprescindible}» en ${c.reportTypeId}.`)
    const quedan = c.columns.filter((x) => !fuera.includes(x))
    return { id: await pedir(conexionId, profileId, c, p, quedan), podadas: fuera }
  }
}
