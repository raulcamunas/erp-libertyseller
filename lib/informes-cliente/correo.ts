/**
 * EL CORREO DEL INFORME (Raúl, 4 dic 2026: semanal = resumen corto por correo; quincenal y mensual = informe con su enlace).
 *
 * El saludo y el texto que escribe el gestor, el titular, cuatro cifras con su comparación y, en el semanal, el trabajo de la semana. En el quincenal y el
 * mensual se lee todo sin abrir nada (Raúl, 11 dic 2026): «Cómo ha ido» entero, el producto estrella, todo el trabajo con sus cifras y las fichas trabajadas
 * con su porqué; las tablas (productos, búsquedas, rivales, acciones una a una) se quedan en el informe completo, que va en el botón. No el informe entero:
 * Gmail recorta los correos de más de ~100 KB y ni Gmail ni Outlook enseñan los gráficos SVG. Con nuestro logo (public/logos/logo.png) en la cabecera.
 * Estilos en línea y tablas, para que se vea igual en Gmail, Outlook y el móvil.
 * Informativo y en positivo: sin plan, sin promesas y sin avisos; lo que mejora se destaca y lo que empeora sale como dato neutro (cifras siempre reales).
 * Recibe el informe YA EDITADO (aplicarEdiciones), así el correo dice lo mismo que el informe.
 */
import { cifrasDeEstrella } from './calculos'
import { conAccionesDeMarketing, entero, euros, mesLargo, motorDePrecios, periodoEnTexto, porcentaje, TITULO, variacion, ventaSinAnuncio, type InformeCliente, type Seccion, type TextosDelCorreo } from './tipos'

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const parrafos = (t: string) =>
  t
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => `<p style="margin:0 0 10px">${esc(p).replace(/\n/g, '<br>')}</p>`)
    .join('')

/** Con qué se compara, en pocas palabras */
export function frenteA(d: Pick<InformeCliente, 'tipo' | 'mesNatural' | 'dias'>): string {
  const mesNatural = d.mesNatural ?? d.tipo === 'mensual'
  return mesNatural ? 'mes anterior' : d.tipo === 'semanal' ? 'semana anterior' : d.tipo === 'quincenal' ? 'quincena anterior' : `${d.dias} días anteriores`
}

/** Los textos que se proponen al crear el informe (el gestor los cambia en el editor) */
export function textosPorDefecto(d: InformeCliente, firmante: string | null, para = ''): TextosDelCorreo {
  const periodo = periodoEnTexto(d.desde, d.hasta)
  return {
    para,
    asunto: `${d.cliente} · ${TITULO[d.tipo]} ${periodo}`,
    saludo: 'Hola,',
    intro:
      d.tipo === 'semanal'
        ? `Te dejo el resumen de la semana ${periodo} en tu cuenta de Amazon: cómo han ido las ventas y el trabajo que hemos hecho.`
        : `Ya tienes el ${TITULO[d.tipo].toLowerCase()} de tu cuenta de Amazon ${periodo}. Abajo van las cifras principales; en el enlace está el informe completo, que también puedes descargar en PDF.`,
    firma: firmante ? `Un saludo,\n${firmante}\nLiberty Seller` : 'Un saludo,\nLiberty Seller',
  }
}

function flecha(a: number | null, b: number | null, formato: (n: number) => string, vs: string, menorEsMejor = false): string {
  const v = variacion(a, b)
  if (v == null || b == null) return ''
  const mejora = menorEsMejor ? v < -0.02 : v > 0.02
  if (mejora) return `<span style="color:#F26212;font-weight:600">${v > 0 ? '▲' : '▼'} ${porcentaje(Math.abs(v), 0)}</span> <span style="color:#9C9289">vs ${vs}</span>`
  if (Math.abs(v) <= 0.02) return `<span style="color:#9C9289">en línea con ${vs === 'mes anterior' ? 'el' : vs.endsWith('anteriores') ? 'los' : 'la'} ${vs}</span>`
  return `<span style="color:#9C9289">${vs}: ${formato(b)}</span>`
}

