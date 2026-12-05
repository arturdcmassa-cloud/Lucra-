-- Dívidas só nos planos pagos
update public.planos set limites = limites || '{"dividas":0}'::jsonb where id = 'gratis';

-- Contas de dono (admins) ficam sempre no Profissional, sem prazo
create or replace function private.plano_de(uid uuid) returns text
language sql stable security definer set search_path = '' as $$
  select case
    when exists (select 1 from public.admins ad where ad.user_id = uid) then 'profissional'
    else coalesce((select a.plano from public.assinaturas a where a.user_id = uid and a.status = 'ativa' and (a.valido_ate is null or a.valido_ate > now())), 'gratis')
  end;
$$;
