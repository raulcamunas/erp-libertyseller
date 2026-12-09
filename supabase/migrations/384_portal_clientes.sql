-- =====================================================
-- 384 · PORTAL DE CLIENTES: un cliente entra al ERP con su usuario y ve SOLO lo suyo
-- =====================================================
-- Raúl, 9 dic 2026: dar a cada cliente su propio acceso al ERP (correo y contraseña) con los apartados que él marque: el Sellerboard de las
-- cuentas que le vincule, sus facturas de Zoho y sus informes.
--
-- POR QUÉ HACE FALTA CERRAR LA BASE ANTES (comprobado el 9 dic 2026 con un usuario cliente de prueba, creado y borrado en el acto): muchas
-- políticas viejas dejan leer a CUALQUIER usuario con sesión, porque se escribieron cuando todo el que tenía sesión era del equipo. Con la
-- clave pública del navegador y la sesión de un cliente se leían 24 tablas (la agenda con 6.757 citas, el CRM de clientes, los perfiles del
-- equipo, las tarifas de nómina, las comisiones, los leads de la web…) y se listaban las grabaciones de llamadas y los adjuntos de la agenda.
--
-- QUÉ HACE:
--   1. public.es_cliente(): ¿la sesión es de un usuario con rol 'cliente'?
--   2. portal_accesos: qué apartados y qué datos ve cada usuario cliente (solo la clave de servicio la lee; el portal va por /api/portal).
--   3. public.portal_cerrar_tablas(): pone en TODAS las tablas de public con RLS una política RESTRICTIVA «portal_sin_clientes»: un cliente
--      no ve ni toca ninguna fila (en profiles, solo la suya: el ERP la necesita para saber su rol). Las políticas restrictivas se suman con
--      un Y a las que ya hay: para el equipo NO CAMBIA NADA. También en storage.objects (los ficheros). El servidor la vuelve a llamar de vez
--      en cuando para cerrar las tablas que se creen después.
--   4. public.auditoria_portal(): qué tablas no tienen RLS, cuáles quedan sin cerrar, qué vistas puede leer alguien con sesión y qué funciones
--      SECURITY DEFINER puede ejecutar. Solo la clave de servicio.
--
-- Se lanza a mano en el editor SQL de Supabase. IDEMPOTENTE: se puede volver a pegar.

-- ---------- 1. ¿Es un cliente? ----------
-- SECURITY DEFINER: lee profiles sin pasar por sus políticas (si no, la política de profiles se llamaría a sí misma).
CREATE OR REPLACE FUNCTION public.es_cliente()
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
  SELECT EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role::text = 'cliente');
$$;
REVOKE ALL ON FUNCTION public.es_cliente() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.es_cliente() FROM anon;
GRANT EXECUTE ON FUNCTION public.es_cliente() TO authenticated, service_role;

-- ---------- 2. Qué ve cada usuario cliente ----------
CREATE TABLE IF NOT EXISTS public.portal_accesos (
  user_id         UUID PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  titulo          TEXT NOT NULL,                              -- el nombre del cliente tal como lo ve él («Yo By Yolanda»)
  apartados       TEXT[] NOT NULL DEFAULT '{}',               -- 'ventas' (Sellerboard) y 'facturas'; los informes van por informes_accesos (375)
  ventas_cuentas  UUID[] NOT NULL DEFAULT '{}',               -- las conexiones de Amazon (amazon_connections.id) que ve en su Sellerboard
  ventas_costes   BOOLEAN NOT NULL DEFAULT FALSE,             -- si puede poner el coste de sus productos
  zoho_contactos  TEXT[] NOT NULL DEFAULT '{}',               -- los contactos de Zoho Books cuyas facturas ve
  activo          BOOLEAN NOT NULL DEFAULT TRUE,
  creado_por      UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  creado_en       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  actualizado_en  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT portal_accesos_apartados CHECK (apartados <@ ARRAY['ventas', 'facturas', 'informes']::TEXT[])
);
COMMENT ON TABLE public.portal_accesos IS 'Portal de clientes (384): qué apartados y qué datos ve cada usuario con rol cliente. Solo la clave de servicio.';
ALTER TABLE public.portal_accesos ENABLE ROW LEVEL SECURITY;

-- ---------- 3. Cerrar todas las tablas (y los ficheros) a los clientes ----------
CREATE OR REPLACE FUNCTION public.portal_cerrar_tablas()
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  t RECORD;
  n INTEGER := 0;
