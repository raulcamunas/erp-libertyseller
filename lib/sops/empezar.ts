/** POR DÓNDE EMPEZAR, según a qué vengas. Cada paso es «manual/sección», o una de las pestañas ('glosario', 'herramientas') */
export interface Camino { id: string; titulo: string; texto: string; pasos: string[] }
export const CAMINOS: Camino[] = [
  { id: 'nuevo', titulo: 'Acabas de llegar', texto: 'Lo mínimo para entender de qué se habla aquí.', pasos: ['herramientas', 'ppc/pagina', 'ppc/busqueda', 'ppc/metricas', 'glosario'] },
  { id: 'comercial', titulo: 'Eres comercial', texto: 'Para explicar el servicio con seguridad en una llamada.', pasos: ['ppc/pagina', 'ppc/llamada', 'ppc/lead', 'ppc/objeciones', 'ppc/noprometer'] },
  { id: 'cuentas', titulo: 'Llevas cuentas', texto: 'Para leer una cuenta y saber cuándo avisar.', pasos: ['ppc/cinco', 'ppc/motor', 'ppc/panel', 'ppc/sintomas', 'reclamar-fba/rutina'] },
]
