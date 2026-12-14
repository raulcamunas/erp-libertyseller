-- =====================================================================
-- 394 · LOS AVISOS DE PAYSET: CADA MOVIMIENTO DEL BANCO, AL MOMENTO
-- =====================================================================
--
-- Payset no tiene API. Cada vez que entra o sale dinero manda un correo («New transaction to/from your account»); Raúl lo reenvía
-- solo desde su Gmail a pagos@libertyseller.es, que está conectado en Correo. El ERP lee esos correos, comprueba la firma de
-- Payset (DKIM) y apunta aquí el movimiento:
--
--   · entra dinero de un cliente  → se busca su factura abierta y se marca «cobrada» en Tesorería y en su portal;
--   · sale para un empleado        → queda apuntado como sueldo o liquidación;
--   · sale hacia vuestra cuenta    → envío a Wio.
--
-- SOLO EN EL ERP. A Zoho no se escribe nada desde aquí: a Zoho llega una vez al mes el extracto de las tres cuentas, que es lo que
-- de verdad cuadra la contabilidad (y lo único que trae los cambios de moneda, de los que Payset no manda correo). Al subirlo, los
-- movimientos que ya estaban aquí se marcan como «en el extracto».
--
-- Lo escribe el servidor (clave de servicio); el navegador solo lee, y solo los administradores. Un movimiento nuevo llega por el
-- canal en tiempo real y sale el aviso «Cheeeequeee, pago recibido de…».

CREATE TABLE IF NOT EXISTS public.payset_movimientos (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,

  -- El correo del que sale (correo_mensajes). Único: un correo se lee una sola vez, aunque no se entienda
  correo_mensaje_id UUID UNIQUE,
  -- «TX-1795464626345497»: el número de operación de Payset. Único: si Raúl y Mario reenvían el mismo aviso, cuenta una vez.
  -- NULL solo si el correo no se ha entendido (se queda para revisar)
  tx TEXT UNIQUE,

  sentido TEXT NOT NULL CHECK (sentido IN ('entra', 'sale')),
  importe NUMERIC(14, 2) NOT NULL DEFAULT 0 CHECK (importe >= 0),
  moneda TEXT NOT NULL DEFAULT 'EUR',
  -- La cuenta de Payset, por sus últimas cifras («…7942», «…0052»), si el correo lo dice
  cuenta TEXT,
  -- Quién paga (si entra) o a quién se paga (si sale), tal como lo escribe Payset
  contraparte TEXT NOT NULL DEFAULT '',
  -- «Description/reference»: «Tapas Party . Noviembre 2026», «Liquidacion», «November»…
  concepto TEXT NOT NULL DEFAULT '',
  fecha TIMESTAMPTZ NOT NULL,

  -- La firma del correo: 'valida' = lo ha mandado Payset de verdad. Con otra cosa no se marca nada solo: se revisa a mano
  firma TEXT NOT NULL CHECK (firma IN ('valida', 'no_valida')),

  -- Qué es y en qué ha quedado
  tipo TEXT NOT NULL CHECK (tipo IN ('cobro', 'sueldo', 'envio_propio', 'comision', 'pago', 'desconocido')),
  estado TEXT NOT NULL CHECK (estado IN ('aplicado', 'revisar', 'ignorado')),
  porque TEXT NOT NULL DEFAULT '',

  -- Si es un cobro: la factura a la que se ha casado
  zoho_invoice_id TEXT,
  factura_numero TEXT,
  treasury_client_id UUID REFERENCES public.treasury_clients(id) ON DELETE SET NULL,
  treasury_extra_id UUID REFERENCES public.treasury_extras(id) ON DELETE SET NULL,
  cliente_nombre TEXT,
  periodo DATE,

  -- Cuándo apareció en el extracto mensual que se sube a Zoho (NULL = todavía no)
  en_extracto_at TIMESTAMPTZ,
  -- Quién lo resolvió a mano (casar con una factura o ignorarlo), si fue a mano
  resuelto_por UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  resuelto_at TIMESTAMPTZ,

  creado_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS payset_movimientos_fecha_idx ON public.payset_movimientos (fecha DESC);
CREATE INDEX IF NOT EXISTS payset_movimientos_factura_idx ON public.payset_movimientos (zoho_invoice_id) WHERE zoho_invoice_id IS NOT NULL;

COMMENT ON TABLE public.payset_movimientos IS
  'Movimientos de Payset leidos de sus correos de aviso (pagos@). Solo ERP: marcan cobros en Tesoreria y en el portal; a Zoho llega el extracto mensual. Migracion 394.';

-- Quién paga por quién: «GFY LOGISTIC» paga lo de Tapas Party. Se aprende al casar un cobro (solo o a mano)
CREATE TABLE IF NOT EXISTS public.payset_pagadores (
  -- El nombre del pagador normalizado (sin tildes, sin «S.L.», en minúsculas)
  clave TEXT PRIMARY KEY,
  treasury_client_id UUID NOT NULL REFERENCES public.treasury_clients(id) ON DELETE CASCADE,
  actualizado_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

COMMENT ON TABLE public.payset_pagadores IS
  'Pagador de Payset -> cliente de Tesoreria, aprendido de los cobros ya casados. Migracion 394.';

-- ---------- Quién lo ve ----------
ALTER TABLE public.payset_movimientos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payset_pagadores ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Los movimientos de Payset los ven los administradores" ON public.payset_movimientos;
CREATE POLICY "Los movimientos de Payset los ven los administradores"
  ON public.payset_movimientos FOR SELECT
  TO authenticated
  USING (EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role = 'admin'));

-- Escribe solo el servidor con la clave de servicio: el navegador no inserta, no cambia ni borra
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.payset_movimientos FROM anon, authenticated;
REVOKE ALL ON public.payset_movimientos FROM anon;
REVOKE ALL ON public.payset_pagadores FROM anon, authenticated;

-- ---------- El canal en tiempo real: sin esto no sale el aviso al momento ----------
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime')
     AND NOT EXISTS (
       SELECT 1 FROM pg_publication_tables
       WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'payset_movimientos'
     ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.payset_movimientos;
  END IF;
END $$;

DO $$
BEGIN
  RAISE NOTICE '394 avisos de Payset: tablas % y %, en tiempo real: %',
    (SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'payset_movimientos'),
    (SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'payset_pagadores'),
    EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'payset_movimientos');
END $$;
