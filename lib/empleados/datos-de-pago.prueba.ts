import { clabeValida, cuentaEnDolares, cuentaEnSuMoneda, cuentaResumida, ibanValido, motivoParaPedirDeNuevo, rutaValida, validarDatos } from './datos-de-pago'

let fallos = 0
const ok = (n: string, c: boolean, extra = '') => {
  if (!c) fallos++
  console.log(`  ${c ? 'OK   ' : 'FALLO'} ${n}${!c && extra ? ` → ${extra}` : ''}`)
}

console.log('=== dígitos de control ===')
// Ejemplos públicos de documentación (no son cuentas de nadie del equipo)
ok('CLABE de ejemplo de Banxico', clabeValida('002010077777777771'))
ok('CLABE con un dígito cambiado', !clabeValida('002010077777777772'))
ok('CLABE corta', !clabeValida('00201007777777777'))
ok('IBAN español de ejemplo', ibanValido('ES91 2100 0418 4502 0005 1332'))
ok('IBAN con un dígito cambiado', !ibanValido('ES91 2100 0418 4502 0005 1333'))
ok('ruta de Bank of America (pública)', rutaValida('026009593'))
ok('ruta inventada', !rutaValida('123456789'))

console.log('\n=== el formulario ===')
// Una cuenta de Wise de EE. UU. de alguien que vive en Colombia (lo normal en el equipo)
const base = { titular: 'Ana Pérez López', calle: 'Calle Mayor 1', ciudad: 'Bogotá', estado: 'Cundinamarca', codigoPostal: '110111', pais: 'Colombia', banco: 'Wise', paisBanco: 'Estados Unidos', moneda: 'USD', confirmaMoneda: 'si', swift: 'TRWIUS35XXX' }
const usDatos = { ...base, tipo: 'us', numeroRuta: '026009593', numeroCuenta: '1234 5678', tipoCuentaBancaria: 'corriente' }
const us = validarDatos(usDatos)
ok('EE. UU. (Wise) viviendo en Colombia: completo', us.ok, JSON.stringify(us))
if (us.ok) ok('limpia espacios; en USD confirmada', us.datos.numeroCuenta === '12345678' && us.datos.moneda === 'USD' && us.datos.confirmaMoneda === true)
const sinRuta = validarDatos({ ...usDatos, numeroRuta: '' })
ok('EE. UU. sin routing number: error en la ruta', !sinRuta.ok && 'numeroRuta' in sinRuta.errores)
const viveEnUsa = validarDatos({ ...usDatos, pais: 'Estados Unidos', estado: '' })
ok('vive en EE. UU. sin estado: error en el estado', !viveEnUsa.ok && 'estado' in viveEnUsa.errores)
// 16 dic 2026: Jhanna puso «Orlando» (su ciudad) como estado
const ciudadComoEstado = validarDatos({ ...usDatos, pais: 'Estados Unidos', ciudad: 'Orlando', estado: 'Orlando', codigoPostal: '32822' })
ok('una ciudad como estado: error que propone el de su código postal', !ciudadComoEstado.ok && /Florida \(FL\)/.test(ciudadComoEstado.errores.estado ?? ''), JSON.stringify(ciudadComoEstado))
ok('con el estado bien, pasa', validarDatos({ ...usDatos, pais: 'Estados Unidos', ciudad: 'Orlando', estado: 'Florida', codigoPostal: '32822' }).ok)
ok('con la sigla, pasa', validarDatos({ ...usDatos, pais: 'Estados Unidos', ciudad: 'Orlando', estado: 'FL', codigoPostal: '32822' }).ok)
const sinSwift = validarDatos({ ...usDatos, swift: '' })
ok('sin SWIFT: error', !sinSwift.ok && 'swift' in sinSwift.errores)
for (const t of ['co', 'mx', 'otro']) {
  const r = validarDatos({ ...base, tipo: t, numeroCuenta: '12345678901', documento: '1020304050', tipoCuentaBancaria: 'ahorros', clabe: '002010077777777771' })
  ok(`${t}: ya no se acepta (solo EE. UU. o IBAN)`, !r.ok && 'tipo' in r.errores, JSON.stringify(r))
}
const ibanBase = { ...base, tipo: 'iban', moneda: 'EUR', banco: 'CaixaBank', paisBanco: 'España', pais: 'España', ciudad: 'Madrid', estado: '', codigoPostal: '28013' }
const sinApellido = validarDatos({ ...ibanBase, titular: 'Ana', iban: 'ES9121000418450200051332', swift: 'CAIXESBBXXX' })
ok('sin apellidos: error en el titular', !sinApellido.ok && 'titular' in sinApellido.errores)
const iban = validarDatos({ ...ibanBase, iban: 'es91 2100 0418 4502 0005 1332', swift: 'caixesbbxxx' })
ok('IBAN y SWIFT en minúsculas se aceptan', iban.ok && iban.datos.iban === 'ES9121000418450200051332' && iban.datos.swift === 'CAIXESBBXXX', JSON.stringify(iban))
if (iban.ok) ok('resumen con las 4 últimas', cuentaResumida(iban.datos) === '…1332')
ok('tipo inventado', !validarDatos({ ...base, tipo: 'xx' }).ok)

