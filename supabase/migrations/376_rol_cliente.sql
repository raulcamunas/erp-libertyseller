-- 376 · EL ROL «CLIENTE» EN LA BASE (4 dic 2026)
--
-- El ERP ya trata el rol 'cliente' (gente de fuera de la agencia: Remesas a FBA y «Mis informes»): Gestión de Usuarios deja elegirlo, el middleware y la
-- barra lateral lo tienen en cuenta… pero el tipo user_role de la base solo tenía 'admin', 'employee' y 'partner' (001 y 037). Crear o cambiar a un
-- usuario con rol «Cliente» fallaba y la pestaña «Accesos de clientes» de Informes Clientes no podía leer la lista
-- («invalid input value for enum user_role: "cliente"»).

ALTER TYPE public.user_role ADD VALUE IF NOT EXISTS 'cliente';

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_enum e JOIN pg_type t ON t.oid = e.enumtypid WHERE t.typname = 'user_role' AND e.enumlabel = 'cliente') THEN
    RAISE NOTICE '376 OK · user_role admite cliente';
  ELSE
    RAISE EXCEPTION '376 no ha entrado';
  END IF;
END $$;
