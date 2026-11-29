-- ============================================================================
-- 362 · SELLERBOARD PROPIO: EL IVA QUE RETIENE AMAZON COMO FACILITADOR (29 nov 2026)
-- ============================================================================
--   En algunos pedidos europeos Amazon se queda el IVA y lo paga ella a Hacienda («MarketplaceFacilitatorVAT-Principal» en el dinero). Sellerboard
--   pone en esos pedidos el IVA retenido («VAT_Facilitator») y no el % de la cuenta. El ERP les ponía el 21 % (Yo by Yolanda: +24 € de IVA en
--   septiembre y +41 € en octubre; Amazon los retenía al 10 %).
--   · ventas_lineas.iva_retenido        lo retenido en cada pedido × SKU (null = nada)
--   · ventas_movimientos.iva_retenido   en un reembolso, la retención que se deshace
--   · ventas_dia.base_retenida / iva_retenido   por día: la base de esos pedidos (sin el %) y su IVA retenido
--   Después hay que volver a leer el dinero (62 días) y el historial: lo lanza el ERP (no hace falta nada más aquí).
-- ============================================================================

ALTER TABLE public.ventas_lineas ADD COLUMN IF NOT EXISTS iva_retenido NUMERIC(12,2);
ALTER TABLE public.ventas_movimientos ADD COLUMN IF NOT EXISTS iva_retenido NUMERIC(12,2);

ALTER TABLE public.ventas_dia
  ADD COLUMN IF NOT EXISTS base_retenida NUMERIC(12,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS iva_retenido  NUMERIC(12,2) NOT NULL DEFAULT 0;

SELECT
  EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'ventas_lineas' AND column_name = 'iva_retenido') AS lineas,
  EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'ventas_movimientos' AND column_name = 'iva_retenido') AS movimientos,
  EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'ventas_dia' AND column_name = 'iva_retenido') AS dias;
