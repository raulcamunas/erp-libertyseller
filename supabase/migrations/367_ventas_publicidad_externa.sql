-- ============================================================================
-- 367 · SELLERBOARD PROPIO: LA PUBLICIDAD POR PRODUCTO DE LOS MESES PASADOS, TRAÍDA DE SELLERBOARD (30 nov 2026)
-- ============================================================================
--   Amazon Ads solo da el informe por producto de los últimos ~90 días: de antes, el ERP solo tiene las FACTURAS (cuánto se cobró y qué día, sin producto),
--   así que la publicidad salía de golpe el día de la factura y sin repartir por producto. Para los clientes que tienen Sellerboard se trae de allí la publicidad
--   REAL por producto y mes (repartida por días según lo vendido) y se guarda aquí, aparte de `ventas_dia` (la relectura del historial no la borra).
--   El panel (lib/ventas/panel-servidor.ts): en los días que tienen estos datos usa ESTOS y no los de las facturas; después, los del ERP.
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.ventas_publicidad_externa (
  connection_id  UUID NOT NULL,
  dia            DATE NOT NULL,
  marketplace_id TEXT NOT NULL,
  sku            TEXT NOT NULL,          -- '' = gasto de la cuenta sin producto
  publicidad     NUMERIC(12,2) NOT NULL DEFAULT 0,
  ventas_ppc     NUMERIC(12,2) NOT NULL DEFAULT 0,
  unidades_ppc   NUMERIC(10,2) NOT NULL DEFAULT 0,
  origen         TEXT NOT NULL DEFAULT 'sellerboard',
  importado_en   TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (connection_id, dia, marketplace_id, sku)
);
ALTER TABLE public.ventas_publicidad_externa ENABLE ROW LEVEL SECURITY;

SELECT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'ventas_publicidad_externa') AS tabla;
