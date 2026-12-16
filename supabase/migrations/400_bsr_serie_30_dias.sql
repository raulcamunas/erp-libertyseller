-- =====================================================================================================================
-- 400 · LA SERIE DIARIA DEL BSR (16 dic 2026, Raúl: «sí» a las medias de 7 y 30 días como las de Sellerboard)
--
-- amazon_snapshots_bsr guarda solo 2 días (lib/plataforma/limpieza.ts: son ~33.000 lecturas de la categoría principal al día) y con eso
-- no hay media de 30 días. Guardar una fila por producto, país y día serían ~1 millón de filas al mes en una base Nano.
--
-- Esto guarda UNA fila por producto y país con los últimos 31 días en un array: ranks[1] es `ultimo_dia`, ranks[2] el día anterior, …
-- (NULL donde ese día no hubo lectura). ~33.000 filas en total, no por día. La rellena un disparador de sentencia al insertar en
-- amazon_snapshots_bsr (solo `tipo = 'grupo'`, el BSR de la categoría principal que enseña Sellerboard): no hace falta tocar el motor.
-- De cada día se queda el mejor puesto (de una misma pasada pueden venir varios grupos; así lo hace Sellerboard).
-- =====================================================================================================================

CREATE TABLE IF NOT EXISTS public.amazon_bsr_serie (
  connection_id UUID NOT NULL,
  marketplace_id TEXT NOT NULL,
  sku TEXT NOT NULL,
  categoria TEXT,
  ultimo_dia DATE NOT NULL,
  ranks INTEGER[] NOT NULL,
  actualizado_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (connection_id, marketplace_id, sku)
);

COMMENT ON TABLE public.amazon_bsr_serie IS
  'BSR de la categoría principal, últimos 31 días por producto y país. ranks[1] = ultimo_dia, ranks[2] = el día anterior… NULL = sin lectura. Lo rellena el disparador bsr_serie_desde_snapshots.';

ALTER TABLE public.amazon_bsr_serie ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS idx_amazon_bsr_serie_actualizado ON public.amazon_bsr_serie (actualizado_at);

-- Mete la lectura `rank` del día `dia` en una serie que acaba en `ultimo`
CREATE OR REPLACE FUNCTION public.bsr_serie_mover(ranks INTEGER[], ultimo DATE, dia DATE, nuevo INTEGER)
RETURNS INTEGER[]
LANGUAGE plpgsql
IMMUTABLE
AS $$
DECLARE
  g INTEGER;
  r INTEGER[];
  i INTEGER;
BEGIN
  IF ranks IS NULL OR ultimo IS NULL OR cardinality(ranks) = 0 THEN
    RETURN ARRAY[nuevo];
  END IF;
  g := dia - ultimo;
  IF g = 0 THEN
    RETURN ARRAY[LEAST(COALESCE(ranks[1], nuevo), nuevo)] || ranks[2:31];
  ELSIF g > 0 THEN
    IF g >= 31 THEN
      RETURN ARRAY[nuevo];
    END IF;
    RETURN (ARRAY[nuevo] || array_fill(NULL::INTEGER, ARRAY[g - 1]) || ranks)[1:31];
  ELSE
    -- Una lectura atrasada (de un día anterior al último): a su sitio, si aún cabe en los 31 días
    i := 1 - g;
    IF i > 31 THEN
      RETURN ranks;
    END IF;
    r := ranks;
    r[i] := LEAST(COALESCE(r[i], nuevo), nuevo);
    RETURN r[1:31];
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.bsr_serie_desde_snapshots()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Una fila por producto y país (si el lote cruza la medianoche, se queda el día más reciente: ON CONFLICT no puede tocar dos veces la misma fila)
  INSERT INTO public.amazon_bsr_serie AS s (connection_id, marketplace_id, sku, categoria, ultimo_dia, ranks, actualizado_at)
  SELECT DISTINCT ON (x.connection_id, x.marketplace_id, x.sku)
         x.connection_id, x.marketplace_id, x.sku, x.categoria, x.dia, ARRAY[x.rank], NOW()
  FROM (
    SELECT n.connection_id, n.marketplace_id, n.sku, n.categoria, n.rank, (n.fecha AT TIME ZONE 'Europe/Madrid')::DATE AS dia
    FROM nuevas n
    WHERE n.tipo = 'grupo' AND n.connection_id IS NOT NULL AND n.rank > 0
  ) x
  ORDER BY x.connection_id, x.marketplace_id, x.sku, x.dia DESC, x.rank ASC
  ON CONFLICT (connection_id, marketplace_id, sku) DO UPDATE SET
    ranks = public.bsr_serie_mover(s.ranks, s.ultimo_dia, EXCLUDED.ultimo_dia, EXCLUDED.ranks[1]),
    categoria = CASE WHEN EXCLUDED.ultimo_dia >= s.ultimo_dia THEN COALESCE(EXCLUDED.categoria, s.categoria) ELSE s.categoria END,
    ultimo_dia = GREATEST(s.ultimo_dia, EXCLUDED.ultimo_dia),
    actualizado_at = NOW();
  -- Lo que lleva más de 45 días sin medirse (un producto que ya no se mide a diario) sobra: la serie no llega a 30 días
  DELETE FROM public.amazon_bsr_serie WHERE actualizado_at < NOW() - INTERVAL '45 days';
  RETURN NULL;
EXCEPTION WHEN OTHERS THEN
  -- La serie es un extra: si algo falla aquí, la lectura del BSR se guarda igual
  RAISE WARNING 'bsr_serie_desde_snapshots: %', SQLERRM;
  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS trg_bsr_serie ON public.amazon_snapshots_bsr;
CREATE TRIGGER trg_bsr_serie
  AFTER INSERT ON public.amazon_snapshots_bsr
  REFERENCING NEW TABLE AS nuevas
  FOR EACH STATEMENT
  EXECUTE FUNCTION public.bsr_serie_desde_snapshots();

-- Lo que ya hay (los 2–3 días que guarda amazon_snapshots_bsr), día a día y con la misma cuenta: así la media de 7 días empieza con algo
DO $$
DECLARE
  d DATE;
BEGIN
  FOR d IN
    SELECT DISTINCT (fecha AT TIME ZONE 'Europe/Madrid')::DATE FROM public.amazon_snapshots_bsr WHERE tipo = 'grupo' ORDER BY 1
  LOOP
    INSERT INTO public.amazon_bsr_serie AS s (connection_id, marketplace_id, sku, categoria, ultimo_dia, ranks, actualizado_at)
    SELECT b.connection_id, b.marketplace_id, b.sku, (array_agg(b.categoria ORDER BY b.rank))[1], d, ARRAY[MIN(b.rank)], NOW()
    FROM public.amazon_snapshots_bsr b
    WHERE b.tipo = 'grupo' AND b.connection_id IS NOT NULL AND b.rank > 0 AND (b.fecha AT TIME ZONE 'Europe/Madrid')::DATE = d
    GROUP BY b.connection_id, b.marketplace_id, b.sku
    ON CONFLICT (connection_id, marketplace_id, sku) DO UPDATE SET
      ranks = public.bsr_serie_mover(s.ranks, s.ultimo_dia, EXCLUDED.ultimo_dia, EXCLUDED.ranks[1]),
      categoria = CASE WHEN EXCLUDED.ultimo_dia >= s.ultimo_dia THEN COALESCE(EXCLUDED.categoria, s.categoria) ELSE s.categoria END,
      ultimo_dia = GREATEST(s.ultimo_dia, EXCLUDED.ultimo_dia),
      actualizado_at = NOW();
  END LOOP;
END;
$$;
