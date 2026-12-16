import type { DatosDePago } from './datos-de-pago'
import { COLUMNAS, conceptoPorDefecto, csvDePayset, estadoDeEeuu, filaDePayset, hojasDePayset, limpiar, paisDePayset, partirDireccion, partirNombre } from './payset'
import { PAISES_DEL_BANCO, PAISES_DEL_BENEFICIARIO, PROPOSITOS } from './payset-listas'

let fallos = 0
const ok = (n: string, c: boolean, extra = '') => {
  if (!c) fallos++
  console.log(`  ${c ? 'OK   ' : 'FALLO'} ${n}${!c && extra ? ` → ${extra}` : ''}`)
}
const igual = (n: string, a: unknown, b: unknown) => ok(n, JSON.stringify(a) === JSON.stringify(b), `${JSON.stringify(a)} ≠ ${JSON.stringify(b)}`)

console.log('=== nombre y apellidos (2-17, sin acentos) ===')
igual('dos palabras', partirNombre('Jhanna Carrizales'), { nombre: 'Jhanna', apellidos: 'Carrizales' })
igual('tres: un nombre y dos apellidos, sin acentos', partirNombre('Ana Pérez López'), { nombre: 'Ana', apellidos: 'Perez Lopez' })
igual('cuatro: dos nombres y dos apellidos', partirNombre('María Fernanda López García'), { nombre: 'Maria Fernanda', apellidos: 'Lopez Garcia' })
igual('apellidos de más de 17: se quita el segundo', partirNombre('Daniela Alejandra Rodríguez Bustamante'), { nombre: 'Daniela Alejandra', apellidos: 'Rodriguez' })
igual('la ñ pasa a n', partirNombre('Raúl Camuñas'), { nombre: 'Raul', apellidos: 'Camunas' })
igual('una sola palabra: no vale', partirNombre('Jhanna'), null)

console.log('\n=== calle y número ===')
igual('Colombia con #', partirDireccion('Calle 45 # 12-34 Apto 301'), { calle: 'Calle 45', numero: '12-34 Apto 301' })
igual('Colombia con No.', partirDireccion('Carrera 7 No. 45-10'), { calle: 'Carrera 7', numero: '45-10' })
igual('Colombia pegado', partirDireccion('Cra 7 #45-10'), { calle: 'Cra 7', numero: '45-10' })
igual('Colombia sin marca', partirDireccion('Calle 45 12-34'), { calle: 'Calle 45', numero: '12-34' })
igual('EE. UU.: el número delante', partirDireccion('1234 Main St Apt 5'), { calle: 'Main St Apt 5', numero: '1234' })
igual('España: el número detrás', partirDireccion('Calle Mayor 12'), { calle: 'Calle Mayor', numero: '12' })
igual('«Norte» no es «No»', partirDireccion('Avenida Norte 5'), { calle: 'Avenida Norte', numero: '5' })
igual('sin número', partirDireccion('Vereda El Salitre'), { calle: 'Vereda El Salitre', numero: 'SN' })

console.log('\n=== países y estados ===')
igual('Estados Unidos', paisDePayset('Estados Unidos', PAISES_DEL_BANCO), 'United States')
igual('EE. UU.', paisDePayset('EE. UU.', PAISES_DEL_BENEFICIARIO), 'United States')
igual('México con acento', paisDePayset('México', PAISES_DEL_BENEFICIARIO), 'Mexico')
igual('Colombia tal cual', paisDePayset('colombia', PAISES_DEL_BANCO), 'Colombia')
igual('España', paisDePayset('España', PAISES_DEL_BANCO), 'Spain')
igual('Venezuela: persona sí, banco no (lista de Payset)', [paisDePayset('Venezuela', PAISES_DEL_BENEFICIARIO), paisDePayset('Venezuela', PAISES_DEL_BANCO)], ['Venezuela', null])
igual('estado con sigla', estadoDeEeuu('Carolina del Norte / NC'), 'NC')
igual('estado con nombre', estadoDeEeuu('Illinois'), 'IL')
igual('estado en español', estadoDeEeuu('Nueva York'), 'NY')
igual('estado inventado', estadoDeEeuu('Boyacá'), null)
igual('una ciudad no es un estado', estadoDeEeuu('Orlando'), null)
igual('sigla en minúsculas sola', estadoDeEeuu('fl'), 'FL')
igual('«de» no es Delaware', estadoDeEeuu('Distrito de Columbia'), 'DC')

console.log('\n=== limpieza ===')
igual('concepto cortado a 18', limpiar('Pago de diciembre de 2026', /[0-9A-Za-z .]/, 18), 'Pago de diciembre')
igual('concepto por defecto', conceptoPorDefecto('2026-12-01'), 'Pago dic 2026')
ok('concepto por defecto cabe', conceptoPorDefecto('2026-09-01').length <= 18)
ok('«Salary» está en la lista de Payset', PROPOSITOS.includes('Salary'))

