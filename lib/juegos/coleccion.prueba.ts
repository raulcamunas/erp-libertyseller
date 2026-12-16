import {
  CATEGORIAS,
  desbloqueado,
  desbloqueosNuevos,
  EQUIPO_INICIAL,
  equipoValido,
  OBJETOS,
  siguientePremio,
  AVATARES,
  MARCOS,
  REVERSOS,
  FICHAS,
  TAPETES,
  TABLEROS,
  type Categoria,
} from '@/lib/juegos/coleccion'
import { LOGROS, NIVEL_MAXIMO } from '@/lib/juegos/puntos'

let fallos = 0
let comprobaciones = 0
const ok = (n: string, bien: boolean, d = '') => {
  comprobaciones++
  if (!bien) fallos++
  console.log(`  ${bien ? 'OK   ' : 'FALLA'} ${n}${bien || !d ? '' : ` -> ${d}`}`)
}
const pr = (nivel: number, ...logros: string[]) => ({ nivel, logros: new Set(logros) })

console.log('\n=== el catálogo ===')
{
  const claves = OBJETOS.map((o) => `${o.categoria}:${o.id}`)
  ok('nada repetido', new Set(claves).size === claves.length)
  const sinPremio = Array.from({ length: NIVEL_MAXIMO - 1 }, (_, i) => i + 2).filter((n) => !OBJETOS.some((o) => 'nivel' in o.requisito && o.requisito.nivel === n))
  ok('un premio en cada nivel del 2 al 30', sinPremio.length === 0, sinPremio.join(','))
  const logros = new Set(LOGROS.map((l) => l.id))
  ok(
    'los premios de logro son de logros que existen',
    OBJETOS.every((o) => !('logro' in o.requisito) || logros.has(o.requisito.logro)),
  )
  const aspecto: Record<Categoria, Record<string, unknown> | null> = { avatar: AVATARES, marco: MARCOS, reverso: REVERSOS, fichas: FICHAS, tapete: TAPETES, tablero: TABLEROS, celebracion: null }
  const sinAspecto = OBJETOS.filter((o) => aspecto[o.categoria] && !(o.id in (aspecto[o.categoria] as object)))
  ok('todo tiene su aspecto', sinAspecto.length === 0, sinAspecto.map((o) => `${o.categoria}:${o.id}`).join(','))
  ok(
    'lo de serie se tiene desde el nivel 1',
    CATEGORIAS.every((c) =>
      desbloqueado(
        OBJETOS.find((o) => o.categoria === c.id && o.id === EQUIPO_INICIAL[c.id])!,
        pr(1),
      ),
    ),
  )
}

console.log('\n=== desbloquear y ponerse cosas ===')
{
  const zorro = OBJETOS.find((o) => o.id === 'zorro')!
  ok('el zorro, en el nivel 2', !desbloqueado(zorro, pr(1)) && desbloqueado(zorro, pr(2)))
  const robot = OBJETOS.find((o) => o.categoria === 'avatar' && o.id === 'robot')!
  ok('el robot, con el logro «Más listo que la máquina» (no por nivel)', !desbloqueado(robot, pr(30)) && desbloqueado(robot, pr(1, 'robot')))
  ok(
    'lo bloqueado no se queda puesto',
    equipoValido({ avatar: 'rey', reverso: 'rojo', tapete: 'nada' }, pr(3)).avatar === 'inicial' && equipoValido({ avatar: 'rey', reverso: 'rojo' }, pr(3)).reverso === 'rojo',
  )
  ok('un equipo roto vale lo de serie', JSON.stringify(equipoValido('x', pr(5))) === JSON.stringify(EQUIPO_INICIAL))
  const nuevos = desbloqueosNuevos(pr(8), pr(10, 'mate')).map((o) => `${o.categoria}:${o.id}`)
  ok(
    'del 8 al 10 con «Jaque mate»: carbono, marco de plata, el caballo y el tapete de agua (premio de más)',
    nuevos.join() === 'avatar:caballo,marco:plata,reverso:carbono,tapete:agua',
    nuevos.join(),
  )
  // Los vivos (16 dic 2026): todos con su efecto y en un nivel que ya tenía premio (son premios de más)
  const vivos = OBJETOS.filter((o) => (o.categoria === 'reverso' ? REVERSOS[o.id]?.efecto : o.categoria === 'tapete' ? TAPETES[o.id]?.efecto : undefined))
  ok('7 dorsos y 7 tapetes vivos', vivos.filter((o) => o.categoria === 'reverso').length === 7 && vivos.filter((o) => o.categoria === 'tapete').length === 7)
  ok('todos por nivel (2–30)', vivos.every((o) => 'nivel' in o.requisito && o.requisito.nivel >= 2 && o.requisito.nivel <= 30))
  ok('el siguiente premio del nivel 8 es el del 9', siguientePremio(8)?.id === 'carbono' && siguientePremio(30) === null)
}

console.log(fallos === 0 ? `\nTODO BIEN (${comprobaciones} comprobaciones)\n` : `\n${fallos} FALLOS\n`)
if (fallos > 0) process.exit(1)
