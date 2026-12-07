/**
 * EL CORREO DEL INFORME (Raúl, 4 dic 2026: semanal = resumen corto por correo; quincenal y mensual = informe con su enlace).
 *
 * Una pantalla: el saludo y el texto que escribe el gestor, el titular, cuatro cifras con su comparación y, en el semanal, el trabajo de la semana; en el
 * quincenal y el mensual, lo más destacado y el botón al informe completo. Estilos en línea y tablas, para que se vea igual en Gmail, Outlook y el móvil.
 * Informativo y en positivo: sin plan, sin promesas y sin avisos; lo que mejora se destaca y lo que empeora sale como dato neutro (cifras siempre reales).
 * Recibe el informe YA EDITADO (aplicarEdiciones), así el correo dice lo mismo que el informe.
 */
import { acosDe, entero, euros, periodoEnTexto, porcentaje, TITULO, variacion, type InformeCliente, type TextosDelCorreo } from './tipos'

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
  const ac = (p: typeof pa) => (acosDe(p) != null ? acosDe(p)! * 100 : null)
  // La parte de la venta que NO llega por un clic de anuncio (sin anuncios no se cuenta: sería un 100 % que no dice nada)
  const org = (x: typeof a) => (x.ventas > 0 && x.ventasPublicidad > 0 ? 1 - x.ventasPublicidad / x.ventas : null)
  // Las ventas siempre; las otras tres, primero las que mejoran (de más a menos) y luego las de siempre, en este orden
  const pool: Array<{ k: string; valor: string; a: number | null; b: number | null; f: (n: number) => string; menor?: boolean }> = [
    { k: 'Unidades', valor: entero(a.unidades), a: a.unidades, b: b.unidades, f: entero },
    { k: 'Ventas por anuncio', valor: euros(pa.ventas), a: pa.ventas, b: pb.ventas, f: (x) => euros(x) },
    { k: 'Coste por cada 100 € vendidos con anuncio', valor: pa.ventas > 0 ? euros(ac(pa)) : '—', a: ac(pa), b: ac(pb), f: (x) => euros(x), menor: true },
    { k: 'Inversión en publicidad', valor: euros(pa.gasto), a: pa.gasto, b: pb.gasto, f: (x) => euros(x), menor: true },
    { k: 'Pedidos', valor: entero(a.pedidos), a: a.pedidos, b: b.pedidos, f: entero },
    { k: 'Ticket medio', valor: euros(a.ticketMedio, 2), a: a.ticketMedio, b: b.ticketMedio, f: (x) => euros(x, 2) },
    { k: 'Venta sin anuncio', valor: porcentaje(org(a), 0), a: org(a), b: org(b), f: (x) => porcentaje(x, 0) },
    ...(a.beneficio != null && a.beneficio > 0 ? [{ k: 'Beneficio neto', valor: euros(a.beneficio), a: a.beneficio, b: b.beneficio ?? null, f: (x: number) => euros(x) }] : []),
  ]
  const mejora = (x: (typeof pool)[number]) => {
    const v = variacion(x.a, x.b)
    return v == null ? 0 : x.menor ? -v : v
  }
  const buenas = pool.filter((x) => mejora(x) > 0.02).sort((x, y) => mejora(y) - mejora(x))
  // En reventa, la Buy Box va siempre la segunda: es la cifra que más importa en esas cuentas
  const bbPct = d.reventa?.buybox?.pct
  const buyBox: typeof pool = bbPct != null ? [{ k: 'Buy Box ganada', valor: porcentaje(bbPct, 0), a: null, b: null, f: (x: number) => porcentaje(x, 0) }] : []
  const elegidas = [...buyBox, ...buenas, ...pool.filter((x) => !buenas.includes(x))].slice(0, 3)
  const cifras: Array<[string, string, string]> = [['Ventas totales', euros(a.ventas), flecha(a.ventas, b.ventas, (x) => euros(x), vs)], ...elegidas.map((x): [string, string, string] => [x.k, x.valor, flecha(x.a, x.b, x.f, vs, x.menor)])]
  const celda = (c: [string, string, string], i: number) =>
    `<td width="50%" style="padding:6px;vertical-align:top"><div style="background:${i === 0 ? '#141414' : '#F7F5F2'};border-radius:12px;padding:14px 16px"><div style="font-size:12px;color:${i === 0 ? '#B8AE9F' : '#5E5852'}">${c[0]}</div><div style="font-family:Sora,Arial,sans-serif;font-size:22px;font-weight:700;color:${i === 0 ? '#F26212' : '#141414'};margin-top:4px">${c[1]}</div><div style="font-size:12px;margin-top:4px">${c[2]}</div></div></td>`

  const trabajo = d.ocultas?.includes('trabajo') ? [] : d.trabajo.hecho
  const nombreDe = (h: (typeof trabajo)[number]) => (h.cantidad === 1 ? h.singular.charAt(0).toUpperCase() + h.singular.slice(1) : h.titulo)
  const bloqueTrabajo = trabajo.length
    ? `<div style="font-family:Sora,Arial,sans-serif;font-size:15px;font-weight:700;margin:8px 0 4px">${semanal ? 'El trabajo de esta semana' : 'El trabajo del periodo'}</div><table role="presentation" width="100%" cellpadding="0" cellspacing="0">${trabajo
        .slice(0, semanal ? 6 : 4)
        .map(
          (h) =>
            `<tr><td style="padding:8px 0;border-bottom:1px solid #EDE6DC;vertical-align:top;width:42px;font-family:Sora,Arial,sans-serif;font-size:20px;font-weight:700;color:#F26212">${h.cantidad}</td><td style="padding:8px 0;border-bottom:1px solid #EDE6DC"><div style="font-weight:600">${esc(nombreDe(h))}</div><div style="color:#5E5852;font-size:13px">${esc(h.porque)}${semanal && h.ejemplos.length ? `. Por ejemplo: ${esc(h.ejemplos.slice(0, 2).join('; '))}` : ''}.</div>${h.resultado ? `<div style="margin-top:6px;background:#FEF3EC;border-left:3px solid #F26212;padding:6px 10px;font-size:13px">${esc(h.resultado)}</div>` : ''}</td></tr>`,
        )
        .join('')}</table>`
    : semanal
      ? '<div style="color:#5E5852;margin-top:8px">La cuenta se ha revisado a diario y la publicidad no ha necesitado cambios esta semana.</div>'
      : ''
  const destacado = !semanal && d.lectura.puntos.length
    ? `<div style="font-family:Sora,Arial,sans-serif;font-size:15px;font-weight:700;margin:14px 0 6px">Lo más destacado</div>${d.lectura.puntos
        .slice(0, 3)
        .map((p) => `<div style="padding:0 0 8px 14px;position:relative"><span style="position:absolute;left:0;top:7px;width:6px;height:6px;border-radius:50%;background:#F26212;display:inline-block"></span>${esc(p)}</div>`)
        .join('')}`
    : ''
  const nota = d.nota?.texto ? `<div style="margin-top:14px;background:#F7F5F2;border-left:3px solid #F26212;border-radius:10px;padding:12px 14px"><div style="font-weight:700;font-size:13px;margin-bottom:4px">${esc(d.nota.titulo || 'Nota de tu gestor')}</div>${parrafos(d.nota.texto)}</div>` : ''

  const html = `<!doctype html><html><body style="margin:0;background:#F3F1EE;padding:24px 0"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center"><table role="presentation" width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;background:#ffffff;border-radius:16px;overflow:hidden;font-family:Inter,Arial,sans-serif;color:#141414;font-size:14px;line-height:1.5">
<tr><td style="background:#0E0E0E;padding:24px 28px;border-top:4px solid #F26212"><div style="font-family:Sora,Arial,sans-serif;font-weight:700;color:#fff;font-size:17px">Liberty <span style="color:#F26212;font-weight:400">Seller</span></div><div style="margin-top:18px;color:#F26212;font-size:11px;letter-spacing:.14em;text-transform:uppercase;font-weight:600">${esc(TITULO[d.tipo])}</div><div style="font-family:Sora,Arial,sans-serif;color:#fff;font-size:24px;font-weight:700;margin-top:4px">${esc(d.cliente)}</div><div style="color:#EDE6DC;font-size:13px;margin-top:4px">${esc(periodo.charAt(0).toUpperCase() + periodo.slice(1))}</div></td></tr>
<tr><td style="padding:22px 28px 0">${t.saludo.trim() ? `<p style="margin:0 0 10px">${esc(t.saludo.trim())}</p>` : ''}${parrafos(t.intro)}</td></tr>
<tr><td style="padding:8px 22px 4px"><div style="font-family:Sora,Arial,sans-serif;font-size:17px;font-weight:700;padding:0 6px 10px">${esc(d.lectura.titular)}</div><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>${celda(cifras[0], 0)}${celda(cifras[1], 1)}</tr><tr>${celda(cifras[2], 2)}${celda(cifras[3], 3)}</tr></table></td></tr>
<tr><td style="padding:10px 28px 4px">${destacado}${bloqueTrabajo}${nota}</td></tr>
${enlace ? `<tr><td style="padding:20px 28px 6px"><a href="${esc(enlace)}" style="display:inline-block;background:#F26212;color:#141414;font-weight:700;text-decoration:none;padding:11px 18px;border-radius:10px">${semanal ? 'Ver el detalle de la cuenta' : 'Abrir el informe completo'}</a></td></tr>` : ''}
<tr><td style="padding:18px 28px 6px;white-space:pre-line">${esc(t.firma)}</td></tr>
<tr><td style="padding:12px 28px 24px;color:#9C9289;font-size:12px">Cifras de Amazon y trabajo de Liberty Seller en tu cuenta. ${semanal ? 'Cada quince días llega el informe completo.' : 'El informe completo también se puede descargar en PDF desde el enlace.'}</td></tr>
</table></td></tr></table></body></html>`
  const texto = [
    t.saludo,
    '',
    t.intro,
    '',
    d.lectura.titular,
    '',
    ...cifras.map((c) => `${c[0]}: ${c[1]}`),
    ...(!semanal ? ['', 'Lo más destacado:', ...d.lectura.puntos.slice(0, 3).map((p) => `· ${p}`)] : []),
    ...(trabajo.length ? ['', semanal ? 'El trabajo de esta semana:' : 'El trabajo del periodo:', ...trabajo.map((h) => `· ${h.cantidad} ${nombreDe(h).toLowerCase()}: ${h.porque}`)] : []),
    ...(d.nota?.texto ? ['', d.nota.titulo || 'Nota de tu gestor', d.nota.texto] : []),
    ...(enlace ? ['', `Informe completo: ${enlace}`] : []),
    '',
    t.firma,
  ].join('\n')
  return { html, texto }
}
