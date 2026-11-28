-- ============================================================================
-- 360 · BUY BOX: PRIORIDAD POR STOCK Y BLINDAJE (28 nov 2026)
-- ============================================================================
--   · bb_estado.prioridad      0 = dinámico sin la Buy Box · 1 = dinámico con ella · 2 = con stock · 3 = sin stock. La cola se lee por (prioridad, proxima_at):
--                              lo que se está jugando dinero va siempre primero.
--   · bb_estado.stock          las unidades a la venta en la última lectura (para «no bajar con poco stock»)
--   · bb_estado.precio_enviado / enviado_at   el último precio que mandó el motor: si a los 20 min Amazon no lo ha aplicado, o si el precio cambia sin que
--                              lo mande el motor (a mano, Seller Central o los precios automáticos de Amazon), se avisa en el registro
--   · bb_estado.dia_bajadas    cuántas veces ha bajado hoy (freno a las guerras de precio)
--   · bb_config                los tres blindajes nuevos, ajustables: bajadas máximas al día por producto, bajada máxima del día (% sobre el precio más alto
--                              de hoy) y stock por debajo del cual no se baja; y cuántos precios como mucho se mandan por pasada
-- ============================================================================

ALTER TABLE public.bb_estado
  ADD COLUMN IF NOT EXISTS prioridad      SMALLINT NOT NULL DEFAULT 2,
  ADD COLUMN IF NOT EXISTS stock          INTEGER,
  ADD COLUMN IF NOT EXISTS precio_enviado NUMERIC(12,2),
  ADD COLUMN IF NOT EXISTS enviado_at     TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS dia_bajadas    INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS precio_origen  TEXT;

CREATE INDEX IF NOT EXISTS bb_estado_cola_idx ON public.bb_estado (connection_id, prioridad, proxima_at);

ALTER TABLE public.bb_config
  ADD COLUMN IF NOT EXISTS max_bajadas_dia    INTEGER NOT NULL DEFAULT 6,
  ADD COLUMN IF NOT EXISTS bajada_max_dia_pct NUMERIC(6,2) NOT NULL DEFAULT 25,
  ADD COLUMN IF NOT EXISTS stock_minimo       INTEGER NOT NULL DEFAULT 2,
  ADD COLUMN IF NOT EXISTS max_cambios_pasada INTEGER NOT NULL DEFAULT 150;

-- Los dinámicos que ya existen pasan delante desde ya
UPDATE public.bb_estado e SET prioridad = 1
FROM public.bb_productos p
WHERE p.connection_id = e.connection_id AND p.marketplace_id = e.marketplace_id AND p.sku = e.sku AND p.dinamico;

SELECT
  EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'bb_estado' AND column_name = 'prioridad') AS prioridad,
  EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'bb_config' AND column_name = 'max_bajadas_dia') AS blindaje;
