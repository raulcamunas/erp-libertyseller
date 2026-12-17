import { leerBytesConTope, leerFormularioCaptura, leerMultipart, separadorMultipart } from '@/lib/tracker/multipart'

let fallos = 0
const ok = (n: string, bien: boolean, d: unknown = '') => {
  if (!bien) fallos++
  console.log(`  ${bien ? 'OK   ' : 'FALLA'} ${n}${bien || d === '' ? '' : ` -> ${JSON.stringify(d)}`}`)
}
const enc = new TextEncoder()
const unir = (...p: Uint8Array[]) => {
  const r = new Uint8Array(p.reduce((t, x) => t + x.length, 0))
  let i = 0
  for (const x of p) {
    r.set(x, i)
    i += x.length
  }
  return r
}
const iguales = (a: Uint8Array | undefined, b: Uint8Array) => !!a && a.length === b.length && a.every((v, i) => v === b[i])

// Una «imagen» con trampas: bytes de JPEG, saltos de línea, guiones y un trozo del separador sin completar
const B = '0fa5c1d2-1234-4abc-9def-0123456789ab'
const jpg = unir(new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 13, 10, 45, 45]), enc.encode(`\r\n--${B.slice(0, 10)}\r\n\r\n`), new Uint8Array([0xff, 0xd9]))
const mini = new Uint8Array([0xff, 0xd8, 0xff, 1, 2, 3, 0xff, 0xd9])
const datos = '{"tomada":"2026-12-17T09:55:05.000Z","app":"Google Chrome","titulo":"Año · ñ"}'

console.log('\n=== el separador ===')
ok('con comillas (como .NET)', separadorMultipart(`multipart/form-data; boundary="${B}"`) === B)
ok('sin comillas', separadorMultipart(`multipart/form-data; boundary=${B}`) === B)
ok('con más parámetros', separadorMultipart(`multipart/form-data; charset=utf-8; boundary=${B}; x=1`) === B)
ok('otro tipo no vale', separadorMultipart('application/json') === null && separadorMultipart(null) === null)

console.log('\n=== lo que manda la app de Windows (.NET 8, sin comillas y con filename*) ===')
const net = unir(
  enc.encode(`--${B}\r\nContent-Type: image/jpeg\r\nContent-Disposition: form-data; name=imagen; filename=captura.jpg; filename*=utf-8''captura.jpg\r\n\r\n`),
  jpg,
  enc.encode(`\r\n--${B}\r\nContent-Type: image/jpeg\r\nContent-Disposition: form-data; name=mini; filename=mini.jpg; filename*=utf-8''mini.jpg\r\n\r\n`),
  mini,
  enc.encode(`\r\n--${B}\r\nContent-Type: text/plain; charset=utf-8\r\nContent-Disposition: form-data; name=datos\r\n\r\n${datos}\r\n--${B}--\r\n`)
)
const p = leerMultipart(net, `multipart/form-data; boundary="${B}"`)
ok('se entiende', p !== null && p.size === 3, p && [...p.keys()])
ok('la imagen sale idéntica byte a byte', iguales(p?.get('imagen')?.datos, jpg))
ok('la miniatura idéntica', iguales(p?.get('mini')?.datos, mini))
ok('los datos, con sus tildes', p?.get('datos') !== undefined && new TextDecoder().decode(p.get('datos')!.datos) === datos)
ok('nombre del archivo y tipo', p?.get('imagen')?.archivo === 'captura.jpg' && p?.get('imagen')?.tipo === 'image/jpeg')

console.log('\n=== con comillas (navegador, curl) ===')
const conComillas = unir(
  enc.encode(`--${B}\r\nContent-Disposition: form-data; name="imagen"; filename="captura.jpg"\r\nContent-Type: image/jpeg\r\n\r\n`),
  jpg,
  enc.encode(`\r\n--${B}\r\nContent-Disposition: form-data; name="datos"\r\n\r\n${datos}\r\n--${B}--`)
)
const q = leerMultipart(conComillas, `multipart/form-data; boundary=${B}`)
ok('se entiende', q !== null && q.size === 2)
ok('la imagen idéntica', iguales(q?.get('imagen')?.datos, jpg))
ok('sin miniatura = no está', q?.get('mini') === undefined)

console.log('\n=== lo que no se entiende ===')
ok('sin separador', leerMultipart(net, 'multipart/form-data') === null)
ok('otro separador', leerMultipart(net, 'multipart/form-data; boundary=otro') === null)
ok('cortado a la mitad', leerMultipart(net.subarray(0, net.length - 200), `multipart/form-data; boundary="${B}"`) === null)
ok('vacío', leerMultipart(new Uint8Array(0), `multipart/form-data; boundary=${B}`) === null)

async function conNode() {
  console.log('\n=== lo mismo que hace el navegador, leído con el nuestro ===')
  const f = new FormData()
  f.append('imagen', new Blob([jpg], { type: 'image/jpeg' }), 'captura.jpg')
  f.append('mini', new Blob([mini], { type: 'image/jpeg' }), 'mini.jpg')
  f.append('datos', datos)
  const r = new Request('http://x/', { method: 'POST', body: f })
  const cuerpo = new Uint8Array(await r.arrayBuffer())
  const n = leerMultipart(cuerpo, r.headers.get('content-type'))
  ok('las tres partes', n?.size === 3)
  ok('imagen y miniatura idénticas', iguales(n?.get('imagen')?.datos, jpg) && iguales(n?.get('mini')?.datos, mini))
}

/** Un cuerpo que llega por trozos y sin Content-Length (lo que el tope de la cabecera no ve) */
function porTrozos(datos: Uint8Array, trozo = 64 * 1024): Request {
  let i = 0
  const flujo = new ReadableStream<Uint8Array>({
    pull(c) {
      if (i >= datos.length) return c.close()
      c.enqueue(datos.slice(i, i + trozo))
      i += trozo
    },
  })
  return new Request('http://x/', { method: 'POST', body: flujo, duplex: 'half' } as RequestInit)
}

async function conTope() {
  console.log('\n=== cuerpo con tope (sin Content-Length) ===')
  const r1 = porTrozos(net)
  ok('sin cabecera de tamaño', r1.headers.get('content-length') === null)
  const b1 = await leerBytesConTope(r1, 1024 * 1024)
  ok('dentro del tope: entero', b1 instanceof Uint8Array && iguales(b1, net))
  const enorme = new Uint8Array(5 * 1024 * 1024)
  ok('pasado de tope: se corta', (await leerBytesConTope(porTrozos(enorme), 3 * 1024 * 1024)) === 'grande')
  const f = await leerFormularioCaptura(net, `multipart/form-data; boundary="${B}"`)
  ok('el formulario de .NET se lee entero', !!f && iguales(f.imagen ?? undefined, jpg) && iguales(f.mini ?? undefined, mini) && f.datosTexto === datos)
  ok('basura = null', (await leerFormularioCaptura(new Uint8Array([1, 2, 3]), 'multipart/form-data; boundary=x')) === null)
}

conNode().then(conTope).then(() => {
  console.log(fallos ? `\n${fallos} FALLOS` : '\nTODO BIEN')
  process.exit(fallos ? 1 : 0)
})
