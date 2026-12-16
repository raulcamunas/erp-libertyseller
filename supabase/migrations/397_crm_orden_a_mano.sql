-- 397 · CRM de clientes: el orden puesto a mano arrastrando las filas (16 dic 2026)
-- Raúl: «añádeme en el lateral izquierdo un drag and drop para que pueda subir o bajar las filas y reordenarlas».
-- El orden es de todos, como en Notion: una posición por cliente. NULL = todavía sin colocar (sale arriba, por fecha de llamar).
-- Quien puede cambiar el cliente puede cambiar su posición: las políticas de UPDATE de crm_clients (212, 261) ya lo deciden.
ALTER TABLE public.crm_clients ADD COLUMN IF NOT EXISTS posicion double precision;

COMMENT ON COLUMN public.crm_clients.posicion IS 'Orden a mano de la tabla del CRM (arrastrar filas). NULL = sin colocar.';

NOTIFY pgrst, 'reload schema';