export function correoDelInforme(d: InformeCliente, enlace: string | null, t: Pick<TextosDelCorreo, 'saludo' | 'intro' | 'firma'>): { html: string; texto: string } {
  const a = d.negocio.actual
  const b = d.negocio.anterior
  const pa = d.publicidad.actual
  const pb = d.publicidad.anterior
  const vs = frenteA(d)
  const semanal = d.tipo === 'semanal'
  const periodo = periodoEnTexto(d.desde, d.hasta)
  // La parte de la venta que NO llega por un clic de anuncio, con la misma cifra de publicidad que el informe (sin anuncios no se cuenta: sería un 100 % que no dice nada)
  const orgA = ventaSinAnuncio(a.ventas, pa.ventas, a.ventasPublicidad)
  const orgB = ventaSinAnuncio(b.ventas, pb.ventas, b.ventasPublicidad)
  // Sin anuncios en la cuenta, nada de publicidad en el correo (ShoesF, 30 dic 2026: le salía «Ventas por anuncio 0 €»)
  const anuncia = pa.gasto > 0 || pb.gasto > 0
  // Las ventas siempre; las otras tres, primero las que mejoran (de más a menos) y luego las de siempre, en este orden
  const pool: Array<{ k: string; valor: string; a: number | null; b: number | null; f: (n: number) => string; menor?: boolean }> = [
    { k: 'Unidades', valor: entero(a.unidades), a: a.unidades, b: b.unidades, f: entero },
    ...(anuncia
      ? [
          { k: 'Ventas por anuncio', valor: euros(pa.ventas), a: pa.ventas, b: pb.ventas, f: (x: number) => euros(x) },
          { k: 'Inversión en publicidad', valor: euros(pa.gasto), a: pa.gasto, b: pb.gasto, f: (x: number) => euros(x), menor: true },
        ]
      : []),
    { k: 'Pedidos', valor: entero(a.pedidos), a: a.pedidos, b: b.pedidos, f: entero },
    { k: 'Ticket medio', valor: euros(a.ticketMedio, 2), a: a.ticketMedio, b: b.ticketMedio, f: (x) => euros(x, 2) },
    ...(orgA != null ? [{ k: 'Venta sin anuncio', valor: porcentaje(orgA, 0), a: orgA, b: orgB, f: (x: number) => porcentaje(x, 0) }] : []),
    ...(a.beneficio != null && a.beneficio > 0 ? [{ k: 'Beneficio neto', valor: euros(a.beneficio), a: a.beneficio, b: b.beneficio ?? null, f: (x: number) => euros(x) }] : []),
  ]
  const mejora = (x: (typeof pool)[number]) => {
    const v = variacion(x.a, x.b)
    return v == null ? 0 : x.menor ? -v : v
  }
  const buenas = pool.filter((x) => mejora(x) > 0.02).sort((x, y) => mejora(y) - mejora(x))
  // En reventa, la Buy Box va siempre la segunda: es la cifra que más importa en esas cuentas
  // Solo si el precio lo mueve NUESTRO motor y la tiene más de la mitad de las ofertas: un «26 %» se lee como un problema, y en ShoesF (motor en
  // simulación) la Buy Box no es trabajo nuestro (30 dic 2026; la misma regla que el informe)
  const bbPct = motorDePrecios(d.reventa?.buybox) ? d.reventa?.buybox?.pct : null
  const buyBox: typeof pool = bbPct != null && bbPct >= 0.5 ? [{ k: 'Buy Box ganada', valor: porcentaje(bbPct, 0), a: null, b: null, f: (x: number) => porcentaje(x, 0) }] : []
  const elegidas = [...buyBox, ...buenas, ...pool.filter((x) => !buenas.includes(x))].slice(0, 3)
  const cifras: Array<[string, string, string]> = [['Ventas totales', euros(a.ventas), flecha(a.ventas, b.ventas, (x) => euros(x), vs)], ...elegidas.map((x): [string, string, string] => [x.k, x.valor, flecha(x.a, x.b, x.f, vs, x.menor)])]
  const celda = (c: [string, string, string], i: number) =>
    `<td width="50%" style="padding:6px;vertical-align:top"><div style="background:${i === 0 ? '#141414' : '#F7F5F2'};border-radius:12px;padding:14px 16px"><div style="font-size:12px;color:${i === 0 ? '#B8AE9F' : '#5E5852'}">${c[0]}</div><div style="font-family:Sora,Arial,sans-serif;font-size:22px;font-weight:700;color:${i === 0 ? '#F26212' : '#141414'};margin-top:4px">${c[1]}</div><div style="font-size:12px;margin-top:4px">${c[2]}</div></div></td>`

  // Lo que el informe enseña, el correo también (módulos del cliente y lo que el gestor ha ocultado al editar)
  const ve = (s: Seccion) => (!d.modulos || d.modulos.includes(s)) && !d.ocultas?.includes(s)
  const mesNatural = d.mesNatural ?? d.tipo === 'mensual'
  const h2 = (txt: string) => `<div style="font-family:Sora,Arial,sans-serif;font-size:16px;font-weight:700;margin:22px 0 8px">${esc(txt)}</div>`
  // Viñetas con tabla (Gmail y Outlook no admiten position): el punto naranja en su celda
  const vinetas = (lineas: string[]) =>
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${lineas
      .map((p) => `<tr><td width="16" valign="top" style="color:#F26212;font-size:16px;line-height:21px;padding:0 0 8px">&#8226;</td><td style="padding:0 0 8px">${esc(p)}</td></tr>`)
      .join('')}</table>`

  // 1 · Cómo ha ido: el semanal no lo lleva (su correo es el trabajo); el quincenal y el mensual, ENTERO (11 dic 2026, Raúl: «que puedan leerlo todo en el correo»)
  const comoHaIdo = !semanal && d.lectura.puntos.length ? `${h2('Cómo ha ido')}${vinetas(d.lectura.puntos)}` : ''

  // 2 · El producto estrella, como en el informe (marca propia y mixto)
  const vendidos = d.negocio.productos.filter((p) => p.ventas > 0)
  const top = (vendidos.filter((p) => p.propia !== false)[0] ?? vendidos[0]) || null
  const etiquetaAnterior = mesNatural ? mesLargo(d.anterior.hasta.slice(0, 7)).split(' ')[0] : `${d.dias} días antes`
  const estrella =
    !semanal && top && d.enfoque !== 'reventa' && ve('productos')
      ? `${h2('Producto estrella')}<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F7F5F2;border-radius:12px"><tr>${
          top.imagen ? `<td width="76" valign="top" style="padding:14px 0 14px 14px"><img src="${esc(top.imagen)}" width="64" alt="" style="display:block;width:64px;height:auto;border-radius:8px;background:#ffffff"></td>` : ''
        }<td valign="top" style="padding:14px 16px"><div style="font-weight:700;font-size:14px;line-height:1.35">${esc(top.nombre.length > 90 ? `${top.nombre.slice(0, 88).trim()}…` : top.nombre)}</div><div style="margin-top:6px"><span style="font-family:Sora,Arial,sans-serif;font-size:22px;font-weight:700;color:#F26212">${euros(top.ventas)}</span> <span style="color:#5E5852;font-size:13px">${
          a.ventas > 0 ? `el ${porcentaje(top.ventas / a.ventas, 0)} de la venta de la cuenta` : 'vendidos'
        }</span></div><table role="presentation" cellpadding="0" cellspacing="0" style="margin-top:8px">${cifrasDeEstrella(top, etiquetaAnterior)
          .map(([v, txt]) => `<tr><td style="padding:2px 10px 2px 0;font-weight:700;white-space:nowrap">${esc(v)}</td><td style="padding:2px 0;color:#5E5852;font-size:13px">${esc(txt)}</td></tr>`)
          .join('')}</table></td></tr></table>`
      : ''

  // 3 · El trabajo: TODOS los bloques, con su desglose en cifras y su resultado
  const trabajo = ve('trabajo') ? d.trabajo.hecho : []
  const nombreDe = (h: (typeof trabajo)[number]) => (h.cantidad === 1 ? h.singular.charAt(0).toUpperCase() + h.singular.slice(1) : h.titulo)
  const bloqueTrabajo = trabajo.length
    ? `${h2(semanal ? 'El trabajo de esta semana' : mesNatural ? 'El trabajo del mes' : 'El trabajo del periodo')}<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${trabajo
        .slice(0, semanal ? 6 : 10)
        .map(
          (h) =>
            `<tr><td style="padding:10px 0;border-bottom:1px solid #EDE6DC;vertical-align:top;width:48px;font-family:Sora,Arial,sans-serif;font-size:20px;font-weight:700;color:#F26212">${entero(h.cantidad)}</td><td style="padding:10px 0;border-bottom:1px solid #EDE6DC"><div style="font-weight:600">${esc(nombreDe(h))}</div><div style="color:#5E5852;font-size:13px">${esc(h.porque)}${semanal && h.ejemplos.length ? `. Por ejemplo: ${esc(h.ejemplos.slice(0, 2).join('; '))}` : ''}.</div>${
              !semanal && h.desglose?.length ? `<div style="font-size:13px;margin-top:4px">${esc(h.desglose.join(' · '))}</div>` : ''
            }${h.resultado ? `<div style="margin-top:6px;background:#FEF3EC;border-left:3px solid #F26212;padding:6px 10px;font-size:13px">${esc(h.resultado)}</div>` : ''}</td></tr>`,
        )
        .join('')}</table>`
    : '' // Sin trabajo que contar no se dice nada: «no ha necesitado cambios» suena a que no se ha hecho nada (Raúl, 7 dic 2026), y en una cuenta sin anuncios no tiene sentido

  // 4 · Las fichas trabajadas (SEO): las más explicadas, con su porqué; el antes y después de todas, en el informe
  const fichas = d.seo && ve('seo') ? d.seo.fichas : []
  const fichasCorreo = [...fichas].sort((x, y) => Number(Boolean(y.resultado)) - Number(Boolean(x.resultado)) || Number(Boolean(y.porque)) - Number(Boolean(x.porque))).slice(0, 4)
  const porqueCorto = (txt: string) => {
    if (txt.length <= 260) return txt
    const corte = txt.slice(0, 260).lastIndexOf('. ')
    return corte > 80 ? txt.slice(0, corte + 1) : `${txt.slice(0, 257).trim()}…`
  }
  // Las fichas con su detalle van limitadas; el total son los productos cambiados (34 en Solter del 1 al 10 de diciembre, con 12 detalladas)
  const nFichas = Math.max(d.seo?.productos ?? 0, fichas.length)
  const masFichas = nFichas - fichasCorreo.length
  const bloqueSeo = fichasCorreo.length
    ? `${h2(nFichas === 1 ? 'La ficha que hemos trabajado' : `Las ${entero(nFichas)} fichas que hemos trabajado`)}<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${fichasCorreo
        .map(
          (f) =>
            `<tr><td style="padding:10px 0;border-bottom:1px solid #EDE6DC"><div style="font-weight:600">${esc(f.producto.length > 80 ? `${f.producto.slice(0, 78).trim()}…` : f.producto)}</div><div style="color:#9C9289;font-size:12px">${esc(
              [`${Number(f.fecha.slice(8, 10))}/${Number(f.fecha.slice(5, 7))}`, f.campos.length ? `${f.campos.join(', ')}` : null].filter(Boolean).join(' · '),
            )}</div>${f.porque ? `<div style="color:#5E5852;font-size:13px;margin-top:3px">${esc(porqueCorto(f.porque))}</div>` : ''}${
              f.entran.length ? `<div style="font-size:13px;margin-top:4px">Ahora entra en: ${esc(f.entran.slice(0, 3).map((e) => `«${e.consulta}»`).join(', '))}</div>` : ''
            }${f.resultado ? `<div style="margin-top:6px;background:#FEF3EC;border-left:3px solid #F26212;padding:6px 10px;font-size:13px">${esc(f.resultado)}</div>` : ''}</td></tr>`,
        )
        .join('')}</table>${
        masFichas > 0
          ? `<div style="color:#5E5852;font-size:13px;margin-top:8px">Y ${entero(masFichas)} ${masFichas === 1 ? 'ficha más' : 'fichas más'}, con todos sus cambios, en el informe completo.</div>`
          : ''
      }`
    : ''
  const nota = d.nota?.texto ? `<div style="margin-top:18px;background:#F7F5F2;border-left:3px solid #F26212;border-radius:10px;padding:12px 14px"><div style="font-weight:700;font-size:13px;margin-bottom:4px">${esc(d.nota.titulo || 'Nota de tu gestor')}</div>${parrafos(d.nota.texto)}</div>` : ''

  // Nuestro logo (el de las páginas públicas del ERP), servido desde la misma web que el informe; sin enlace, el nombre en texto
  let logo: string | null = null
  try {
    logo = enlace ? `${new URL(enlace).origin}/logos/logo.png` : null
  } catch {
    logo = null
  }
  const cabeceraMarca = logo
    ? `<img src="${esc(logo)}" width="170" height="27" alt="Liberty Seller" style="display:block;width:170px;height:auto;border:0;outline:none;color:#ffffff;font-family:Sora,Arial,sans-serif;font-size:17px;font-weight:700">`
    : '<div style="font-family:Sora,Arial,sans-serif;font-weight:700;color:#fff;font-size:17px">Liberty <span style="color:#F26212;font-weight:400">Seller</span></div>'

  // El segundo enlace abre la pestaña «Acciones de marketing desglosadas» del informe (InformeConPestanas, `#acciones`)
  const conAcciones = conAccionesDeMarketing(d)
  const html = `<!doctype html><html><body style="margin:0;background:#F3F1EE;padding:24px 0"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center"><table role="presentation" width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;background:#ffffff;border-radius:16px;overflow:hidden;font-family:Inter,Arial,sans-serif;color:#141414;font-size:14px;line-height:1.5">
<tr><td style="background:#0E0E0E;padding:24px 28px;border-top:4px solid #F26212">${cabeceraMarca}<div style="margin-top:18px;color:#F26212;font-size:11px;letter-spacing:.14em;text-transform:uppercase;font-weight:600">${esc(TITULO[d.tipo])}</div><div style="font-family:Sora,Arial,sans-serif;color:#fff;font-size:24px;font-weight:700;margin-top:4px">${esc(d.cliente)}</div><div style="color:#EDE6DC;font-size:13px;margin-top:4px">${esc(periodo.charAt(0).toUpperCase() + periodo.slice(1))}</div></td></tr>
<tr><td style="padding:22px 28px 0">${t.saludo.trim() ? `<p style="margin:0 0 10px">${esc(t.saludo.trim())}</p>` : ''}${parrafos(t.intro)}</td></tr>
<tr><td style="padding:8px 22px 4px"><div style="font-family:Sora,Arial,sans-serif;font-size:17px;font-weight:700;padding:0 6px 10px">${esc(d.lectura.titular)}</div><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>${celda(cifras[0], 0)}${celda(cifras[1], 1)}</tr><tr>${celda(cifras[2], 2)}${celda(cifras[3], 3)}</tr></table></td></tr>
<tr><td style="padding:4px 28px 4px">${comoHaIdo}${estrella}${bloqueTrabajo}${bloqueSeo}${nota}</td></tr>
${enlace ? `<tr><td style="padding:20px 28px 6px"><a href="${esc(enlace)}" style="display:inline-block;background:#F26212;color:#141414;font-weight:700;text-decoration:none;padding:11px 18px;border-radius:10px">${semanal ? 'Ver el detalle de la cuenta' : 'Abrir el informe completo'}</a>${conAcciones ? `<a href="${esc(`${enlace}#acciones`)}" style="display:inline-block;margin:8px 0 0 8px;background:#141414;color:#ffffff;font-weight:600;text-decoration:none;padding:11px 18px;border-radius:10px">Ver las ${entero(d.acciones?.total ?? 0)} acciones de marketing</a>` : ''}</td></tr>` : ''}
<tr><td style="padding:18px 28px 6px;white-space:pre-line">${esc(t.firma)}</td></tr>
<tr><td style="padding:12px 28px 24px;color:#9C9289;font-size:12px">Cifras de Amazon y nuestro trabajo en tu cuenta. ${semanal ? 'Cada quince días llega el informe completo.' : 'El informe completo también se puede descargar en PDF desde el enlace.'}</td></tr>
</table></td></tr></table></body></html>`
  const texto = [
    t.saludo,
    '',
    t.intro,
    '',
    d.lectura.titular,
    '',
    ...cifras.map((c) => `${c[0]}: ${c[1]}`),
    ...(comoHaIdo ? ['', 'Cómo ha ido:', ...d.lectura.puntos.map((p) => `· ${p}`)] : []),
    ...(estrella && top ? ['', `Producto estrella: ${top.nombre} · ${euros(top.ventas)}${a.ventas > 0 ? ` (el ${porcentaje(top.ventas / a.ventas, 0)} de la venta)` : ''}`, ...cifrasDeEstrella(top, etiquetaAnterior).map(([v, x]) => `· ${v} ${x}`)] : []),
    ...(trabajo.length ? ['', semanal ? 'El trabajo de esta semana:' : mesNatural ? 'El trabajo del mes:' : 'El trabajo del periodo:', ...trabajo.map((h) => `· ${entero(h.cantidad)} ${nombreDe(h).toLowerCase()}: ${h.porque}${!semanal && h.desglose?.length ? ` (${h.desglose.join(' · ')})` : ''}${h.resultado ? `. ${h.resultado}` : ''}`)] : []),
    ...(bloqueSeo ? ['', nFichas === 1 ? 'La ficha que hemos trabajado:' : `Las ${entero(nFichas)} fichas que hemos trabajado:`, ...fichasCorreo.map((f) => `· ${f.producto}${f.porque ? `: ${porqueCorto(f.porque)}` : ''}`)] : []),
    ...(d.nota?.texto ? ['', d.nota.titulo || 'Nota de tu gestor', d.nota.texto] : []),
    ...(enlace ? ['', `Informe completo: ${enlace}`, ...(conAcciones ? [`Las ${entero(d.acciones?.total ?? 0)} acciones de marketing, una a una: ${enlace}#acciones`] : [])] : []),
    '',
    t.firma,
  ].join('\n')
  return { html, texto }
}
