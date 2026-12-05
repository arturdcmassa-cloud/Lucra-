alter table public.negocios add column categorias text[] not null default array['Principal','Bebida','Acompanhamento','Sobremesa'];
