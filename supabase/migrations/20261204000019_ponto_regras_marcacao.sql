-- Ponto 19: regras de marcação (entrada, almoço, café), pausas visíveis por colaborador e horário padrão
-- (pedido do Luan em 04/12/2026)
--
-- Nada aqui bloqueia uma marcação. O Decreto 10.854/2021, art. 31, §2º, I, b, proíbe "restrições de horário às
-- marcações de ponto". Por isso a marcação é sempre aceita e o banco CONFERE depois:
--   * entrada a mais de 10 min do horário (escala do dia ou horário padrão do colaborador);
--   * almoço iniciado antes de 1h30 da entrada;
--   * volta do almoço antes de 55 min;
--   * café antes do almoço ou antes de 1h depois da volta do almoço;
--   * café acima de 15 min no dia: o excedente vira tempo fora do quiosque e NÃO conta como trabalhado;
--   * pausa que o gestor não liberou para o colaborador;
--   * duas marcações com menos de 1 min entre elas.
-- Não depende das migrações 14 a 17. Não altera funções existentes: cria app_ponto_apuracao_v3 e
-- app_ponto_saldos_banco_horas_v2 (o app usa as novas e volta para as antigas se estas não existirem).

-- 1) Parâmetros (uma linha geral; uma linha por empresa sobrepõe a geral)
create table if not exists public.app_ponto_regras_marcacao (
  id                          uuid primary key default gen_random_uuid(),
  empresa_id                  uuid unique references public.app_ponto_empresas (id),
  tolerancia_entrada_min      integer not null default 10 check (tolerancia_entrada_min between 0 and 120),
  almoco_apos_entrada_min     integer not null default 90 check (almoco_apos_entrada_min between 0 and 600),
  almoco_minimo_min           integer not null default 55 check (almoco_minimo_min between 0 and 240),
  cafe_maximo_dia_min         integer not null default 15 check (cafe_maximo_dia_min between 0 and 120),
  cafe_apos_almoco_min        integer not null default 60 check (cafe_apos_almoco_min between 0 and 600),
  intervalo_entre_marcacoes_min integer not null default 1 check (intervalo_entre_marcacoes_min between 0 and 30),
  atualizado_por              uuid,
  atualizado_em               timestamptz not null default now()
);
create unique index if not exists app_ponto_regras_marcacao_geral on public.app_ponto_regras_marcacao ((empresa_id is null)) where empresa_id is null;
insert into public.app_ponto_regras_marcacao (empresa_id) select null
 where not exists (select 1 from public.app_ponto_regras_marcacao where empresa_id is null);
comment on table public.app_ponto_regras_marcacao is 'Regras conferidas DEPOIS da marcação (nunca bloqueiam). empresa_id nulo = regra geral do grupo.';

create or replace function public.app_ponto_regras_de(p_empresa_id uuid)
returns public.app_ponto_regras_marcacao language sql stable security definer set search_path = '' as $$
  select r.* from public.app_ponto_regras_marcacao r
   where r.empresa_id = p_empresa_id or r.empresa_id is null
   order by r.empresa_id nulls last limit 1;
$$;

-- 2) Pausas visíveis por colaborador (sem linha = visível). Almoço não pode ser escondido.
create table if not exists public.app_ponto_pausas_colaborador (
  funcionario_id uuid not null references public.app_ponto_funcionarios (id),
  motivo_codigo  text not null references public.app_ponto_motivos_pausa (codigo),
  visivel        boolean not null default true,
  atualizado_por uuid,
  atualizado_em  timestamptz not null default now(),
  primary key (funcionario_id, motivo_codigo),
  constraint app_ponto_pausas_almoco_sempre check (motivo_codigo <> 'almoco' or visivel)
);

-- 3) Horário padrão de entrada e saída do colaborador (a escala do dia, quando existe, vale sobre ele)
create table if not exists public.app_ponto_horarios_padrao (
  funcionario_id uuid primary key references public.app_ponto_funcionarios (id),
  inicio         time,
  fim            time,
  atualizado_por uuid,
  atualizado_em  timestamptz not null default now(),
  constraint app_ponto_horarios_padrao_ordem check ((inicio is null and fim is null) or (inicio is not null and fim is not null and fim > inicio))
);

