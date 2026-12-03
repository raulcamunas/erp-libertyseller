-- 373 · QUITAR UN CLIENTE DE UN MES EN TESORERÍA
--
-- La tabla del mes enseña todos los clientes activos, tengan algo o no. Esta marca saca a uno de ese mes sin borrar el
-- cliente ni tocar los meses anteriores: su fila del mes se queda vacía y «quitada».
--
-- Se arrastra hacia delante: un cliente quitado tampoco sale en los meses siguientes mientras no tenga fila propia en ellos
-- (si se fue, no vuelve a aparecer cada mes). Se devuelve desde la pestaña «Quitados», y si entra un importe en un mes
-- —un fee, una comisión del informe— ese mes vuelve a contar solo.

ALTER TABLE public.treasury_client_months
  ADD COLUMN IF NOT EXISTS quitado BOOLEAN NOT NULL DEFAULT false;

COMMENT ON COLUMN public.treasury_client_months.quitado IS
  'Cliente quitado de este mes en Tesorería (y de los siguientes sin fila propia). Solo cuenta si la fila no tiene fee ni comisión.';

SELECT count(*) FILTER (WHERE quitado) AS quitados, count(*) AS filas FROM public.treasury_client_months;
