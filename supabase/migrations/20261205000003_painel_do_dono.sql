-- Painel do dono: quem é admin, registro de acessos e funções que só admins podem chamar
create table public.admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.admins enable row level security;
create policy "ve o proprio" on public.admins for select to authenticated using (user_id = (select auth.uid()));

create table public.acessos (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  em timestamptz not null default now()
);
create index on public.acessos(user_id, em desc);
create index on public.acessos(em);
alter table public.acessos enable row level security;
create policy "registra o proprio" on public.acessos for insert to authenticated with check (user_id = (select auth.uid()));

create or replace function private.e_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.admins where user_id = (select auth.uid()));
$$;
revoke all on function private.e_admin() from public, anon;
grant execute on function private.e_admin() to authenticated;

-- As duas funções abaixo recusam quem não é admin antes de ler qualquer dado
create or replace function public.admin_usuarios()
returns table (user_id uuid, email text, criado_em timestamptz, ultimo_login timestamptz, confirmado boolean,
  negocios bigint, nomes text, segmentos text, meses_lancados bigint, produtos bigint, acessos_30d bigint, ultimo_acesso timestamptz)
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
    (select max(a.em) from public.acessos a where a.user_id = u.id)
  from auth.users u
  order by u.created_at desc;
end $$;
revoke all on function public.admin_usuarios() from public, anon;
grant execute on function public.admin_usuarios() to authenticated;

create or replace function public.admin_acessos_por_dia(dias int default 30)
returns table (dia date, acessos bigint, pessoas bigint)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.e_admin() then raise exception 'acesso negado' using errcode = '42501'; end if;
  return query
  select d::date, count(a.id), count(distinct a.user_id)
  from generate_series((now() at time zone 'America/Sao_Paulo')::date - (least(greatest(dias,1),365) - 1), (now() at time zone 'America/Sao_Paulo')::date, interval '1 day') d
  left join public.acessos a on (a.em at time zone 'America/Sao_Paulo')::date = d::date
  group by d order by d;
end $$;
revoke all on function public.admin_acessos_por_dia(int) from public, anon;
grant execute on function public.admin_acessos_por_dia(int) to authenticated;

-- Para tornar alguém dono (depois que a pessoa criar a conta):
-- insert into public.admins (user_id) select id from auth.users where email = 'email@exemplo.com';
