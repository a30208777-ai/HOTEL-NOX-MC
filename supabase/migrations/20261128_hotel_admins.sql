create table public.hotel_admins (email text primary key check (email = lower(email)));
alter table public.hotel_admins enable row level security;
insert into public.hotel_admins (email) values ('onemapasofficeal@gmail.com');
alter table public.hotel_pedidos add column resolvido boolean not null default false;
