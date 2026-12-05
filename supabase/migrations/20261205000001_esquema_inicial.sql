-- Lucra+: tabelas por negócio, cada dono só vê os próprios dados (RLS)
create schema if not exists private;

create table public.negocios (
  id uuid primary key default gen_random_uuid(),
  dono uuid not null default auth.uid() references auth.users(id) on delete cascade,
  nome text not null check (char_length(nome) between 1 and 120),
  segmento text not null default 'outro',
  taxa numeric(5,2) not null default 12 check (taxa >= 0 and taxa < 90),
  margem numeric(5,2) not null default 20 check (margem >= 0 and margem < 90),
  canais text[] not null default array['Balcão','Delivery','Aplicativos'],
  created_at timestamptz not null default now()
);
create index on public.negocios(dono);

create or replace function private.e_dono(n uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.negocios where id = n and dono = (select auth.uid()));
$$;
revoke all on function private.e_dono(uuid) from public, anon;
grant usage on schema private to authenticated;
grant execute on function private.e_dono(uuid) to authenticated;

create table public.produtos (
  id uuid primary key default gen_random_uuid(),
  negocio_id uuid not null references public.negocios(id) on delete cascade,
  nome text not null check (char_length(nome) between 1 and 120),
  categoria text not null default 'principal',
  preco numeric(12,2) not null default 0 check (preco >= 0),
  custo numeric(12,2) not null default 0 check (custo >= 0),
  ativo boolean not null default true,
  created_at timestamptz not null default now()
);
create index on public.produtos(negocio_id);

create table public.periodos (
  id uuid primary key default gen_random_uuid(),
  negocio_id uuid not null references public.negocios(id) on delete cascade,
  mes date not null check (extract(day from mes) = 1),
  receitas jsonb not null default '[]'::jsonb,
  custos jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now(),
  unique (negocio_id, mes)
);

create table public.vendas (
  id uuid primary key default gen_random_uuid(),
  negocio_id uuid not null references public.negocios(id) on delete cascade,
  mes date not null check (extract(day from mes) = 1),
  produto_id uuid not null references public.produtos(id) on delete cascade,
  qtd integer not null default 0 check (qtd >= 0),
  preco numeric(12,2) not null default 0,
  custo numeric(12,2) not null default 0,
  unique (negocio_id, mes, produto_id)
);
create index on public.vendas(produto_id);

create table public.dividas (
  id uuid primary key default gen_random_uuid(),
  negocio_id uuid not null references public.negocios(id) on delete cascade,
  credor text not null default '',
  saldo numeric(12,2) not null default 0 check (saldo >= 0),
  parcela numeric(12,2) not null default 0 check (parcela >= 0),
  created_at timestamptz not null default now()
);
create index on public.dividas(negocio_id);

create table public.ideias (
  id uuid primary key default gen_random_uuid(),
  negocio_id uuid not null references public.negocios(id) on delete cascade,
  mes date not null,
  conteudo jsonb not null,
  created_at timestamptz not null default now()
);
create index on public.ideias(negocio_id, mes);

alter table public.negocios enable row level security;
alter table public.produtos enable row level security;
alter table public.periodos enable row level security;
alter table public.vendas enable row level security;
alter table public.dividas enable row level security;
alter table public.ideias enable row level security;

create policy "dono le" on public.negocios for select to authenticated using (dono = (select auth.uid()));
create policy "dono cria" on public.negocios for insert to authenticated with check (dono = (select auth.uid()));
create policy "dono altera" on public.negocios for update to authenticated using (dono = (select auth.uid())) with check (dono = (select auth.uid()));
create policy "dono apaga" on public.negocios for delete to authenticated using (dono = (select auth.uid()));

do $$ declare t text; begin
  foreach t in array array['produtos','periodos','vendas','dividas','ideias'] loop
    execute format('create policy "dono acessa" on public.%I for all to authenticated using ((select private.e_dono(negocio_id))) with check ((select private.e_dono(negocio_id)))', t);
  end loop;
end $$;