-- Auditoria das três tabelas (gatilho já existente)
create trigger trg_auditar_regras_marcacao after insert or update on public.app_ponto_regras_marcacao
  for each row execute function public.app_ponto_tg_auditar();
create trigger trg_auditar_pausas_colaborador after insert or update on public.app_ponto_pausas_colaborador
  for each row execute function public.app_ponto_tg_auditar();
create trigger trg_auditar_horarios_padrao after insert or update on public.app_ponto_horarios_padrao
  for each row execute function public.app_ponto_tg_auditar();

-- Quem gerencia o colaborador: gestor ou RH da empresa dele, nunca ele mesmo
create or replace function public.app_ponto_pode_gerir_colaborador(p_funcionario_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.app_ponto_funcionarios f
                  where f.id = p_funcionario_id
                    and f.user_id is distinct from auth.uid()
                    and public.app_ponto_tem_papel(f.empresa_id, array['gestor', 'rh']));
$$;

create or replace function public.app_ponto_definir_pausas_visiveis(p_funcionario_id uuid, p_visiveis text[])
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.app_ponto_pode_gerir_colaborador(p_funcionario_id) then
    raise exception 'Só o gestor ou o RH da loja escolhem as pausas deste colaborador' using errcode = '42501';
  end if;
  insert into public.app_ponto_pausas_colaborador (funcionario_id, motivo_codigo, visivel, atualizado_por, atualizado_em)
  select p_funcionario_id, m.codigo, m.codigo = 'almoco' or m.codigo = any (coalesce(p_visiveis, '{}')), auth.uid(), now()
    from public.app_ponto_motivos_pausa m where m.ativo
  on conflict (funcionario_id, motivo_codigo) do update
     set visivel = excluded.visivel, atualizado_por = excluded.atualizado_por, atualizado_em = excluded.atualizado_em
   where public.app_ponto_pausas_colaborador.visivel is distinct from excluded.visivel;
end;
$$;

-- Pausas que aparecem para o colaborador (nulo = a pessoa logada, no vínculo informado ou no primeiro ativo)
create or replace function public.app_ponto_motivos_visiveis(p_funcionario_id uuid default null)
returns table (codigo text, nome text, descricao text, remunerado boolean, exige_validacao boolean, ordem integer, visivel boolean)
language plpgsql stable security definer set search_path = '' as $$
declare v_id uuid := p_funcionario_id;
begin
  if v_id is null then
    select f.id into v_id from public.app_ponto_funcionarios f
     where f.user_id = auth.uid() and (f.data_desligamento is null or f.data_desligamento >= (now() at time zone 'America/Sao_Paulo')::date)
     order by f.criado_em limit 1;
  elsif not public.app_ponto_pode_ver_funcionario(v_id) then
    raise exception 'Sem permissão' using errcode = '42501';
  end if;
  return query
  select m.codigo, m.nome, m.descricao, m.remunerado, m.exige_validacao, m.ordem,
         coalesce(pc.visivel, true)
    from public.app_ponto_motivos_pausa m
    left join public.app_ponto_pausas_colaborador pc on pc.funcionario_id = v_id and pc.motivo_codigo = m.codigo
   where m.ativo
   order by m.ordem;
end;
$$;

create or replace function public.app_ponto_definir_horario_padrao(p_funcionario_id uuid, p_inicio time, p_fim time)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.app_ponto_pode_gerir_colaborador(p_funcionario_id) then
    raise exception 'Só o gestor ou o RH da loja ajustam o horário deste colaborador' using errcode = '42501';
  end if;
  if (p_inicio is null) <> (p_fim is null) then
    raise exception 'Informe a entrada e a saída' using errcode = '22023';
  end if;
  if p_fim <= p_inicio then
    raise exception 'A saída precisa ser depois da entrada, no mesmo dia' using errcode = '22023';
  end if;
  insert into public.app_ponto_horarios_padrao (funcionario_id, inicio, fim, atualizado_por, atualizado_em)
  values (p_funcionario_id, p_inicio, p_fim, auth.uid(), now())
  on conflict (funcionario_id) do update set inicio = excluded.inicio, fim = excluded.fim,
     atualizado_por = excluded.atualizado_por, atualizado_em = excluded.atualizado_em;
end;
$$;