console.log('\n=== la fila ===')
// Datos inventados (no son de nadie del equipo)
const co: DatosDePago = {
  tipo: 'co',
  titular: 'Daniela Gómez Ruiz',
  calle: 'Calle 45 # 12-34',
  ciudad: 'Bogotá',
  estado: 'Cundinamarca',
  codigoPostal: '110111',
  pais: 'Colombia',
  banco: 'Bancolombia',
  paisBanco: 'Colombia',
  moneda: 'USD',
  numeroCuenta: '12345678901',
  documento: '1020304050',
  tipoCuentaBancaria: 'ahorros',
}
const o = { concepto: 'Pago dic 2026', proposito: 'Salary' }
const r1 = filaDePayset({ nombre: 'Daniela', importe: 572.456, datos: co }, o)
ok('Colombia sin SWIFT: entra con el de Bancolombia', r1.fila?.['BIC/SWIFT'] === 'COLOCOBM' && r1.avisos.some((a) => a.includes('SWIFT')), JSON.stringify(r1))
ok('importe con 2 decimales y en dólares', r1.fila?.Amount === '572.46' && r1.fila?.Currency === 'USD')
ok('nombre sin acentos', r1.fila?.['First name'] === 'Daniela' && r1.fila?.['Last name'] === 'Gomez Ruiz')
ok('país y estado', r1.fila?.['Bank country'] === 'Colombia' && r1.fila?.['Beneficiary country'] === 'Colombia' && r1.fila?.['Beneficiary state'] === 'Not USA')
ok('dirección partida y ciudad sin acento', r1.fila?.['Beneficiary street'] === 'Calle 45' && r1.fila?.['Beneficiary building'] === '12-34' && r1.fila?.['Beneficiary city'] === 'Bogota')
ok('dirección del banco conocida', r1.fila?.['Bank address'] === 'Carrera 48 26-85 Medellin')
ok('sin código de banco fuera de EE. UU.', r1.fila?.['Bank code'] === '')

const wiseSinRuta = filaDePayset({ nombre: 'Alejandro', importe: 735, datos: { ...co, banco: 'Wise', swift: 'TRWIUS35', moneda: 'USD' } }, o)
ok('Wise de EE. UU. sin routing number: fuera (si no, va por SWIFT y Wise cobra 6,11)', wiseSinRuta.fila === null && wiseSinRuta.problemas.some((p) => p.includes('routing')), JSON.stringify(wiseSinRuta))
const wise = filaDePayset({ nombre: 'Alejandro', importe: 735, datos: { ...co, tipo: 'us', banco: 'Wise', swift: 'TRWIUS35', moneda: 'USD', numeroRuta: '026009593' } }, o)
ok('cuenta de Wise de EE. UU. aunque viva en Colombia: el banco es de United States', wise.fila?.['Bank country'] === 'United States' && wise.fila?.['Bank code'] === '026009593' && wise.fila?.['Beneficiary state'] === 'Not USA', JSON.stringify(wise))

console.log('\n=== cuentas en euros ===')
const ibanEur: DatosDePago = { ...co, tipo: 'iban', iban: 'ES9121000418450200051332', numeroCuenta: undefined, swift: 'CAIXESBBXXX', banco: 'CaixaBank', paisBanco: 'España', pais: 'España', calle: 'Calle Mayor 1', ciudad: 'Madrid', codigoPostal: '28013', moneda: 'EUR' }
const enEuros = filaDePayset({ nombre: 'X', importe: 360, datos: ibanEur }, { ...o, cambio: 0.8889 })
ok('IBAN en euros: va en el fichero de EUR con el importe pasado al cambio', enEuros.moneda === 'EUR' && enEuros.fila?.Currency === 'EUR' && enEuros.fila?.Amount === '320.00' && enEuros.importePagado === 320, JSON.stringify(enEuros))
const sinCambio = filaDePayset({ nombre: 'X', importe: 360, datos: ibanEur }, o)
ok('en euros sin cambio: fuera', sinCambio.fila === null && sinCambio.problemas.some((p) => p.includes('cambio')))
const ibanEnDolares = filaDePayset({ nombre: 'X', importe: 360, datos: { ...ibanEur, moneda: 'USD' } }, { ...o, cambio: 0.8889 })
ok('IBAN guardado en dólares: fuera, hay que pedirla en euros', ibanEnDolares.fila === null && ibanEnDolares.problemas.some((p) => p.includes('euros')))
ok('una cuenta de EE. UU. va en dólares aunque haya cambio', filaDePayset({ nombre: 'Patricia', importe: 450, datos: { ...co, tipo: 'us', banco: 'Wise', swift: 'TRWIUS35', moneda: 'USD', numeroRuta: '026009593' } }, { ...o, cambio: 0.9 }).fila?.Amount === '450.00')

