-- 391 · Sala de juegos: el Poo Fighters (11 dic 2026)
--
--   juegos_partidas   Admite el juego nuevo, «poo». Las mesas (juegos_mesas) no tienen lista de juegos: no hace falta tocarlas.
--
-- Se puede lanzar dos veces sin romper nada.

alter table public.juegos_partidas drop constraint if exists juegos_partidas_juego_check;
alter table public.juegos_partidas add constraint juegos_partidas_juego_check check (juego in ('brisca', 'pumba', 'poo', 'poker', 'domino', 'damas', 'ajedrez'));

-- Comprobación: tiene que decir «true»
select (select pg_get_constraintdef(oid) like '%''poo''%' from pg_constraint where conname = 'juegos_partidas_juego_check' and conrelid = 'public.juegos_partidas'::regclass) as admite_el_poo_fighters;
