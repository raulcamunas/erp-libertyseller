-- ============================================================================
-- 359 · BUY BOX: EL NOMBRE DE CADA VENDEDOR RIVAL (28 nov 2026)
-- ============================================================================
--   · bb_vendedores   nombre de tienda, valoración y nº de valoraciones de cada ID de vendedor, de Keepa (la API de Amazon solo da el ID).
--                     Una fila por vendedor; se rellena poco a poco desde el cron de Buy Box cuando a Keepa le sobran tokens, y se renueva al mes.
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.bb_vendedores (
  vendedor     TEXT PRIMARY KEY,
  nombre       TEXT,
  valoracion   NUMERIC(5,2),
  valoraciones INTEGER,
  dominio      INTEGER,
  sin_datos    BOOLEAN NOT NULL DEFAULT false,
  leido_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.bb_vendedores ENABLE ROW LEVEL SECURITY;

SELECT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'bb_vendedores') AS tabla;
