-- 381 · BUY BOX: EL PRECIO AUTOMÁTICO DE AMAZON DE CADA PRODUCTO, Y QUITARLO PARA PASARLO AL MOTOR (9 dic 2026)
--
--   · bb_estado.regla_amazon*      la regla de «Automatizar precios» de Amazon en la que está cada oferta (por país), leída una vez al
--                                  día con la API de anuncios. null = ninguna. regla_amazon_at = cuándo se leyó (null = sin leer).
--   · bb_productos.regla_quitada*  la regla que el ERP le quitó para pasarlo al motor, con los límites que tenía (Amazon los exige para
--                                  volver a meterlo): así se puede devolver.
--   · bb_productos.regla_quitando_desde  se ha pedido a Amazon que la quite y aún no lo ha confirmado: el dinámico se enciende cuando
--                                  una lectura confirma que ya no está (Amazon lo aplica con retraso).
--
-- Sin esta migración todo sigue igual: el botón dice que falta y no se lee nada.

ALTER TABLE public.bb_estado
  ADD COLUMN IF NOT EXISTS regla_amazon      TEXT,
  ADD COLUMN IF NOT EXISTS regla_amazon_b2b  TEXT,
  ADD COLUMN IF NOT EXISTS regla_amazon_at   TIMESTAMPTZ;

ALTER TABLE public.bb_productos
  ADD COLUMN IF NOT EXISTS regla_quitada         TEXT,
  ADD COLUMN IF NOT EXISTS regla_quitada_min     NUMERIC(12,2),
  ADD COLUMN IF NOT EXISTS regla_quitada_max     NUMERIC(12,2),
  ADD COLUMN IF NOT EXISTS regla_quitada_at      TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS regla_quitando_desde  TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS regla_intentos        SMALLINT NOT NULL DEFAULT 0;

-- Lo que toca leer primero (lo nunca leído, luego lo más antiguo)
CREATE INDEX IF NOT EXISTS bb_estado_regla_amazon_idx ON public.bb_estado (connection_id, marketplace_id, regla_amazon_at NULLS FIRST);
-- Los que esperan a que Amazon confirme (pocos)
CREATE INDEX IF NOT EXISTS bb_productos_quitando_idx ON public.bb_productos (connection_id) WHERE regla_quitando_desde IS NOT NULL;
