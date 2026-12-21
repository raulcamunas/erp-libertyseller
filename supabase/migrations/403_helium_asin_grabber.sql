-- 403 · HELIUM 10: EL ASIN GRABBER TAMBIÉN SE GUARDA, Y LO COMPARTEN SEO Y PPC (21 dic 2026)
--
-- Raúl: «si está subido a un lado, que ya se quede subido en este». El Cerebro ya tenía sitio (seo_helium_importaciones, migración 312); el ASIN
-- Grabber no: SEO no lo admitía y PPC lo leía en el navegador y lo perdía al cerrar.
--   · tipo        admite también 'grabber'.
--   · productos   los productos de ese fichero: [{asin, titulo, marca, precio, valoracion, resenas}] (como mucho 500). Vacío en los demás tipos.
-- No toca lo que ya hay guardado ni los permisos (sigue: leer solo administradores, escribir solo el servidor). Se puede lanzar dos veces.

ALTER TABLE public.seo_helium_importaciones ADD COLUMN IF NOT EXISTS productos JSONB NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE public.seo_helium_importaciones DROP CONSTRAINT IF EXISTS seo_helium_importaciones_tipo_check;
ALTER TABLE public.seo_helium_importaciones ADD CONSTRAINT seo_helium_importaciones_tipo_check CHECK (tipo IN ('cerebro', 'magnet', 'keyword_tracker', 'grabber'));
NOTIFY pgrst, 'reload schema';

-- COMPROBACIÓN · las dos columnas tienen que salir en «true»
SELECT
  EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'seo_helium_importaciones' AND column_name = 'productos') AS columna_productos,
  (SELECT count(*) = 1 FROM pg_constraint WHERE conrelid = 'public.seo_helium_importaciones'::regclass AND contype = 'c' AND pg_get_constraintdef(oid) LIKE '%grabber%') AS admite_grabber;
