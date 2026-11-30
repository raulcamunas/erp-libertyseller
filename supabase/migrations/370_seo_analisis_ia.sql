-- ============================================================================
-- 370 · SEO: EL ANÁLISIS CON IA DE CADA PRODUCTO (30 nov 2026)
-- ============================================================================
--   La IA lee una vez las búsquedas de Brand Analytics de cada producto sabiendo qué es (su ficha) y deja:
--   · cada búsqueda clasificada: del producto, genérica, de OTRO producto («la cuenta juego de mesa» para Nippon) o de otra marca, con el nombre ajeno;
--   · cada palabra con su color para el editor de ficha (verde: ponerla; amarillo: floja; rojo: no puede ir).
--   Las búsquedas ajenas valen solo para ESE producto; los nombres de marcas y productos de otros pasan a seo_marcas (origen 'ia').
--   Se repite solo si cambian las búsquedas o el título, o pasan 21 días. Solo la lee y la escribe el servidor.
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.seo_analisis_ia (
  connection_id  UUID NOT NULL,
  marketplace_id TEXT NOT NULL,
  asin           TEXT NOT NULL,
  huella         TEXT NOT NULL,
  busquedas      JSONB NOT NULL DEFAULT '[]',
  palabras       JSONB NOT NULL DEFAULT '{}',
  modelo         TEXT,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (connection_id, marketplace_id, asin)
);
ALTER TABLE public.seo_analisis_ia ENABLE ROW LEVEL SECURITY;

SELECT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'seo_analisis_ia') AS seo_analisis_ia;
