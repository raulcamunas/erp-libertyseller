import { horaUps, leerTablaDeAmazon, limpiarDatosRecogida, referenciaDeRecogida, sugerenciaDesdeAmazon, tandasDeRecogida, type CajaUps } from '@/lib/fba/recogida-ups'

let fallos = 0
const ok = (n: string, bien: boolean, d = '') => {
  if (!bien) fallos++
  console.log(`  ${bien ? 'OK   ' : 'FALLA'} ${n}${bien || !d ? '' : ` -> ${d}`}`)
}

/** Tal cual la pegó Raúl el 22 dic 2026 desde Seller Central (el «Confirmado» en su línea, por el icono) */
const PEGADO = `1	FBA15N4M89Q4U000001	1ZK4574F6866595372
Confirmado
16	36 x 60 x 60
2	FBA15N4M89Q4U000002	1ZK4574F6812306230
Confirmado
18	36 x 60 x 60
3	FBA15N4M89Q4U000003	1ZK4574F6840673040
Confirmado
12	36 x 57 x 60
4	FBA15N4M89Q4U000004	1ZK4574F6849946284
Confirmado
13	36 x 57 x 60
5	FBA15N4M89Q4U000005	1ZK4574F6845756460
Confirmado
12	36 x 57 x 60
6	FBA15N4M89Q4U000006	1ZK4574F6889080367
Confirmado
13	36 x 57 x 57
7	FBA15N4M89Q4U000007	1ZK4574F6870557753
Confirmado
12	36 x 57 x 60
8	FBA15N4M89Q4U000008	1ZK4574F6807944453
Confirmado
13	36 x 57 x 60
9	FBA15N4M89Q4U000009	1ZK4574F6801505072
Confirmado
12	36 x 57 x 60`

console.log('\n=== la tabla de Raúl ===')
const t = leerTablaDeAmazon(PEGADO)
ok('9 cajas', t.cajas.length === 9, String(t.cajas.length))
ok('números de caja 1–9', t.cajas.map((c) => c.numero).join() === '1,2,3,4,5,6,7,8,9', t.cajas.map((c) => c.numero).join())
ok('pesos', t.cajas.map((c) => c.pesoKg).join() === '16,18,12,13,12,13,12,13,12', t.cajas.map((c) => c.pesoKg).join())
ok('medidas', t.cajas[0].medidas === '36 x 60 x 60' && t.cajas[5].medidas === '36 x 57 x 57', `${t.cajas[0].medidas} / ${t.cajas[5].medidas}`)
ok('la etiqueta de la primera caja', t.cajas[0].etiqueta === 'FBA15N4M89Q4U000001')
ok('el envío sale de las etiquetas', t.envios.join() === 'FBA15N4M89Q4', t.envios.join())
ok('sin repetidos', t.repetidos === 0)
const [tanda] = tandasDeRecogida(t.cajas)
ok('una sola recogida', tandasDeRecogida(t.cajas).length === 1)
ok('9 paquetes', tanda.paquetes === 9)
ok('121 kg', tanda.pesoTotalKg === 121 && !tanda.redondeado, String(tanda.pesoTotalKg))
ok('ninguna pasa de 32 kg', !tanda.hayPesadas)
ok(
  'los seguimientos, con comas y sin espacios',
  tanda.seguimientos ===
    '1ZK4574F6866595372,1ZK4574F6812306230,1ZK4574F6840673040,1ZK4574F6849946284,1ZK4574F6845756460,1ZK4574F6889080367,1ZK4574F6870557753,1ZK4574F6807944453,1ZK4574F6801505072',
  tanda.seguimientos,
)
ok('la referencia es el envío', referenciaDeRecogida(t.envios) === 'FBA15N4M89Q4')

