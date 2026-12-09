-- VENTAS · LOS OBJETIVOS DEL MES PARA LA PESTAÑA «FORECAST» DEL SELLERBOARD (9 dic 2026)
--
-- Un objetivo por cuenta y mes (`mes` = el día 1): ventas (con IVA, como el tablero), ganancia neta, unidades y el TACOS máximo (en tanto por uno:
-- 0.12 = 12 %). Cada cifra es opcional. Con ellos la pestaña reparte el mes por días (con el peso de cada día de la semana) y dice lo que tocaba llevar,
-- lo que falta y lo que hay que vender cada día que queda. Las cifras van en la moneda en la que se guardan las ventas (euros). Solo servidor.

CREATE TABLE IF NOT EXISTS public.ventas_objetivos (
  connection_id UUID NOT NULL REFERENCES public.amazon_connections(id) ON DELETE CASCADE,
  mes DATE NOT NULL CHECK (EXTRACT(DAY FROM mes) = 1),
  ventas NUMERIC(14,2),
  neto NUMERIC(14,2),
  unidades INTEGER,
  tacos_max NUMERIC(6,4) CHECK (tacos_max IS NULL OR (tacos_max >= 0 AND tacos_max <= 5)),
  nota TEXT,
  updated_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (connection_id, mes)
);

ALTER TABLE public.ventas_objetivos ENABLE ROW LEVEL SECURITY;

COMMENT ON TABLE public.ventas_objetivos IS 'Objetivos mensuales del Sellerboard (pestaña Forecast): ventas, ganancia neta, unidades y TACOS máximo por cuenta y mes. Solo servidor. Migración 383.';
