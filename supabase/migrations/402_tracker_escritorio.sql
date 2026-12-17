-- =====================================================================================================================
-- 402 · TRACKER DE ESCRITORIO (17 dic 2026, Raúl: «un Hubstaff nuestro»)
--
-- La app de Windows de cada empleado (escritorio/tracker-windows) entra con su correo y su contraseña del ERP. Desde ese
-- momento, mientras el contador está en marcha, manda cada minuto:
--   · tracker_minutos: segundos con el contador en marcha, segundos con teclado o ratón, segundos dentro de un periodo
--     de inactividad, píxeles de ratón y el programa/web que tenía delante;
--   · tracker_usos: los tramos seguidos en un mismo programa o web (con su título y su dirección);
--   · tracker_capturas: una captura de pantalla comprimida cada ~10 minutos (a una hora al azar dentro de cada tramo).
--
-- TODO CERRADO AL NAVEGADOR (RLS sin políticas y REVOKE): lo escribe /api/tracker/escritorio/* con el token del equipo
-- (tracker_equipos.token_hash = sha256 del token, nunca el token) y lo lee /api/tracker/panel/* con la casilla «tracker».
-- Las capturas van al almacén PRIVADO «tracker-capturas» (Supabase, no el disco del VPS); el panel las enseña con
-- enlaces firmados de una hora. Se borran solas a los `guardar_capturas_dias` (90 de partida).
-- =====================================================================================================================

-- ---------------------------------------------------------------------------------------------------------------------
-- 1. Los ordenadores con la sesión abierta (uno por inicio de sesión en la app)
-- ---------------------------------------------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.tracker_equipos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  nombre_equipo TEXT,
  sistema TEXT,
  version_app TEXT,
  ip TEXT,
  creado_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ultimo_contacto_at TIMESTAMPTZ,
  estado TEXT NOT NULL DEFAULT 'parado' CHECK (estado IN ('trabajando', 'inactivo', 'parado')),
  estado_desde TIMESTAMPTZ,
  app_ahora TEXT,
  titulo_ahora TEXT,
  dominio_ahora TEXT,
  revocado_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_tracker_equipos_user ON public.tracker_equipos (user_id);

COMMENT ON TABLE public.tracker_equipos IS
  'Tracker de escritorio: un ordenador con la sesión de la app abierta. token_hash = sha256 hex del token que guarda la app. revocado_at = sesión cerrada (desde la app o desde el panel).';

-- ---------------------------------------------------------------------------------------------------------------------
-- 2. Minuto a minuto
-- ---------------------------------------------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.tracker_minutos (
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  minuto TIMESTAMPTZ NOT NULL,
  equipo_id UUID REFERENCES public.tracker_equipos(id) ON DELETE SET NULL,
  segundos SMALLINT NOT NULL CHECK (segundos BETWEEN 0 AND 60),
  activos SMALLINT NOT NULL DEFAULT 0 CHECK (activos BETWEEN 0 AND 60),
  teclado SMALLINT NOT NULL DEFAULT 0 CHECK (teclado BETWEEN 0 AND 60),
  raton SMALLINT NOT NULL DEFAULT 0 CHECK (raton BETWEEN 0 AND 60),
  px_raton INTEGER NOT NULL DEFAULT 0 CHECK (px_raton >= 0),
  inactivos SMALLINT NOT NULL DEFAULT 0 CHECK (inactivos BETWEEN 0 AND 60),
  app TEXT,
  dominio TEXT,
  PRIMARY KEY (user_id, minuto)
);
CREATE INDEX IF NOT EXISTS idx_tracker_minutos_minuto ON public.tracker_minutos (minuto);

COMMENT ON TABLE public.tracker_minutos IS
  'Tracker de escritorio: un minuto con el contador en marcha. segundos = en marcha; activos = con teclado o ratón; inactivos = dentro de un periodo sin tocar nada más largo que inactivo_tras_min (la app los marca hacia atrás); trabajado = segundos - inactivos.';

-- ---------------------------------------------------------------------------------------------------------------------
-- 3. Tramos en un mismo programa o web
-- ---------------------------------------------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.tracker_usos (
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  inicio TIMESTAMPTZ NOT NULL,
  fin TIMESTAMPTZ NOT NULL,
  equipo_id UUID REFERENCES public.tracker_equipos(id) ON DELETE SET NULL,
  segundos INTEGER NOT NULL CHECK (segundos BETWEEN 1 AND 3600),
  app TEXT NOT NULL,
  titulo TEXT,
  dominio TEXT,
  url TEXT,
  PRIMARY KEY (user_id, inicio)
);
CREATE INDEX IF NOT EXISTS idx_tracker_usos_inicio ON public.tracker_usos (inicio);

-- ---------------------------------------------------------------------------------------------------------------------
-- 4. Capturas de pantalla (los ficheros, en el almacén «tracker-capturas»)
-- ---------------------------------------------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.tracker_capturas (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  equipo_id UUID REFERENCES public.tracker_equipos(id) ON DELETE SET NULL,
  tomada_at TIMESTAMPTZ NOT NULL,
  ruta TEXT NOT NULL,
  ruta_mini TEXT NOT NULL,
  ancho INTEGER,
  alto INTEGER,
  bytes INTEGER,
  pantallas SMALLINT,
  actividad SMALLINT,
  app TEXT,
  titulo TEXT,
  dominio TEXT,
  desenfocada BOOLEAN NOT NULL DEFAULT false,
  UNIQUE (user_id, tomada_at)
);
CREATE INDEX IF NOT EXISTS idx_tracker_capturas_tomada ON public.tracker_capturas (tomada_at);

-- ---------------------------------------------------------------------------------------------------------------------
-- 5. Ajustes: la fila 'general' y, si hace falta, una por persona (clave = su id) que pisa solo lo que no es NULL
-- ---------------------------------------------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.tracker_ajustes (
  clave TEXT PRIMARY KEY,
  capturas_cada_min SMALLINT CHECK (capturas_cada_min BETWEEN 0 AND 60),
  desenfocar BOOLEAN,
  inactivo_tras_min SMALLINT CHECK (inactivo_tras_min BETWEEN 1 AND 60),
  guardar_capturas_dias SMALLINT CHECK (guardar_capturas_dias BETWEEN 7 AND 365),
  actualizado_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  actualizado_por UUID
);

INSERT INTO public.tracker_ajustes (clave, capturas_cada_min, desenfocar, inactivo_tras_min, guardar_capturas_dias)
VALUES ('general', 10, false, 5, 90)
ON CONFLICT (clave) DO NOTHING;

-- ---------------------------------------------------------------------------------------------------------------------
-- 6. Cerrado al navegador: solo la clave de servicio
-- ---------------------------------------------------------------------------------------------------------------------
ALTER TABLE public.tracker_equipos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tracker_minutos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tracker_usos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tracker_capturas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tracker_ajustes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.tracker_equipos, public.tracker_minutos, public.tracker_usos, public.tracker_capturas, public.tracker_ajustes FROM anon, authenticated;

-- ---------------------------------------------------------------------------------------------------------------------
-- 7. El almacén de las capturas: privado, solo JPEG, 3 MB por fichero
-- ---------------------------------------------------------------------------------------------------------------------
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('tracker-capturas', 'tracker-capturas', false, 3145728, ARRAY['image/jpeg'])
ON CONFLICT (id) DO NOTHING;

-- ---------------------------------------------------------------------------------------------------------------------
-- 8. El resumen del equipo en una ventana de tiempo (una fila por persona): lo usa «En directo»
-- ---------------------------------------------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.tracker_resumen_equipo(p_desde TIMESTAMPTZ, p_hasta TIMESTAMPTZ)
RETURNS TABLE (
  user_id UUID,
  segundos BIGINT,
  inactivos BIGINT,
  activos BIGINT,
  teclado BIGINT,
  raton BIGINT,
  primero TIMESTAMPTZ,
  ultimo TIMESTAMPTZ
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT m.user_id,
         sum(m.segundos)::BIGINT,
         sum(LEAST(m.inactivos, m.segundos))::BIGINT,
         sum(LEAST(m.activos, m.segundos))::BIGINT,
         sum(m.teclado)::BIGINT,
         sum(m.raton)::BIGINT,
         min(m.minuto),
         max(m.minuto)
  FROM public.tracker_minutos m
  WHERE m.minuto >= p_desde AND m.minuto < p_hasta
  GROUP BY m.user_id
$$;

-- Programas y webs de una persona en una ventana, agrupados por programa, web y título (el panel junta los títulos)
CREATE OR REPLACE FUNCTION public.tracker_usos_resumen(p_user UUID, p_desde TIMESTAMPTZ, p_hasta TIMESTAMPTZ)
RETURNS TABLE (app TEXT, dominio TEXT, titulo TEXT, segundos BIGINT, veces BIGINT, url TEXT)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT u.app, u.dominio, u.titulo, sum(u.segundos)::BIGINT, count(*)::BIGINT, (array_agg(u.url ORDER BY u.segundos DESC))[1]
  FROM public.tracker_usos u
  WHERE u.user_id = p_user AND u.inicio >= p_desde AND u.inicio < p_hasta
  GROUP BY u.app, u.dominio, u.titulo
  ORDER BY 4 DESC
  LIMIT 400
$$;

REVOKE ALL ON FUNCTION public.tracker_resumen_equipo(TIMESTAMPTZ, TIMESTAMPTZ) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.tracker_usos_resumen(UUID, TIMESTAMPTZ, TIMESTAMPTZ) FROM PUBLIC, anon, authenticated;

-- ---------------------------------------------------------------------------------------------------------------------
-- COMPROBACIÓN
-- ---------------------------------------------------------------------------------------------------------------------
SELECT
  (SELECT count(*) = 5 FROM information_schema.tables WHERE table_schema = 'public'
     AND table_name IN ('tracker_equipos', 'tracker_minutos', 'tracker_usos', 'tracker_capturas', 'tracker_ajustes')) AS con_las_tablas,
  (SELECT count(*) = 1 FROM storage.buckets WHERE id = 'tracker-capturas' AND NOT public) AS con_el_almacen_privado,
  (SELECT capturas_cada_min FROM public.tracker_ajustes WHERE clave = 'general') AS capturas_cada_min;
