import { generateKeyPairSync } from 'node:crypto'
import nodemailer from 'nodemailer'
import { canonCabecera, canonCuerpo, esDelDominio, ErrorDnsTemporal, verificarDkim, type BuscarTxt } from './dkim'

let fallos = 0
const ok = (n: string, bien: boolean, d = '') => {
  if (!bien) fallos++
  console.log(`  ${bien ? 'OK   ' : 'FALLA'} ${n}${bien || !d ? '' : ` -> ${d}`}`)
}

async function main() {
  console.log('\n=== canonicalización (los ejemplos de la RFC 6376, 3.4.6) ===')
  {
    const cuerpo = ' C \r\nD \t E\r\n\r\n\r\n'
    ok('cuerpo relaxed', canonCuerpo(cuerpo, 'relaxed') === ' C\r\nD E\r\n', JSON.stringify(canonCuerpo(cuerpo, 'relaxed')))
    ok('cuerpo simple', canonCuerpo(cuerpo, 'simple') === ' C \r\nD \t E\r\n', JSON.stringify(canonCuerpo(cuerpo, 'simple')))
    ok('cabecera relaxed «A: X»', canonCabecera('A: X', 'relaxed') === 'a:X')
    ok('cabecera relaxed doblada «B : Y\\t\\r\\n\\tZ  »', canonCabecera('B : Y\t\r\n\tZ  ', 'relaxed') === 'b:Y Z', JSON.stringify(canonCabecera('B : Y\t\r\n\tZ  ', 'relaxed')))
    ok('cabecera simple, tal cual', canonCabecera('B : Y\t\r\n\tZ  ', 'simple') === 'B : Y\t\r\n\tZ  ')
    ok('cuerpo vacío: simple da un CRLF y relaxed nada', canonCuerpo('', 'simple') === '\r\n' && canonCuerpo('\r\n\r\n', 'relaxed') === '')
    ok('LF sueltos cuentan como CRLF', canonCuerpo('a\nb\n', 'simple') === 'a\r\nb\r\n')
  }

  console.log('\n=== dominio ===')
  ok('payset.io vale', esDelDominio('payset.io', 'payset.io') && esDelDominio('Payset.IO', 'payset.io'))
  ok('un subdominio de payset.io vale', esDelDominio('mail.payset.io', 'payset.io'))
  ok('«fakepayset.io» y «payset.io.evil.com» no', !esDelDominio('fakepayset.io', 'payset.io') && !esDelDominio('payset.io.evil.com', 'payset.io'))

  // Un correo de aviso firmado como lo firmaría Payset (nodemailer firma relaxed/relaxed con rsa-sha256)
  const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 })
  const p = publicKey.export({ format: 'der', type: 'spki' }).toString('base64')
  const dns: BuscarTxt = async (nombre) => {
    if (nombre === 'pm._domainkey.payset.io') return [[`v=DKIM1; k=rsa; p=${p.slice(0, 120)}`, p.slice(120)]]
    const e = new Error('no existe') as Error & { code: string }
    e.code = 'ENOTFOUND'
    throw e
  }
  const transporte = nodemailer.createTransport({
    streamTransport: true,
    buffer: true,
    newline: 'windows',
    dkim: { domainName: 'payset.io', keySelector: 'pm', privateKey: privateKey.export({ format: 'pem', type: 'pkcs8' }).toString() },
  })
  const enviado = await transporte.sendMail({
    from: 'Payset <transaction@payset.io>',
    to: 'raul@example.com',
    subject: 'New transaction to your account',
    text: 'You received 523.85 EUR from GFY LOGISTIC, S.L.\n\nAmount   523.85 EUR\nTransaction ID   TX-1795464626345497\n',
    html: '<p>You received <b>523.85 EUR</b> from GFY LOGISTIC, S.L.</p><table><tr><td>Transaction ID</td><td>TX-1795464626345497</td></tr></table>',
  })
  const original = (enviado.message as Buffer).toString('latin1')

  console.log('\n=== la firma ===')
  {
    const r = await verificarDkim(original, 'payset.io', dns)
    ok('el aviso firmado por payset.io vale', r.valida, JSON.stringify(r))

    // El reenvío automático de Gmail: añade cabeceras ENCIMA y no toca nada más
    const reenviado =
      'Delivered-To: pagos@libertyseller.es\r\nReceived: from mail-sor-f41.google.com by mx.hostinger.com\r\nX-Forwarded-To: pagos@libertyseller.es\r\nX-Forwarded-For: raul@example.com pagos@libertyseller.es\r\n' +
      original
    ok('reenviado por Gmail (cabeceras encima) sigue valiendo', (await verificarDkim(reenviado, 'payset.io', dns)).valida)

    ok('con LF en vez de CRLF también vale', (await verificarDkim(original.replace(/\r\n/g, '\n'), 'payset.io', dns)).valida)

    const otroImporte = original.replace('523.85 EUR', '5238.50 EUR')
    const r2 = await verificarDkim(otroImporte, 'payset.io', dns)
    ok('si alguien cambia el importe, la firma ya no vale', !r2.valida && /cuerpo/.test((r2 as { motivo: string }).motivo), JSON.stringify(r2))

    const otroAsunto = original.replace('Subject: New transaction to your account', 'Subject: New transaction from your account')
    ok('si cambia una cabecera firmada (el asunto), tampoco', !(await verificarDkim(otroAsunto, 'payset.io', dns)).valida)

    const otroRemitente = original.replace('From: Payset <transaction@payset.io>', 'From: Payset <transaction@payset.io.evil.com>')
    ok('ni si cambia el remitente', !(await verificarDkim(otroRemitente, 'payset.io', dns)).valida)

    const sinFirma = original.replace(/^DKIM-Signature:[\s\S]*?\r\n(?=[^ \t])/m, '')
    const r3 = await verificarDkim(sinFirma, 'payset.io', dns)
    ok('un correo sin firmar no vale', !r3.valida && /firmado/.test((r3 as { motivo: string }).motivo), JSON.stringify(r3))

    const r4 = await verificarDkim(original, 'libertyseller.es', dns)
    ok('firmado por payset.io no vale como firma de otro dominio', !r4.valida && /Ninguna firma/.test((r4 as { motivo: string }).motivo))

    // Un impostor firma con SU clave y SU dominio pero dice ser Payset en el From: no hay firma de payset.io
    const impostor = original.replace(/d=payset\.io/, 'd=evil.com')
    ok('una firma de otro dominio no sirve aunque el From diga Payset', !(await verificarDkim(impostor, 'payset.io', dns)).valida)

    // Una firma de payset.io hecha con OTRA clave (la del DNS no cuadra)
    const otra = generateKeyPairSync('rsa', { modulusLength: 2048 })
    const falso = await nodemailer
      .createTransport({ streamTransport: true, buffer: true, newline: 'windows', dkim: { domainName: 'payset.io', keySelector: 'pm', privateKey: otra.privateKey.export({ format: 'pem', type: 'pkcs8' }).toString() } })
      .sendMail({ from: 'Payset <transaction@payset.io>', to: 'pagos@libertyseller.es', subject: 'New transaction to your account', text: 'You received 9999.00 EUR from ALGUIEN' })
    const r5 = await verificarDkim(falso.message as Buffer, 'payset.io', dns)
    ok('firmado con otra clave no vale', !r5.valida && /no cuadra/.test((r5 as { motivo: string }).motivo), JSON.stringify(r5))

    // El DNS caído no es «firma falsa»: se avisa para volver a probar
    let temporal = false
    try {
      await verificarDkim(original, 'payset.io', async () => {
        const e = new Error('timeout') as Error & { code: string }
        e.code = 'ETIMEOUT'
        throw e
      })
    } catch (e) {
      temporal = e instanceof ErrorDnsTemporal
    }
    ok('si el DNS no contesta, se reintenta (no se da por falsa)', temporal)

    const revocada: BuscarTxt = async () => [['v=DKIM1; k=rsa; p=']]
    const r6 = await verificarDkim(original, 'payset.io', revocada)
    ok('una clave revocada (p= vacío) no vale', !r6.valida && /revocada/.test((r6 as { motivo: string }).motivo))
  }

  console.log(fallos ? `\n${fallos} FALLOS` : '\nTodo bien')
  if (fallos) process.exit(1)
}

void main()
