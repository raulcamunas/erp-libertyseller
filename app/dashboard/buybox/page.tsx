import { redirect } from 'next/navigation'
import { Crown } from 'lucide-react'
import { createClient } from '@/lib/supabase/server'
import { getUserProfile } from '@/lib/supabase/get-user-profile'
import { clientesGrowth } from '@/lib/growth/clientes'
import { entraEnApp } from '@/lib/cuentas/acceso'
import { createServiceClient } from '@/lib/supabase/service'
import { Vacio } from '@/components/plataforma/comun'
import { PanelDeClientes, VolverATodos } from '@/components/plataforma/PanelDeClientes'
import { panelBuyBox } from '@/lib/buybox/panel-clientes'
import { BuyBoxApp, type ClienteBB, type PestanaBB } from '@/components/buybox/BuyBoxApp'
import { GuiaBuyBox } from '@/components/buybox/GuiaBuyBox'

/**
 * /dashboard/buybox — BUY BOX: el motor de precios dinámicos propio. Mismo acceso que el resto de apps de llevar cuentas (lib/cuentas/acceso.ts).
 * Los clientes de arbitraje salen primero (amazon_clients.modelo_negocio).
 */
export const dynamic = 'force-dynamic'

const PESTANAS: PestanaBB[] = ['panel', 'decisiones', 'productos', 'canales', 'competencia', 'registro', 'ajustes']

export default async function BuyBoxPage({ searchParams }: { searchParams: Record<string, string | string[] | undefined> }) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/auth/login')
  const perfil = await getUserProfile()
  if (!perfil) redirect('/auth/login')
  if (!(await entraEnApp(supabase, user.id, perfil.role, perfil.puesto, 'buybox'))) redirect('/dashboard')

  const conCuenta = (await clientesGrowth()).filter((c) => c.amazonClientId)
  const { data: modelos } = await createServiceClient().from('amazon_clients').select('id, modelo_negocio').in('id', conCuenta.map((c) => c.amazonClientId as string))
  const arbitraje = new Set(((modelos ?? []) as Array<{ id: string; modelo_negocio: string | null }>).filter((m) => m.modelo_negocio === 'arbitraje').map((m) => m.id))
  const clientes: ClienteBB[] = conCuenta
    .map((c) => ({ slug: c.slug, nombre: c.nombre, amazonClientId: c.amazonClientId as string, arbitraje: arbitraje.has(c.amazonClientId as string) }))
    .sort((a, b) => Number(b.arbitraje) - Number(a.arbitraje) || a.nombre.localeCompare(b.nombre, 'es'))
  if (clientes.length === 0) {
    return <Vacio icono={<Crown />} titulo="Ningún cliente tiene la cuenta de vendedor conectada">Se conectan en <strong>Amazon API · Cuentas</strong>.</Vacio>
  }
  const uno = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v)
  // SIN CLIENTE EN LA URL: todos los clientes a vista de pájaro (como PPC, SEO y Cumplimiento)
  if (!uno(searchParams.c)) {
    const { clientes: tarjetas, resumen } = await panelBuyBox(clientes.map((x) => ({ slug: x.slug, nombre: x.nombre, amazonClientId: x.amazonClientId })))
    return (
      <PanelDeClientes
        titulo="Buy Box"
        subtitulo="Todos los clientes: cuánta Buy Box tiene cada uno, cuántas le quitan, cuántas se pueden ganar con margen y cómo va el motor. Pulsa uno para entrar."
        icono="buybox"
        yoId={user.id}
        clientes={tarjetas}
        resumen={resumen}
        acciones={<GuiaBuyBox />}
      />
    )
  }
  const c = clientes.find((x) => x.slug === uno(searchParams.c)) ?? clientes[0]
  const t = uno(searchParams.t) as PestanaBB | undefined
  return (
    <div className="flex min-w-0 flex-col">
      <VolverATodos href="/dashboard/buybox" />
      <BuyBoxApp clientes={clientes} clienteInicial={c.slug} pestanaInicial={t && PESTANAS.includes(t) ? t : 'panel'} />
    </div>
  )
}
