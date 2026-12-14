-- =====================================================
-- 393 · LA SALA DE JUEGOS PARA MÁS GENTE (14 dic 2026)
-- =====================================================
-- Raúl: «queremos meter a nuestras novias a jugar». Cada persona nueva tiene su propio usuario del ERP con un rol nuevo, «jugador», que SOLO ve los
-- Juegos. Las da de alta Raúl (o Mario) desde la sala, con la contraseña que escribe él.
--
-- QUÉ HACE:
--   1. El rol «jugador» en el tipo user_role.
--   2. public.es_cliente() pasa a ser verdad también para los jugadores: así la cerradura del portal de clientes (384, la política restrictiva
--      «portal_sin_clientes» en todas las tablas y en los ficheros) les cierra la base entera igual que a un cliente. Los juegos van por el servidor
--      con la clave de servicio, así que no necesitan leer nada con su sesión. Para el equipo NO CAMBIA NADA.
--   3. juegos_jugadores: quién es cada persona de la sala además de Raúl y Mario (que son fijos en el código: 0 y 1), con su número (2, 3…).
--      Solo la clave de servicio.
--   4. public.juegos_cuentas_listas(): si todo lo anterior está en su sitio (el servidor no da altas hasta que lo esté). Solo la clave de servicio.
--
-- Se lanza a mano en el editor SQL de Supabase. IDEMPOTENTE: se puede volver a pegar.

-- ---------- 1. El rol ----------
ALTER TYPE public.user_role ADD VALUE IF NOT EXISTS 'jugador';

-- ---------- 2. La base cerrada también a los jugadores ----------
CREATE OR REPLACE FUNCTION public.es_cliente()
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
  SELECT EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role::text IN ('cliente', 'jugador'));
$$;
REVOKE ALL ON FUNCTION public.es_cliente() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.es_cliente() FROM anon;
GRANT EXECUTE ON FUNCTION public.es_cliente() TO authenticated, service_role;

-- ---------- 3. Las personas de la sala ----------
CREATE TABLE IF NOT EXISTS public.juegos_jugadores (
  user_id     UUID PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  numero      INTEGER NOT NULL UNIQUE CHECK (numero >= 2 AND numero < 100),
  nombre      TEXT NOT NULL CHECK (length(trim(nombre)) BETWEEN 1 AND 24),
  activo      BOOLEAN NOT NULL DEFAULT TRUE,
  creado_por  UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  creado_en   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
COMMENT ON TABLE public.juegos_jugadores IS 'Sala de juegos (393): las personas además de Raúl (0) y Mario (1), con su número de persona. Rol jugador: solo ven los Juegos. Solo la clave de servicio.';
ALTER TABLE public.juegos_jugadores ENABLE ROW LEVEL SECURITY;

-- ---------- 4. ¿Está todo? ----------
CREATE OR REPLACE FUNCTION public.juegos_cuentas_listas()
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
  SELECT EXISTS (SELECT 1 FROM pg_enum e JOIN pg_type t ON t.oid = e.enumtypid WHERE t.typname = 'user_role' AND e.enumlabel = 'jugador')
     AND pg_get_functiondef('public.es_cliente()'::regprocedure) LIKE '%jugador%'
     AND EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'juegos_jugadores');
$$;
REVOKE ALL ON FUNCTION public.juegos_cuentas_listas() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.juegos_cuentas_listas() FROM anon, authenticated;
GRANT EXECUTE ON FUNCTION public.juegos_cuentas_listas() TO service_role;

-- La tabla nueva, cerrada como todas (la política restrictiva de la 384)
SELECT public.portal_cerrar_tablas();

DO $$
BEGIN
  IF public.juegos_cuentas_listas() THEN
    RAISE NOTICE '393 OK · rol jugador, base cerrada a los jugadores y juegos_jugadores';
  ELSE
    RAISE EXCEPTION '393 no ha entrado entera';
  END IF;
END $$;
