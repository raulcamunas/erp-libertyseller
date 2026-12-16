-- 401 · BUY BOX · LA CURVA DEL % DE BUY BOX, POR PRODUCTO (16 dic 2026)
--
-- La curva de «Hoy» y de la vista de todas las cuentas sumaba lecturas (bb_evolucion): los productos que más se leen (los nuestros y los
-- dinámicos, cada minuto) pesaban más y la curva no cuadraba con el anillo («la tenemos en X de Y productos»): Shoplamp el 15 dic, 43,5 %
-- en la curva y 30 % en el anillo; ShoesF 61,6 % frente a 35 %.
-- Esta función da, por día y país, cuántos productos se leyeron y la suma de la parte del día que cada uno tuvo la Buy Box; la media
-- (cuota / productos) es lo que enseña ahora la curva (Shoplamp el 15 dic: 31,2 %). Solo lee bb_serie_dia. bb_evolucion no se toca.

CREATE OR REPLACE FUNCTION public.bb_evolucion_cuota(p_conexiones UUID[], p_dias INTEGER DEFAULT 30)
RETURNS TABLE (dia DATE, marketplace_id TEXT, productos BIGINT, cuota NUMERIC)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT s.dia, s.marketplace_id, count(*), sum(LEAST(s.ganadas, s.lecturas)::NUMERIC / s.lecturas)
  FROM public.bb_serie_dia s
  WHERE s.connection_id = ANY(p_conexiones) AND s.dia >= (current_date - p_dias) AND s.lecturas > 0
  GROUP BY 1, 2 ORDER BY 1
$$;
REVOKE ALL ON FUNCTION public.bb_evolucion_cuota(UUID[], INTEGER) FROM PUBLIC, anon, authenticated;

-- COMPROBACIÓN · la función existe
SELECT EXISTS (SELECT 1 FROM pg_proc WHERE proname = 'bb_evolucion_cuota') AS funcion_401;
