'use client'
/**
 * Bloquear un SOP mientras se revisa (lib/sops/bloqueos.ts): el botón de los administradores y el aviso de dentro del manual.
 */
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { Lock, LockOpen } from 'lucide-react'
import { toast } from 'sonner'
import { Boton } from '@/components/ui-ls'

export interface EstadoDeBloqueo { desde: string; quien: string | null }

export const cuandoYQuien = (b: EstadoDeBloqueo) =>
  `desde el ${new Date(b.desde).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })}${b.quien ? `, por ${b.quien}` : ''}`

export function BotonDeBloqueo({ manual, titulo, bloqueado, tamano = 'md', className }: { manual: string; titulo: string; bloqueado: boolean; tamano?: 'sm' | 'md'; className?: string }) {
  const router = useRouter()
  const [enviando, setEnviando] = useState(false)
  const cambiar = async (bloquear: boolean, conDeshacer: boolean) => {
    setEnviando(true)
    try {
      const r = await fetch('/api/sops/bloqueo', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ manual, bloquear }) }).catch(() => null)
      const j = r ? ((await r.json().catch(() => null)) as { error?: string } | null) : null
      if (!r || !r.ok) {
        toast.error(j?.error ?? 'No hay conexión con el servidor: vuelve a probar.')
        return
      }
      router.refresh()
      const texto = bloquear ? `«${titulo}» bloqueado: el equipo no lo puede abrir hasta que lo desbloquees.` : `«${titulo}» desbloqueado: ya lo puede leer todo el equipo.`
      toast.success(texto, conDeshacer ? { action: { label: 'Deshacer', onClick: () => void cambiar(!bloquear, false) } } : undefined)
    } finally {
      setEnviando(false)
    }
  }
  return (
    <Boton variante="fantasma" tamano={tamano} icono={bloqueado ? LockOpen : Lock} cargando={enviando} className={className} onClick={() => void cambiar(!bloqueado, true)}
      title={bloqueado ? 'Que lo pueda volver a leer todo el equipo' : 'Mientras lo revisáis: el equipo lo verá en gris y no lo podrá abrir'}>
      {bloqueado ? 'Desbloquear' : 'Bloquear'}
    </Boton>
  )
}

/** Dentro del manual, para un administrador: está bloqueado y solo lo ven ellos */
export function AvisoDeBloqueo({ manual, titulo, bloqueo }: { manual: string; titulo: string; bloqueo: EstadoDeBloqueo }) {
  return (
    <div className="sop-entra sop-no-imprimir mb-8 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-[16px] border border-[var(--ls-linea2)] bg-[var(--ls-sup)] px-5 py-4 shadow-[var(--ls-sombra-1)]">
      <Lock className="h-[18px] w-[18px] shrink-0 text-[var(--ls-acc)]" aria-hidden />
      <p className="min-w-0 flex-1 text-[14px] leading-[1.5] text-[var(--ls-t2)]">
        <b className="font-semibold text-[var(--ls-t1)]">Bloqueado para el equipo</b> {cuandoYQuien(bloqueo)}. Solo lo ven los administradores mientras lo revisáis.
      </p>
      <BotonDeBloqueo manual={manual} titulo={titulo} bloqueado tamano="sm" />
    </div>
  )
}