BEGIN
  FOR t IN
    SELECT c.relname
    FROM pg_class c
    JOIN pg_namespace ns ON ns.oid = c.relnamespace
    WHERE ns.nspname = 'public'
      AND c.relkind IN ('r', 'p')
      AND c.relrowsecurity
      AND NOT EXISTS (SELECT 1 FROM pg_policies p WHERE p.schemaname = 'public' AND p.tablename = c.relname AND p.policyname = 'portal_sin_clientes')
  LOOP
    BEGIN
      IF t.relname = 'profiles' THEN
        -- Su propia fila sí: el middleware y la barra lateral la leen con su sesión para saber que es un cliente. Escribir, nada
        EXECUTE 'CREATE POLICY portal_sin_clientes ON public.profiles AS RESTRICTIVE FOR ALL TO authenticated '
             || 'USING (id = auth.uid() OR NOT (SELECT public.es_cliente())) WITH CHECK (NOT (SELECT public.es_cliente()))';
      ELSE
        EXECUTE format('CREATE POLICY portal_sin_clientes ON public.%I AS RESTRICTIVE FOR ALL TO authenticated '
                    || 'USING (NOT (SELECT public.es_cliente())) WITH CHECK (NOT (SELECT public.es_cliente()))', t.relname);
      END IF;
      n := n + 1;
    EXCEPTION WHEN OTHERS THEN
      RAISE NOTICE 'portal: no se ha podido cerrar % (%)', t.relname, SQLERRM;
    END;
  END LOOP;
  -- Los ficheros (grabaciones de llamadas, adjuntos de la agenda, documentos del CRM…)
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname = 'portal_sin_clientes') THEN
    BEGIN
      EXECUTE 'CREATE POLICY portal_sin_clientes ON storage.objects AS RESTRICTIVE FOR ALL TO authenticated '
           || 'USING (NOT (SELECT public.es_cliente())) WITH CHECK (NOT (SELECT public.es_cliente()))';
      n := n + 1;
    EXCEPTION WHEN OTHERS THEN
      RAISE NOTICE 'portal: no se ha podido cerrar storage.objects (%)', SQLERRM;
    END;
  END IF;
  RETURN n;
END;
$$;
REVOKE ALL ON FUNCTION public.portal_cerrar_tablas() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.portal_cerrar_tablas() FROM anon, authenticated;
GRANT EXECUTE ON FUNCTION public.portal_cerrar_tablas() TO service_role;

SELECT public.portal_cerrar_tablas() AS tablas_cerradas;

-- ---------- 4. Auditoría (solo el servidor) ----------
CREATE OR REPLACE FUNCTION public.auditoria_portal()
RETURNS JSONB
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public, pg_catalog
AS $$
  SELECT jsonb_build_object(
    'sin_rls', (
      SELECT COALESCE(jsonb_agg(c.relname ORDER BY c.relname), '[]'::jsonb)
      FROM pg_class c JOIN pg_namespace ns ON ns.oid = c.relnamespace
      WHERE ns.nspname = 'public' AND c.relkind IN ('r', 'p') AND NOT c.relrowsecurity
    ),
    'sin_cerrar', (
      SELECT COALESCE(jsonb_agg(c.relname ORDER BY c.relname), '[]'::jsonb)
      FROM pg_class c JOIN pg_namespace ns ON ns.oid = c.relnamespace
      WHERE ns.nspname = 'public' AND c.relkind IN ('r', 'p') AND c.relrowsecurity
        AND NOT EXISTS (SELECT 1 FROM pg_policies p WHERE p.schemaname = 'public' AND p.tablename = c.relname AND p.policyname = 'portal_sin_clientes')
    ),
    'ficheros_cerrados', EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname = 'portal_sin_clientes'),
    -- Tablas SIN RLS que un usuario con sesión puede leer: ahí la política no sirve (no hay RLS que la aplique)
    'sin_rls_con_sesion', (
      SELECT COALESCE(jsonb_agg(c.relname ORDER BY c.relname), '[]'::jsonb)
      FROM pg_class c JOIN pg_namespace ns ON ns.oid = c.relnamespace
      WHERE ns.nspname = 'public' AND c.relkind IN ('r', 'p') AND NOT c.relrowsecurity
        AND has_table_privilege('authenticated', c.oid, 'SELECT')
    ),
    -- Vistas que un usuario con sesión puede leer. Sin security_invoker, una vista lee como su dueño y se salta las políticas de sus tablas
    'vistas_con_sesion', (
      SELECT COALESCE(jsonb_agg(jsonb_build_object(
        'vista', c.relname,
        'invoker', COALESCE(c.reloptions::text[] && ARRAY['security_invoker=true', 'security_invoker=on'], FALSE)
      ) ORDER BY c.relname), '[]'::jsonb)
      FROM pg_class c JOIN pg_namespace ns ON ns.oid = c.relnamespace
      WHERE ns.nspname = 'public' AND c.relkind IN ('v', 'm') AND has_table_privilege('authenticated', c.oid, 'SELECT')
    ),
    'funciones_definer_con_sesion', (
      SELECT COALESCE(jsonb_agg(jsonb_build_object(
        'funcion', p.proname || '(' || pg_get_function_identity_arguments(p.oid) || ')',
        'sin_sesion', has_function_privilege('anon', p.oid, 'EXECUTE')
      ) ORDER BY p.proname), '[]'::jsonb)
      FROM pg_proc p JOIN pg_namespace ns ON ns.oid = p.pronamespace
      WHERE ns.nspname = 'public' AND p.prosecdef AND has_function_privilege('authenticated', p.oid, 'EXECUTE')
    )
  );
$$;
REVOKE ALL ON FUNCTION public.auditoria_portal() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.auditoria_portal() FROM anon, authenticated;
GRANT EXECUTE ON FUNCTION public.auditoria_portal() TO service_role;

DO $$
BEGIN
  IF to_regclass('public.portal_accesos') IS NOT NULL
     AND EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'appointments' AND policyname = 'portal_sin_clientes') THEN
    RAISE NOTICE '384 OK · portal_accesos creada · tablas cerradas a los clientes';
  END IF;
END $$;
