-- 374 · PORTICO LLC: COMISIÓN SOBRE EL BENEFICIO, EN DÓLARES Y EN SU PROPIA FACTURA
--
-- Raúl, 3 dic 2026: la cuenta de Amazon EE. UU. de Portico (el negocio con Ham Master) paga el 15 % del beneficio neto del mes, sacado del
-- «Tablero de productos» de Sellerboard, que viene en dólares. Se factura aparte, en dólares (no se suma a Ham Master). En la comisión de
-- febrero de 2027 —el mes 6— se cobra ADEMÁS el 35 % del beneficio de agosto 2026 a enero 2027 (el Sellerboard de esos seis meses, que se
-- cuelga en Tax Reports junto al de enero); después sigue el 15 %. Ese tramo está en el código (TRAMOS_EXTRA, lib/comisiones-puente/tipos.ts).
--
-- Dos monedas, cada una en su sitio:
--   · clients.moneda             → en qué moneda viene el informe de la cuenta (la comisión se calcula y se enseña en ella).
--   · treasury_clients.currency  → en qué moneda se le factura. Tesorería lo pasa a euros solo para sus totales.
-- Las dos nacen en EUR: nadie más cambia.

ALTER TABLE public.clients
  ADD COLUMN IF NOT EXISTS moneda TEXT NOT NULL DEFAULT 'EUR' CHECK (moneda IN ('EUR', 'USD'));
COMMENT ON COLUMN public.clients.moneda IS 'Moneda del informe de la cuenta: la comisión se calcula y se enseña en ella (migración 374).';

ALTER TABLE public.treasury_clients
  ADD COLUMN IF NOT EXISTS currency TEXT NOT NULL DEFAULT 'EUR' CHECK (currency IN ('EUR', 'USD'));
COMMENT ON COLUMN public.treasury_clients.currency IS 'Moneda en la que se factura al cliente. Tesorería la pasa a euros para sus totales (migración 374).';

-- El cliente de comisiones: 15 % del beneficio neto, informe en dólares
INSERT INTO public.clients (name, base_commission_rate, modo_calculo, moneda)
VALUES ('Portico LLC', 0.15, 'beneficio', 'USD')
ON CONFLICT (name) DO UPDATE
  SET base_commission_rate = EXCLUDED.base_commission_rate, modo_calculo = EXCLUDED.modo_calculo, moneda = EXCLUDED.moneda;

-- Su fila de Tesorería, facturada en dólares, al final de la lista
INSERT INTO public.treasury_clients (name, is_active, position, currency)
SELECT 'Portico LLC', true, (SELECT COALESCE(MAX(position), 0) + 1 FROM public.treasury_clients), 'USD'
WHERE NOT EXISTS (SELECT 1 FROM public.treasury_clients WHERE name = 'Portico LLC');

UPDATE public.clients c
SET treasury_client_id = t.id
FROM public.treasury_clients t
WHERE c.name = 'Portico LLC' AND t.name = 'Portico LLC' AND c.treasury_client_id IS NULL;

-- Su fila en Tax Reports: el Tablero de productos de Sellerboard cada mes
INSERT INTO public.tax_report_clientes (nombre, tipo_fichero, activo, client_id)
SELECT 'Portico LLC', 'Sellerboard', true, id FROM public.clients WHERE name = 'Portico LLC'
ON CONFLICT (nombre) DO NOTHING;

SELECT c.name, c.base_commission_rate, c.modo_calculo, c.moneda, t.name AS tesoreria, t.currency, x.nombre AS tax_reports
FROM public.clients c
LEFT JOIN public.treasury_clients t ON t.id = c.treasury_client_id
LEFT JOIN public.tax_report_clientes x ON x.client_id = c.id
WHERE c.name = 'Portico LLC';
