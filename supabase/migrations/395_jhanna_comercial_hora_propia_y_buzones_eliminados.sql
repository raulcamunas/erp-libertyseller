-- ==================================================================
-- 395 · JHANNA PASA A COMERCIAL, PRECIO POR HORA PROPIO Y BUZONES
--       ELIMINADOS DEL CORREO (15 dic 2026)
-- ==================================================================
--
-- Tres cosas que pidió Raúl el 15 dic 2026:
--
--   1. «A partir de hoy, Jhanna va a pasar a ser comercial, necesito que
--      tenga su panel en Mis horas.» Sigue siendo Manager Comercial (sigue
--      supervisando), pero ahora también LLAMA: is_comercial = true, la
--      casilla de «Mis horas» y su ficha de Empleados enlazada a su usuario.
--
--   2. Cobra «por horas + citas» y su hora es distinta a la del resto (la
--      pone Raúl a mano en Mis horas → Tarifas → «Precio por hora de una
--      persona»). Eso vuelve a abrir las filas PERSONALES de payroll_rates
--      que cerró la 184, pero SOLO para la hora: una fila con user_id rige
--      DESDE su period_start hasta que se le ponga otra, y la cita y la
--      semi se siguen pagando con la tarifa general del mes. Lo lee
--      resolveRate() en lib/types/payroll.ts.
--
--      Cada uno ve solo SU fila personal (y las generales, como siempre);
--      los admins y partners, todas. Antes la política era USING (true)
--      porque no había filas personales: ahora las hay y lo que cobra una
--      persona no tiene por qué verlo el resto.
--
--   3. Eliminar del Correo los buzones que ya no se usan (mariafernanda@,
--      daniella@, naomi@…). No se borra nada: se marca eliminado_en, se le
--      quita la contraseña (deja de leerse) y desaparece de todas las
--      listas. Lo importado se queda y se puede recuperar desde
--      Correo → Equipo y permisos → Eliminados. En Hostinger no se toca.
--
-- Se puede lanzar más de una vez.

-- ---------- 1. Jhanna: comercial que llama, con «Mis horas» ----------
-- Perfil «Jhanna Carrizales» (jhanna@libertyseller.es)
UPDATE public.profiles
   SET is_comercial = true
 WHERE id = 'd6a549b3-9c19-40cf-b360-0cc7efe1fd9a';

INSERT INTO public.user_app_permissions (user_id, app_id, can_access)
VALUES ('d6a549b3-9c19-40cf-b360-0cc7efe1fd9a', 'horas', true)
ON CONFLICT (user_id, app_id) DO UPDATE SET can_access = true;

-- Su ficha de Empleados, enlazada a su usuario. Se queda en «sueldo fijo»
-- hasta que Raúl la pase a «por horas» (el ciclo 15 dic – 14 ene es el
-- primero por horas y se paga en enero): con la ficha enlazada, el sueldo
-- fijo de diciembre cobra además sus citas cualificadas, como se decidió el
-- 3 dic. Solo si todavía no tiene usuario: no pisa un enlace puesto a mano.
UPDATE public.employees
   SET user_id = 'd6a549b3-9c19-40cf-b360-0cc7efe1fd9a'
 WHERE id = 'c1053ebc-95b3-47c9-839a-44bf288d3cd6'
   AND user_id IS NULL;

-- ---------- 2. Precio por hora propio: quién ve qué fila ----------
DROP POLICY IF EXISTS "Team can view rates" ON public.payroll_rates;
CREATE POLICY "Team can view rates"
  ON public.payroll_rates FOR SELECT
  TO authenticated
  USING (
    user_id IS NULL
    OR user_id = (SELECT auth.uid())
    OR (SELECT public.is_admin_or_partner((SELECT auth.uid())))
  );

COMMENT ON COLUMN public.payroll_rates.user_id IS
  'NULL = tarifa general del mes para todo el equipo (period_start = día 1). Con persona = su precio por hora propio, que rige desde period_start hasta la siguiente fila suya; de esa fila solo cuenta hourly_rate (migración 395).';

-- ---------- 3. Buzones eliminados del Correo ----------
ALTER TABLE public.correo_buzones
  ADD COLUMN IF NOT EXISTS eliminado_en TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS eliminado_por UUID REFERENCES public.profiles(id) ON DELETE SET NULL;

COMMENT ON COLUMN public.correo_buzones.eliminado_en IS
  'Eliminado del ERP por un administrador: no sale en ninguna lista ni se lee. Lo importado se queda. NULL = vivo (migración 395).';

-- ---------- Comprobación: tiene que salir UNA fila con todo en true ----------
SELECT
  (SELECT is_comercial FROM public.profiles WHERE id = 'd6a549b3-9c19-40cf-b360-0cc7efe1fd9a') AS jhanna_comercial,
  EXISTS (
    SELECT 1 FROM public.user_app_permissions
     WHERE user_id = 'd6a549b3-9c19-40cf-b360-0cc7efe1fd9a' AND app_id = 'horas' AND can_access
  ) AS jhanna_con_mis_horas,
  EXISTS (
    SELECT 1 FROM public.employees
     WHERE id = 'c1053ebc-95b3-47c9-839a-44bf288d3cd6' AND user_id = 'd6a549b3-9c19-40cf-b360-0cc7efe1fd9a'
  ) AS ficha_enlazada,
  EXISTS (
    SELECT 1 FROM pg_policies
     WHERE schemaname = 'public' AND tablename = 'payroll_rates' AND policyname = 'Team can view rates' AND qual LIKE '%auth.uid()%'
  ) AS tarifas_por_persona,
  EXISTS (
    SELECT 1 FROM information_schema.columns
     WHERE table_schema = 'public' AND table_name = 'correo_buzones' AND column_name = 'eliminado_en'
  ) AS buzones_eliminables;
