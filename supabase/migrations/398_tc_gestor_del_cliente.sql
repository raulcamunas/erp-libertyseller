-- Tareas Clientes: quién gestiona cada cliente (16 dic 2026). Se elige en la tarjeta del cliente, en el inicio de Tareas Clientes, y sale arriba a la derecha con su cara.
-- Solo en el ERP: la sincronización con Notion no lo toca. Lo cambian los administradores.
ALTER TABLE public.tc_clientes ADD COLUMN IF NOT EXISTS gestor_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL;
COMMENT ON COLUMN public.tc_clientes.gestor_id IS 'Quién gestiona el cliente (se ve en su tarjeta del inicio de Tareas Clientes). Null = sin responsable.';
NOTIFY pgrst, 'reload schema';
