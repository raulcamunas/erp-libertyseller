-- VENTAS · EL COGS QUE SALE DEL FICHERO DEL ERP DEL CLIENTE (9 dic 2026)
-- Shoplamp manda cada día su volcado de stock (ARTICULOS_STOCKS) y trae el «Coste Med.Pond.» de cada artículo. El cálculo
-- (lib/ventas/costes-erp-servidor.ts) lee ese fichero con su perfil de stock, lo cruza con el diccionario como el stock, multiplica por las unidades
-- del pack que diga el título («Pack 25x», «Lote de 5») y escribe en ventas_costes cada 6 horas desde el cron de ventas.
-- Una fila por cuenta: de qué perfil sale el fichero, si está encendido, desde cuándo (lo cambiado a mano después se respeta) y la última pasada.
-- Cerrada al navegador como el resto de ventas_*.
CREATE TABLE IF NOT EXISTS public.ventas_costes_erp (
  connection_id UUID PRIMARY KEY REFERENCES public.amazon_connections(id) ON DELETE CASCADE,
  perfil_id UUID REFERENCES public.stock_read_profiles(id) ON DELETE SET NULL,
  activo BOOLEAN NOT NULL DEFAULT false,
  -- La primera vez que se encendió: un coste cambiado a mano DESPUÉS se respeta
  desde TIMESTAMPTZ,
  activado_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  ultima_pasada_at TIMESTAMPTZ,
  ultima_pasada JSONB
);

ALTER TABLE public.ventas_costes_erp ENABLE ROW LEVEL SECURITY;

COMMENT ON TABLE public.ventas_costes_erp IS 'COGS desde el fichero del ERP del cliente (coste por unidad × unidades del pack). Solo servidor. Migración 382.';
