create table public.hotel_avisos (
  id bigint generated always as identity primary key,
  criado_em timestamptz not null default now(),
  titulo text not null check (char_length(titulo) between 1 and 120),
  texto text not null check (char_length(texto) <= 4000),
  tipo text not null default 'info' check (tipo in ('info','evento','importante')),
  fixado boolean not null default false,
  publicado boolean not null default true
);
alter table public.hotel_avisos enable row level security;
