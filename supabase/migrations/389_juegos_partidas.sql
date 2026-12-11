-- 389 · Clasificación de los Juegos (11 dic 2026)
--
-- Una fila por partida terminada en la sala de juegos de Raúl y Mario (brisca, póker, dominó, damas, ajedrez): quién gana, quién pierde o si es empate.
-- Las partidas a medias viven en la memoria del servidor; esto es solo para la clasificación. Sin políticas: solo la lee y escribe el servidor.
-- Sin esta tabla los juegos funcionan igual y la clasificación sale vacía.

create table if not exists public.juegos_partidas (
  id uuid primary key default gen_random_uuid(),
  juego text not null check (juego in ('brisca', 'poker', 'domino', 'damas', 'ajedrez')),
  ganador uuid,
  perdedor uuid,
  empate boolean not null default false,
  motivo text not null default '',
  detalle jsonb not null default '{}'::jsonb,
  terminada_en timestamptz not null default now()
);

create index if not exists juegos_partidas_terminada_idx on public.juegos_partidas (terminada_en desc);

alter table public.juegos_partidas enable row level security;

comment on table public.juegos_partidas is 'Partidas terminadas de la sala de juegos (Raúl contra Mario), para la clasificación';

DO $$
BEGIN
  RAISE NOTICE '389 OK: juegos_partidas';
END $$;
