-- ============================================================================
-- 358 · BUY BOX: MOTOR DE PRECIOS DINÁMICOS PROPIO (28 nov 2026)
-- ============================================================================
-- Sustituye a los precios automáticos de Amazon. Por cuenta de Amazon (conexión):
--   · bb_config        el motor de la cuenta: si se vigila, si escribe o solo simula, y las reglas por defecto (margen mínimo, pasos, esperas…)
--   · bb_productos     lo que decide una persona por SKU y país: dinámico sí/no, estrategia, suelo, techo (a mano o automáticos) y coste propio
--   · bb_estado        la ÚLTIMA lectura de cada SKU y país (una fila, se sobrescribe): quién tiene la Buy Box, a qué precio, las ofertas, el FOEP,
--                      las comisiones, el suelo y el techo calculados, los márgenes y la última decisión del motor. No crece.
--   · bb_eventos       el registro: cuándo ganamos o perdemos la Buy Box y por qué, cada cambio de precio (o simulado), cada fallo. Crece: se purga a 90 días.
--   · bb_competidores  el patrón de cada vendedor rival por cuenta y país: dónde aparece, cuántas veces tiene la Buy Box, su canal, cómo se mueve.
--   · bb_serie_dia     una fila por SKU, país y día con el % de Buy Box y los precios del día (para la evolución). Se escribe al cambiar de día.
-- Todo cerrado al navegador (RLS sin políticas de escritura): lo lee y escribe el servidor con service_role tras comprobar la casilla «buybox».
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.bb_config (
  connection_id          UUID PRIMARY KEY REFERENCES public.amazon_connections(id) ON DELETE CASCADE,
  vigilar                BOOLEAN NOT NULL DEFAULT false,
  modo                   TEXT NOT NULL DEFAULT 'activo' CHECK (modo IN ('activo', 'simulacion')),
  margen_min_pct         NUMERIC(6,2) NOT NULL DEFAULT 10,
  techo_extra_pct        NUMERIC(6,2) NOT NULL DEFAULT 25,
  paso_bajada            NUMERIC(10,2) NOT NULL DEFAULT 0.01,
  paso_subida_pct        NUMERIC(6,2) NOT NULL DEFAULT 2,
  max_cambio_pct         NUMERIC(6,2) NOT NULL DEFAULT 15,
  espera_cambio_min      INTEGER NOT NULL DEFAULT 10,
  espera_subida_min      INTEGER NOT NULL DEFAULT 45,
  si_no_alcanza          TEXT NOT NULL DEFAULT 'mantener' CHECK (si_no_alcanza IN ('mantener', 'suelo')),
  ventaja_prime_pct      NUMERIC(6,2) NOT NULL DEFAULT 0,
  no_competir_amazon     BOOLEAN NOT NULL DEFAULT true,
  vendedores_ignorados   TEXT[] NOT NULL DEFAULT '{}',
  vendedores_amazon      TEXT[] NOT NULL DEFAULT '{}',
  comisiones_con_iva     BOOLEAN NOT NULL DEFAULT false,
  envio_fbm              NUMERIC(10,2),
  iva_por_pais           BOOLEAN NOT NULL DEFAULT true,
  lectura_disputados_min INTEGER NOT NULL DEFAULT 5,
  lectura_ganados_min    INTEGER NOT NULL DEFAULT 15,
  lectura_resto_min      INTEGER NOT NULL DEFAULT 60,
  lectura_sin_stock_min  INTEGER NOT NULL DEFAULT 360,
  mercados               TEXT[] NOT NULL DEFAULT '{}',
  updated_at             TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_by             UUID REFERENCES public.profiles(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS public.bb_productos (
  connection_id   UUID NOT NULL REFERENCES public.amazon_connections(id) ON DELETE CASCADE,
  marketplace_id  TEXT NOT NULL,
  sku             TEXT NOT NULL,
  dinamico        BOOLEAN NOT NULL DEFAULT false,
  estrategia      TEXT NOT NULL DEFAULT 'ganar' CHECK (estrategia IN ('ganar', 'agresiva', 'igualar', 'solo_subir', 'margen')),
  suelo           NUMERIC(12,2),
  techo           NUMERIC(12,2),
  suelo_auto      BOOLEAN NOT NULL DEFAULT true,
  techo_auto      BOOLEAN NOT NULL DEFAULT true,
  margen_min_pct  NUMERIC(6,2),
  coste           NUMERIC(12,2),
  notas           TEXT,
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_by      UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  PRIMARY KEY (connection_id, marketplace_id, sku)
);
CREATE INDEX IF NOT EXISTS bb_productos_dinamicos_idx ON public.bb_productos (connection_id) WHERE dinamico;

CREATE TABLE IF NOT EXISTS public.bb_estado (
  connection_id        UUID NOT NULL REFERENCES public.amazon_connections(id) ON DELETE CASCADE,
  marketplace_id       TEXT NOT NULL,
  sku                  TEXT NOT NULL,
  asin                 TEXT,
  moneda               TEXT,
  precio_nuestro       NUMERIC(12,2),
  envio_nuestro        NUMERIC(12,2),
  canal_nuestro        TEXT,
  hay_oferta           BOOLEAN,
  buybox               TEXT,
  precio_buybox        NUMERIC(12,2),
  envio_buybox         NUMERIC(12,2),
  canal_buybox         TEXT,
  vendedor_buybox      TEXT,
  competidores         INTEGER,
  competidores_prime   INTEGER,
  precio_min_rival     NUMERIC(12,2),
  amazon_vende         TEXT,
  ofertas              JSONB,
  foep                 NUMERIC(12,2),
  foep_estado          TEXT,
  foep_at              TIMESTAMPTZ,
  fee_ref_pct          NUMERIC(8,5),
  fee_fba              NUMERIC(10,2),
  fee_fba_si_fba       NUMERIC(10,2),
  fee_otras            NUMERIC(10,2),
  fees_at              TIMESTAMPTZ,
  suelo_calc           NUMERIC(12,2),
  techo_calc           NUMERIC(12,2),
  precio_ganar         NUMERIC(12,2),
  margen_actual        NUMERIC(12,2),
  margen_actual_pct    NUMERIC(8,2),
  margen_ganar         NUMERIC(12,2),
  margen_ganar_pct     NUMERIC(8,2),
  decision             TEXT,
  precio_objetivo      NUMERIC(12,2),
  motivo               TEXT,
  leido_at             TIMESTAMPTZ,
  proxima_at           TIMESTAMPTZ NOT NULL DEFAULT now(),
  cambiado_at          TIMESTAMPTZ,
  subido_at            TIMESTAMPTZ,
  buybox_desde         TIMESTAMPTZ,
  dia                  DATE,
  dia_lecturas         INTEGER NOT NULL DEFAULT 0,
  dia_ganadas          INTEGER NOT NULL DEFAULT 0,
  dia_precio_min       NUMERIC(12,2),
  dia_precio_max       NUMERIC(12,2),
  dia_buybox_min       NUMERIC(12,2),
  dia_buybox_max       NUMERIC(12,2),
  buybox_max_30        NUMERIC(12,2),
  error                TEXT,
  PRIMARY KEY (connection_id, marketplace_id, sku)
);
CREATE INDEX IF NOT EXISTS bb_estado_proxima_idx ON public.bb_estado (connection_id, proxima_at);

CREATE TABLE IF NOT EXISTS public.bb_eventos (
  id              BIGSERIAL PRIMARY KEY,
  connection_id   UUID NOT NULL REFERENCES public.amazon_connections(id) ON DELETE CASCADE,
  marketplace_id  TEXT NOT NULL,
  sku             TEXT NOT NULL,
  asin            TEXT,
  tipo            TEXT NOT NULL CHECK (tipo IN ('gana', 'pierde', 'precio', 'simulado', 'fallo', 'aviso', 'competidor_entra', 'competidor_sale', 'manual')),
  precio_antes    NUMERIC(12,2),
  precio_despues  NUMERIC(12,2),
  precio_buybox   NUMERIC(12,2),
  vendedor        TEXT,
  canal           TEXT,
  motivo          TEXT,
  usuario         UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  at              TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS bb_eventos_conexion_idx ON public.bb_eventos (connection_id, at DESC);
CREATE INDEX IF NOT EXISTS bb_eventos_sku_idx ON public.bb_eventos (connection_id, sku, at DESC);

CREATE TABLE IF NOT EXISTS public.bb_competidores (
  connection_id   UUID NOT NULL REFERENCES public.amazon_connections(id) ON DELETE CASCADE,
  marketplace_id  TEXT NOT NULL,
  vendedor        TEXT NOT NULL,
  lecturas        INTEGER NOT NULL DEFAULT 0,
  buybox_veces    INTEGER NOT NULL DEFAULT 0,
  fba_veces       INTEGER NOT NULL DEFAULT 0,
  fbm_veces       INTEGER NOT NULL DEFAULT 0,
  por_debajo      INTEGER NOT NULL DEFAULT 0,
  suma_diff_pct   NUMERIC(14,4) NOT NULL DEFAULT 0,
  bajadas         INTEGER NOT NULL DEFAULT 0,
  subidas         INTEGER NOT NULL DEFAULT 0,
  reacciones      INTEGER NOT NULL DEFAULT 0,
  skus            TEXT[] NOT NULL DEFAULT '{}',
  horas           INTEGER[] NOT NULL DEFAULT '{0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0}',
  primera_vez     TIMESTAMPTZ NOT NULL DEFAULT now(),
  ultima_vez      TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (connection_id, marketplace_id, vendedor)
);

CREATE TABLE IF NOT EXISTS public.bb_serie_dia (
  connection_id   UUID NOT NULL REFERENCES public.amazon_connections(id) ON DELETE CASCADE,
  marketplace_id  TEXT NOT NULL,
  sku             TEXT NOT NULL,
  dia             DATE NOT NULL,
  lecturas        INTEGER NOT NULL DEFAULT 0,
  ganadas         INTEGER NOT NULL DEFAULT 0,
  precio_min      NUMERIC(12,2),
  precio_max      NUMERIC(12,2),
  buybox_min      NUMERIC(12,2),
  buybox_max      NUMERIC(12,2),
  PRIMARY KEY (connection_id, marketplace_id, sku, dia)
);
CREATE INDEX IF NOT EXISTS bb_serie_dia_conexion_idx ON public.bb_serie_dia (connection_id, dia DESC);

ALTER TABLE public.bb_config ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bb_productos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bb_estado ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bb_eventos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bb_competidores ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bb_serie_dia ENABLE ROW LEVEL SECURITY;

-- El % de Buy Box por día de unas conexiones (la evolución del panel): una lectura, no miles de filas al navegador
CREATE OR REPLACE FUNCTION public.bb_evolucion(p_conexiones UUID[], p_dias INTEGER DEFAULT 30)
RETURNS TABLE (dia DATE, marketplace_id TEXT, lecturas BIGINT, ganadas BIGINT, skus BIGINT)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT s.dia, s.marketplace_id, sum(s.lecturas), sum(s.ganadas), count(*)
  FROM public.bb_serie_dia s
  WHERE s.connection_id = ANY(p_conexiones) AND s.dia >= (current_date - p_dias)
  GROUP BY 1, 2 ORDER BY 1
$$;
REVOKE ALL ON FUNCTION public.bb_evolucion(UUID[], INTEGER) FROM PUBLIC, anon, authenticated;

-- COMPROBACIÓN · seis tablas y la función
SELECT
  (SELECT count(*) FROM information_schema.tables WHERE table_schema = 'public' AND table_name IN ('bb_config', 'bb_productos', 'bb_estado', 'bb_eventos', 'bb_competidores', 'bb_serie_dia')) AS tablas_6,
  EXISTS (SELECT 1 FROM pg_proc WHERE proname = 'bb_evolucion') AS funcion;
