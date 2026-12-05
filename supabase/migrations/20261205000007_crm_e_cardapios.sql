-- CRM
create table public.clientes (
  id uuid primary key default gen_random_uuid(),
  negocio_id uuid not null references public.negocios(id) on delete cascade,
  nome text not null check (char_length(nome) between 1 and 120),
  telefone text not null default '',
  email text not null default '',
  aniversario date,
  origem text not null default '',
  etiquetas text[] not null default '{}',
  notas text not null default '',
  created_at timestamptz not null default now()
);
create index on public.clientes(negocio_id);

create table public.interacoes (
  id uuid primary key default gen_random_uuid(),
  negocio_id uuid not null references public.negocios(id) on delete cascade,
  cliente_id uuid not null references public.clientes(id) on delete cascade,
  tipo text not null check (tipo in ('compra','contato','nota')),
  valor numeric(12,2) not null default 0 check (valor >= 0),
  descricao text not null default '',
  em timestamptz not null default now()
);
create index on public.interacoes(cliente_id, em desc);
create index on public.interacoes(negocio_id, em desc);

alter table public.clientes enable row level security;
alter table public.interacoes enable row level security;
create policy "dono acessa" on public.clientes for all to authenticated using ((select private.e_dono(negocio_id))) with check ((select private.e_dono(negocio_id)));
create policy "dono acessa" on public.interacoes for all to authenticated using ((select private.e_dono(negocio_id))) with check ((select private.e_dono(negocio_id)));

-- Leitura de cardápio por IA
create table public.cardapios (
  id uuid primary key default gen_random_uuid(),
  negocio_id uuid not null references public.negocios(id) on delete cascade,
  arquivo text not null,
  itens jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);
create index on public.cardapios(negocio_id, created_at desc);
alter table public.cardapios enable row level security;
create policy "dono acessa" on public.cardapios for all to authenticated using ((select private.e_dono(negocio_id))) with check ((select private.e_dono(negocio_id)));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('cardapios', 'cardapios', false, 10485760, array['image/jpeg','image/png','image/webp','image/gif','application/pdf'])
on conflict (id) do nothing;

create policy "dono envia cardapio" on storage.objects for insert to authenticated
  with check (bucket_id = 'cardapios' and (select private.e_dono(((storage.foldername(name))[1])::uuid)));
create policy "dono le cardapio" on storage.objects for select to authenticated
  using (bucket_id = 'cardapios' and (select private.e_dono(((storage.foldername(name))[1])::uuid)));
create policy "dono apaga cardapio" on storage.objects for delete to authenticated
  using (bucket_id = 'cardapios' and (select private.e_dono(((storage.foldername(name))[1])::uuid)));

-- A cota de IA passa a contar promoções e cardápios lidos
create or replace function public.meu_plano() returns jsonb
language sql stable security definer set search_path = '' as $$
  with inicio as (select date_trunc('month', now() at time zone 'America/Sao_Paulo') at time zone 'America/Sao_Paulo' as t)
  select jsonb_build_object(
    'id', p.id, 'nome', p.nome, 'preco', p.preco_mensal, 'limites', p.limites,
    'valido_ate', (select a.valido_ate from public.assinaturas a where a.user_id = (select auth.uid()) and p.id <> 'gratis'),
    'ia_usadas',
      (select count(*) from public.ideias i join public.negocios n on n.id = i.negocio_id where n.dono = (select auth.uid()) and i.created_at >= (select t from inicio))
    + (select count(*) from public.cardapios c join public.negocios n on n.id = c.negocio_id where n.dono = (select auth.uid()) and c.created_at >= (select t from inicio)),
    'pedido', (select pp.plano from public.pedidos_plano pp where pp.user_id = (select auth.uid()) and pp.status = 'pendente' order by pp.criado_em desc limit 1))
  from public.planos p where p.id = private.plano_de((select auth.uid()));
$$;

update public.planos set limites = limites || '{"cardapio":false}'::jsonb where id = 'gratis';
update public.planos set limites = limites || '{"cardapio":true}'::jsonb where id <> 'gratis';
