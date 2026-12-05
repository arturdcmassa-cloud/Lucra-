-- Planos (Grátis, Essencial R$ 29,90, Profissional R$ 59,90), assinaturas, pedidos e limites garantidos no banco
create table public.planos (
  id text primary key,
  nome text not null,
  preco_mensal numeric(10,2) not null,
  ordem int not null,
  limites jsonb not null
);
alter table public.planos enable row level security;
create policy "todos leem" on public.planos for select to anon, authenticated using (true);
insert into public.planos (id, nome, preco_mensal, ordem, limites) values
 ('gratis','Grátis',0,1,'{"negocios":1,"produtos":8,"dividas":2,"ia_mes":0,"meses_historico":3,"promocoes":1,"exportar":false}'),
 ('essencial','Essencial',29.90,2,'{"negocios":1,"produtos":9999,"dividas":9999,"ia_mes":10,"meses_historico":24,"promocoes":99,"exportar":false}'),
 ('profissional','Profissional',59.90,3,'{"negocios":5,"produtos":9999,"dividas":9999,"ia_mes":50,"meses_historico":120,"promocoes":99,"exportar":true}');

create table public.assinaturas (
  user_id uuid primary key references auth.users(id) on delete cascade,
  plano text not null references public.planos(id),
  status text not null default 'ativa' check (status in ('ativa','cancelada')),
  inicio timestamptz not null default now(),
  valido_ate timestamptz,
  atualizado_em timestamptz not null default now()
);
alter table public.assinaturas enable row level security;
create policy "ve a propria" on public.assinaturas for select to authenticated using (user_id = (select auth.uid()));

create table public.pedidos_plano (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  plano text not null references public.planos(id) check (plano <> 'gratis'),
  status text not null default 'pendente' check (status in ('pendente','aprovado','recusado')),
  criado_em timestamptz not null default now()
);
create index on public.pedidos_plano(user_id);
alter table public.pedidos_plano enable row level security;
create policy "ve os proprios" on public.pedidos_plano for select to authenticated using (user_id = (select auth.uid()));
create policy "pede o proprio" on public.pedidos_plano for insert to authenticated with check (user_id = (select auth.uid()) and status = 'pendente');

create or replace function private.plano_de(uid uuid) returns text
language sql stable security definer set search_path = '' as $$
  select coalesce((select a.plano from public.assinaturas a where a.user_id = uid and a.status = 'ativa' and (a.valido_ate is null or a.valido_ate > now())), 'gratis');
$$;
create or replace function private.limite(uid uuid, chave text) returns int
language sql stable security definer set search_path = '' as $$
  select (p.limites->>chave)::int from public.planos p where p.id = private.plano_de(uid);
$$;

create or replace function public.meu_plano() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', p.id, 'nome', p.nome, 'preco', p.preco_mensal, 'limites', p.limites,
    'valido_ate', (select a.valido_ate from public.assinaturas a where a.user_id = (select auth.uid()) and p.id <> 'gratis'),
    'ia_usadas', (select count(*) from public.ideias i join public.negocios n on n.id = i.negocio_id
                  where n.dono = (select auth.uid()) and i.created_at >= date_trunc('month', now() at time zone 'America/Sao_Paulo') at time zone 'America/Sao_Paulo'),
    'pedido', (select pp.plano from public.pedidos_plano pp where pp.user_id = (select auth.uid()) and pp.status = 'pendente' order by pp.criado_em desc limit 1))
  from public.planos p where p.id = private.plano_de((select auth.uid()));
$$;
revoke all on function public.meu_plano() from public, anon;
grant execute on function public.meu_plano() to authenticated;

