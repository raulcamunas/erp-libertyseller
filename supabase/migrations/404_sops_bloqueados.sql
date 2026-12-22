-- 404 · SOP's: manuales bloqueados mientras se revisan (Raúl, 22 dic 2026: «que como admin pueda bloquear el acceso a algún sop por si lo
-- estamos revisando»). Una fila = un manual bloqueado: el equipo lo ve en gris («En revisión») y no lo puede abrir; los administradores sí.
-- Desbloquear = borrar la fila. Solo la lee y la escribe el servidor (clave de servicio): RLS encendido y sin políticas.

CREATE TABLE IF NOT EXISTS public.sops_bloqueados (
  manual          TEXT PRIMARY KEY CHECK (char_length(manual) BETWEEN 1 AND 80),
  bloqueado_por   UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  bloqueado_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.sops_bloqueados ENABLE ROW LEVEL SECURITY;

COMMENT ON TABLE public.sops_bloqueados IS 'SOP''s bloqueados mientras se revisan: solo los ven los administradores (app/api/sops/bloqueo)';
