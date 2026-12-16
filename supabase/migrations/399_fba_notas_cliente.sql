-- ============================================================================
-- 399 · REMESAS A FBA: ANOTACIONES DE CADA CLIENTE (pestaña «Ficha»)
-- ============================================================================
--
-- 16 dic 2026, Raúl: «haz un apartado por cliente para poder poner tiempos de envío y anotaciones y cosas».
-- Los tiempos ya existen (fba_alertas_config: preparación, transporte, recepción y margen, migraciones 267 y 291).
-- Esto añade las ANOTACIONES: notas internas de la agencia sobre el cliente («envía solo los martes», «las cajas
-- de 60×40», «avisar a Juan antes de mandar»…). Cada una con su autor y su fecha; las fijadas salen arriba y en «Hoy».
--
-- Solo las ve y escribe la agencia (el cliente de fuera no). Lo escribe el servidor con la clave de servicio:
-- RLS activado y sin permisos para authenticated/anon (como la 267 y la 316).
--
-- El código funciona SIN esta migración: la Ficha dice que falta lanzarla y no deja escribir.
-- Se lanza en el editor SQL de Supabase. IDEMPOTENTE. Al final sale una fila con comprobaciones: todas true.
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.fba_notas_cliente (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id   UUID NOT NULL REFERENCES public.amazon_clients(id) ON DELETE CASCADE,
  texto       TEXT NOT NULL CHECK (char_length(btrim(texto)) BETWEEN 1 AND 4000),
  fijada      BOOLEAN NOT NULL DEFAULT false,
  autor_id    UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  creada_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  editada_at  TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_fba_notas_cliente ON public.fba_notas_cliente (client_id, fijada DESC, creada_at DESC);

COMMENT ON TABLE public.fba_notas_cliente IS 'Anotaciones internas de la agencia sobre un cliente de Remesas a FBA (pestaña Ficha). Solo agencia.';

ALTER TABLE public.fba_notas_cliente ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.fba_notas_cliente FROM authenticated, anon;

SELECT
  EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'fba_notas_cliente') AS tiene_la_tabla,
  (SELECT relrowsecurity FROM pg_class WHERE oid = 'public.fba_notas_cliente'::regclass) AS tiene_rls,
  EXISTS (SELECT 1 FROM pg_indexes WHERE schemaname = 'public' AND indexname = 'idx_fba_notas_cliente') AS tiene_el_indice;
