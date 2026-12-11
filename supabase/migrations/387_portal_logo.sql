-- 387 · EL LOGO DE CADA CLIENTE EN SU PORTAL (11 dic 2026)
-- Raúl: «que tengamos la posibilidad de poner el logo del cliente» en el Inicio del portal.
-- Lo sube un administrador desde Gestión de cuentas › Portal de clientes (/api/portal-clientes/logo, con la clave de servicio).
-- Las imágenes van a un almacén PÚBLICO (se leen con su dirección, sin sesión): solo PNG, JPG o WebP de hasta 2 MB.
-- Nadie sube con su sesión: no hace falta ninguna política de escritura (la clave de servicio se salta RLS).

ALTER TABLE public.portal_accesos ADD COLUMN IF NOT EXISTS logo_url text;

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('portal-logos', 'portal-logos', true, 2097152, ARRAY['image/png', 'image/jpeg', 'image/webp'])
ON CONFLICT (id) DO NOTHING;

DO $$
BEGIN
  RAISE NOTICE '387 OK: portal_accesos.logo_url y el almacén portal-logos';
END $$;
