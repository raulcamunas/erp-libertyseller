-- 375 · INFORMES CLIENTES (4 dic 2026)
--
-- La app «Informes Clientes» de Gestión de cuentas: el calendario de informes, el editor del informe y del correo, y que el cliente vea sus informes
-- dentro del ERP con su propia cuenta.
--
--   · cuentas_informes.version     1 = el informe de antes (lib/cuentas/informe.ts) · 2 = el nuevo (lib/informes-cliente/*)
--   · cuentas_informes.ediciones   lo que cambia el gestor encima de las cifras: titular, «Cómo ha ido», secciones quitadas, textos del trabajo,
--                                  lo hecho fuera del ERP y su nota. Las cifras (datos) no se tocan.
--   · cuentas_informes.correo      el correo que escribe el gestor: para, asunto, saludo, texto y firma
--   · cuentas_informes.publicado_at  cuándo se publicó para el cliente (estado 'enviado' = publicado; el correo es opcional)
--   · informes_accesos             qué clientes (amazon_clients) ve cada usuario con rol 'cliente' en «Mis informes». Se lee con la clave de servicio.

ALTER TABLE public.cuentas_informes ADD COLUMN IF NOT EXISTS version SMALLINT NOT NULL DEFAULT 1;
ALTER TABLE public.cuentas_informes ADD COLUMN IF NOT EXISTS ediciones JSONB NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE public.cuentas_informes ADD COLUMN IF NOT EXISTS correo JSONB NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE public.cuentas_informes ADD COLUMN IF NOT EXISTS publicado_at TIMESTAMPTZ;
ALTER TABLE public.cuentas_informes ADD COLUMN IF NOT EXISTS publicado_por UUID REFERENCES public.profiles(id) ON DELETE SET NULL;

-- Los informes que ya se enviaron cuentan como publicados
UPDATE public.cuentas_informes SET publicado_at = enviado_at WHERE estado = 'enviado' AND publicado_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_cuentas_informes_hasta ON public.cuentas_informes (hasta DESC);

CREATE TABLE IF NOT EXISTS public.informes_accesos (
  user_id    UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  client_id  UUID NOT NULL REFERENCES public.amazon_clients(id) ON DELETE CASCADE,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, client_id)
);
COMMENT ON TABLE public.informes_accesos IS 'Qué clientes de amazon_clients ve cada usuario con rol cliente en «Mis informes» (solo lo publicado). Se lee y escribe con la clave de servicio.';
ALTER TABLE public.informes_accesos ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF to_regclass('public.informes_accesos') IS NOT NULL
     AND EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'cuentas_informes' AND column_name = 'ediciones') THEN
    RAISE NOTICE '375 OK · cuentas_informes con version, ediciones, correo y publicado_at · tabla informes_accesos creada';
  ELSE
    RAISE EXCEPTION '375 no ha entrado entera';
  END IF;
END $$;
