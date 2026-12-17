import type { Metadata } from 'next'

/**
 * /privacidad/tracker — LA POLÍTICA DE PRIVACIDAD DE LA APP DE WINDOWS (pública, sin sesión).
 *
 * La pide la Microsoft Store para publicar «Liberty Seller Tracker» y la enlaza la propia app. Cuenta qué mide, qué no,
 * dónde se guarda, quién lo ve y cuánto se guarda. Si cambia lo que mide la app (escritorio/tracker-windows), cambia esto.
 */
export const metadata: Metadata = {
  title: 'Privacidad · Liberty Seller Tracker',
  description: 'Qué datos mide la app de escritorio Liberty Seller Tracker, dónde se guardan y quién los ve.',
}

const SECCIONES: Array<{ titulo: string; parrafos: string[] }> = [
  {
    titulo: 'Para quién es',
    parrafos: [
      'Liberty Seller Tracker es la app de control horario de los empleados y colaboradores de Liberty Seller. Solo funciona con una cuenta del ERP de Liberty Seller: quien no la tenga no puede usarla.',
      'La app se ve siempre: tiene su ventana y un icono en la bandeja del sistema que dice si el contador está en marcha. Mide solo mientras el contador está en marcha y cada persona lo puede parar cuando quiera.',
    ],
  },
  {
    titulo: 'Qué mide',
    parrafos: [
      'El tiempo con el contador en marcha, minuto a minuto, y cuántos segundos de cada minuto hubo uso de teclado o de ratón (para calcular el porcentaje de actividad) y la distancia que se movió el ratón.',
      'Los ratos sin tocar el teclado ni el ratón, a partir del tiempo que fije la empresa (por defecto, cinco minutos), y cuándo se bloquea el ordenador.',
      'El programa que está delante y el título de su ventana; si es un navegador, la dirección de la página y su dominio. Con eso se calcula el tiempo en cada programa y en cada web.',
      'Capturas de pantalla en momentos al azar mientras el contador está en marcha, con la frecuencia que fije la empresa (por defecto, una cada diez minutos de media). No se hacen con el contador parado, con el ordenador bloqueado ni en los ratos sin actividad. La empresa puede pedir que salgan desenfocadas.',
      'El nombre del ordenador, la versión de Windows y la de la app, para saber desde dónde se ha entrado.',
    ],
  },
  {
    titulo: 'Qué NO mide',
    parrafos: [
      'No registra lo que se escribe: solo cuenta que hubo pulsaciones, nunca qué teclas. No graba la cámara ni el micrófono, no lee ficheros ni correos, no guarda contraseñas y no hace nada con el contador parado.',
    ],
  },
  {
    titulo: 'Dónde se guarda y quién lo ve',
    parrafos: [
      'Los datos viajan cifrados (HTTPS) al ERP de Liberty Seller y se guardan en su base de datos y en un almacén privado de imágenes. Mientras no hay conexión, la app los guarda en el propio ordenador y los envía después.',
      'Los ven solo los administradores de Liberty Seller y las personas a las que la empresa dé permiso dentro del ERP. No se venden ni se ceden a terceros.',
      'La contraseña del ERP se usa una sola vez para entrar: la app no la guarda. Guarda en su lugar una llave de acceso propia, cifrada con la protección de datos de Windows, que la empresa puede anular en cualquier momento desde el ERP.',
    ],
  },
  {
    titulo: 'Cuánto se guarda',
    parrafos: [
      'Las capturas de pantalla se borran solas pasado el plazo que fije la empresa (por defecto, noventa días). El resto del registro horario se conserva mientras dure la relación laboral o profesional y lo que exija la ley.',
    ],
  },
  {
    titulo: 'Preguntas y derechos',
    parrafos: [
      'Para consultar, corregir o pedir que se borren tus datos, habla con tu responsable en Liberty Seller o escríbenos desde la web libertyseller.com.',
    ],
  },
]

export default function PrivacidadTracker() {
  return (
    <main className="min-h-screen bg-[#F7F5F2] px-5 py-12 text-[#141414]">
      <article className="mx-auto max-w-[720px]">
        <p className="text-[12px] font-semibold uppercase tracking-[0.12em] text-[#F26212]">Liberty Seller Tracker</p>
        <h1 className="mt-2 text-[30px] font-semibold leading-tight tracking-[-0.02em]">Política de privacidad</h1>
        <p className="mt-2 text-[14px] text-[#5E5852]">Última actualización: 17 de diciembre de 2026</p>
        <div className="mt-8 space-y-8">
          {SECCIONES.map((s) => (
            <section key={s.titulo}>
              <h2 className="text-[18px] font-semibold">{s.titulo}</h2>
              <div className="mt-2 space-y-3 text-[15px] leading-relaxed text-[#3d3934]">
                {s.parrafos.map((p) => (
                  <p key={p.slice(0, 40)}>{p}</p>
                ))}
              </div>
            </section>
          ))}
        </div>
      </article>
    </main>
  )
}
