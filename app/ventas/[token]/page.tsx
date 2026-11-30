import { cookies } from 'next/headers'
import { Link2Off } from 'lucide-react'
import { PanelDelCliente } from '@/components/ventas/PanelDelCliente'
import { accesoDelToken, nombreDeCookieVentas, sesionVentasValida } from '@/lib/ventas/accesos-servidor'

/**
 * /ventas/<token> — EL SELLERBOARD DE UN CLIENTE (migración 366): con el enlace se ve su nombre y se pide la clave; con la clave (cookie firmada de 30 días), el
 * tablero de ventas de sus cuentas. Los datos los pide la página a /api/ventas-cliente/<token>, que vuelve a comprobar la cookie en cada petición.
 */
export const dynamic = 'force-dynamic'

export default async function PaginaDeVentasDelCliente({ params, searchParams }: { params: { token: string }; searchParams: { cuenta?: string } }) {
  const a = await accesoDelToken(params.token).catch(() => null)
  if (!a) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center gap-3 bg-[#F7F5F2] px-6 text-center">
        <Link2Off className="h-8 w-8 text-[#F26212]" />
        <h1 className="text-[20px] font-semibold text-[#141414]">Este enlace no está activo</h1>
        <p className="max-w-[420px] text-[14px] text-[#5E5852]">Puede que se haya cambiado o desactivado. Pide a Liberty Seller el enlace nuevo.</p>
      </main>
    )
  }
  const autenticado = sesionVentasValida(a, cookies().get(nombreDeCookieVentas(a.id))?.value)
  const pedida = typeof searchParams.cuenta === 'string' && a.cuentas.includes(searchParams.cuenta) ? searchParams.cuenta : null
  return <PanelDelCliente token={params.token} titulo={a.titulo} autenticado={autenticado} cuentaInicial={pedida ?? a.cuentas[0] ?? null} />
}