console.log('\n=== la moneda va con la cuenta ===')
const pesos = validarDatos({ ...usDatos, moneda: 'COP' })
ok('EE. UU. en pesos: error en la moneda', !pesos.ok && 'moneda' in pesos.errores)
const sinConfirmar = validarDatos({ ...usDatos, confirmaMoneda: '' })
ok('sin marcar la moneda: error', !sinConfirmar.ok && 'confirmaMoneda' in sinConfirmar.errores)
ok('vale la confirmación de antes (confirmaUsd)', validarDatos({ ...usDatos, confirmaMoneda: undefined, confirmaUsd: 'si' }).ok)
const sinMoneda = validarDatos({ ...usDatos, moneda: '' })
ok('sin moneda pero confirmada: se guarda en USD', sinMoneda.ok && sinMoneda.datos.moneda === 'USD', JSON.stringify(sinMoneda))
ok('IBAN: se guarda en EUR', iban.ok && iban.datos.moneda === 'EUR')
const ibanEnDolares = validarDatos({ ...ibanBase, moneda: 'USD', iban: 'ES9121000418450200051332', swift: 'CAIXESBBXXX' })
ok('IBAN en dólares: error en la moneda', !ibanEnDolares.ok && 'moneda' in ibanEnDolares.errores)
ok('cuentaEnDolares', cuentaEnDolares({ moneda: 'usd ' }) && !cuentaEnDolares({ moneda: 'COP' }))
ok('cuentaEnSuMoneda', cuentaEnSuMoneda({ tipo: 'iban', moneda: 'EUR' }) && !cuentaEnSuMoneda({ tipo: 'iban', moneda: 'USD' }) && cuentaEnSuMoneda({ tipo: 'us', moneda: 'USD' }))
ok('pedir de nuevo: cuenta en pesos', motivoParaPedirDeNuevo({ tipo: 'co', moneda: 'COP' })?.includes('COP') === true)
ok('pedir de nuevo: Wise dada como de Colombia', motivoParaPedirDeNuevo({ tipo: 'co', moneda: 'USD' })?.includes('routing') === true)
ok('no pedir de nuevo: EE. UU. en USD e IBAN en EUR', motivoParaPedirDeNuevo({ tipo: 'us', moneda: 'USD' }) === null && motivoParaPedirDeNuevo({ tipo: 'iban', moneda: 'EUR' }) === null)

console.log(fallos === 0 ? '\nTODO OK' : `\n${fallos} FALLOS`)
process.exit(fallos === 0 ? 0 : 1)
