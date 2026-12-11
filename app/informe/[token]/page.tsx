import { notFound } from 'next/navigation'
import { informePorToken } from '@/lib/cuentas/informes'
import { informeEditado, informePublicadoPorToken } from '@/lib/informes-cliente/servidor'
import { DocumentoInforme } from '@/components/cuentas/DocumentoInforme'
import { InformeConPestanas } from '@/components/informes-cliente/InformeConPestanas'
import { BotonImprimir } from '@/components/cuentas/BotonImprimir'

/**
 * EL INFORME DE UNA CUENTA, PARA SU CLIENTE. Público: la credencial es el token de la dirección (largo y al azar, migración 307), que abre ESE informe
 * y nada más del ERP. Se lee en el servidor con la clave de servicio. Solo se enseña lo PUBLICADO: un borrador no se ve desde fuera aunque se tenga el enlace.
 * Los informes nuevos (version 2, Informes Clientes) salen con las ediciones del gestor; los de antes, como siempre.
 */
export const dynamic = 'force-dynamic'

export default async function PaginaDelInforme({ params }: { params: { token: string } }) {
  const nuevo = await informePublicadoPorToken(params.token).catch(() => null)
  const d = nuevo ? informeEditado(nuevo) : null
  if (d) {
    return (
      <main className="lsi-fondo" style={{ background: '#E7E2DA', minHeight: '100vh', padding: '24px 12px 48px' }}>
        <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Sora:wght@400;600;700&display=swap" />
        {/* Arriba, las pestañas «Informe» y «Acciones de marketing desglosadas» (si las hay) y «Guardar en PDF», que imprime siempre el informe */}
        <InformeConPestanas d={d} excelHref={`/informe/${params.token}/acciones`} derecha={<BotonImprimir />} />
      </main>
    )
  }
  const inf = await informePorToken(params.token).catch(() => null)
  if (!inf || inf.estado !== 'enviado') notFound()
  return (
    <main style={{ background: '#EDE6DC', minHeight: '100vh', padding: '24px 12px 48px' }}>
      <div className="no-imprimir" style={{ maxWidth: 820, margin: '0 auto 12px', display: 'flex', justifyContent: 'flex-end' }}>
        <BotonImprimir />
      </div>
      <DocumentoInforme d={inf.datos} lectura={inf.lectura} extra={inf.extra} />
    </main>
  )
}
