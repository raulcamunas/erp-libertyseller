-- ============================================================================
-- 366 · EL SELLERBOARD DE CADA CLIENTE: ENLACE + CLAVE (30 nov 2026)
-- ============================================================================
--   Cada cliente recibe un enlace (/ventas/<token>) y una clave para ver su tablero de ventas al día (baldosas, gráfico, cuenta de resultados, productos y
--   pedidos) de SUS cuentas y poner el coste de sus productos. Se crean en Sellerboard → Accesos de clientes (solo administradores).
--   · La clave va cifrada (scrypt): solo se enseña al crearla o cambiarla. Cambiarla cierra las sesiones abiertas (la cookie va firmada con su hash).
--   · Tras 10 claves mal seguidas, 15 minutos sin poder entrar.
--   · Solo la lee y la escribe el servidor (sin políticas: nadie más la toca).
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.ventas_accesos (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  titulo          TEXT NOT NULL,
  token           TEXT NOT NULL UNIQUE,
  clave_hash      TEXT NOT NULL,
  cuentas         UUID[] NOT NULL DEFAULT '{}',
  puede_costes    BOOLEAN NOT NULL DEFAULT true,
  activo          BOOLEAN NOT NULL DEFAULT true,
  creado_por      UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  creado_en       TIMESTAMPTZ NOT NULL DEFAULT now(),
  ultimo_acceso   TIMESTAMPTZ,
  accesos         INTEGER NOT NULL DEFAULT 0,
  fallos          INTEGER NOT NULL DEFAULT 0,
  bloqueado_hasta TIMESTAMPTZ
);

ALTER TABLE public.ventas_accesos ENABLE ROW LEVEL SECURITY;

SELECT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'ventas_accesos') AS ventas_accesos;
