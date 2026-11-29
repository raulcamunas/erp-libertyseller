-- ============================================================================
-- 361 · SELLERBOARD PROPIO: EL PAÍS AL QUE SE ENVÍA CADA PEDIDO (29 nov 2026)
-- ============================================================================
--   Sellerboard solo pone IVA a los pedidos que se envían al país de la cuenta: lo que Amazon.es manda a Portugal va sin IVA. El ERP ponía el 21 %
--   a todo y en Creative Toys (1-29 nov) salían ~990 € más de IVA y el beneficio no cuadraba.
--   · ventas_lineas.pais_envio      el ship-country del informe de pedidos («ES», «PT»…)
--   · ventas_dia.ventas_fuera / promo_fuera   lo vendido (y su promoción) de los pedidos enviados a otro país: el IVA no lo cuenta si la cuenta tiene
--                                   «IVA solo en los pedidos enviados al país de la cuenta» (encendido por defecto, en Configuración)
--   · Se vuelven a leer los pedidos de los últimos 62 días de todas las cuentas para que los ya guardados tengan su país (se conservan las
--     comisiones reales de cada línea; tarda unos minutos por cuenta). Lo anterior a 62 días se queda como estaba.
-- ============================================================================

ALTER TABLE public.ventas_lineas ADD COLUMN IF NOT EXISTS pais_envio TEXT;

ALTER TABLE public.ventas_dia
  ADD COLUMN IF NOT EXISTS ventas_fuera NUMERIC(12,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS promo_fuera  NUMERIC(12,2) NOT NULL DEFAULT 0;

-- Volver a leer los pedidos de los últimos 62 días (el lector pide el informe por tramos de 31 días desde aquí)
UPDATE public.ventas_cuentas
SET pedidos_leido_hasta = now() - interval '62 days', pedidos_informe_id = NULL, pedidos_leido_at = NULL
WHERE activa;

SELECT
  EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'ventas_lineas' AND column_name = 'pais_envio') AS pais_envio,
  EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'ventas_dia' AND column_name = 'ventas_fuera') AS ventas_fuera,
  (SELECT count(*) FROM public.ventas_cuentas WHERE activa) AS cuentas_a_releer;
