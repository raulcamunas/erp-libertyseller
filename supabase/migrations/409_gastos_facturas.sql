-- 409 · LAS FACTURAS DE LOS GASTOS Y EL REPASO DIARIO DEL BANCO (Raúl, 28 dic 2026)
--
-- Cada día, por la mañana, el ERP:
--   1. repasa los movimientos del banco sin categorizar (lo mismo que el botón «Repasar sin casar» de Bancos), y
--   2. busca en el Gmail de business@ las facturas en PDF de los proveedores (Sellerboard, Google, Rinkel, Claude, recibos de Stripe…)
--      y las adjunta al gasto que les toca en Zoho.
-- Aquí queda lo que se ha hecho con cada correo (para no leerlo ni adjuntarlo dos veces) y las facturas subidas a mano.
-- La lee y la escribe el servidor (service role, /api/facturacion/gastos y el cron): sin políticas para nadie más.

CREATE TABLE IF NOT EXISTS public.gastos_facturas (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  origen         TEXT NOT NULL CHECK (origen IN ('gmail', 'manual')),
  gmail_id       TEXT UNIQUE,
  adjunto_nombre TEXT NOT NULL,
  adjunto_parte  TEXT,
  proveedor      TEXT,
  asunto         TEXT,
  fecha          DATE,
  importe        NUMERIC(14, 2),
  moneda         TEXT,
  -- adjuntada = ya está en el gasto de Zoho · sin_gasto = aún no hay un gasto que encaje · revisar = varios encajan, decide una persona
  -- descartada = no es una factura de un gasto nuestro
  estado         TEXT NOT NULL CHECK (estado IN ('adjuntada', 'sin_gasto', 'revisar', 'descartada')),
  motivo         TEXT,
  expense_id     TEXT,
  gasto_texto    TEXT,
  subido_por     UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  creado_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  actualizado_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS gastos_facturas_expense_idx ON public.gastos_facturas (expense_id);
CREATE INDEX IF NOT EXISTS gastos_facturas_estado_fecha_idx ON public.gastos_facturas (estado, fecha DESC);

ALTER TABLE public.gastos_facturas ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.gastos_facturas FROM anon, authenticated;

-- El reloj del cron nuevo: una vez al día (la ruta solo trabaja de 8 a 21 h de España)
INSERT INTO public.cron_config (tarea, cada_minutos, activo)
VALUES ('contabilidad-diaria', 1440, true)
ON CONFLICT (tarea) DO UPDATE
  SET cada_minutos = EXCLUDED.cada_minutos,
      activo = EXCLUDED.activo,
      actualizado_at = NOW();

-- Comprobación: las dos columnas tienen que decir «true»
SELECT
  to_regclass('public.gastos_facturas') IS NOT NULL AS la_tabla_existe,
  EXISTS (SELECT 1 FROM public.cron_config WHERE tarea = 'contabilidad-diaria' AND activo) AS el_reloj_esta_puesto;
