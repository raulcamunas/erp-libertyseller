-- ==================================================================
-- 396 · EL CRM DE CLIENTES SOLO ENSEÑA LO QUE SE METE A MANO
-- ==================================================================
--
-- Desde la 153 cada cita agendada crea sola su ficha en crm_clients, y todas
-- salían en «CRM de clientes». Raúl y Mario quieren el CRM como su Notion: solo
-- los clientes que ellos meten, a mano o con el botón «Mover a CRM clientes» de
-- la ficha de la cita en la Agenda.
--
-- La ficha de la cita se sigue creando (de ella tiran las notas de Gemini, el
-- guion de la reunión y otras pantallas), pero nace OCULTA: en_crm = false.
-- No se borra nada: ocultar es reversible con el botón de la Agenda.

-- ---------- 1. La marca ----------
ALTER TABLE public.crm_clients
  ADD COLUMN IF NOT EXISTS en_crm BOOLEAN NOT NULL DEFAULT true;

COMMENT ON COLUMN public.crm_clients.en_crm IS
  'Sale en la pantalla «CRM de clientes». Las fichas que crea una cita nacen en false; el alta a mano y el botón «Mover a CRM clientes» de la Agenda la ponen en true.';

CREATE INDEX IF NOT EXISTS crm_clients_en_crm_idx ON public.crm_clients (en_crm);

-- ---------- 2. Las fichas nuevas de las citas nacen ocultas ----------
CREATE OR REPLACE FUNCTION public.sync_crm_client_from_appointment()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.is_external = false THEN
    INSERT INTO public.crm_clients (appointment_id, owner_id, en_crm)
    VALUES (NEW.id, COALESCE(NEW.assigned_closer_id, NEW.comercial_id), false)
    ON CONFLICT (appointment_id) DO NOTHING;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- ---------- 3. Las que ya existen ----------
