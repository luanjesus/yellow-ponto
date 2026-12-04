-- Ponto 20: raio de 20 m e calibração das lojas pelas próprias marcações (pedido do Luan em 04/12/2026)
--
-- * Raio padrão da loja passa de 50 m para 20 m (as lojas que ainda estão com 50 m vão para 20 m).
--   O RH continua podendo mudar o raio de cada loja.
-- * Conforme os colaboradores marcam na própria loja, o banco calcula a posição do quiosque:
--   mediana das marcações com GPS bom (até 30 m de precisão) dos últimos 60 dias, sem viagem,
--   descartando os pontos a mais de 60 m da mediana. O gestor ou o RH confere e aplica com um toque.
-- Não bloqueia marcação, não altera funções existentes e não apaga nada.

alter table public.app_ponto_locais alter column raio_metros set default 20;
update public.app_ponto_locais set raio_metros = 20 where raio_metros = 50;

-- Sugestão de coordenada da loja a partir das marcações
create or replace function public.app_ponto_sugerir_calibracao(p_local_id uuid)
returns table (latitude numeric, longitude numeric, marcacoes integer, colaboradores integer,
               dispersao_m numeric, distancia_atual_m numeric, desde date)
language plpgsql stable security definer set search_path = '' as $$
declare
  l public.app_ponto_locais;
  v_desde date := (now() at time zone 'America/Sao_Paulo')::date - 60;
begin
  select * into l from public.app_ponto_locais where id = p_local_id;
  if not found then raise exception 'Local não encontrado' using errcode = 'P0002'; end if;
  if auth.uid() is not null and not public.app_ponto_tem_papel(l.empresa_id, array['rh', 'gestor']) then
    raise exception 'Só gestor ou RH da empresa vê a calibração da loja' using errcode = '42501';
  end if;

  return query
  with pts as (
    select r.latitude as lat, r.longitude as lon, r.funcionario_id as func
      from public.app_ponto_registros_ponto r
      join public.app_ponto_funcionarios f on f.id = r.funcionario_id
     where f.local_padrao_id = l.id
       and (r.local_id is null or r.local_id = l.id)
       and r.latitude is not null and r.precisao_m is not null and r.precisao_m <= 30
       and not coalesce(r.em_viagem, false)
       and r.marcado_em >= (v_desde::timestamp at time zone 'America/Sao_Paulo')
       -- loja já com coordenada: só pontos até 300 m dela (descarta quem marcou longe)
       and (l.latitude is null or public.app_ponto_distancia_m(r.latitude, r.longitude, l.latitude, l.longitude) <= 300)
  ), med as (
    select percentile_cont(0.5) within group (order by lat)::numeric as mlat,
           percentile_cont(0.5) within group (order by lon)::numeric as mlon from pts
  ), perto as (   -- descarta os pontos a mais de 60 m da mediana
    select p.* from pts p, med m where m.mlat is not null and public.app_ponto_distancia_m(p.lat, p.lon, m.mlat, m.mlon) <= 60
  ), centro as (
    select round(avg(lat), 6) as clat, round(avg(lon), 6) as clon, count(*)::int as n, count(distinct func)::int as nf from perto
  )
  select c.clat, c.clon, c.n, c.nf,
         (select round(percentile_cont(0.8) within group (order by public.app_ponto_distancia_m(p.lat, p.lon, c.clat, c.clon))::numeric, 1) from perto p),
         case when l.latitude is not null and c.clat is not null
              then round(public.app_ponto_distancia_m(c.clat, c.clon, l.latitude, l.longitude), 1) end,
         v_desde
    from centro c;
end;
$$;

-- Aplica a sugestão (recalcula no servidor; não aceita coordenada vinda do aparelho)
create or replace function public.app_ponto_aplicar_calibracao_sugerida(p_local_id uuid)
returns public.app_ponto_locais
language plpgsql security definer set search_path = '' as $$
declare
  l public.app_ponto_locais;
  s record;
begin
  select * into l from public.app_ponto_locais where id = p_local_id;
  if not found then raise exception 'Local não encontrado' using errcode = 'P0002'; end if;
  if not public.app_ponto_tem_papel(l.empresa_id, array['rh', 'gestor']) then
    raise exception 'Só gestor ou RH da empresa calibra o local' using errcode = '42501';
  end if;
  select * into s from public.app_ponto_sugerir_calibracao(p_local_id);
  if coalesce(s.marcacoes, 0) < 5 then
    raise exception 'Ainda não há marcações suficientes nesta loja (mínimo 5 com GPS bom).' using errcode = '22023';
  end if;
  if s.dispersao_m > 30 then
    raise exception 'As marcações estão muito espalhadas (% m). Calibre no local com "Calibrar aqui".', s.dispersao_m using errcode = '22023';
  end if;
  update public.app_ponto_locais
     set latitude = s.latitude, longitude = s.longitude,
         origem_coordenada = 'calibracao', calibrado_em = now(), calibrado_por = auth.uid()
   where id = p_local_id
  returning * into l;
  return l;
end;
$$;

revoke execute on function public.app_ponto_sugerir_calibracao(uuid), public.app_ponto_aplicar_calibracao_sugerida(uuid)
  from public, anon, authenticated;
grant execute on function public.app_ponto_sugerir_calibracao(uuid), public.app_ponto_aplicar_calibracao_sugerida(uuid)
  to authenticated;
