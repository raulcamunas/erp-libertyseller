-- 407 · SOP's: el examen del final de cada manual (Raúl, 22 dic 2026: «podemos hacer un examen al final de la formación? para que los
-- trabajadores puedan hacerlo. Y que haya un apartado de admins para ver qué ha fallado la gente y cuántas veces»).
-- Una fila = un examen entregado. Las preguntas viven en el repositorio (lib/sops/examenes); aquí se guarda una copia de lo preguntado y de lo
-- contestado, para que el historial no cambie aunque luego se reescriba una pregunta. Corrige el servidor: la respuesta buena nunca viaja al
-- navegador antes de entregar. Solo la lee y la escribe el servidor (clave de servicio): RLS encendido y sin políticas.

CREATE TABLE IF NOT EXISTS public.sops_examenes_intentos (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id        UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  manual         TEXT NOT NULL CHECK (char_length(manual) BETWEEN 1 AND 80),
  -- La versión de las preguntas de ese manual cuando se hizo
  version        TEXT NOT NULL CHECK (char_length(version) BETWEEN 1 AND 40),
  aciertos       INT NOT NULL CHECK (aciertos >= 0),
  total          INT NOT NULL CHECK (total > 0 AND aciertos <= total),
  aprobado       BOOLEAN NOT NULL,
  -- [{ id, pregunta, seccion, elegida, correcta, ok }]
  respuestas     JSONB NOT NULL CHECK (jsonb_typeof(respuestas) = 'array'),
  segundos       INT CHECK (segundos IS NULL OR segundos >= 0),
  entregado_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS sops_examenes_intentos_usuario_idx ON public.sops_examenes_intentos (user_id, manual, entregado_at DESC);
CREATE INDEX IF NOT EXISTS sops_examenes_intentos_manual_idx ON public.sops_examenes_intentos (manual, entregado_at DESC);

ALTER TABLE public.sops_examenes_intentos ENABLE ROW LEVEL SECURITY;

COMMENT ON TABLE public.sops_examenes_intentos IS 'Exámenes de los SOP''s entregados: nota, aprobado y qué se contestó en cada pregunta (lib/sops/examenes-servidor.ts)';
