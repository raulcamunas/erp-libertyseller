-- 378 · INFORMES CLIENTES · MÓDULOS POR CLIENTE (7 dic 2026)
--
-- Raúl: «hazlo como por módulos». Cada cliente elige qué módulos lleva su informe (producto a producto, lo que hemos hecho, desglose de acciones de
-- PPC, publicidad, visibilidad en las búsquedas, reseñas, competencia, Buy Box y precios, stock y reposición, rentabilidad, los últimos 12 meses).
-- NULL = los de su enfoque (marca propia / reventa / mixto). Las marcas propias de un cliente mixto NO van aquí: son la lista de siempre
-- (amazon_marcas_propias → amazon_listings.es_marca_propia).

ALTER TABLE public.informes_config ADD COLUMN IF NOT EXISTS modulos TEXT[];

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'informes_config' AND column_name = 'modulos') THEN
    RAISE NOTICE '378 OK · informes_config.modulos creada';
  ELSE
    RAISE EXCEPTION '378 no ha entrado';
  END IF;
END $$;
