-- Ponto — confirmação de CPF depois do e-mail e senha (aplicada como app_ponto_18_confirmar_cpf)
--
-- Quem entra com E-MAIL e senha confirma o próprio CPF de tempos em tempos (a cada 84 h = 3,5 dias,
-- umas duas vezes por semana). Garante que quem está com o login é a pessoa dona dele.
-- Quem entra com o próprio CPF (login <cpf>@cpf.ponto.invalid) não precisa: o CPF já foi digitado no login.
-- 5 CPFs errados seguidos bloqueiam a confirmação por 30 minutos.
-- O app consulta app_ponto_cpf_situacao() ao abrir e, se precisar, mostra a tela "Confirme que é você".

create table if not exists public.app_ponto_confirmacoes_cpf (
  user_id       uuid primary key references auth.users (id) on delete cascade,
  confirmado_em timestamptz,
  erros         integer not null default 0,
  bloqueado_ate timestamptz,
  atualizado_em timestamptz not null default now()
);
alter table public.app_ponto_confirmacoes_cpf enable row level security;
revoke all on public.app_ponto_confirmacoes_cpf from public, anon, authenticated;   -- só pelas funções abaixo

-- Situação da pessoa logada: { precisa, bloqueado_ate, confirmado_em }
create or replace function public.app_ponto_cpf_situacao()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_email text;
  v_conf timestamptz;
  v_bloq timestamptz;
begin
  if v_uid is null then return jsonb_build_object('precisa', false); end if;
  select u.email into v_email from auth.users u where u.id = v_uid;
  if v_email like '%@cpf.ponto.invalid' then
    return jsonb_build_object('precisa', false, 'motivo', 'login_por_cpf');
  end if;
  if not exists (select 1 from public.app_ponto_funcionarios f
                  where f.user_id = v_uid and length(regexp_replace(coalesce(f.cpf, ''), '\D', '', 'g')) = 11) then
    return jsonb_build_object('precisa', false, 'motivo', 'sem_cpf_cadastrado');
  end if;
  select c.confirmado_em, c.bloqueado_ate into v_conf, v_bloq from public.app_ponto_confirmacoes_cpf c where c.user_id = v_uid;
  return jsonb_build_object(
    'precisa', v_conf is null or v_conf < now() - interval '84 hours',
    'confirmado_em', v_conf,
    'bloqueado_ate', case when v_bloq > now() then v_bloq end);
end $$;

-- Confere o CPF digitado com o do cadastro: { ok, restantes, bloqueado_ate }
create or replace function public.app_ponto_confirmar_cpf(p_cpf text)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_cpf text := regexp_replace(coalesce(p_cpf, ''), '\D', '', 'g');
  v_erros integer;
  v_bloq timestamptz;
begin
  if v_uid is null then raise exception 'Faça login novamente.' using errcode = '42501'; end if;
  insert into public.app_ponto_confirmacoes_cpf (user_id) values (v_uid) on conflict (user_id) do nothing;
  select c.erros, c.bloqueado_ate into v_erros, v_bloq from public.app_ponto_confirmacoes_cpf c where c.user_id = v_uid for update;

  if v_bloq > now() then
    return jsonb_build_object('ok', false, 'restantes', 0, 'bloqueado_ate', v_bloq);
  end if;
  if v_bloq is not null then v_erros := 0; end if;              -- bloqueio anterior já venceu: recomeça a contagem

  if length(v_cpf) = 11 and exists (select 1 from public.app_ponto_funcionarios f
                                     where f.user_id = v_uid and regexp_replace(coalesce(f.cpf, ''), '\D', '', 'g') = v_cpf) then
    update public.app_ponto_confirmacoes_cpf
       set confirmado_em = now(), erros = 0, bloqueado_ate = null, atualizado_em = now()
     where user_id = v_uid;
    return jsonb_build_object('ok', true);
  end if;

  v_erros := v_erros + 1;
  update public.app_ponto_confirmacoes_cpf
     set erros = case when v_erros >= 5 then 0 else v_erros end,
         bloqueado_ate = case when v_erros >= 5 then now() + interval '30 minutes' end,
         atualizado_em = now()
   where user_id = v_uid;
  return jsonb_build_object('ok', false,
    'restantes', greatest(0, 5 - v_erros),
    'bloqueado_ate', case when v_erros >= 5 then now() + interval '30 minutes' end);
end $$;

revoke execute on function public.app_ponto_cpf_situacao() from public, anon;
revoke execute on function public.app_ponto_confirmar_cpf(text) from public, anon;
grant execute on function public.app_ponto_cpf_situacao() to authenticated;
grant execute on function public.app_ponto_confirmar_cpf(text) to authenticated;
