-- 377 · INFORMES CLIENTES · CONFIGURACIÓN (7 dic 2026)
--
-- Raúl: «no puede ser lo mismo un informe de marca privada que uno de arbitraje o reventa». Cada cliente tiene su configuración de informes:
--   · enfoque: 'marca_propia' (SEO, PPC, BSR, mercado y competencia) · 'reventa' (Buy Box, precios y stock) · 'mixto' (todo) · NULL = el modelo de
--     negocio de la cuenta (amazon_clients.modelo_negocio: marca_propia / arbitraje / mix)
--   · qué informes recibe (semanal, quincenal, mensual) y si recibe alguno (activo)
-- Y desde qué buzón salen los correos de los informes (informes_ajustes, una sola fila): informes@libertyseller.es, envíe quien envíe.
-- Todo se lee y escribe con la clave de servicio.

CREATE TABLE IF NOT EXISTS public.informes_config (
  amazon_client_id UUID PRIMARY KEY REFERENCES public.amazon_clients(id) ON DELETE CASCADE,
  enfoque          TEXT CHECK (enfoque IN ('marca_propia', 'reventa', 'mixto')),
  activo           BOOLEAN NOT NULL DEFAULT TRUE,
  semanal          BOOLEAN NOT NULL DEFAULT TRUE,
  quincenal        BOOLEAN NOT NULL DEFAULT TRUE,
  mensual          BOOLEAN NOT NULL DEFAULT TRUE,
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_by       UUID REFERENCES public.profiles(id) ON DELETE SET NULL
);
ALTER TABLE public.informes_config ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.informes_ajustes (
  id          SMALLINT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  buzon_envio UUID REFERENCES public.correo_buzones(id) ON DELETE SET NULL,
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_by  UUID REFERENCES public.profiles(id) ON DELETE SET NULL
);
INSERT INTO public.informes_ajustes (id) VALUES (1) ON CONFLICT (id) DO NOTHING;
ALTER TABLE public.informes_ajustes ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF to_regclass('public.informes_config') IS NOT NULL AND to_regclass('public.informes_ajustes') IS NOT NULL THEN
    RAISE NOTICE '377 OK · informes_config e informes_ajustes creadas';
  ELSE
    RAISE EXCEPTION '377 no ha entrado entera';
  END IF;
END $$;
