-- ============================================================================
-- 364 · SELLERBOARD PROPIO: LO QUE AMAZON NO RECIBIÓ DE LOS ENVÍOS (30 nov 2026)
-- ============================================================================
--   Sellerboard resta el coste de las unidades que se mandaron a Amazon y no llegaron a recibirse («Missing from inbound»; Portico, oct 2026: −506 $).
--   El ERP lo lee de los envíos CERRADOS (lib/ventas/lectura-servidor.ts → pasoEntrantes): por envío y SKU, enviadas y recibidas, con el día de cierre.
--   El panel resta (enviadas − recibidas) × coste ese día, dentro de «Coste de los productos». Lo que Amazon reembolsa por ellas ya iba en «Ajustes».
--   La primera vez mira 400 días atrás (por semanas); después, lo de cada día.
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.ventas_entrantes (
  connection_id  UUID NOT NULL,
  envio          TEXT NOT NULL,
  sku            TEXT NOT NULL,
  marketplace_id TEXT,
  enviadas       INTEGER NOT NULL DEFAULT 0,
  recibidas      INTEGER NOT NULL DEFAULT 0,
  estado         TEXT,
  cerrado_dia    DATE NOT NULL,
  actualizado_en TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (connection_id, envio, sku)
);
CREATE INDEX IF NOT EXISTS ventas_entrantes_dia ON public.ventas_entrantes (connection_id, cerrado_dia);
ALTER TABLE public.ventas_entrantes ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.ventas_cuentas
  ADD COLUMN IF NOT EXISTS entrantes_leido_hasta DATE,
  ADD COLUMN IF NOT EXISTS entrantes_leido_at    TIMESTAMPTZ;

SELECT
  EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'ventas_entrantes') AS tabla,
  EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'ventas_cuentas' AND column_name = 'entrantes_leido_hasta') AS columnas;
