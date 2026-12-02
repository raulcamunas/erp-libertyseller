-- VENTAS · EL COGS QUE SALE DE UNAS REGLAS (2 dic 2026)
-- ShoesF sube productos nuevos sin parar con su integrador y no se puede poner el coste a mano de cada uno. Su coste sale del PVP de su tienda (PrestaShop)
-- y de la marca, con las reglas de Enrique: escalones de precio por marca, alias, % por marca, excepciones y parámetros (el Excel de cinco hojas).
-- Una fila por cuenta: las reglas ya leídas, si el cálculo está encendido y cómo fue la última pasada. El cálculo (lib/ventas/costes-reglas-servidor.ts)
-- escribe en ventas_costes cada 6 horas desde el cron de ventas. De la tienda solo lee. Cerrada al navegador como el resto de ventas_*.
CREATE TABLE IF NOT EXISTS public.ventas_costes_reglas (
  connection_id UUID PRIMARY KEY REFERENCES public.amazon_connections(id) ON DELETE CASCADE,
  activo BOOLEAN NOT NULL DEFAULT false,
  reglas JSONB NOT NULL,
  fichero TEXT,
  -- Un coste cambiado a mano DESPUÉS de esta hora se respeta; subir las reglas otra vez lo recalcula todo
  reglas_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  reglas_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  ultima_pasada_at TIMESTAMPTZ,
  ultima_pasada JSONB
);

ALTER TABLE public.ventas_costes_reglas ENABLE ROW LEVEL SECURITY;

COMMENT ON TABLE public.ventas_costes_reglas IS 'COGS por reglas (PVP de la tienda PrestaShop + marca → coste). Solo servidor. Migración 372.';
