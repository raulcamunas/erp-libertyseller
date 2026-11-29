-- ============================================================================
-- 363 · EL MENÚ DE CADA PERSONA (29 nov 2026)
-- ============================================================================
--   «Editar menú» (desde la barra lateral o el Inicio): cada persona ordena su menú arrastrando, crea grupos, mete y saca aplicaciones de cada uno y elige
--   icono y color. Una fila por persona con su configuración en JSON (lib/layout/menu-personal.ts). Sin fila = el menú de siempre.
--   Solo la lee y la escribe el servidor (/api/menu-personal) con la sesión de esa persona: sin políticas, nadie más la toca.
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.menu_personal (
  usuario_id     UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  config         JSONB NOT NULL,
  actualizado_en TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.menu_personal ENABLE ROW LEVEL SECURITY;

SELECT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'menu_personal') AS menu_personal;