console.log('\n=== otras formas de pegarlo ===')
const conCabecera = 'N.º de caja\tNúmero de etiqueta de caja de Logística de Amazon\tNúmero de seguimiento\tEstado\tPeso (kg)\tDimensiones (cm)\n' + PEGADO
ok('con la fila de títulos, igual', leerTablaDeAmazon(conCabecera).cajas.length === 9)
ok('pegado dos veces: no se duplica', leerTablaDeAmazon(PEGADO + '\n' + PEGADO).cajas.length === 9 && leerTablaDeAmazon(PEGADO + '\n' + PEGADO).repetidos === 9)
const unaLinea = PEGADO.replace(/\s*\n\s*/g, ' ')
ok('todo en una línea', tandasDeRecogida(leerTablaDeAmazon(unaLinea).cajas)[0]?.pesoTotalKg === 121)
const decimales = '1\tFBA15N4M89Q4U000001\t1ZK4574F6866595372\tConfirmado\t12,5\t36 × 60 × 60\n2\tFBA15N4M89Q4U000002\t1ZK4574F6812306230\tConfirmado\t10.2\t36x60x60'
const td = tandasDeRecogida(leerTablaDeAmazon(decimales).cajas)[0]
ok('pesos con coma o punto, total hacia arriba', td.pesoTotalKg === 23 && td.redondeado, `${td.pesoTotalKg} ${td.redondeado}`)
ok('medidas con «×»', leerTablaDeAmazon(decimales).cajas[0].medidas === '36 x 60 x 60')
const sinPeso = '1\tFBA15N4M89Q4U000001\t1ZK4574F6866595372\tConfirmado\n2\tFBA15N4M89Q4U000002\t1ZK4574F6812306230\tConfirmado\t18\t36 x 60 x 60'
const ts = leerTablaDeAmazon(sinPeso)
ok('una caja sin peso no se queda con el n.º de la siguiente', ts.cajas[0].pesoKg === null && ts.cajas[1].numero === 2, JSON.stringify(ts.cajas.map((c) => [c.numero, c.pesoKg])))
ok('y se avisa', tandasDeRecogida(ts.cajas)[0].sinPeso.join() === '1')
ok('solo los números de seguimiento', leerTablaDeAmazon('1zk4574f6866595372\n1ZK4574F6812306230').cajas.length === 2)
ok('en minúsculas, se ponen en mayúsculas', leerTablaDeAmazon('1zk4574f6866595372').cajas[0].seguimiento === '1ZK4574F6866595372')
ok('un texto cualquiera: nada', leerTablaDeAmazon('hola que tal 12 36 x 60 x 60').cajas.length === 0)
ok('vacío: nada', leerTablaDeAmazon('').cajas.length === 0)
ok('una caja de 33 kg es pesada', tandasDeRecogida([{ numero: 1, etiqueta: null, seguimiento: '1Z0000000000000001', pesoKg: 33, medidas: null }])[0].hayPesadas)

console.log('\n=== más de 30 cajas ===')
const muchas: CajaUps[] = Array.from({ length: 34 }, (_, i) => ({ numero: i + 1, etiqueta: null, seguimiento: `1Z${String(i).padStart(16, '0')}`, pesoKg: 10, medidas: null }))
const tm = tandasDeRecogida(muchas)
ok('34 cajas: dos recogidas de 30 y 4', tm.length === 2 && tm[0].paquetes === 30 && tm[1].paquetes === 4)
ok('cada una con su peso', tm[0].pesoTotalKg === 300 && tm[1].pesoTotalKg === 40)
ok('la segunda empieza en la caja 31', tm[1].cajas[0].numero === 31)

console.log('\n=== la hora de UPS ===')
ok('09:00 → 9:00 AM', horaUps('09:00') === '9:00 AM')
ok('18:30 → 6:30 PM', horaUps('18:30') === '6:30 PM')
ok('12:00 → 12:00 PM', horaUps('12:00') === '12:00 PM')
ok('00:15 → 12:15 AM', horaUps('00:15') === '12:15 AM')
ok('sin hora, vacío', horaUps('') === '' && horaUps('25:00') === '' && horaUps(null) === '')

