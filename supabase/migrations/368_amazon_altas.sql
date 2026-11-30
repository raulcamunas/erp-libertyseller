-- ============================================================================
-- 368 · EL ALTA DEL CLIENTE POR ENLACE (30 nov 2026)
-- ============================================================================
--   Un enlace (/alta/<token>) que se le manda al cliente para que él mismo nos dé acceso a su TIENDA (Seller Central, SP-API) y a su PUBLICIDAD
--   (Amazon Ads), paso a paso. La página detecta sola cuándo ha terminado cada paso y pasa al siguiente.
--   · Uno por cliente y región: volver a pedirlo devuelve el mismo mientras siga vivo (30 días).
--   · tienda_en / publicidad_en: cuándo se vio por primera vez cada acceso (y se avisó al equipo en #notificaciones-erp).
--   · Solo lo lee y lo escribe el servidor (sin políticas: nadie más la toca).
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.amazon_altas (
  id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  token              TEXT NOT NULL UNIQUE,
  client_id          UUID NOT NULL REFERENCES public.amazon_clients(id) ON DELETE CASCADE,
  region             TEXT NOT NULL DEFAULT 'eu' CHECK (region IN ('eu', 'na', 'fe')),
  activo             BOOLEAN NOT NULL DEFAULT true,
  creado_por         UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  creado_en          TIMESTAMPTZ NOT NULL DEFAULT now(),
  caduca_en          TIMESTAMPTZ NOT NULL DEFAULT (now() + interval '30 days'),
  visto_en           TIMESTAMPTZ,
  tienda_en          TIMESTAMPTZ,
  publicidad_en      TIMESTAMPTZ,
  publicidad_omitida BOOLEAN NOT NULL DEFAULT false,
  completado_en      TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS amazon_altas_cliente ON public.amazon_altas (client_id, activo);

ALTER TABLE public.amazon_altas ENABLE ROW LEVEL SECURITY;

SELECT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'amazon_altas') AS amazon_altas;
