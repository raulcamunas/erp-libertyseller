import { createClient } from '@/lib/supabase/server'
import { getUserProfile } from '@/lib/supabase/get-user-profile'
import { fetchAllTolerante } from '@/lib/supabase/paginacion'
import { redirect } from 'next/navigation'
import { HoursTracker, QualifiedAppointment } from '@/components/payroll/HoursTracker'
import { ESTADOS_QUE_COBRAN, WorkHourEntry, PayrollRate, ManualAppointment } from '@/lib/types/payroll'
import { CalendarPerson } from '@/lib/types/appointments'
import { puedeVerEquipoComercial } from '@/lib/equipo-comercial/acceso'
import type { CitaParaContarConId } from '@/components/payroll/horas/tipos'

export default async function HoursPage() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect('/auth/login')

  const profile = await getUserProfile()
  if (!profile) redirect('/auth/login')

  /**
   * AQUÍ HAY DOS PERMISOS Y NO UNO, Y MEZCLARLOS ES EL FALLO FÁCIL.
   *
   * `isAdmin` hacía tres cosas distintas en esta pantalla: abrir el selector de
   * persona, abrir el botón de Tarifas y el alta de comisiones manuales, y quitar
   * el filtro de las citas cualificadas (o sea, LAS COMISIONES de cada comercial).
   * De las tres, al supervisor del equipo comercial le corresponde SOLO LA
   * PRIMERA: el encargo dice ver las horas fichadas del equipo, y dice que los
   * costes de empleados no.
   *
   *   · isAdmin                 -> tarifas, comisiones manuales y las citas
   *                                cualificadas de todo el equipo. Sigue siendo
   *                                admin o partner, y nada más.
   *   · puedeVerHorasDelEquipo  -> el selector de persona del calendario de horas.
   *                                Lo abre también el permiso 'equipo-comercial'.
   *
   * Si se hubiera reutilizado `isAdmin` para el selector, el permiso nuevo habría
   * traído de regalo las tarifas hora y las comisiones de todo el equipo.
   */
  const isAdmin = profile.role === 'admin' || profile.role === 'partner'
  const puedeVerHorasDelEquipo =
    isAdmin || (await puedeVerEquipoComercial(profile.role, user.id))

  // LAS CINCO CONSULTAS VAN EN PARALELO, NO EN CADENA.
  //
  // Antes se hacía un `await` detrás de otro aunque ninguna dependa de las
  // demás: son cinco GET independientes a URLs distintas de PostgREST, sin
  // estado compartido. Medido contra la base real, tres rondas con la conexión
  // caliente: 73 + 56 + 67 + 69 + 114 = 380 ms en serie, frente a 73 ms con
  // Promise.all — el coste pasa a ser el de la consulta más lenta, no la suma.
  // No cambia el orden de ninguna lista ni lo que se pinta: cada `{ data }` se
  // asigna a lo mismo que antes, y como supabase-js no lanza sino que devuelve
  // `{ error }`, Promise.all tampoco altera el manejo de errores.
  const [hours, rates, team, qualified, manual, citasParaContar] = await Promise.all([
    // PAGINADO: PostgREST corta a 1000 filas SIN dar error. work_hours tiene
    // hoy 179 filas y crece a ~1,2 al día, así que cruza el millar en unos dos
    // años; el día que lo cruce, el `.order('work_date')` ascendente se queda
    // con las MIL MÁS ANTIGUAS y tira justo las del periodo que hay que pagar,
    // y «Mis Horas» enseñaría 0 h sin dar ningún error. El desempate por `id`
    // no es adorno: work_date tiene empates a punta pala —varias personas
    // apuntan el mismo día— y paginar sobre un orden con empates se salta y
    // repite filas, que sería peor que el problema. Hoy devuelve las mismas 179.
    fetchAllTolerante<WorkHourEntry>('work_hours', (desde, hasta) =>
      supabase
        .from('work_hours')
        .select('*')
        // Las políticas RLS ya limitan cada uno a sus propias horas; los admins
        // reciben las de todo el equipo con la misma consulta.
        .order('work_date', { ascending: true })
        .order('id', { ascending: true })
        .range(desde, hasta)
    ),
    // Estas dos NO se paginan y es deliberado. Son tablas acotadas por el
    // tamaño de la plantilla (hoy 9 y 11 filas) que no van a acercarse al
    // millar, y añadirles el `.order('id')` que la paginación exige SÍ cambia
    // el orden en que vuelven —comprobado contra la base real: con `id` de
    // desempate payroll_rates devuelve las 9 filas en distinto orden que hoy—.
    // `resolveRate` elige sobre esa lista, así que sería un cambio visible a
    // cambio de proteger de un corte que no puede llegar. Se quedan igual.
    supabase.from('payroll_rates').select('*'),
    supabase
      .from('profiles')
      .select('id, full_name, email, role, calendar_color')
      .eq('is_comercial', true)
      .order('full_name', { ascending: true }),
    // Solo hace falta lo justo para contar comisiones y listarlas.
    // `appointments` ya tiene 5853 filas, así que aquí el corte de 1000 no es
    // hipotético: hoy el filtro deja 3 citas cualificadas, pero cada una es una
    // comisión que se paga y las que cayeran fuera no se contarían.
    fetchAllTolerante<QualifiedAppointment>('appointments cualificadas', (desde, hasta) => {
      const q = supabase
        .from('appointments')
        .select('id, comercial_id, status, start_time, lead_name, lead_company')
        .in('status', [...ESTADOS_QUE_COBRAN])
        .eq('is_external', false)
      return (isAdmin ? q : q.eq('comercial_id', user.id))
        .order('id', { ascending: true })
        .range(desde, hasta)
    }),
    // Citas añadidas a mano por un admin: RLS ya limita a cada comercial las
    // suyas. Tampoco se pagina, por lo mismo: 9 filas que se dan de alta a
    // mano una a una, y el desempate por `id` cambiaría el orden de dos citas
    // manuales de la misma fecha (HoursTracker las ordena por hora y el sort
    // de JS es estable, así que el orden de entrada se nota en los empates).
    supabase.from('payroll_manual_appointments').select('*'),
    /**
     * TODAS LAS CITAS, SALGAN COMO SALGAN, PARA EL DESGLOSE («de 10 agendadas, 7 cualificadas…»). Solo lo que hace falta para
     * contar. Cada uno las suyas; quien supervisa (admin o «equipo-comercial»), las de todos: son números, no dinero.
     */
    fetchAllTolerante<CitaParaContarConId>('appointments para contar', (desde, hasta) => {
      const q = supabase.from('appointments').select('id, comercial_id, status, start_time').eq('is_external', false)
      return (puedeVerHorasDelEquipo ? q : q.eq('comercial_id', user.id)).order('id', { ascending: true }).range(desde, hasta)
    }),
  ])

  /**
   * QUIEN TIENE HORAS APUNTADAS SALE EN EL SELECTOR, AUNQUE YA NO SEA COMERCIAL.
   *
   * La lista de personas era solo `is_comercial`: a quien se le quitaba la marca (dejó de serlo, se fue) desaparecía del selector y con ella sus
   * horas, que siguen siendo lo que se le paga. 17 nov 2026: María Fernanda, con 64 h del ciclo 15 oct–14 nov, no se podía consultar.
   */
  let equipo = (team.data as CalendarPerson[]) || []
  if (puedeVerHorasDelEquipo) {
    const conocidos = new Set(equipo.map((p) => p.id))
    const faltan = [...new Set((hours as WorkHourEntry[]).map((h) => h.user_id))].filter((id) => id && !conocidos.has(id))
    if (faltan.length > 0) {
      const { data: extra } = await supabase.from('profiles').select('id, full_name, email, role, calendar_color').in('id', faltan)
      equipo = [...equipo, ...((extra as CalendarPerson[]) || [])].sort((a, b) => (a.full_name ?? '').localeCompare(b.full_name ?? '', 'es'))
    }
  }

  // SCROLL NATURAL: antes iba en un contenedor de alto fijo (calc(100dvh-8rem)) que en el móvil comprimía el calendario
  // o desbordaba el resumen. La cabecera del módulo y el título los pinta ahora HoursTracker.
  return (
    <div className="pb-6">
      <HoursTracker
        initialHours={hours}
        initialRates={(rates.data as PayrollRate[]) || []}
        qualifiedAppointments={qualified}
        initialManual={(manual.data as ManualAppointment[]) || []}
        citasParaContar={citasParaContar}
        team={equipo}
        currentUser={profile}
        isAdmin={isAdmin}
        puedeVerHorasDelEquipo={puedeVerHorasDelEquipo}
      />
    </div>
  )
}
