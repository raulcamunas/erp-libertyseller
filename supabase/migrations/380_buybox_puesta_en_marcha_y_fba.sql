-- ============================================================================
-- 380 · BUY BOX: PUESTA EN MARCHA, FRENO DE EMERGENCIA Y ESTUDIO «MÁNDALO A FBA» (8 dic 2026)
-- ============================================================================
-- Raúl: «cuando enchufemos una cuenta nueva y pongamos los COGS en el tablero de ventas, que el motor de Buy Box los tenga en cuenta y
-- podamos ponerlo activo con los parámetros para ganar la Buy Box; que el apartado de FBA haga un estudio de ventas de los ASIN y diga
-- "manda esto a FBA porque vas a ganar la Buy Box y vas a ganar X"; y que el motor sea súper blindado».
--
--   · bb_config.auto_dinamico      Los productos que ya tienen coste (Ventas › Productos) y comisiones se ponen en dinámico SOLOS. Los que una
--                                  persona apague no se vuelven a encender (bb_productos.dinamico_por = 'persona').
--   · bb_config.coste_llevar_fba   Lo que cuesta llevar una unidad a Amazon (transporte + preparación), para el estudio de FBA. NULL = 0.
--   · bb_config.cobertura_fba_dias Para cuántos días de venta se propone mandar unidades a FBA.
--   · bb_config.frenado_hasta      FRENO DE EMERGENCIA: si Amazon rechaza muchos precios seguidos, el motor deja de escribir en esa cuenta hasta
--                                  esta hora y lo dice (frenado_motivo). Una persona lo puede quitar antes desde Ajustes.
--   · bb_productos.dinamico_por    Quién encendió o apagó el dinámico: 'auto' (la puesta en marcha) o 'persona'.
--   · bb_trafico / _sync           El informe de Ventas y tráfico de Amazon (30 días, por ASIN hijo) de cada cuenta y país vigilados: visitas,
--                                  sesiones, % de Buy Box, unidades y ventas. Lo pide el cron de Buy Box una vez al día.
--   · bb_mercado                   Lo que dice Keepa del listing (sin cuenta: es del mercado): quién se ha llevado la Buy Box en 30 días (y si
--                                  era FBA), caídas de ranking (≈ pedidos) y «comprados el mes pasado». Solo de los candidatos a FBA y con
--                                  tokens de sobra.
--
-- NO TOCA NI BORRA NADA QUE YA EXISTA. Tablas cerradas al navegador (RLS sin políticas): todo pasa por el servidor.
-- Se lanza A MANO en el editor SQL de Supabase. IDEMPOTENTE: se puede volver a pegar.
-- ============================================================================

ALTER TABLE public.bb_config ADD COLUMN IF NOT EXISTS auto_dinamico BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE public.bb_config ADD COLUMN IF NOT EXISTS coste_llevar_fba NUMERIC(10,2);
ALTER TABLE public.bb_config ADD COLUMN IF NOT EXISTS cobertura_fba_dias INTEGER NOT NULL DEFAULT 45;
ALTER TABLE public.bb_config ADD COLUMN IF NOT EXISTS frenado_hasta TIMESTAMPTZ;
ALTER TABLE public.bb_config ADD COLUMN IF NOT EXISTS frenado_motivo TEXT;

ALTER TABLE public.bb_productos ADD COLUMN IF NOT EXISTS dinamico_por TEXT;
DO $$ BEGIN
  ALTER TABLE public.bb_productos ADD CONSTRAINT bb_productos_dinamico_por_chk CHECK (dinamico_por IS NULL OR dinamico_por IN ('auto', 'persona'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS public.bb_trafico (
  connection_id   UUID NOT NULL REFERENCES public.amazon_connections(id) ON DELETE CASCADE,
  marketplace_id  TEXT NOT NULL,
  asin            TEXT NOT NULL,
  parent_asin     TEXT,
  desde           DATE NOT NULL,
  hasta           DATE NOT NULL,
  sesiones        INTEGER NOT NULL DEFAULT 0,
  visitas         INTEGER NOT NULL DEFAULT 0,
  -- % de las visitas en las que la oferta destacada era la nuestra (ponderado por visitas)
  buybox_pct      NUMERIC(6,2),
  unidades        INTEGER NOT NULL DEFAULT 0,
  pedidos         INTEGER NOT NULL DEFAULT 0,
  ventas          NUMERIC(12,2) NOT NULL DEFAULT 0,
  moneda          TEXT,
  leido_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (connection_id, marketplace_id, asin)
);

CREATE TABLE IF NOT EXISTS public.bb_trafico_sync (
  connection_id   UUID NOT NULL REFERENCES public.amazon_connections(id) ON DELETE CASCADE,
  marketplace_id  TEXT NOT NULL,
  -- reposo: nada pedido · pedido: Amazon lo está preparando · error: falló (se reintenta a las 6 h)
  estado          TEXT NOT NULL DEFAULT 'reposo' CHECK (estado IN ('reposo', 'pedido', 'error')),
  report_id       TEXT,
  pedido_at       TIMESTAMPTZ,
  leido_at        TIMESTAMPTZ,
  filas           INTEGER,
  intentos        INTEGER NOT NULL DEFAULT 0,
  error           TEXT,
  PRIMARY KEY (connection_id, marketplace_id)
);

CREATE TABLE IF NOT EXISTS public.bb_mercado (
  marketplace_id  TEXT NOT NULL,
  asin            TEXT NOT NULL,
  -- «X comprados el mes pasado» de Amazon (solo sale en los que venden bastante)
  ventas_mes      INTEGER,
  -- Caídas del ranking de ventas en 30 días: cada una es al menos un pedido
  caidas_30       INTEGER,
  rango           INTEGER,
  -- Del total de la Buy Box de 30 días, qué parte se llevaron ofertas FBA (0–100)
  cuota_fba_30    NUMERIC(6,2),
  -- Los vendedores que la tuvieron: [{ v, pct, fba, precio }]
  buybox_30       JSONB,
  amazon_vende    BOOLEAN,
  ofertas         INTEGER,
  leido_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (marketplace_id, asin)
);

ALTER TABLE public.bb_trafico ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bb_trafico_sync ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bb_mercado ENABLE ROW LEVEL SECURITY;
