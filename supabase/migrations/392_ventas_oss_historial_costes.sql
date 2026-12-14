-- ============================================================================
-- 392 · VENTAS: VENTANILLA ÚNICA (OSS) E HISTORIAL DE COSTES POR FECHAS (14 dic 2026)
-- ============================================================================
--   · ventas_dia.iva_fuera: el IVA de lo enviado a OTRO país de la UE (Amazon.es → Portugal), al tipo de ese país (el que calcula Amazon en el pedido).
--     Con el ajuste «Ventanilla única de la Unión» cuenta como IVA de las ventas (como Sellerboard). NULL = fila de antes de esta migración.
--   · ventas_costes_historial: desde qué día vale cada coste de cada SKU (el «historial de costes» de Sellerboard). desde NULL = desde siempre.
--     Manda sobre el COGS de la ficha (ventas_costes); los lotes FIFO (ventas_costes_lotes) mandan sobre los dos.
--   Abril Store (14 dic 2026): sin esto el panel dejaba sin IVA los envíos a Portugal o Austria (~250 €/mes de beneficio de más) y ponía el coste de
--   hoy a todos los meses (478 € de coste de más en septiembre).
-- ============================================================================

ALTER TABLE public.ventas_dia ADD COLUMN IF NOT EXISTS iva_fuera NUMERIC(14,2);

CREATE TABLE IF NOT EXISTS public.ventas_costes_historial (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  connection_id UUID NOT NULL REFERENCES public.amazon_connections(id) ON DELETE CASCADE,
  sku           TEXT NOT NULL,
  desde         DATE,                                     -- NULL = desde siempre (antes del primer cambio)
  coste         NUMERIC(12,2) NOT NULL CHECK (coste >= 0), -- por unidad, en euros
  nota          TEXT,
  created_by    UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ventas_costes_historial_sku_idx ON public.ventas_costes_historial (connection_id, sku, desde);
ALTER TABLE public.ventas_costes_historial ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  RAISE NOTICE '392 OK · iva_fuera: % · historial: %',
    (SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'ventas_dia' AND column_name = 'iva_fuera')),
    (SELECT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'ventas_costes_historial'));
END $$;