const us: DatosDePago = { ...co, tipo: 'us', titular: 'Patricia Ann Smith Jones', calle: '100 Main Street Apt 4', ciudad: 'Charlotte', estado: 'Carolina del Norte / NC', codigoPostal: '28202', pais: 'Estados Unidos', banco: 'Bank of America', paisBanco: 'Estados Unidos', moneda: 'USD', swift: 'BOFAUS3N', numeroRuta: '026009593', numeroCuenta: '12345678', documento: undefined, tipoCuentaBancaria: 'corriente' }
const r2 = filaDePayset({ nombre: 'Patricia', importe: 450, datos: us }, o)
ok('EE. UU.: estado, ruta como código de banco, sin avisos', r2.fila?.['Beneficiary state'] === 'NC' && r2.fila?.['Bank code'] === '026009593' && r2.avisos.length === 0, JSON.stringify(r2))
// 16 dic 2026: Jhanna puso su ciudad como estado; su ZIP dice Florida
const r2b = filaDePayset({ nombre: 'Jhanna', importe: 630, datos: { ...us, ciudad: 'Orlando', estado: 'Orlando', codigoPostal: '32822' } }, o)
ok('ciudad como estado: sale del código postal (FL) con aviso', r2b.fila?.['Beneficiary state'] === 'FL' && r2b.problemas.length === 0 && r2b.avisos.some((x) => x.includes('Florida') && x.includes('Orlando')), JSON.stringify(r2b))
const r2c = filaDePayset({ nombre: 'Patricia', importe: 450, datos: { ...us, estado: 'Texas', codigoPostal: '28202' } }, o)
ok('estado que no cuadra con el ZIP: se respeta y se avisa', r2c.fila?.['Beneficiary state'] === 'TX' && r2c.avisos.some((x) => x.includes('no cuadra')), JSON.stringify(r2c.avisos))
const r2d = filaDePayset({ nombre: 'Patricia', importe: 450, datos: { ...us, estado: 'Orlando', codigoPostal: 'abc' } }, o)
ok('sin estado ni ZIP válido: problema', !r2d.fila && r2d.problemas.some((x) => x.includes('Orlando')), JSON.stringify(r2d.problemas))
ok('EE. UU.: calle y número', r2.fila?.['Beneficiary street'] === 'Main Street Apt 4' && r2.fila?.['Beneficiary building'] === '100')

const enPesos = filaDePayset({ nombre: 'X', importe: 10, datos: { ...co, moneda: 'COP' } }, o)
ok('cuenta en pesos: no entra (pagamos en USD)', enPesos.fila === null && enPesos.problemas.some((p) => p.includes('COP')), JSON.stringify(enPesos.problemas))
const sinDatos = filaDePayset({ nombre: 'Jose', importe: 302, datos: null }, o)
ok('sin datos de pago: no entra', sinDatos.fila === null && sinDatos.problemas.some((p) => p.includes('datos de pago')))
const sinSwift = filaDePayset({ nombre: 'X', importe: 10, datos: { ...co, banco: 'Banco Raro' } }, o)
ok('banco colombiano desconocido sin SWIFT: no entra', sinSwift.fila === null && sinSwift.problemas.some((p) => p.includes('SWIFT')))
const cero = filaDePayset({ nombre: 'X', importe: 0, datos: co }, o)
ok('nada que cobrar: no entra', cero.fila === null)
const malProposito = filaDePayset({ nombre: 'X', importe: 10, datos: co }, { concepto: 'Pago', proposito: 'Lo que sea' })
ok('propósito que no está en la lista: no entra', malProposito.fila === null)
const iban = filaDePayset({ nombre: 'X', importe: 10, datos: { ...co, tipo: 'iban', iban: 'ES9121000418450200051332', numeroCuenta: undefined, swift: 'CAIXESBBXXX', banco: 'CaixaBank', paisBanco: 'España', pais: 'España', calle: 'Calle Mayor 1', ciudad: 'Madrid', codigoPostal: '28013', moneda: 'EUR' } }, { ...o, cambio: 0.9 })
ok('IBAN español', iban.fila?.['IBAN/Account number'] === 'ES9121000418450200051332' && iban.fila?.['Bank country'] === 'Spain' && iban.fila?.['Bank address'] === 'Spain', JSON.stringify(iban))

console.log('\n=== los ficheros ===')
const csv = csvDePayset([r1.fila!, r2.fila!])
const lineas = csv.trim().split('\n')
ok('cabecera igual que la plantilla', lineas[0] === COLUMNAS.join(','))
ok('una línea por persona', lineas.length === 3)
const conComas = csvDePayset([{ ...r1.fila!, 'Payment purpose': 'Fees for advisors, technical assistance' }])
ok('un propósito con comas va entre comillas', conComas.includes('"Fees for advisors, technical assistance"'))
const h = hojasDePayset([r1.fila!])
ok('Excel: el importe como número', h.transacciones[1][4] === 572.46)
ok('Excel: hoja Data con sus 4 listas', h.data[0].length === 4 && h.data.length > 200 && h.data[1][2] === PROPOSITOS[0])

console.log(fallos === 0 ? '\nTODO OK' : `\n${fallos} FALLOS`)
process.exit(fallos === 0 ? 0 : 1)
