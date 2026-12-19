/**
 * CAMBIAR EL NOMBRE DE UN PRODUCTO y, con él, el de TODAS sus campañas en Amazon (Products, Brands y Display): «ASIN | SKU | NOMBRE | TIPO» pasa a llevar el nombre
 * nuevo. Cada campaña se renombra por separado y se apunta en el registro (lo que falle se dice y no para las demás). Al final se guarda el nombre en el producto, en
 * sus estructuras y en las cifras guardadas, para que todo el ERP lo enseñe ya sin esperar a la próxima lectura.
 */
import { createServiceClient } from '@/lib/supabase/service'
import { campanasDe } from './campanas'
import { anotarCambio } from './cuenta'
import { llamarAds } from './datos'
import { aislar } from './escritura'
import { AdsError } from './oauth'
import { enRastro } from './rastro'
import { nombreRenombrado, resumenValido } from './renombrar-calculo'
import { deLista } from './sbsd-crear'
import { campanasSbSdEnVivo } from './sbsd-sincronizar'

type Cuenta = { id: string; conexionId: string; profileId: number }
type Tipo = 'sp' | 'sb' | 'sd'

const T_SP = 'application/vnd.spCampaign.v3+json'
const T_SB = 'application/vnd.sbcampaignresource.v4+json'
const JSON_SD = { Accept: 'application/json', 'Content-Type': 'application/json' }

export interface ResultadoDeRenombrar {
  resumen: string
  /** Campañas renombradas en Amazon */
  cambiadas: number
  /** Las que Amazon no ha dejado cambiar, con el motivo */
  fallidas: Array<{ nombre: string; error: string }>
  /** Si no se ha podido leer alguna lista (Brands o Display): esas no se han tocado */
  avisos: string[]
}

async function ponerNombre(c: Cuenta, tipo: Tipo, campaignId: string, nombre: string): Promise<void> {
  if (tipo === 'sp') {
    aislar(await llamarAds<unknown>(c.conexionId, '/sp/campaigns', { perfilId: c.profileId, metodo: 'PUT', cabeceras: { Accept: T_SP, 'Content-Type': T_SP }, cuerpo: { campaigns: [{ campaignId, name: nombre }] } }), 'campaigns')
  } else if (tipo === 'sb') {
    aislar(await llamarAds<unknown>(c.conexionId, '/sb/v4/campaigns', { perfilId: c.profileId, metodo: 'PUT', cabeceras: { Accept: T_SB, 'Content-Type': T_SB }, cuerpo: { campaigns: [{ campaignId, name: nombre }] } }), 'campaigns')
  } else {
    deLista(await llamarAds<unknown>(c.conexionId, '/sd/campaigns', { perfilId: c.profileId, metodo: 'PUT', cabeceras: JSON_SD, cuerpo: [{ campaignId: Number(campaignId), name: nombre }] }), 'campaignId')
  }
}

export async function renombrarProducto(c: Cuenta, productoId: string, texto: unknown, userId: string): Promise<ResultadoDeRenombrar> {
  const v = resumenValido(texto)
  if (!v.ok) throw new AdsError(v.error)
  const resumen = v.resumen
  const s = createServiceClient()
  const { data: p, error } = await s.from('ads_productos').select('id, asin').eq('id', productoId).eq('perfil_id', c.id).maybeSingle()
  if (error) throw error
  if (!p) throw new AdsError('Ese producto no está en esta cuenta.')
  const asin = String((p as { asin: string }).asin).toUpperCase()

  // Las campañas del producto, en vivo (no las archivadas: Amazon no deja tocarlas)
  const [sp, sbsd] = await Promise.all([campanasDe(c.conexionId, c.profileId), campanasSbSdEnVivo(c.conexionId, c.profileId)])
  const todas: Array<{ tipo: Tipo; campaignId: string; nombre: string; estado: string | null }> = [
    ...sp.campanas.map((x) => ({ tipo: 'sp' as const, campaignId: x.campaignId, nombre: x.nombre, estado: x.estado as string | null })),
    ...sbsd.campanas.map((x) => ({ tipo: x.producto, campaignId: x.campaignId, nombre: x.nombre, estado: x.estado })),
  ]
  const cambios = todas
    .filter((x) => x.estado !== 'ARCHIVED')
    .map((x) => ({ ...x, nuevo: nombreRenombrado(x.nombre, asin, resumen) }))
    .filter((x): x is typeof x & { nuevo: string } => x.nuevo != null)

  const hechas: Array<{ campaignId: string; nuevo: string }> = []
  const fallidas: ResultadoDeRenombrar['fallidas'] = []
  await enRastro(async () => {
    for (const x of cambios) {
      const datos = { perfilId: c.id, productoId, campaignId: x.campaignId, nombreCampana: x.nombre, entidad: 'campaña' as const, accion: 'cambiar' as const, campo: 'nombre', valorAnterior: x.nombre, valorNuevo: x.nuevo, motivo: 'Nombre del producto cambiado a mano', origen: 'manual' as const, userId, entidadId: x.campaignId }
      try {
        await ponerNombre(c, x.tipo, x.campaignId, x.nuevo)
        hechas.push({ campaignId: x.campaignId, nuevo: x.nuevo })
        await anotarCambio(datos)
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e)
        fallidas.push({ nombre: x.nombre, error: msg.slice(0, 200) })
        await anotarCambio({ ...datos, ok: false, error: msg })
      }
    }
  })

  // El nombre en el ERP: el producto siempre (las campañas nuevas ya salen con él); las campañas, solo las que Amazon ha cambiado
  const { error: e1 } = await s.from('ads_productos').update({ resumen }).eq('id', productoId).eq('perfil_id', c.id)
  if (e1) throw e1
  await Promise.all(
    hechas.flatMap((h) => [
      s.from('ads_estructuras').update({ nombre: h.nuevo }).eq('perfil_id', c.id).eq('campaign_id', h.campaignId).then(() => null, () => null),
      s.from('ads_rendimiento_diario').update({ nombre: h.nuevo }).eq('perfil_id', c.id).eq('campaign_id', h.campaignId).then(() => null, () => null),
      s.from('ads_sbsd_diario').update({ nombre: h.nuevo }).eq('perfil_id', c.id).eq('campaign_id', h.campaignId).then(() => null, () => null),
    ])
  )
  return { resumen, cambiadas: hechas.length, fallidas, avisos: sbsd.avisos }
}
