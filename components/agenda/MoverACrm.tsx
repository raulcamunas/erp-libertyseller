'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { toast } from 'sonner'
import { ArrowRight, Briefcase, Loader2 } from 'lucide-react'
import { BOTON } from '@/lib/estilo/denso'

/**
 * «MOVER A CRM CLIENTES» en la ficha de una cita (migración 396).
 * ===============================================================
 * Las citas ya no entran solas en el CRM de clientes: desde aquí se pasa la que se va a trabajar. Pregunta al abrir si quien mira puede moverla y si ya está; quien no entra en
 * el CRM (un comercial que solo agenda) no ve nada. Una vez movida, el botón pasa a «Ver en CRM clientes».
 */
type Estado = { puede: boolean; enCrm: boolean; clienteId: string | null }

export function MoverACrm({ citaId }: { citaId: string }) {
  const [estado, setEstado] = useState<Estado | null>(null)
  const [moviendo, setMoviendo] = useState(false)

  useEffect(() => {
    let vivo = true
    setEstado(null)
    fetch(`/api/crm/mover-cita?cita=${encodeURIComponent(citaId)}`, { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: Estado | null) => vivo && d && setEstado(d))
      .catch(() => {})
    return () => {
      vivo = false
    }
  }, [citaId])

  if (!estado || !estado.puede) return null

  const enlace = estado.clienteId ? `/dashboard/crm?cliente=${estado.clienteId}` : '/dashboard/crm'

  if (estado.enCrm) {
    return (
      <Link href={enlace} className={`${BOTON.base} ${BOTON.secundario} !h-7 gap-1.5`}>
        <Briefcase className="h-3.5 w-3.5" /> Ver en CRM clientes <ArrowRight className="h-3 w-3" />
      </Link>
    )
  }

  async function mover() {
    if (moviendo) return
    setMoviendo(true)
    try {
      const r = await fetch('/api/crm/mover-cita', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ cita: citaId }) })
      const d = (await r.json().catch(() => ({}))) as { clienteId?: string; error?: string }
      if (!r.ok || !d.clienteId) {
        toast.error(d.error || 'No se ha podido pasar al CRM')
        return
      }
      setEstado({ puede: true, enCrm: true, clienteId: d.clienteId })
      toast.success('Movido a CRM clientes', { action: { label: 'Abrir', onClick: () => window.location.assign(`/dashboard/crm?cliente=${d.clienteId}`) } })
    } finally {
      setMoviendo(false)
    }
  }

  return (
    <button type="button" onClick={() => void mover()} disabled={moviendo} className={`${BOTON.base} ${BOTON.primario} !h-7 gap-1.5`} title="Pasar este lead al CRM de clientes para hacerle el seguimiento">
      {moviendo ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Briefcase className="h-3.5 w-3.5" />} Mover a CRM clientes
    </button>
  )
}
