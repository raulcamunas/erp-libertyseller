import { Link2Off } from 'lucide-react'
import { AltaDelCliente } from '@/components/amazon/AltaDelCliente'
import { altaDelToken, estadoDelAlta } from '@/lib/amazon/altas-servidor'

/**
 * /alta/<token> — EL ALTA DE UN CLIENTE (migración 368): él mismo nos da acceso a su tienda (Seller Central) y a su publicidad (Amazon Ads), paso a paso, y la
 * página pasa sola al siguiente en cuanto lo ve. El estado lo vuelve a pedir a /api/alta/<token>.
 */
export const dynamic = 'force-dynamic'

export default async function PaginaDelAlta({ params }: { params: { token: string } }) {
  const alta = await altaDelToken(params.token).catch(() => null)
  const estado = alta ? await estadoDelAlta(alta, true).catch(() => null) : null
  if (!alta || !estado) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center gap-3 bg-[#F7F5F2] px-6 text-center">
        <Link2Off className="h-8 w-8 text-[#F26212]" />
        <h1 className="text-[20px] font-semibold text-[#141414]">Este enlace no está activo</h1>
        <p className="max-w-[420px] text-[14px] text-[#5E5852]">Puede que haya caducado o que te hayamos mandado uno nuevo. Pídenos el enlace y lo terminamos en un minuto.</p>
      </main>
    )
  }
  return <AltaDelCliente token={params.token} inicial={estado} />
}