-- 4) Conferência das marcações contra as regras (só leitura; o registro original nunca muda)
create or replace function public.app_ponto_conferir_marcacoes(p_funcionario_id uuid, p_de date, p_ate date)
returns table (registro_id uuid, data date, marcado_em timestamptz, tipo text, motivo_pausa text,
               regra text, mensagem text, minutos integer)
language plpgsql stable security definer set search_path = '' as $$
declare
  f        public.app_ponto_funcionarios;
  rg       public.app_ponto_regras_marcacao;
  r        record;
  d        date;
  v_hp     public.app_ponto_horarios_padrao;
  v_esc    record;
  v_ref    time;
  v_ant    timestamptz;
  v_ent    timestamptz;
  v_pini   timestamptz;
  v_pmot   text;
  v_almfim timestamptz;
  v_cafe   numeric;
  v_dur    numeric;
  v_dif    integer;
  v_hl     time;
begin
  select * into f from public.app_ponto_funcionarios where id = p_funcionario_id;
  if not found then raise exception 'Colaborador não encontrado' using errcode = 'P0002'; end if;
  if auth.uid() is not null and not public.app_ponto_pode_ver_funcionario(f.id) then
    raise exception 'Sem permissão' using errcode = '42501';
  end if;
  if p_ate - p_de > 62 then raise exception 'Período máximo de 62 dias' using errcode = '22023'; end if;
  select * into v_hp from public.app_ponto_horarios_padrao where funcionario_id = f.id;

  d := p_de;
  while d <= p_ate loop
    rg := public.app_ponto_regras_de(f.empresa_id);
    select e.folga, e.inicio into v_esc from public.app_ponto_escalas e where e.funcionario_id = f.id and e.data = d;
    v_ref := case when v_esc.folga is not true then coalesce(v_esc.inicio, v_hp.inicio) end;
    v_ant := null; v_ent := null; v_pini := null; v_pmot := null; v_almfim := null; v_cafe := 0;

    for r in
      select x.id, x.tipo, x.marcado_em, x.motivo_pausa
        from public.app_ponto_registros_ponto x
       where x.funcionario_id = f.id and (x.marcado_em at time zone 'America/Sao_Paulo')::date = d
       order by x.marcado_em, x.nsr
    loop
      registro_id := r.id; data := d; marcado_em := r.marcado_em; tipo := r.tipo; motivo_pausa := r.motivo_pausa;
      v_hl := (r.marcado_em at time zone 'America/Sao_Paulo')::time;

      if v_ant is not null and r.marcado_em - v_ant < make_interval(mins => rg.intervalo_entre_marcacoes_min) then
        regra := 'marcacao_seguida'; minutos := floor(extract(epoch from r.marcado_em - v_ant) / 60)::int;
        mensagem := 'Marcação feita menos de ' || rg.intervalo_entre_marcacoes_min || ' min depois da anterior.';
        return next;
      end if;

      if r.tipo = 'entrada' then
        if v_ent is null then
          v_ent := r.marcado_em;
          if v_esc.folga is true then
            regra := 'entrada_em_folga'; minutos := null; mensagem := 'Entrada em dia de folga na escala.'; return next;
          elsif v_ref is not null then
            v_dif := round(extract(epoch from v_hl - v_ref) / 60)::int;
            if abs(v_dif) > rg.tolerancia_entrada_min then
              regra := 'entrada_fora_janela'; minutos := v_dif;
              mensagem := 'Entrada ' || abs(v_dif) || ' min ' || case when v_dif < 0 then 'antes' else 'depois' end
                          || ' do horário (' || to_char(v_ref, 'HH24:MI') || '). Tolerância: ' || rg.tolerancia_entrada_min || ' min.';
              return next;
            end if;
          end if;
        end if;

      elsif r.tipo = 'inicio_intervalo' then
        v_pini := r.marcado_em; v_pmot := coalesce(r.motivo_pausa, 'almoco');
        if exists (select 1 from public.app_ponto_pausas_colaborador pc
                    where pc.funcionario_id = f.id and pc.motivo_codigo = v_pmot and not pc.visivel) then
          regra := 'pausa_nao_liberada'; minutos := null; mensagem := 'Pausa que o gestor não liberou para este colaborador.'; return next;
        end if;
        if v_pmot = 'almoco' and v_ent is not null
           and r.marcado_em - v_ent < make_interval(mins => rg.almoco_apos_entrada_min) then
          regra := 'almoco_cedo'; minutos := floor(extract(epoch from r.marcado_em - v_ent) / 60)::int;
          mensagem := 'Almoço iniciado ' || minutos || ' min depois da entrada (mínimo ' || rg.almoco_apos_entrada_min || ' min).';
          return next;
        elsif v_pmot = 'cafe' then
          if v_almfim is null then
            regra := 'cafe_antes_almoco'; minutos := null; mensagem := 'Café só à tarde, depois da volta do almoço.'; return next;
          elsif r.marcado_em - v_almfim < make_interval(mins => rg.cafe_apos_almoco_min) then
            regra := 'cafe_cedo'; minutos := floor(extract(epoch from r.marcado_em - v_almfim) / 60)::int;
            mensagem := 'Café ' || minutos || ' min depois da volta do almoço (mínimo ' || rg.cafe_apos_almoco_min || ' min).';
            return next;
          end if;
        end if;

      elsif r.tipo = 'fim_intervalo' and v_pini is not null then
        v_dur := extract(epoch from r.marcado_em - v_pini) / 60;
        if v_pmot = 'almoco' then
          v_almfim := r.marcado_em;
          if v_dur < rg.almoco_minimo_min then
            regra := 'almoco_curto'; minutos := floor(v_dur)::int;
            mensagem := 'Almoço de ' || minutos || ' min (mínimo ' || rg.almoco_minimo_min || ' min).'; return next;
          end if;
        elsif v_pmot = 'cafe' then
          if v_cafe + v_dur > rg.cafe_maximo_dia_min then
            regra := 'cafe_excedido'; minutos := ceil(v_cafe + v_dur - greatest(v_cafe, rg.cafe_maximo_dia_min))::int;
            mensagem := minutos || ' min de café acima do limite de ' || rg.cafe_maximo_dia_min || ' min no dia: conta como tempo fora do quiosque.';
            return next;
          end if;
          v_cafe := v_cafe + v_dur;
        end if;
        v_pini := null; v_pmot := null;
      end if;
      v_ant := r.marcado_em;
    end loop;
    v_esc := null;
    d := d + 1;
  end loop;
