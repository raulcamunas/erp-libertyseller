-- 408 · CONTADOR DE RESIDENCIA (Contabilidad → «Contador residencia»)
--
-- Un día, un país: dónde pasa cada persona cada día, para contar los 183 de España y de Dubái y planificar (Raúl, 28 dic 2026).
-- Cada uno ve y apunta SOLO lo suyo. La lee y la escribe el servidor (service role, /api/residencia): sin políticas para nadie más.
--   AE    = Dubái
--   ES    = España
--   ES_AE = día de viaje entre los dos: cuenta en los dos
--   OTRO  = otro país (no cuenta en ninguno)

CREATE TABLE IF NOT EXISTS public.residencia_dias (
  user_id        UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  fecha          DATE NOT NULL,
  pais           TEXT NOT NULL CHECK (pais IN ('AE', 'ES', 'ES_AE', 'OTRO')),
  actualizado_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, fecha)
);

ALTER TABLE public.residencia_dias ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.residencia_dias FROM anon, authenticated;

SELECT count(*) AS filas FROM public.residencia_dias;
