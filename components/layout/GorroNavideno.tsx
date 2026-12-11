/**
 * EL GORRO DE PAPÁ NOEL que se pone tu círculo de la barra en Navidad (las fechas las decide esEpocaNavidena). Es solo dibujo:
 * no se puede pulsar (el clic pasa al círculo) y los lectores de pantalla no lo leen. El aspecto y dónde se sienta, en `.lat-gorro` de globals.css.
 */
export function GorroNavideno() {
  return (
    <svg className="lat-gorro" viewBox="0 0 48 40" aria-hidden focusable="false">
      <defs>
        <linearGradient id="lat-gorro-rojo" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#f04a3e" />
          <stop offset="1" stopColor="#b3141c" />
        </linearGradient>
        <linearGradient id="lat-gorro-piel" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="1" stopColor="#dfe3ea" />
        </linearGradient>
      </defs>
      {/* El cuerpo: sube desde la frente y la punta cae hacia la derecha */}
      <path d="M7 30 C 8 17, 16 6, 28 5 C 36 4.5, 42 10, 44.5 20 L 40.5 21 C 39 15.5, 36 13, 33 13.5 C 37 18, 39.5 24, 41 30 Z" fill="url(#lat-gorro-rojo)" />
      {/* La sombra del pliegue */}
      <path d="M33 13.5 C 37 18, 39.5 24, 41 30 L 36 30 C 35.5 24, 34.5 18, 33 13.5 Z" fill="#7f0d14" opacity=".45" />
      {/* El borde de pelo y la borla */}
      <rect x="4" y="27" width="40" height="9" rx="4.5" fill="url(#lat-gorro-piel)" />
      <circle cx="43" cy="22.5" r="4.6" fill="url(#lat-gorro-piel)" />
    </svg>
  )
}
