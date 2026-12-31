-- 410 · PACKS EN EL STOCK (Shoplamp, 31 dic 2026)
--
-- Argi cuenta bombillas sueltas y en Amazon se venden lotes («Lote de 5»). El sincronismo publicaba las sueltas como lotes:
-- 4 bombillas eran 4 lotes y entró un pedido de 2 lotes que no se podía servir. Ahora el stock de esos SKU se divide entre las
-- unidades del pack (lib/stock-sync/packs.ts).

-- Las unidades del pack puestas a mano en el diccionario. NULL = lo dice el título del listing. 1 = suelto aunque el título diga «Pack»
ALTER TABLE public.stock_mappings
  ADD COLUMN IF NOT EXISTS unidades_pack INTEGER
  CHECK (unidades_pack IS NULL OR unidades_pack BETWEEN 1 AND 1000);

COMMENT ON COLUMN public.stock_mappings.unidades_pack IS
  'Unidades del ERP en cada unidad del SKU de Amazon (Lote de 5 = 5). NULL = se lee del título. Migración 410.';

-- Solo en los perfiles que lo tienen encendido: en Solter el artículo del ERP ya es el blíster que se vende
ALTER TABLE public.stock_read_profiles
  ADD COLUMN IF NOT EXISTS packs_por_titulo BOOLEAN NOT NULL DEFAULT false;

COMMENT ON COLUMN public.stock_read_profiles.packs_por_titulo IS
  'Divide el stock del ERP entre las unidades del pack que dice el título del listing. Migración 410.';

-- Encendido en el perfil de Shoplamp («Lectura de correo»)
UPDATE public.stock_read_profiles
   SET packs_por_titulo = true
 WHERE id = 'dbea3426-95d4-461e-b73e-111a279ee98f';

-- Tiene que salir: tiene_la_columna = true, shoplamp_encendido = true
SELECT
  EXISTS (SELECT 1 FROM information_schema.columns
           WHERE table_schema = 'public' AND table_name = 'stock_mappings' AND column_name = 'unidades_pack') AS tiene_la_columna,
  (SELECT packs_por_titulo FROM public.stock_read_profiles WHERE id = 'dbea3426-95d4-461e-b73e-111a279ee98f') AS shoplamp_encendido;