end;
$$;

-- 5) Apuração com o excedente de café descontado (mesmas colunas da v2 + cafe_excedente_min)
create or replace function public.app_ponto_apuracao_v3(p_funcionario_id uuid, p_de date, p_ate date)
returns table (data date, previsto_min integer, abonado_min integer, motivo_abono text, trabalhado_min integer,
               pausa_paga_min integer, saldo_min integer, marcacoes integer, situacao text, cafe_excedente_min integer)
language plpgsql stable security definer set search_path = '' as $$
declare
  a     record;
  v_tol integer;
  v_exc integer;
  v_s   integer;
  v_hoje date := (now() at time zone 'America/Sao_Paulo')::date;
begin
  if auth.uid() is not null and not public.app_ponto_pode_ver_funcionario(p_funcionario_id) then
    raise exception 'Sem permissão' using errcode = '42501';
  end if;
  select coalesce(j.tolerancia_min, 10) into v_tol from public.app_ponto_jornadas j
   where j.id = coalesce(public.app_ponto_jornada_em(p_funcionario_id, least(p_ate, v_hoje)), (select id from public.app_ponto_jornadas where padrao limit 1));
  v_tol := coalesce(v_tol, 10);
  for a in select * from public.app_ponto_apuracao_v2(p_funcionario_id, p_de, p_ate) loop
    select coalesce(sum(c.minutos), 0)::int into v_exc
      from public.app_ponto_conferir_marcacoes(p_funcionario_id, a.data, a.data) c where c.regra = 'cafe_excedido';
    v_exc := least(v_exc, a.pausa_paga_min);
    data := a.data; previsto_min := a.previsto_min; abonado_min := a.abonado_min; motivo_abono := a.motivo_abono;
    marcacoes := a.marcacoes; cafe_excedente_min := v_exc;
    trabalhado_min := a.trabalhado_min - v_exc; pausa_paga_min := a.pausa_paga_min - v_exc;
    saldo_min := a.saldo_min; situacao := a.situacao;
    if v_exc > 0 and a.situacao not in ('em_andamento', 'falta', 'atestado', 'feriado', 'abono', 'folga') then
      v_s := trabalhado_min - (a.previsto_min - a.abonado_min);
      if abs(v_s) <= v_tol then v_s := 0; end if;
      saldo_min := v_s;
      if a.situacao in ('ok', 'extra') then
        situacao := case when v_s > 0 then 'extra' when v_s < 0 then 'atraso_saida_antecipada' else 'ok' end;
      end if;
    end if;
    return next;
  end loop;
