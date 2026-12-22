-- ============================================================================
-- 406 · REMESAS A FBA: LA CAJA DE SERIE DE CADA PRODUCTO (pestaña «Múltiplos»)
-- ============================================================================
--
-- 22 dic 2026, Raúl: «¿cómo podemos hacer en clientes que ya tienen cajas preconfiguradas?» y «que salgan solas al pasar a
-- encajando». Hay clientes (Abril Store) que tienen en Seller Central una plantilla de embalaje por producto: CB-01 va siempre
-- en cajas de 24, de 50 × 40 × 50 cm y 7 kg. Las unidades por caja ya las guarda el ERP (el múltiplo, fba_reposicion_sku.
-- unidades_caja, o el de todo el catálogo); aquí van las MEDIDAS y el PESO de esa caja llena. Con las dos cosas, al pasar el
-- envío a «Encajando» las cajas salen hechas (lib/fba/cajas-de-serie.ts) y nadie reparte unidades a mano.
--
-- Amazon no publica las plantillas de embalaje por la API: se copian una vez de Seller Central.
--
-- Solo la agencia. Lo escribe el servidor con la clave de servicio: RLS activado y sin permisos para authenticated/anon (como la 405).
-- El código funciona SIN esta migración: la pestaña dice que falta lanzarla y el encaje sigue como siempre.
-- Se lanza en el editor SQL de Supabase. IDEMPOTENTE. Al final sale una fila con comprobaciones: todas true.
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.fba_caja_sku (
  client_id        UUID NOT NULL REFERENCES public.amazon_clients(id) ON DELETE CASCADE,
  sku              TEXT NOT NULL,
  largo_cm         NUMERIC(6,1) NOT NULL CHECK (largo_cm > 0 AND largo_cm <= 300),
  ancho_cm         NUMERIC(6,1) NOT NULL CHECK (ancho_cm > 0 AND ancho_cm <= 300),
  alto_cm          NUMERIC(6,1) NOT NULL CHECK (alto_cm > 0 AND alto_cm <= 300),
  peso_kg          NUMERIC(7,2) NOT NULL CHECK (peso_kg > 0 AND peso_kg <= 1000),
  actualizado_por  UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (client_id, sku)
);

COMMENT ON TABLE public.fba_caja_sku IS 'Caja de serie de cada producto de Remesas a FBA (pestaña Múltiplos): medidas y peso de la caja llena. Las unidades por caja son el múltiplo (fba_reposicion_sku.unidades_caja). Solo agencia.';

ALTER TABLE public.fba_caja_sku ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.fba_caja_sku FROM authenticated, anon;

SELECT
  EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'fba_caja_sku') AS tiene_la_tabla,
  (SELECT relrowsecurity FROM pg_class WHERE oid = 'public.fba_caja_sku'::regclass) AS tiene_rls;