create or replace function private.checa_limite() returns trigger
language plpgsql security definer set search_path = '' as $$
declare dono uuid; usado int; lim int;
begin
  if tg_table_name = 'negocios' then
    dono := new.dono;
    select count(*) into usado from public.negocios where negocios.dono = new.dono;
    lim := private.limite(dono, 'negocios');
  elsif tg_table_name = 'produtos' then
    if not new.ativo or (tg_op = 'UPDATE' and old.ativo) then return new; end if;
    select n.dono into dono from public.negocios n where n.id = new.negocio_id;
    select count(*) into usado from public.produtos p where p.negocio_id = new.negocio_id and p.ativo and p.id <> new.id;
    lim := private.limite(dono, 'produtos');
  else
    select n.dono into dono from public.negocios n where n.id = new.negocio_id;
    select count(*) into usado from public.dividas d where d.negocio_id = new.negocio_id;
    lim := private.limite(dono, 'dividas');
  end if;
  if usado >= lim then raise exception 'limite_plano:%', tg_table_name using errcode = 'P0001'; end if;
  return new;
end $$;
create trigger limite_negocios before insert on public.negocios for each row execute function private.checa_limite();
create trigger limite_produtos before insert or update of ativo on public.produtos for each row execute function private.checa_limite();
create trigger limite_dividas before insert on public.dividas for each row execute function private.checa_limite();

drop function public.admin_usuarios();
create function public.admin_usuarios()
returns table (user_id uuid, email text, criado_em timestamptz, ultimo_login timestamptz, confirmado boolean,
  negocios bigint, nomes text, segmentos text, meses_lancados bigint, produtos bigint, acessos_30d bigint, ultimo_acesso timestamptz,
  plano text, valido_ate timestamptz, pedido text, pedido_id bigint, pedido_em timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.e_admin() then raise exception 'acesso negado' using errcode = '42501'; end if;
  return query
  select u.id, u.email::text, u.created_at, u.last_sign_in_at, u.email_confirmed_at is not null,
    (select count(*) from public.negocios n where n.dono = u.id),
    (select string_agg(n.nome, ', ' order by n.created_at) from public.negocios n where n.dono = u.id),
    (select string_agg(distinct n.segmento, ', ') from public.negocios n where n.dono = u.id),
    (select count(*) from public.periodos p join public.negocios n on n.id = p.negocio_id where n.dono = u.id),
    (select count(*) from public.produtos p join public.negocios n on n.id = p.negocio_id where n.dono = u.id and p.ativo),
    (select count(*) from public.acessos a where a.user_id = u.id and a.em > now() - interval '30 days'),
    (select max(a.em) from public.acessos a where a.user_id = u.id),
    private.plano_de(u.id),
    (select a.valido_ate from public.assinaturas a where a.user_id = u.id and a.status = 'ativa'),
    pp.plano, pp.id, pp.criado_em
  from auth.users u
  left join lateral (select x.id, x.plano, x.criado_em from public.pedidos_plano x where x.user_id = u.id and x.status = 'pendente' order by x.criado_em desc limit 1) pp on true
  order by u.created_at desc;
end $$;
revoke all on function public.admin_usuarios() from public, anon;
grant execute on function public.admin_usuarios() to authenticated;

create or replace function public.admin_definir_plano(alvo uuid, novo text, meses int default 1)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not private.e_admin() then raise exception 'acesso negado' using errcode = '42501'; end if;
  if not exists (select 1 from public.planos where id = novo) then raise exception 'plano invalido'; end if;
  if novo = 'gratis' then
    delete from public.assinaturas where user_id = alvo;
  else
    insert into public.assinaturas (user_id, plano, status, inicio, valido_ate, atualizado_em)
    values (alvo, novo, 'ativa', now(), case when meses > 0 then now() + make_interval(months => meses) end, now())
    on conflict (user_id) do update set plano = excluded.plano, status = 'ativa', valido_ate = excluded.valido_ate, atualizado_em = now();
  end if;
  update public.pedidos_plano set status = 'aprovado' where user_id = alvo and status = 'pendente';
end $$;
revoke all on function public.admin_definir_plano(uuid, text, int) from public, anon;
grant execute on function public.admin_definir_plano(uuid, text, int) to authenticated;

create or replace function public.admin_recusar_pedido(pedido bigint)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not private.e_admin() then raise exception 'acesso negado' using errcode = '42501'; end if;
  update public.pedidos_plano set status = 'recusado' where id = pedido and status = 'pendente';
end $$;
revoke all on function public.admin_recusar_pedido(bigint) from public, anon;
grant execute on function public.admin_recusar_pedido(bigint) to authenticated;
