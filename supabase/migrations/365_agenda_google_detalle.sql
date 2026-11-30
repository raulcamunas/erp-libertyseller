-- ============================================================================
-- 365 · AGENDA: EL TÍTULO DE LOS HUECOS DE GOOGLE Y LAS NOTAS DE TODO EL DÍA, SOLO PARA MARIO Y RAÚL (30 nov 2026)
-- ============================================================================
--   Los eventos de Google Calendar que no son citas del ERP se pintan como «Ocupado» (sin título, por privacidad: migración 072). Raúl pidió que Mario y él
--   vean el título real y también las notas de todo el día («Seguimiento Propuesta | …»), como en Google.
--   La sincronización (lib/appointments-sync.ts) guarda aquí el título de cada evento externo y los de todo el día. La política deja leerlo SOLO a esas dos
--   personas: el resto del equipo no recibe ninguna fila y sigue viendo «Ocupado». Para dar acceso a alguien más, añadir su id a la política.
--     Raúl Camuñas  7c20b5d5-6757-42bd-b609-4157eee7999d
--     Mario         af31119f-b272-4247-9e71-a24c48d41a2d
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.agenda_google_detalle (
  google_event_id TEXT PRIMARY KEY,
  titulo          TEXT,
  dia_completo    BOOLEAN NOT NULL DEFAULT false,
  dia_inicio      DATE,   -- de todo el día: el primer día
  dia_fin         DATE,   -- y el día siguiente al último (como lo da Google)
  actualizado_en  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS agenda_google_detalle_dias ON public.agenda_google_detalle (dia_inicio, dia_fin) WHERE dia_completo;

ALTER TABLE public.agenda_google_detalle ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS agenda_google_detalle_mario_raul ON public.agenda_google_detalle;
CREATE POLICY agenda_google_detalle_mario_raul ON public.agenda_google_detalle
  FOR SELECT TO authenticated
  USING (auth.uid() IN ('7c20b5d5-6757-42bd-b609-4157eee7999d'::uuid, 'af31119f-b272-4247-9e71-a24c48d41a2d'::uuid));

SELECT
  EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'agenda_google_detalle') AS tabla,
  (SELECT count(*) FROM pg_policies WHERE tablename = 'agenda_google_detalle') AS politicas;
