-- ============================================================================
-- 405 · REMESAS A FBA: DATOS DE RECOGIDA DE UPS DE CADA CLIENTE (pestaña «Ficha»)
-- ============================================================================
--
-- 22 dic 2026, Raúl: «pon en el ERP el link de UPS, que copie y pegue la tabla de Amazon y que el ERP me devuelva todos los datos
-- para copiar y pegar; y en la ficha, los datos que pide UPS de ese cliente».
--
-- Lo que pide el formulario de recogida de UPS (wwwapps.ups.com/apps/pickup/request) y no cambia de un envío a otro: empresa,
-- contacto, dirección, teléfono, horas, punto de recogida, instrucciones y correos de aviso. Una fila por cliente. Los límites
-- de caracteres de UPS (27 la empresa, 22 el contacto…) los pone el servidor (lib/fba/recogida-ups.ts).
--
-- Solo la agencia. Lo escribe el servidor con la clave de servicio: RLS activado y sin permisos para authenticated/anon (como la 399).
-- El código funciona SIN esta migración: la tarjeta dice que falta lanzarla y no deja guardar (lo de pegar la tabla sí va).
-- Se lanza en el editor SQL de Supabase. IDEMPOTENTE. Al final sale una fila con comprobaciones: todas true.
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.fba_recogida_ups (
  client_id             UUID PRIMARY KEY REFERENCES public.amazon_clients(id) ON DELETE CASCADE,
  empresa               TEXT NOT NULL,
  contacto              TEXT,
  direccion1            TEXT NOT NULL,
  direccion2            TEXT,
  direccion3            TEXT,
  otros_datos           TEXT,
  ciudad                TEXT NOT NULL,
  codigo_postal         TEXT NOT NULL,
  telefono              TEXT NOT NULL,
  extension             TEXT,
  domicilio_particular  BOOLEAN NOT NULL DEFAULT false,
  hora_lista            TEXT,
  hora_cierre           TEXT,
  punto_recogida        TEXT,
  instrucciones         TEXT,
  correos               TEXT,
  actualizado_por       UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  updated_at            TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

COMMENT ON TABLE public.fba_recogida_ups IS 'Datos de recogida de UPS de cada cliente de Remesas a FBA (pestaña Ficha): lo que se copia en el formulario de recogida de UPS. Solo agencia.';

ALTER TABLE public.fba_recogida_ups ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.fba_recogida_ups FROM authenticated, anon;

SELECT
  EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'fba_recogida_ups') AS tiene_la_tabla,
  (SELECT relrowsecurity FROM pg_class WHERE oid = 'public.fba_recogida_ups'::regclass) AS tiene_rls;
