-- BUY BOX · EL SUELO COMO GANANCIA MÍNIMA EN EUROS POR UNIDAD (2 dic 2026)
-- Enrique (ShoesF): «el suelo es ganar 7 € por producto, sin importar el precio». Hasta ahora el suelo automático solo podía ser un % de
-- margen. Con esto, la cuenta y cada producto pueden poner una ganancia mínima en euros; si está puesta, manda sobre el %.
--   · bb_config.margen_min_eur      la de la cuenta, en euros (se pasa a la moneda de cada país)
--   · bb_productos.margen_min_eur   la de un producto, en la moneda de su país (null = la de la cuenta o su %)

ALTER TABLE public.bb_config ADD COLUMN IF NOT EXISTS margen_min_eur NUMERIC(10, 2)
  CHECK (margen_min_eur IS NULL OR margen_min_eur >= 0);
ALTER TABLE public.bb_productos ADD COLUMN IF NOT EXISTS margen_min_eur NUMERIC(10, 2)
  CHECK (margen_min_eur IS NULL OR margen_min_eur >= 0);

COMMENT ON COLUMN public.bb_config.margen_min_eur IS 'Ganancia mínima por unidad (EUR) del suelo automático. Si está, manda sobre margen_min_pct.';
COMMENT ON COLUMN public.bb_productos.margen_min_eur IS 'Ganancia mínima por unidad de este producto (moneda del país). Manda sobre su % y sobre lo de la cuenta.';
