import Link from 'next/link'

/**
 * «ESTA PÁGINA NO EXISTE», EN ESPAÑOL Y CON SALIDA (4 dic 2026). Antes salía la de serie de Next («404 · This page could not be found.»), en inglés y
 * sin ningún enlace: con un enlace mal copiado o un cliente que ya no existe, no había forma de volver salvo tocando la barra de direcciones.
 * Vale para todo (también los enlaces públicos de informes y paneles de cliente), así que no depende del menú ni de la sesión.
 */
export default function NoEncontrada() {
  return (
    <main style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '24px 16px', background: 'var(--ls-fondo, #0E0E0E)', color: 'var(--ls-t1, #EDE6DC)', fontFamily: 'Inter, system-ui, sans-serif' }}>
      <div style={{ maxWidth: 440, textAlign: 'center' }}>
        <div style={{ fontFamily: 'Sora, Inter, sans-serif', fontSize: 56, fontWeight: 700, letterSpacing: '-0.04em', color: '#F26212', lineHeight: 1 }}>404</div>
        <h1 style={{ fontFamily: 'Sora, Inter, sans-serif', fontSize: 22, fontWeight: 600, margin: '14px 0 8px' }}>Esta página no existe</h1>
        <p style={{ fontSize: 14, lineHeight: 1.55, color: 'var(--ls-t3, #B8AE9F)', margin: 0 }}>
          Puede que el enlace esté mal copiado o que lo que buscabas ya no esté. Si te lo ha mandado alguien, pídele que te lo vuelva a enviar.
        </p>
        <Link
          href="/dashboard"
          style={{ display: 'inline-block', marginTop: 22, background: '#F26212', color: '#141414', fontWeight: 600, fontSize: 14, textDecoration: 'none', padding: '10px 18px', borderRadius: 12 }}
        >
          Ir al inicio del ERP
        </Link>
      </div>
    </main>
  )
}
