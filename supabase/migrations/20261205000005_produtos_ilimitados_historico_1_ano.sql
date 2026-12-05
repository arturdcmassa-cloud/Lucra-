-- Produtos ilimitados em todos os planos; Grátis com 1 ano de histórico
update public.planos set limites = limites || '{"produtos":9999}'::jsonb;
update public.planos set limites = limites || '{"meses_historico":12}'::jsonb where id = 'gratis';
