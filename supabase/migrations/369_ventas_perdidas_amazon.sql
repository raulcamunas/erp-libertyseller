-- ============================================================================
-- 369 · SELLERBOARD PROPIO: LO QUE AMAZON PIERDE, COMO SELLERBOARD (30 nov 2026)
-- ============================================================================
--   Unidades que cuestan su coste sin venderse, sacadas de los AJUSTES de Amazon (no de los envíos): perdidas o dañadas en el almacén, faltantes de
--   entrada y devoluciones que no volvieron (Amazon las reembolsa); y en negativo las que aparecen después (clawback). Es lo que hace Sellerboard
--   («Missing from inbound» + «Cost of missing returns»): comprobado al céntimo con Creative Toys en noviembre.
--   Sustituye a contar lo que falta en cada envío cerrado (migración 364): eso cargaba de golpe envíos que Amazon aún estaba conciliando.
-- ============================================================================

ALTER TABLE public.ventas_dia ADD COLUMN IF NOT EXISTS perdidas NUMERIC(10,2) NOT NULL DEFAULT 0;

SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'ventas_dia' AND column_name = 'perdidas') AS perdidas;
