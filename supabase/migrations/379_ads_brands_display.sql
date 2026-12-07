-- 379 · AMAZON ADS · SPONSORED BRANDS Y SPONSORED DISPLAY, SOLO LECTURA (7 dic 2026)
--
-- Raúl: que el módulo de PPC trabaje también Brands y Display. Fase 1: leerlas y enseñarlas en Campañas (agrupadas por tipo dentro de cada producto),
-- con sus palabras clave, segmentaciones y términos de búsqueda. NO se escribe nada en Amazon.
--
-- Van en tablas APARTE de las de Products (ads_rendimiento_diario, ads_objetivos_diario) a propósito: el motor y el agente PPC leen esas, y meter ahí
-- campañas de Brands o Display les haría tocar campañas que todavía no saben tratar (presupuestos, freno, pausas por stock…).
--
-- Brands y Display atribuyen las ventas a 14 días (Products, a 7). En Display se guardan solo las ventas que vienen de un clic.

DO $$
BEGIN
  IF to_regclass('public.ads_profiles') IS NULL THEN
    RAISE EXCEPTION 'Falta public.ads_profiles: lanza antes 148_ads_api.sql.';
  END IF;
END $$;

-- El estado de la lectura de cada cuenta (igual que ads_sincronizacion, pero de Brands y Display)
CREATE TABLE IF NOT EXISTS public.ads_sbsd_sincronizacion (
  perfil_id    UUID PRIMARY KEY REFERENCES public.ads_profiles(id) ON DELETE CASCADE,
  estado       TEXT NOT NULL DEFAULT 'reposo' CHECK (estado IN ('reposo', 'esperando')),
  informes     JSONB NOT NULL DEFAULT '[]'::jsonb,
  pedido_at    TIMESTAMPTZ,
  ultimo_ok_at TIMESTAMPTZ,
  datos_desde  DATE,
  datos_hasta  DATE,
  error        TEXT,
  intentos     INTEGER NOT NULL DEFAULT 0,
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Por campaña y día
CREATE TABLE IF NOT EXISTS public.ads_sbsd_diario (
  perfil_id      UUID NOT NULL REFERENCES public.ads_profiles(id) ON DELETE CASCADE,
  fecha          DATE NOT NULL,
  campaign_id    TEXT NOT NULL,
  producto       TEXT NOT NULL CHECK (producto IN ('sb', 'sd')),
  nombre         TEXT NOT NULL DEFAULT '',
  estado         TEXT,
  presupuesto    NUMERIC(12,2),
  impresiones    INTEGER NOT NULL DEFAULT 0,
  clics          INTEGER NOT NULL DEFAULT 0,
  gasto          NUMERIC(12,2) NOT NULL DEFAULT 0,
  ventas         NUMERIC(12,2) NOT NULL DEFAULT 0,
  pedidos        INTEGER NOT NULL DEFAULT 0,
  unidades       INTEGER NOT NULL DEFAULT 0,
  -- Compradores nuevos para la marca (Amazon los da en Brands y Display)
  ventas_nuevos  NUMERIC(12,2),
  pedidos_nuevos INTEGER,
  actualizado_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (perfil_id, fecha, campaign_id)
);

-- Por palabra clave o segmentación (producto, categoría, audiencia) y día
CREATE TABLE IF NOT EXISTS public.ads_sbsd_objetivos_diario (
  perfil_id      UUID NOT NULL REFERENCES public.ads_profiles(id) ON DELETE CASCADE,
  fecha          DATE NOT NULL,
  objetivo_id    TEXT NOT NULL,
  producto       TEXT NOT NULL CHECK (producto IN ('sb', 'sd')),
  campaign_id    TEXT NOT NULL,
  ad_group_id    TEXT,
  texto          TEXT NOT NULL DEFAULT '',
  coincidencia   TEXT,
  tipo           TEXT,
  impresiones    INTEGER NOT NULL DEFAULT 0,
  clics          INTEGER NOT NULL DEFAULT 0,
  gasto          NUMERIC(12,2) NOT NULL DEFAULT 0,
  ventas         NUMERIC(12,2) NOT NULL DEFAULT 0,
  pedidos        INTEGER NOT NULL DEFAULT 0,
  unidades       INTEGER NOT NULL DEFAULT 0,
  actualizado_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (perfil_id, fecha, objetivo_id)
);
CREATE INDEX IF NOT EXISTS idx_ads_sbsd_objetivos_campana ON public.ads_sbsd_objetivos_diario (perfil_id, campaign_id, fecha);

-- Los términos de búsqueda de Brands por día (Display no tiene: se segmenta por productos y audiencias)
CREATE TABLE IF NOT EXISTS public.ads_sbsd_terminos_diario (
  perfil_id      UUID NOT NULL REFERENCES public.ads_profiles(id) ON DELETE CASCADE,
  fecha          DATE NOT NULL,
  campaign_id    TEXT NOT NULL,
  keyword_id     TEXT NOT NULL DEFAULT '',
  termino        TEXT NOT NULL,
  ad_group_id    TEXT,
  keyword        TEXT,
  coincidencia   TEXT,
  impresiones    INTEGER NOT NULL DEFAULT 0,
  clics          INTEGER NOT NULL DEFAULT 0,
  gasto          NUMERIC(12,2) NOT NULL DEFAULT 0,
  ventas         NUMERIC(12,2) NOT NULL DEFAULT 0,
  pedidos        INTEGER NOT NULL DEFAULT 0,
  actualizado_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (perfil_id, fecha, campaign_id, keyword_id, termino)
);
CREATE INDEX IF NOT EXISTS idx_ads_sbsd_terminos_campana ON public.ads_sbsd_terminos_diario (perfil_id, campaign_id, fecha);

ALTER TABLE public.ads_sbsd_sincronizacion   ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ads_sbsd_diario           ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ads_sbsd_objetivos_diario ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ads_sbsd_terminos_diario  ENABLE ROW LEVEL SECURITY;

DO $$
DECLARE t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['ads_sbsd_sincronizacion', 'ads_sbsd_diario', 'ads_sbsd_objetivos_diario', 'ads_sbsd_terminos_diario'] LOOP
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = t AND policyname = t || '_lectura_admin') THEN
      EXECUTE format('CREATE POLICY %I ON public.%I FOR SELECT USING (public.is_erp_admin(auth.uid()))', t || '_lectura_admin', t);
    END IF;
  END LOOP;
END $$;

DO $$
BEGIN
  IF (SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = 'public' AND c.relrowsecurity
        AND c.relname IN ('ads_sbsd_sincronizacion', 'ads_sbsd_diario', 'ads_sbsd_objetivos_diario', 'ads_sbsd_terminos_diario')) = 4 THEN
    RAISE NOTICE '379 OK · 4 tablas de Brands y Display creadas';
  ELSE
    RAISE EXCEPTION '379 no ha entrado';
  END IF;
END $$;
