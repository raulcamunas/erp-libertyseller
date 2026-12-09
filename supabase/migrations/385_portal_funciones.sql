-- =====================================================
-- 385 · PORTAL DE CLIENTES: las funciones que BORRAN datos, cerradas a los clientes
-- =====================================================
-- La auditoría de la 384 (9 dic 2026) listó 44 funciones SECURITY DEFINER que puede ejecutar cualquiera con sesión. Casi todas son de triggers
-- (no se pueden llamar a mano) o comprobaciones que devuelven sí/no y que usan las políticas (no se pueden quitar). Quedan las que BORRAN:
--   · purgar_serie y limpiar_cron_ejecuciones: solo las llama el servidor (lib/plataforma/limpieza.ts, lib/sistema/cron.ts) con la clave de
--     servicio, y purgar_serie la podía ejecutar incluso alguien SIN sesión con la clave pública. Se cierran a todos menos al servidor.
--   · delete_tracker_log, delete_tracker_report y delete_tracker_reports: las usa el equipo desde el navegador (components/tracker/TrackerDashboard.tsx),
--     así que siguen abiertas, pero un usuario cliente recibe «no permitido». Mismo cuerpo que en 059/062/063.
-- Se lanza a mano en el editor SQL de Supabase. IDEMPOTENTE.

DO $$
DECLARE
  f TEXT;
BEGIN
  FOREACH f IN ARRAY ARRAY['public.purgar_serie(text, integer, integer)', 'public.limpiar_cron_ejecuciones(integer)'] LOOP
    IF to_regprocedure(f) IS NOT NULL THEN
      EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC', f);
      EXECUTE format('REVOKE ALL ON FUNCTION %s FROM anon, authenticated', f);
      EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', f);
    ELSE
      RAISE NOTICE '385: no existe %', f;
    END IF;
  END LOOP;
END $$;

CREATE OR REPLACE FUNCTION public.delete_tracker_log(p_log_id UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF public.es_cliente() THEN
    RAISE EXCEPTION 'No permitido' USING ERRCODE = '42501';
  END IF;
  DELETE FROM public.tracker_logs WHERE id = p_log_id;
  RETURN FOUND;
END;
$$;

CREATE OR REPLACE FUNCTION public.delete_tracker_report(p_report_id UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF public.es_cliente() THEN
    RAISE EXCEPTION 'No permitido' USING ERRCODE = '42501';
  END IF;
  -- Los logs se borran solos (ON DELETE CASCADE)
  DELETE FROM public.tracker_reports WHERE id = p_report_id;
  RETURN FOUND;
END;
$$;

CREATE OR REPLACE FUNCTION public.delete_tracker_reports(p_employee_id TEXT, p_day_start TIMESTAMPTZ, p_day_end TIMESTAMPTZ)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_deleted_count INTEGER;
BEGIN
  IF public.es_cliente() THEN
    RAISE EXCEPTION 'No permitido' USING ERRCODE = '42501';
  END IF;
  WITH deleted_reports AS (
    DELETE FROM public.tracker_reports
    WHERE employee_id = p_employee_id
      AND report_date >= p_day_start
      AND report_date < p_day_end
    RETURNING id
  )
  SELECT COUNT(*) INTO v_deleted_count FROM deleted_reports;
  RETURN v_deleted_count;
END;
$$;

DO $$
BEGIN
  IF to_regprocedure('public.purgar_serie(text, integer, integer)') IS NOT NULL
     AND NOT has_function_privilege('anon', 'public.purgar_serie(text, integer, integer)', 'EXECUTE')
     AND NOT has_function_privilege('authenticated', 'public.purgar_serie(text, integer, integer)', 'EXECUTE') THEN
    RAISE NOTICE '385 OK · purgar_serie y limpiar_cron_ejecuciones solo para el servidor · el tracker no deja borrar a un cliente';
  END IF;
END $$;
