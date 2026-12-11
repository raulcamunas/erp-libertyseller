'use client'

import { useEffect, useState, type ReactNode } from 'react'
import { conAccionesDeMarketing, type InformeCliente } from '@/lib/informes-cliente/tipos'
import { PaginaDeAcciones } from './AccionesUnaAUna'
import { InformeClienteDoc } from './InformeClienteDoc'

/**
 * EL INFORME CON SUS PESTAÑAS: «Informe» y «Acciones de marketing desglosadas» (Raúl, 11 dic 2026: «tiene que ser como una pestaña nueva… que ponga
 * acciones de marketing desglosado»). Lo usan el enlace del cliente (/informe/<token>) y «Mis informes»; el editor tiene la suya en su selector.
 *
 * Sin acciones (o sin el apartado de acciones en el informe) no hay pestañas: solo el informe, como siempre. `#acciones` en la dirección abre la
 * segunda (el correo la enlaza así). El informe se queda montado aunque se mire la otra pestaña: su hoja de estilos sirve a las dos, y al imprimir
 * (window.print en el enlace) sale SIEMPRE el informe (`lsi-solo-papel`), nunca la lista.
 *
 *   <InformeConPestanas d excelHref idDoc? derecha? />
 */
export function InformeConPestanas({ d, excelHref, idDoc, derecha }: { d: InformeCliente; excelHref: string; idDoc?: string; derecha?: ReactNode }) {
  const conAcciones = conAccionesDeMarketing(d)
  const [pestana, setPestana] = useState<'informe' | 'acciones'>('informe')

  useEffect(() => {
    if (conAcciones && window.location.hash === '#acciones') setPestana('acciones')
  }, [conAcciones])

  const cambiar = (p: 'informe' | 'acciones') => {
    setPestana(p)
    window.history.replaceState(null, '', p === 'acciones' ? '#acciones' : `${window.location.pathname}${window.location.search}`)
    window.scrollTo({ top: 0 })
  }

  return (
    <>
      {(conAcciones || derecha) && (
        <div className="lsi-pestanas no-imprimir">
          {conAcciones && (
            <div className="lsi-pestanas-tabs" role="tablist" aria-label="Partes del informe">
              <button type="button" role="tab" aria-selected={pestana === 'informe'} onClick={() => cambiar('informe')}>
                Informe
              </button>
              <button type="button" role="tab" aria-selected={pestana === 'acciones'} onClick={() => cambiar('acciones')}>
                Acciones de marketing desglosadas <b>{(d.acciones?.total ?? 0).toLocaleString('es-ES')}</b>
              </button>
            </div>
          )}
          {derecha && <div className="lsi-pestanas-derecha">{derecha}</div>}
        </div>
      )}
      <div className={pestana === 'informe' ? undefined : 'lsi-solo-papel'}>
        <div id={idDoc}>
          <InformeClienteDoc d={d} excelHref={excelHref} alVerAcciones={conAcciones ? () => cambiar('acciones') : undefined} />
        </div>
      </div>
      {pestana === 'acciones' && <PaginaDeAcciones d={d} excelHref={excelHref} />}
    </>
  )
}