-- Se quedan en el CRM: las metidas a mano (sin cita), los leads del Notion de
-- Mario (importados el 15 dic 2026) y las de citas que ya se trabajaron (Opinas,
-- y los perdidos con propuesta o notas). El resto de fichas de citas se ocultan.
UPDATE public.crm_clients
   SET en_crm = false
 WHERE appointment_id IS NOT NULL
   AND id NOT IN (SELECT id FROM (VALUES
    ('8dbf2501-5e1b-4228-b419-9e7350c74d4d'::uuid), -- ADTEK MX - Fidel
    ('81c43f39-70e3-4599-8f2d-e0c4298d511f'::uuid), -- !!Anil BHAGWAN NAWAl
    ('e63ad60a-85d7-4169-ab30-958565b33cd1'::uuid), -- !!FUNTASTYC - Bebiana
    ('366a445e-f4c8-4990-8fad-77f50aebb283'::uuid), -- AG LogiShop - Antonio
    ('75587533-dd48-47ff-99e7-ae2b1fce2725'::uuid), -- Agrobull - Edu
    ('edeb61f4-93ab-41a2-aa25-d718e88afc8f'::uuid), -- Beauty Easy - Jairo
    ('971a2133-17c9-4422-9ae5-6fa9b7a1824f'::uuid), -- Bebemoon - Alejandro (México)
    ('cc31ee73-6d70-4dce-b91b-71695506c86a'::uuid), -- Belker - Pablo (México)
    ('a99a821a-a51b-4996-a1b1-66c8f54bb0b6'::uuid), -- Bizarros y Atrevidos - David Portilla
    ('dd73552e-37b8-4562-9c70-3acf9cafaa25'::uuid), -- C H E R K Y F O O D S - Carlos
    ('dbc45778-7596-41fa-97df-77561c56cc4f'::uuid), -- CULTIVERS - Lucia
    ('06de096d-5853-4cdf-9635-07b804933c82'::uuid), -- Centromúsica - Guillermo
    ('4e991388-301f-410c-afdd-8763390a7581'::uuid), -- Comerbat - Iván
    ('5892a9ff-fc3e-44b8-8ceb-7cb3ea5439a7'::uuid), -- Comercial Nespral - Juan
    ('fc99f4dc-1100-4e55-9b3d-a2014a9ca322'::uuid), -- Consumibles Puebla (México)
    ('e30c8833-278e-40f2-8075-5cf0c03f9104'::uuid), -- Cuida tu cabello - Joaquin
    ('4a6a6b7e-5527-488c-a120-13a31d7a3cb4'::uuid), -- DISHKIR - Manish
    ('9d4212e5-9518-476e-b8bc-7b4bfaf28f3c'::uuid), -- DM Digital World - Dmytro
    ('a0dd0201-e74f-4b96-a293-c2b1392706a7'::uuid), -- DUCAVAL - Laura
    ('2f8c2f44-f7a1-4dec-8794-73226c266eaf'::uuid), -- David López Arribas
    ('d2c1f975-17d6-449c-8de7-25ec80d51625'::uuid), -- Encanto México - Brandon (México)
    ('7b9ca63c-22ad-4817-bdfc-9ecf244fde17'::uuid), -- Ferreteria Gonzalez - Jesus
    ('7ec7dd05-0642-4803-a28a-6a1fdd0945ac'::uuid), -- Gadelli - Mark (México)
    ('3bec5eb0-03ee-416e-90f3-df8b9b6f136b'::uuid), -- HNOS Pemuz - José
    ('cb63d7ae-5742-4227-ac09-bec6601ca5c1'::uuid), -- Infinite Derma - Alejandro (México)
    ('7619bbcf-709f-4a29-b58c-802010a60f08'::uuid), -- Juega Bien - Gaby (México)
    ('988d8286-36bb-44ae-9da4-88a0650c026d'::uuid), -- Nuria - Gaherproga (España)
    ('09e5bd41-2b5b-45ce-9e13-b9c6250f3373'::uuid), -- Nutrikosm - Merce (España)
    ('08a700f6-8a57-4309-97b4-b87b871fb07b'::uuid), -- PINTURAS ALEJO - Lidia
    ('d7e52d7d-27ba-4c3d-94fb-321d2d94427b'::uuid), -- Paco
    ('429d13a8-a37a-4720-9176-aa8f0f8d6551'::uuid), -- Padel - Oscar
    ('8f3cc832-3b72-45d6-b291-5baeffbd845f'::uuid), -- Pao Loza Store - Jorge (México)
    ('49afc1d8-ef2f-4355-8c9b-b63dd9f997e7'::uuid), -- Petbióticos - Jose
    ('36c0ba51-bf97-4915-844f-8acfb65bc251'::uuid), -- Plumoteca - Hugo (México)
    ('43a4f531-7dff-4fa6-93de-73633a0698a2'::uuid), -- Rines Vega - Rubi (México)
    ('b97f0964-478b-4e5c-8604-e09ffc4454fa'::uuid), -- Riojatech - Emmanuel
    ('d5a2ce76-fa0b-441d-a48a-2f67aa0ff3b8'::uuid), -- SAYGU - José (España)
    ('c15c3f4e-f8a2-4f2b-8a7d-6bb61ad5986a'::uuid), -- Sombreros Mengual - Jaume
    ('a86c77c6-4810-4cf8-bac4-1541e1e5a6b7'::uuid), -- Subblime - Kiko
    ('5c70ba0c-bdc3-475c-ad61-4db99514e9a6'::uuid), -- The Good Guys Brand - Carlo (México)
    ('8d032b6a-77e3-47a7-b5c6-4f57394372e9'::uuid), -- Vision el Valle - Jorge y Marcos
    ('1e8c041d-b416-46e7-af98-817f250b40b2'::uuid), -- WorkHome - Loli
    ('750cd288-87f2-42ef-b219-a6607db92362'::uuid), -- Zolstice - Draco (México)
    ('0225b67f-013e-417e-9d1d-a5127621392b'::uuid), -- Opinas (cliente cerrado)
    ('be47ec13-5e90-4f80-8060-3c4c257aa1bd'::uuid), -- ZBikes
    ('5dd424d2-60d2-46ac-94c2-cb08d0cd7d2b'::uuid), -- EVO Computer
    ('067faeca-20aa-4962-937c-b540d48e2912'::uuid), -- Vimbio
    ('750ef635-799c-4fd5-81ab-dbb101001025'::uuid)  -- Pro Vet Mascotas
   ) AS quedan(id));
