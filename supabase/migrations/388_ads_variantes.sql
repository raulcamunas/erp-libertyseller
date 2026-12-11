-- 388 · Variantes de un producto de Marketing Test (11 dic 2026)
--
-- Otros colores o tallas del mismo producto. No llevan campañas propias: se anuncian dentro de las campañas del producto principal (lib/ads/variantes.ts).
-- Lista de {asin, sku}. Sin esta columna el ERP sigue funcionando: los productos se leen sin variantes y guardar una dice qué migración falta.

alter table public.ads_productos
  add column if not exists variantes jsonb not null default '[]'::jsonb;

comment on column public.ads_productos.variantes is 'Otros colores o tallas del producto, [{asin, sku}]: se anuncian en sus mismas campañas';