console.log('\n=== los datos de la ficha ===')
const base = { empresa: 'Garrachon SL', direccion1: 'Calle Mayor 1', ciudad: 'Madrid', codigoPostal: '28001', telefono: '600 12 34 56' }
const l = limpiarDatosRecogida(base)
ok('lo mínimo vale', l.ok)
ok('el teléfono sin espacios', l.ok && l.datos.telefono === '600123456')
for (const k of ['empresa', 'direccion1', 'ciudad', 'codigoPostal', 'telefono'] as const) ok(`sin ${k}, no`, !limpiarDatosRecogida({ ...base, [k]: '  ' }).ok)
const largo = limpiarDatosRecogida({ ...base, empresa: 'Una empresa con un nombre larguísimo SL', contacto: 'Nombre y dos apellidos larguísimos' })
ok('la empresa se corta a 27 y el contacto a 22', largo.ok && largo.datos.empresa.length === 27 && largo.datos.contacto.length === 22)
ok('teléfono con letras, no', !limpiarDatosRecogida({ ...base, telefono: '600ABC' }).ok)
ok('la hora de cierre antes que la de listo, no', !limpiarDatosRecogida({ ...base, horaLista: '18:00', horaCierre: '09:00' }).ok)
ok('horas buenas, sí', limpiarDatosRecogida({ ...base, horaLista: '09:00', horaCierre: '18:00' }).ok)
const c = limpiarDatosRecogida({ ...base, correos: 'a@b.es; c@d.com  e@f.es' })
ok('los correos, con comas', c.ok && c.datos.correos === 'a@b.es, c@d.com, e@f.es', c.ok ? c.datos.correos : c.error)
ok('seis correos, no', !limpiarDatosRecogida({ ...base, correos: 'a@b.es,b@b.es,c@b.es,d@b.es,e@b.es,f@b.es' }).ok)
ok('un correo malo, no', !limpiarDatosRecogida({ ...base, correos: 'esto no' }).ok)
ok('nada de nada, no', !limpiarDatosRecogida(null).ok)

console.log('\n=== la primera vez, desde la dirección de Amazon ===')
const s = sugerenciaDesdeAmazon({ nombre: 'Juan Pérez', empresa: 'Comercial de Calzados del Sur SL', linea1: 'Polígono Sur, nave 4', linea2: 'Puerta B', ciudad: 'Elche', codigo_postal: '03203', telefono: '+34 965 12 34 56', email: 'almacen@x.es' })
ok('empresa recortada a 27', s.empresa === 'Comercial de Calzados del S', s.empresa)
ok('dirección con la línea 2', s.direccion1 === 'Polígono Sur, nave 4, Puerta B')
ok('teléfono limpio', s.telefono === '+34965123456')
ok('el correo, como aviso', s.correos === 'almacen@x.es')

// Un envío repartido en dos centros (Abril, 22 dic 2026): dos tablas, una debajo de otra, en la misma recogida
{
  const t1 = '1\tFBA15AAAAAAAU000001\t1ZK4574F6866595301\tConfirmado\t7\t50 x 40 x 50\n2\tFBA15AAAAAAAU000002\t1ZK4574F6866595302\tConfirmado\t7\t50 x 40 x 50'
  const t2 = '1\tFBA15BBBBBBBU000001\t1ZK4574F6866595401\tConfirmado\t12\t40 x 30 x 30'
  const r = leerTablaDeAmazon(`${t1}\n${t2}`)
  ok('dos tablas seguidas: 3 cajas', r.cajas.length === 3, String(r.cajas.length))
  ok('dos tablas seguidas: los dos envíos', r.envios.join() === 'FBA15AAAAAAA,FBA15BBBBBBB', r.envios.join())
  ok('dos tablas seguidas: cada caja con su peso', r.cajas.map((c) => c.pesoKg).join() === '7,7,12', r.cajas.map((c) => c.pesoKg).join())
}

console.log(fallos ? `\n${fallos} FALLAN\n` : '\nTodo bien\n')
process.exit(fallos ? 1 : 0)
