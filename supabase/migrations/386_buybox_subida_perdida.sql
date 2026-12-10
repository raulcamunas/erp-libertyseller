-- 386 · Buy Box: el precio al que hoy, justo después de subirlo, perdimos la Buy Box (10 dic 2026)
--
--   · bb_estado.subida_perdida   si el motor sube con la Buy Box y la pierde al momento, apunta ese precio y ese día ya no vuelve a subir ese
--                                producto (se pone a null al cambiar de día, con el resto de la fila del día). En Shoplamp, 30 productos se
--                                pasaron la noche subiendo, perdiéndola y bajando, hasta gastar las 6 bajadas del día y quedarse sin ella.
--
-- Sin esta columna el motor funciona igual que antes (lo mira cada 10 min y la usa en cuanto está).

ALTER TABLE public.bb_estado
  ADD COLUMN IF NOT EXISTS subida_perdida numeric;

COMMENT ON COLUMN public.bb_estado.subida_perdida IS 'Precio al que hoy, justo después de subir, se perdió la Buy Box: hasta mañana no se vuelve a subir (lib/buybox/motor.ts)';
