"use strict";
/* =====================================================================
   Camada de dados — Supabase (modo real)
   ===================================================================== */
function criarSupabase(sb) {
  const ok = ({ data, error }) => { if (error) throw new Error(traduzErro(error)); return data; };
  // Função/tabela que ainda não existe no banco (migração não aplicada): avisa em vez de simular
  const ausente = (error) => error && (/PGRST202|PGRST205|42883|42P01/.test(error.code || "") || /Could not find the (function|table)|does not exist/i.test(error.message || ""));
  const rpcOu = async (fn, args, oque) => { const res = await sb.rpc(fn, args); if (ausente(res.error)) throw new IntegracaoAusente(oque); return ok(res); };
  const lerOu = async (q, oque) => { const res = await q; if (ausente(res.error)) throw new IntegracaoAusente(oque); return ok(res); };
  // Lê todas as páginas (o Supabase devolve no máximo 1000 linhas por vez)
  const todas = async (montar) => { const out = []; for (let i = 0; ; i += 1000) { const p = ok(await montar().range(i, i + 999)); out.push(...p); if (p.length < 1000) return out; } };
  const inicioDia = (d) => `${d}T00:00:00-03:00`, fimDia = (d) => `${d}T23:59:59.999-03:00`;
  // Edge Functions: a mensagem de erro vem no corpo { erro }; sem corpo, é falha de rede
  const funcao = async (nome, body) => {
    if (semInternet()) throw new Error("Sem conexão com a internet. Tente de novo quando a conexão voltar.");
    const { data, error } = await sb.functions.invoke(nome, { body });
    if (error) {
      if (error.context?.status === 404) throw new IntegracaoAusente(`Edge Function ${nome} não publicada`);
      let m = null; try { m = (await error.context.json()).erro; } catch (_) {} throw new Error(m || traduzErro(error)); }
    return data;
  };
  let ctxCache = null;
  return {
    demo: false,
    async entrar(login, senha) {
      if (semInternet()) throw new Error("Sem conexão com a internet. Conecte-se e tente de novo.");
      ok(await sb.auth.signInWithPassword({ email: loginParaEmail(login), password: senha })); ctxCache = null;
    },
    async trocarSenha(nova) {
      await funcao("app-ponto-senha", { acao: "trocar", nova });
      await sb.auth.refreshSession(); ctxCache = null;
    },
    async redefinirSenha(funcionarioId) { return funcao("app-ponto-senha", { acao: "redefinir", funcionario_id: funcionarioId }); },
    async conferirRegras(datas) {
      return Promise.all(datas.map(async (d) => ({ data: d,
        limite: ok(await sb.rpc("app_ponto_limite_semanal_min", { p_data: d })), max_dias: ok(await sb.rpc("app_ponto_max_dias_semana", { p_data: d })) })));
    },
    async sair() { await sb.auth.signOut(); ctxCache = null; },
    async sessaoAtual() { const { data } = await sb.auth.getSession(); return data.session?.user?.id || null; },
    async agora() { return new Date(ok(await sb.rpc("app_ponto_agora"))); },
    // empresaPreferida: o CNPJ escolhido quando a pessoa tem vínculo ativo com mais de uma empresa do grupo
    async contexto(empresaPreferida) {
      const { data: { user }, error: errUser } = await sb.auth.getUser();
      if (errUser || !user) throw new Error(traduzErro(errUser || { message: "JWT expired" }));
      const perfis = ok(await sb.from("app_ponto_perfis").select("*").eq("user_id", user.id));
      const funcs = ok(await sb.from("app_ponto_funcionarios").select("*").eq("user_id", user.id));
      const empresas = ok(await sb.from("app_ponto_empresas").select("*"));
      const locais = ok(await sb.from("app_ponto_locais").select("*").order("nome"));
      const hoje = hojeISO();
      const comPerfil = (f) => { const pf = perfis.find((p) => p.empresa_id === f.empresa_id); return { ...f, papel: pf?.papel, perfil: perfilDe(pf) }; };
      const ativos = funcs.filter((f) => !f.data_desligamento || f.data_desligamento >= hoje);
      const ultimo = funcs.slice().sort((a, b) => String(b.data_desligamento || "").localeCompare(String(a.data_desligamento || "")))[0] || null;
      const escolhido = ativos.find((f) => f.empresa_id === empresaPreferida) || ativos[0] || ultimo;
      ctxCache = { user_id: user.id, email: user.email, precisaTrocarSenha: !!user.app_metadata?.precisa_trocar_senha,
        funcionario: escolhido ? comPerfil(escolhido) : null, vinculos: ativos.map(comPerfil), meusIds: funcs.map((f) => f.id),
        desligado: funcs.length > 0 && !ativos.length, perfis, empresas, locais };
      return ctxCache;
    },
    // chave: a mesma em todas as tentativas desta marcação (repetir não duplica, se a migração 15 estiver aplicada)
    async registrar(tipo, geo, viagem, motivo, foto, chave) {
      if (semInternet()) throw new Error(CONTINGENCIA);
      const f = ctxCache?.funcionario; if (!f) throw new Error("Você não tem vínculo ativo para marcar ponto.");
      const avisos = [];
      if (foto && !foto.path) {
        const path = `${ctxCache.user_id}/${crypto.randomUUID()}.jpg`;
        const up = await sb.storage.from("app_ponto_fotos").upload(path, foto.blob, { contentType: "image/jpeg", upsert: false });
        if (up.error) throw new Error(semInternet() ? CONTINGENCIA : "A foto não foi enviada, então a marcação não foi registrada. Verifique a internet e tente de novo.");
        foto.path = path;   // nova tentativa reaproveita a foto já enviada
      }
      if (foto && !foto.verificada) {
        try { await funcao("app-ponto-verificar-foto", { foto_path: foto.path, sha256: foto.sha256 }); foto.verificada = true; }
        catch (e) { if (!e.integracaoAusente) throw e; avisos.push("Foto sem verificação no servidor: a Edge Function app-ponto-verificar-foto ainda não foi publicada."); }
      }
      // Informa o CNPJ quando a pessoa tem mais de um vínculo ativo (o banco exige)
      const args = { p_tipo: tipo, p_empresa_id: (ctxCache.vinculos || []).length > 1 ? f.empresa_id : null, p_dispositivo: navigator.userAgent.slice(0, 120),
        p_latitude: geo?.lat ?? null, p_longitude: geo?.lon ?? null, p_precisao_m: geo?.acc ?? null, p_em_viagem: !!viagem,
        p_motivo_pausa: tipo === "inicio_intervalo" ? (motivo || "almoco") : null,
        p_foto_path: foto ? foto.path : null, p_foto_sha256: foto ? foto.sha256 : null };
      let r = null;
      if (!foto || foto.verificada) {
        try { r = await rpcOu("app_ponto_registrar_ponto_v2", { p_chave: chave, ...args }, "marcação com chave de repetição (migração 15)"); }
        catch (e) { if (!e.integracaoAusente) throw e; avisos.push("Marcação sem proteção contra repetição: a migração 15 ainda não foi aplicada."); }
      }
      if (!r) { if (foto && !foto.verificada) avisos.push("Gravada pela função antiga, sem proteção contra repetição: se a rede cair depois do envio, confira em Registros antes de tentar de novo.");
        r = ok(await sb.rpc("app_ponto_registrar_ponto", args)); }
      return { ...r, _avisos: avisos };
    },
    async urlFoto(r) {
      if (!r?.foto_path) return null;
      const { data } = await sb.storage.from("app_ponto_fotos").createSignedUrl(r.foto_path, 300);
      return data?.signedUrl || null;
    },
    // Pausas liberadas para a pessoa logada (migração 19); sem ela, todas as ativas
    async motivos() {
      const res = await sb.rpc("app_ponto_motivos_visiveis", { p_funcionario_id: null });
      if (!res.error) return res.data.filter((m) => m.visivel);
      if (!ausente(res.error)) throw new Error(traduzErro(res.error));
      return ok(await sb.from("app_ponto_motivos_pausa").select("*").eq("ativo", true).order("ordem"));
    },
    async motivosDe(id) { return rpcOu("app_ponto_motivos_visiveis", { p_funcionario_id: id }, "pausas por colaborador (migração 19)"); },
    async definirPausas(id, codigos) { await rpcOu("app_ponto_definir_pausas_visiveis", { p_funcionario_id: id, p_visiveis: codigos }, "pausas por colaborador (migração 19)"); },
    async horarioPadrao(id) { const r = await lerOu(sb.from("app_ponto_horarios_padrao").select("inicio,fim").eq("funcionario_id", id), "horário padrão (migração 19)"); return r[0] || null; },
    async definirHorario(id, ini, fim) { await rpcOu("app_ponto_definir_horario_padrao", { p_funcionario_id: id, p_inicio: ini || null, p_fim: fim || null }, "horário padrão (migração 19)"); },
    async regrasMarcacao() { const r = await lerOu(sb.from("app_ponto_regras_marcacao").select("*"), "regras de marcação (migração 19)"); return r; },
    async conferir(id, de, ate) { return rpcOu("app_ponto_conferir_marcacoes", { p_funcionario_id: id, p_de: de, p_ate: ate }, "conferência das regras de marcação (migração 19)"); },
    // Confirmação periódica do CPF para quem entra com e-mail (já aplicada no banco como app_ponto_18_confirmar_cpf)
    async cpfSituacao() { const res = await sb.rpc("app_ponto_cpf_situacao"); if (ausente(res.error)) return { precisa: false }; return ok(res); },
    async confirmarCpf(cpf) { return rpcOu("app_ponto_confirmar_cpf", { p_cpf: cpf }, "confirmação de CPF"); },
    async jornadas() {
      return ok(await sb.from("app_ponto_jornadas").select("*").eq("ativo", true).order("nome")).map((j) =>
        comCarga({ ...j, dias: [j.minutos_dom, j.minutos_seg, j.minutos_ter, j.minutos_qua, j.minutos_qui, j.minutos_sex, j.minutos_sab] }));
    },
    // v2/v3 (migração 19) descontam o café acima do limite; sem ela, as anteriores
    async saldos() { const r = await sb.rpc("app_ponto_saldos_banco_horas_v2", { p_funcionario_id: null }); if (!ausente(r.error)) return ok(r);
      return ok(await sb.rpc("app_ponto_saldos_banco_horas", { p_funcionario_id: null })); },
    async apuracao(id, de, ate) { const a = { p_funcionario_id: id, p_de: de, p_ate: ate }; const r = await sb.rpc("app_ponto_apuracao_v3", a); if (!ausente(r.error)) return ok(r);
      return ok(await sb.rpc("app_ponto_apuracao_v2", a)); },
    async calendario() {
      const d = new Date(); d.setDate(d.getDate() - 60);
      return ok(await sb.from("app_ponto_calendario").select("*").eq("ativo", true).gte("data", d.toLocaleDateString("sv-SE", { timeZone: TZ })).order("data"));
    },
    async definirDia(empresas, data, tipo, nome, minutos) {
      ok(await sb.rpc("app_ponto_definir_dia", { p_empresas: empresas, p_data: data, p_tipo: tipo, p_nome: nome, p_minutos: minutos || null }));
    },
    async removerDia(id) { ok(await sb.rpc("app_ponto_remover_dia", { p_id: id })); },
    async atestados() { return ok(await sb.from("app_ponto_atestados_situacao").select("*").order("enviado_em", { ascending: false }).limit(200)); },
    async enviarAtestado(d) {
      let path = null, sha = null;
      if (d.arquivo) {
        const { data: { user } } = await sb.auth.getUser();
        const ext = d.arquivo.tipo === "application/pdf" ? "pdf" : "jpg";
        path = `${user.id}/${crypto.randomUUID()}.${ext}`;
        const up = await sb.storage.from("app_ponto_atestados").upload(path, d.arquivo.blob, { contentType: d.arquivo.tipo, upsert: false });
        if (up.error) throw new Error("Não foi possível enviar o arquivo. Verifique a internet e tente de novo.");
        sha = d.arquivo.sha256;
      }
      ok(await sb.rpc("app_ponto_enviar_atestado", { p_data_inicio: d.inicio, p_data_fim: d.fim, p_minutos_por_dia: d.minutos || null,
        p_observacao: d.observacao || null, p_anexo_path: path, p_anexo_sha256: sha, p_funcionario_id: d.funcionario_id || null }));
    },
    async decidirAtestado(id, aprovar, motivo) { ok(await sb.rpc("app_ponto_decidir_atestado", { p_atestado_id: id, p_aprovar: aprovar, p_motivo: motivo || null })); },
    async urlAnexo(a) {
      if (!a?.anexo_path) return null;
      const { data } = await sb.storage.from("app_ponto_atestados").createSignedUrl(a.anexo_path, 300);
      return data?.signedUrl ? { url: data.signedUrl, tipo: a.anexo_path.endsWith(".pdf") ? "application/pdf" : "image/jpeg" } : null;
    },
    async lancamentos(id) { return ok(await sb.from("app_ponto_banco_horas").select("*").eq("funcionario_id", id).order("lancado_em", { ascending: false })); },
    async lancar(id, data, tipo, minutos, motivo) {
      ok(await sb.rpc("app_ponto_lancar_banco_horas", { p_funcionario_id: id, p_data: data || null, p_tipo: tipo, p_minutos: Math.abs(minutos), p_motivo: motivo }));
    },
    async meusRegistros() {
      const f = ctxCache?.funcionario; if (!f) return [];
      const regs = ok(await sb.from("app_ponto_registros_ponto").select("*").eq("funcionario_id", f.id).order("marcado_em", { ascending: false }).limit(200));
      const vals = ok(await sb.from("app_ponto_validacoes_marcacao").select("*").eq("funcionario_id", f.id));
      return regs.map((r) => ({ ...r, validacao: vals.find((v) => v.registro_id === r.id) }));
    },
    async validacoes() {
      const meus = ctxCache?.meusIds || [];
      return ok(await sb.from("app_ponto_marcacoes_validacao").select("*").order("marcado_em", { ascending: false }).limit(300)).filter((r) => !meus.includes(r.funcionario_id));
    },
    async validar(id, aprovar, motivo) { ok(await sb.rpc("app_ponto_validar_marcacao", { p_registro_id: id, p_aprovar: aprovar, p_motivo: motivo || null })); },
    async colaboradores() {
      const fs = ok(await sb.from("app_ponto_funcionarios").select("*").order("nome"));
      const ps = ok(await sb.from("app_ponto_perfis").select("*"));
      return fs.map((f) => { const p = ps.find((x) => x.user_id === f.user_id && x.empresa_id === f.empresa_id);
        return { ...f, papel: p?.papel || "funcionario", perfil: perfilDe(p) }; });
    },
    async escalas(de, ate) { return ok(await sb.from("app_ponto_escalas").select("*").gte("data", de).lte("data", ate)); },
    async salvarEscala(e) { return ok(await sb.rpc("app_ponto_salvar_escala", { p_funcionario_id: e.funcionario_id, p_data: e.data, p_folga: e.folga,
      p_inicio: e.inicio, p_fim: e.fim, p_almoco_inicio: e.almoco_inicio, p_almoco_fim: e.almoco_fim, p_observacao: e.observacao })); },
    async gerarEscala(ids, de, ate, ini, ai, min, sob) { return ok(await sb.rpc("app_ponto_gerar_escala", { p_funcionarios: ids, p_de: de, p_ate: ate,
      p_inicio: ini, p_almoco_inicio: ai, p_almoco_min: min, p_sobrescrever: !!sob })); },
    async agendaJornadas() { return ok(await sb.from("app_ponto_jornadas_agendadas").select("*").is("cancelado_em", null).order("a_partir_de")); },
    async agendarJornada(ids, jornadaId, data) {
      const args = { p_funcionarios: ids, p_jornada_id: jornadaId, p_a_partir_de: data };
      try { return await rpcOu("app_ponto_agendar_jornada_v2", args, "jornada com exceção de acordo/convenção"); }
      catch (e) { if (!e.integracaoAusente) throw e; return ok(await sb.rpc("app_ponto_agendar_jornada", args)); }
    },
    async cancelarJornada(id) { ok(await sb.rpc("app_ponto_cancelar_jornada_agendada", { p_id: id })); },
    async criarColaborador(d) { return funcao("app-ponto-criar-colaborador", { ...d, email: d.email || null, cpf: soDigitos(d.cpf) }); },
    async criarAcesso(id, email, perfil) { return funcao("app-ponto-criar-colaborador", { funcionario_id: id, email: email || null, perfil }); },
    async atualizarColaborador(id, d) { ok(await sb.rpc("app_ponto_atualizar_colaborador_v2", { p_id: id, p_nome: d.nome, p_matricula: d.matricula || null, p_local_id: d.local_id, p_gestor_id: d.gestor_id || null, p_perfil: d.perfil, p_jornada_id: d.jornada_id || null })); },
    async inativar(id, data) { ok(await sb.rpc("app_ponto_inativar_colaborador", { p_id: id, p_data_desligamento: data })); },
    async reativar(id) { ok(await sb.rpc("app_ponto_reativar_colaborador", { p_id: id })); },
    // ---- Espelho e correções (tabelas da migração 01; funções de gravar na migração 14) ----
    async registrosDe(funcId, de, ate) {
      const regs = ok(await sb.from("app_ponto_registros_ponto").select("*").eq("funcionario_id", funcId)
        .gte("marcado_em", inicioDia(de)).lte("marcado_em", fimDia(ate)).order("marcado_em"));
      const vals = ok(await sb.from("app_ponto_validacoes_marcacao").select("*").eq("funcionario_id", funcId));
      return regs.map((r) => ({ ...r, validacao: vals.find((v) => v.registro_id === r.id) }));
    },
    async ajustes(o = {}) {
      let q = sb.from("app_ponto_ajustes_situacao").select("*");
      if (o.funcionarioId) q = q.eq("funcionario_id", o.funcionarioId);
      if (o.situacao) q = q.eq("situacao", o.situacao);
      return lerOu(q.order("solicitado_em", { ascending: false }).limit(500), "leitura das correções");
    },
    async solicitarAjuste(d) {
      return rpcOu("app_ponto_solicitar_ajuste", { p_tipo_ajuste: d.tipo_ajuste, p_motivo: d.motivo, p_registro_id: d.registro_id || null,
        p_tipo_marcacao: d.tipo_marcacao || null, p_data_hora: d.data_hora || null, p_funcionario_id: d.funcionario_id || null }, "pedir correção (migração 14 não aplicada)");
    },
    async decidirAjuste(id, aprovar, motivo) {
      return rpcOu("app_ponto_decidir_ajuste", { p_ajuste_id: id, p_aprovar: aprovar, p_motivo: motivo || null }, "decidir correção (migração 14 não aplicada)");
    },
    // ---- AFD/AEJ: só leitura do que o RH já pode ver (RLS) ----
    async dadosExportacao(empresaId, de, ate) {
      const empresa = ok(await sb.from("app_ponto_empresas").select("*").eq("id", empresaId))[0];
      if (!empresa) throw new Error("Empresa não encontrada ou sem permissão.");
      const registros = await todas(() => sb.from("app_ponto_registros_ponto").select("id,nsr,funcionario_id,cpf,tipo,marcado_em,origem")
        .eq("empresa_id", empresaId).lte("marcado_em", fimDia(ate)).order("nsr"));
      const funcs = ok(await sb.from("app_ponto_funcionarios").select("*").eq("empresa_id", empresaId).order("nome"))
        .filter((f) => f.data_admissao <= ate && (!f.data_desligamento || f.data_desligamento >= de));
      let ajustes = [], faltando = [];
      try { ajustes = await lerOu(sb.from("app_ponto_ajustes_situacao").select("*").eq("empresa_id", empresaId), "correções"); } catch (e) { faltando.push(e.message); }
      const escalas = await todas(() => sb.from("app_ponto_escalas").select("*").eq("empresa_id", empresaId).gte("data", de).lte("data", ate).order("data"));
      const lanc = await todas(() => sb.from("app_ponto_banco_horas").select("funcionario_id,data,minutos,tipo").eq("empresa_id", empresaId).gte("data", de).lte("data", ate).order("data"));
      const apuracoes = {};
      for (const f of funcs) apuracoes[f.id] = await this.apuracao(f.id, de, ate);
      return { empresa, registros, vinculos: funcs, ajustes, escalas, lancamentos: lanc, apuracoes, faltando };
    },
    // ---- Acordos e convenções coletivas (migração 16) ----
    async instrumentos() { return lerOu(sb.from("app_ponto_instrumentos_situacao").select("*").order("vigencia_inicio", { ascending: false }), "acordos e convenções (migração 16 não aplicada)"); },
    async registrarInstrumento(d) {
      return rpcOu("app_ponto_registrar_instrumento", { p_tipo: d.tipo, p_numero_registro: d.numero_registro, p_sindicato: d.sindicato, p_empresas: d.empresas,
        p_vigencia_inicio: d.vigencia_inicio, p_vigencia_fim: d.vigencia_fim, p_descricao: d.descricao || null, p_regras: d.regras }, "cadastrar acordo/convenção (migração 16 não aplicada)");
    },
    async cancelarInstrumento(id, motivo) { return rpcOu("app_ponto_cancelar_instrumento", { p_id: id, p_motivo: motivo }, "cancelar acordo/convenção (migração 16 não aplicada)"); },
    async conferirEscala(funcId, de, ate) { return rpcOu("app_ponto_conferir_escala", { p_funcionario_id: funcId, p_de: de, p_ate: ate }, "conferência da escala no servidor (migração 16 não aplicada)"); },
    async registrosPorIds(ids) { return ok(await sb.from("app_ponto_registros_ponto").select("id,nsr,tipo,marcado_em,funcionario_id").in("id", ids)); },
    // Migração 20: posição da loja pelas marcações e raio
    async sugestaoCalibracao(localId) { const r = await rpcOu("app_ponto_sugerir_calibracao", { p_local_id: localId }, "posição da loja pelas marcações (migração 20)"); return Array.isArray(r) ? r[0] : r; },
    async aplicarSugestao(localId) { return rpcOu("app_ponto_aplicar_calibracao_sugerida", { p_local_id: localId }, "posição da loja pelas marcações (migração 20)"); },
    async salvarRaio(localId, raio) { const r = ok(await sb.from("app_ponto_locais").update({ raio_metros: raio }).eq("id", localId).select("id"));
      if (!r?.length) throw new Error("Sem permissão para mudar o raio desta loja (só Admin da loja)."); },
    async calibrar(localId, geo) { ok(await sb.rpc("app_ponto_calibrar_local", { p_local_id: localId, p_latitude: geo.lat, p_longitude: geo.lon, p_precisao_m: geo.acc })); },
  };
}
// Erro de integração ausente: a tela mostra o que falta, nada é simulado
class IntegracaoAusente extends Error {
  constructor(oque) { super(`Integração pendente: ${oque}. Nada foi gravado.`); this.integracaoAusente = oque; }
}
const DOMINIO_CPF = "cpf.ponto.invalid";   // login por CPF = e-mail técnico <cpf>@cpf.ponto.invalid (nada é enviado)
function loginParaEmail(txt) {
  const t = (txt || "").trim().toLowerCase();
  if (t.includes("@")) return t;
  const d = soDigitos(t);
  if (d.length !== 11) throw new Error("Informe o CPF com 11 números (ou o e-mail, se você entra com e-mail).");
  return `${d}@${DOMINIO_CPF}`;
}
function traduzErro(e) {
  const m = e?.message || String(e);
  // Mensagens genéricas: não revelam se o CPF/e-mail existe
  if (/Invalid login credentials|invalid_grant|User not found/i.test(m)) return "CPF/e-mail ou senha incorretos.";
  if (/Email not confirmed|banned|disabled/i.test(m)) return "Este acesso está bloqueado. Fale com o Admin da sua loja.";
  if (/rate limit|too many|429/i.test(m)) return "Muitas tentativas seguidas. Espere alguns minutos e tente de novo.";
  if (/JWT|expired|refresh token/i.test(m)) return "Sua sessão expirou. Entre novamente.";
  if (/Failed to fetch|NetworkError|Load failed|network|Failed to send a request/i.test(m)) return semInternet() ? "Sem conexão com a internet. Tente de novo quando a conexão voltar." : "Sem conexão com o servidor. Verifique a internet e tente de novo.";
  if (/sem vínculo ativo/i.test(m)) return "Você não tem vínculo ativo para marcar ponto. Fale com o RH.";
  if (/permission denied|42501|row-level security/i.test(m)) return "Você não tem permissão para esta ação.";
  return m;
}

