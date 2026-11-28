create table public.hotel_quartos (
  numero int primary key,
  status text not null default 'disponivel' check (status in ('disponivel','ocupado')),
  ocupante text
);
create table public.hotel_pedidos (
  id bigint generated always as identity primary key,
  criado_em timestamptz not null default now(),
  nome text not null check (char_length(nome) between 1 and 60),
  discord text not null check (char_length(discord) between 2 and 40),
  quarto int not null references public.hotel_quartos(numero),
  mensagem text check (char_length(mensagem) <= 500),
  email_enviado boolean not null default false
);
alter table public.hotel_quartos enable row level security;
alter table public.hotel_pedidos enable row level security;
insert into public.hotel_quartos (numero, status, ocupante) values
  (1,'ocupado','Dono do hotel'), (2,'ocupado','itzmee__'),
  (3,'disponivel',null), (4,'disponivel',null);
