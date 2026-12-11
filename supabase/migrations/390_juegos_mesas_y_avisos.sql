-- 390 · Juegos: partidas que se quedan a medias, banca del póker, el Pumba y los avisos de «te toca» (11 dic 2026)
--
--   juegos_mesas         Cada mesa a medias (una por juego) y la banca de fichas del póker (clave «sala»): si el servidor se reinicia o uno cierra
--                        la pestaña, la partida sigue donde estaba. Cerrada al navegador: solo el servidor.
--   juegos_partidas      Admite el juego nuevo, «pumba».
--   notifications        Admite el tipo «juego»: «Te toca en el Ajedrez» en la campana (y en el móvil con los avisos activados).
--
-- Sin esta migración los juegos funcionan igual, pero las partidas a medias se pierden al desplegar y no avisan.
-- IDEMPOTENTE: se puede volver a pegar sin romper nada.
-- Aviso para otras ramas: si una migración posterior reescribe la lista de notifications_type_check, tiene que incluir 'juego'.

create table if not exists public.juegos_mesas (
  clave text primary key,
  version integer not null default 0,
  estado jsonb not null default '{}'::jsonb,
  actualizada_en timestamptz not null default now()
);

alter table public.juegos_mesas enable row level security;

comment on table public.juegos_mesas is 'Las mesas a medias de la sala de juegos (Raúl contra Mario) y la banca del póker. Cerrada al navegador';

-- El Pumba en la clasificación
alter table public.juegos_partidas drop constraint if exists juegos_partidas_juego_check;
alter table public.juegos_partidas add constraint juegos_partidas_juego_check check (juego in ('brisca', 'pumba', 'poker', 'domino', 'damas', 'ajedrez'));

-- El tipo «juego» en la campana: se añade a la lista que haya, sin quitar ninguno
do $$
declare
  def         text;
  tipos       text[];
  n_literales integer;
  n_text      integer;
  lista       text;
begin
  select pg_get_constraintdef(oid) into def from pg_constraint
   where conname = 'notifications_type_check' and conrelid = 'public.notifications'::regclass;
  if def is null then
    raise exception 'No encuentro la comprobación notifications_type_check de la campana.';
  end if;
  if def like '%''juego''%' then
    return;
  end if;
  select array_agg(distinct m[1]) into tipos from regexp_matches(def, '''([^'']+)''', 'g') as m;
  select count(*) into n_literales from regexp_matches(def, '''([^'']+)''', 'g');
  select count(*) into n_text      from regexp_matches(def, '''::text', 'g');
  if tipos is null or array_length(tipos, 1) < 5 or n_literales <> n_text then
    raise exception 'No he podido leer la lista de tipos de la campana (%). Revísala a mano.', def;
  end if;
  tipos := array_append(tipos, 'juego');
  select string_agg(quote_literal(t), ', ' order by t) into lista from unnest(tipos) as t;
  alter table public.notifications drop constraint notifications_type_check;
  execute format('alter table public.notifications add constraint notifications_type_check check (type in (%s))', lista);
end $$;

-- Comprobación: las tres columnas tienen que decir «true»
select
  (select to_regclass('public.juegos_mesas') is not null) as tiene_la_tabla_de_mesas,
  (select pg_get_constraintdef(oid) like '%''pumba''%' from pg_constraint where conname = 'juegos_partidas_juego_check' and conrelid = 'public.juegos_partidas'::regclass) as admite_el_pumba,
  (select pg_get_constraintdef(oid) like '%''juego''%' from pg_constraint where conname = 'notifications_type_check' and conrelid = 'public.notifications'::regclass) as la_campana_admite_juegos;