end;
$$;

create or replace function public.app_ponto_saldos_banco_horas_v2(p_funcionario_id uuid default null)
returns table (funcionario_id uuid, saldo_min integer, apurado_min integer, lancamentos_min integer, faltas integer,
               dias_incompletos integer, apurado_desde date, cafe_excedente_min integer)
language plpgsql stable security definer set search_path = '' as $$
declare
  f record;
  v_ontem date := (now() at time zone 'America/Sao_Paulo')::date - 1;
begin
  for f in
    select fu.id, fu.inicio_banco_horas, fu.data_admissao from public.app_ponto_funcionarios fu
     where (p_funcionario_id is null or fu.id = p_funcionario_id)
       and (auth.uid() is null or public.app_ponto_pode_ver_funcionario(fu.id))
  loop
    select coalesce(sum(a.saldo_min), 0)::int, count(*) filter (where a.situacao = 'falta')::int,
           count(*) filter (where a.situacao = 'incompleto')::int, coalesce(sum(a.cafe_excedente_min), 0)::int
      into apurado_min, faltas, dias_incompletos, cafe_excedente_min
      from public.app_ponto_apuracao_v3(f.id, greatest(f.inicio_banco_horas, f.data_admissao), v_ontem) a;
    select coalesce(sum(b.minutos), 0)::int into lancamentos_min
      from public.app_ponto_banco_horas b where b.funcionario_id = f.id and b.data <= v_ontem + 1;
    funcionario_id := f.id;
    saldo_min := apurado_min + lancamentos_min;
    apurado_desde := greatest(f.inicio_banco_horas, f.data_admissao);
    return next;
  end loop;
end;
$$;

-- 6) Permissões: tabelas só leitura pelo app (escrita só pelas funções); anon sem nada
alter table public.app_ponto_regras_marcacao enable row level security;
alter table public.app_ponto_pausas_colaborador enable row level security;
alter table public.app_ponto_horarios_padrao enable row level security;
revoke all on public.app_ponto_regras_marcacao, public.app_ponto_pausas_colaborador, public.app_ponto_horarios_padrao from public, anon, authenticated;
grant select on public.app_ponto_regras_marcacao, public.app_ponto_pausas_colaborador, public.app_ponto_horarios_padrao to authenticated;
create policy regras_marcacao_select on public.app_ponto_regras_marcacao for select to authenticated using (true);
create policy pausas_colaborador_select on public.app_ponto_pausas_colaborador for select to authenticated
  using (public.app_ponto_pode_ver_funcionario(funcionario_id));
create policy horarios_padrao_select on public.app_ponto_horarios_padrao for select to authenticated
  using (public.app_ponto_pode_ver_funcionario(funcionario_id));

revoke execute on function
  public.app_ponto_regras_de(uuid), public.app_ponto_pode_gerir_colaborador(uuid),
  public.app_ponto_definir_pausas_visiveis(uuid, text[]), public.app_ponto_motivos_visiveis(uuid),
  public.app_ponto_definir_horario_padrao(uuid, time, time), public.app_ponto_conferir_marcacoes(uuid, date, date),
  public.app_ponto_apuracao_v3(uuid, date, date), public.app_ponto_saldos_banco_horas_v2(uuid)
from public, anon, authenticated;
grant execute on function
  public.app_ponto_definir_pausas_visiveis(uuid, text[]), public.app_ponto_motivos_visiveis(uuid),
  public.app_ponto_definir_horario_padrao(uuid, time, time), public.app_ponto_conferir_marcacoes(uuid, date, date),
  public.app_ponto_apuracao_v3(uuid, date, date), public.app_ponto_saldos_banco_horas_v2(uuid)
to authenticated;
