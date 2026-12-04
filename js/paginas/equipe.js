"use strict";
/* ---------- Colaboradores (RH) ---------- */
function telaColaboradores() {
  const q = st.buscaCol.trim().toLowerCase(); const qd = soDigitos(q);
  const nAt = st.cols.filter(ativo).length, nIn = st.cols.length - nAt;
  const lista = st.cols.filter((f) => st.filtroCol === "todos" || (st.filtroCol === "ativos" ? ativo(f) : !ativo(f)))
    .filter((f) => !q || f.nome.toLowerCase().includes(q) || (qd && f.cpf.includes(qd)) || (f.matricula || "").toLowerCase().includes(q))
    .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
  const loja = (id) => st.ctx.locais.find((l) => l.id === id)?.nome || "—";
  const gestor = (id) => st.cols.find((c) => c.id === id)?.nome;
  return `<div class="section-head"><div><h1>Colaboradores</h1><p class="muted small">${nAt} ativos · ${nIn} inativos</p></div>
    ${ehRH() ? `<button class="btn btn-primary" id="novo-col">+ Novo colaborador</button>` : ""}</div>
  ${ehRH() ? "" : `<p class="small muted">Como gestor, você ajusta o horário de entrada e saída e as pausas que aparecem para cada pessoa. Cadastro e acesso ficam com o RH.</p>`}
  ${falhaBox("cols", "Não foi possível carregar os colaboradores.")}
  ${ehRH() ? cartaoTransicao() : ""}
  <div class="row">
    <input type="search" class="search" id="busca-col" placeholder="Buscar por nome, CPF ou matrícula" value="${esc(st.buscaCol)}" aria-label="Buscar colaborador">
    <div class="seg" role="group" aria-label="Situação">${[["ativos", "Ativos"], ["inativos", "Inativos"], ["todos", "Todos"]].map(([k, n]) => `<button data-fcol="${k}" aria-pressed="${st.filtroCol === k}">${n}</button>`).join("")}</div>
  </div>
  <section class="card" style="padding-block:4px">
    ${lista.length ? `<div class="list">${lista.map((f) => `
      <button class="li li-btn" data-col="${f.id}">
        <span style="min-width:0"><span class="li-title">${esc(f.nome)}</span>
          <span class="li-meta"><span class="mono">${mascaraCPF(f.cpf)}</span>${f.matricula ? `<span>Mat. ${esc(f.matricula)}</span>` : ""}<span>${esc(loja(f.local_padrao_id))}</span>${gestor(f.gestor_id) ? `<span>Gestor: ${esc(gestor(f.gestor_id))}</span>` : ""}</span></span>
        <span class="row" style="justify-content:end;gap:6px"><span class="chip plain">${esc(PERFIS[f.perfil]?.nome || PAPEIS[f.papel] || "Vendedor")}</span>
          ${!ativo(f) ? `<span class="chip bad">Desligado ${fmtDataISO(f.data_desligamento)}</span>` : f.data_desligamento ? `<span class="chip warn">Último dia ${fmtDataISO(f.data_desligamento)}</span>` : `<span class="chip ok">Ativo</span>`}${f.user_id ? "" : `<span class="chip warn">Sem login</span>`}${(() => { const a = st.agendaJ.filter((x) => x.funcionario_id === f.id && x.a_partir_de > hojeISO()).sort((x, y) => x.a_partir_de.localeCompare(y.a_partir_de))[0];
            return a ? `<span class="chip plain">Jornada muda ${fmtDataISO(a.a_partir_de)}</span>` : ""; })()}</span>
      </button>`).join("")}</div>` : `<div class="empty"><p>Nenhum colaborador encontrado.</p></div>`}
  </section>`;
}
function opcoesLojas(sel, soEmpresa) {
  const rhEm = new Set(st.ctx.perfis.filter((p) => p.papel === "rh").map((p) => p.empresa_id));
  return st.ctx.locais.filter((l) => rhEm.has(l.empresa_id) && (!soEmpresa || l.empresa_id === soEmpresa))
    .map((l) => `<option value="${l.id}" ${l.id === sel ? "selected" : ""}>${esc(l.nome)}${l.codigo_externo ? ` (${esc(l.codigo_externo)})` : ""}</option>`).join("");
}
function opcoesGestores(sel, excluir) {
  const g = st.cols.filter((c) => ativo(c) && c.user_id && c.id !== excluir && ["gestor", "rh"].includes(c.papel));
  return `<option value="">Sem gestor</option>` + g.map((c) => `<option value="${c.id}" ${c.id === sel ? "selected" : ""}>${esc(c.nome)}</option>`).join("");
}
function formColaborador(f) {
  if (f && !ehRHda(f.empresa_id)) return formRegrasGestor(f);
  const novo = !f;
  f = f || { papel: "funcionario", perfil: "VENDEDOR", data_admissao: hojeISO() };
  const souEu = !novo && f.user_id === st.ctx.user_id;
  const perfilTravado = (k) => !ehSuperAdmin() && (["ADMIN", "SUPER_ADMIN"].includes(k) || ["ADMIN", "SUPER_ADMIN"].includes(f.perfil)) && k !== f.perfil;
  const jPadrao = st.jornadas.find((j) => j.padrao)?.id;
  const jAtual = novo ? jPadrao : jornadaEm(f, hojeISO(), st.agendaJ) || jPadrao;
  const proxJ = novo ? null : st.agendaJ.filter((x) => x.funcionario_id === f.id && x.a_partir_de > hojeISO()).sort((x, y) => x.a_partir_de.localeCompare(y.a_partir_de))[0];
  return `
  <div class="sheet-head"><div><div class="eyebrow">${novo ? "Novo colaborador" : "Editar colaborador"}</div><h2>${novo ? "Cadastrar e criar acesso" : esc(f.nome)}</h2></div>
    <button class="btn btn-ghost btn-sm" data-fechar aria-label="Fechar">${icon("x")}</button></div>
  ${!novo && ativo(f) && f.data_desligamento ? `<div class="callout warn">Desligamento marcado: último dia ${fmtDataISO(f.data_desligamento)}. <button class="btn btn-sm" id="reativar" data-id="${f.id}">Cancelar desligamento</button></div>` : ""}
  ${!novo && !ativo(f) ? `<div class="callout bad">Desligado em ${fmtDataISO(f.data_desligamento)}. O app bloqueia o acesso desta pessoa; os registros continuam guardados.</div>` : ""}
  ${!novo && !f.user_id && ativo(f) ? `<div class="callout warn stack" style="gap:8px"><b>Sem login ainda.</b> A pessoa vai entrar com o CPF ${esc(fmtCPF(f.cpf))}. A senha temporária aparece em seguida.
      <div class="row"><input type="email" id="acesso-email" class="grow" placeholder="E-mail (opcional)" autocomplete="off" aria-label="E-mail (opcional)">
      <button class="btn btn-primary" id="criar-acesso" data-id="${f.id}">Criar acesso</button></div></div>` : ""}
  ${!novo && f.user_id && ativo(f) && !souEu && ehRHda(f.empresa_id) ? `<div class="row" style="justify-content:space-between"><span class="small muted">Entra com ${f.email && !f.email.endsWith("@" + DOMINIO_CPF) ? "o e-mail" : `o CPF ${esc(fmtCPF(f.cpf))}`}.</span>
      <span class="row" id="senha-passo1"><button class="btn btn-sm" id="nova-senha-1">Gerar nova senha</button></span>
      <span class="row" id="senha-passo2" hidden><span class="small">A senha atual deixa de valer.</span><button class="btn btn-sm" id="nova-senha-nao">Cancelar</button><button class="btn btn-sm btn-primary" id="nova-senha-sim" data-id="${f.id}">Gerar</button></span></div>` : ""}
  <form class="form" id="form-col" data-id="${novo ? "" : f.id}" novalidate>
    <label class="field">Nome completo<input type="text" id="c-nome" value="${esc(f.nome)}" required autocomplete="off"></label>
    <div class="form-grid">
      <label class="field">CPF ${novo ? "" : `<span class="hint">não pode ser alterado</span>`}<input type="text" id="c-cpf" inputmode="numeric" value="${novo ? "" : fmtCPF(f.cpf)}" ${novo ? "" : "disabled"} placeholder="000.000.000-00"><span class="err" id="c-cpf-err" hidden></span></label>
      <label class="field">Matrícula <span class="hint">opcional</span><input type="text" id="c-mat" value="${esc(f.matricula)}"></label>
    </div>
    ${novo ? `<label class="field">E-mail <span class="hint">opcional. A pessoa entra com o CPF; a senha temporária aparece depois de salvar</span><input type="email" id="c-email" autocomplete="off"></label>` : ""}
    <div class="form-grid">
      <label class="field">Loja padrão <span class="hint">${novo ? "define o CNPJ empregador" : "mesmo CNPJ"}</span><select id="c-loja">${novo ? `<option value="">Escolha a loja</option>` : ""}${opcoesLojas(f.local_padrao_id, novo ? null : f.empresa_id)}</select></label>
      <label class="field">Admissão ${novo ? "" : `<span class="hint">não pode ser alterada</span>`}<input type="date" id="c-adm" value="${esc(f.data_admissao)}" ${novo ? "" : "disabled"}></label>
    </div>
    <div class="form-grid">
      <label class="field">Cargo <span class="hint">${souEu ? "você não pode mudar o seu" : "define o que a pessoa pode fazer"}</span><select id="c-perfil" ${souEu ? "disabled" : ""}>${Object.entries(PERFIS).map(([k, p]) =>
        `<option value="${k}" ${f.perfil === k ? "selected" : ""} ${perfilTravado(k) ? "disabled" : ""}>${p.nome}${perfilTravado(k) ? " (só Super admin)" : ""}</option>`).join("")}</select>
        <span class="hint" id="c-perfil-desc">${esc(PERFIS[f.perfil]?.desc || "")}</span></label>
      <label class="field">Jornada <span class="hint">base do banco de horas</span><select id="c-jornada" data-atual="${esc(jAtual)}">${st.jornadas.map((j) =>
        `<option value="${j.id}" ${jAtual === j.id ? "selected" : ""}>${esc(j.nome)}${problemaJornada(j, hojeISO()) ? " (acima do limite hoje)" : ""}</option>`).join("")}</select></label>
    </div>
    ${novo ? "" : `<label class="field" id="c-jdata-box" hidden>Nova jornada vale a partir de <span class="hint">os dias anteriores não mudam</span><input type="date" id="c-jdata" value="${hojeISO()}" min="${hojeISO()}"></label>`}
    ${proxJ ? `<p class="small muted">Mudança agendada: ${esc(jornadaPorId(proxJ.jornada_id)?.nome || "")} a partir de ${fmtDataISO(proxJ.a_partir_de)}.</p>` : ""}
    <label class="field">Gestor <span class="hint">aprova viagens e saídas combinadas</span><select id="c-gestor">${opcoesGestores(f.gestor_id, f.id)}</select></label>
    ${novo ? `<p class="small muted">Horário de entrada e saída e as pausas que aparecem para a pessoa são ajustados depois de cadastrar.</p>`
      : souEu ? "" : `<div class="stack" id="c-regras" data-id="${f.id}" style="gap:10px"><p class="small muted">Carregando horário e pausas…</p></div>`}
    <div class="callout bad" id="c-erro" role="alert" hidden></div>
    <button class="btn btn-primary" type="submit">${novo ? "Cadastrar colaborador" : "Salvar alterações"}</button>
  </form>
  ${novo || (ativo(f) && f.data_desligamento) ? "" : ativo(f) ? `
    <div class="stack" style="border-top:1px solid var(--line);padding-top:14px">
      <h3>Inativar colaborador</h3>
      <p class="small muted">Use quando a pessoa for desligada. Os registros dela continuam guardados. Depois da data abaixo ela não marca ponto nem usa o app.</p>
      <div class="row"><label class="field grow">Último dia trabalhado<input type="date" id="c-desl" value="${hojeISO()}" min="${esc(f.data_admissao)}"></label></div>
      <div class="row" id="inat-passo1"><button class="btn btn-danger" id="inativar-1">Inativar…</button></div>
      <div class="row" id="inat-passo2" hidden><span class="small grow">Confirmar o desligamento de <b>${esc(f.nome)}</b>?</span>
        <button class="btn" id="inativar-nao">Cancelar</button><button class="btn btn-danger" id="inativar-sim" data-id="${f.id}">Sim, inativar</button></div>
    </div>` : `<div class="row" style="border-top:1px solid var(--line);padding-top:14px"><span class="small muted grow">Readmitiu esta pessoa no mesmo CNPJ?</span><button class="btn" id="reativar" data-id="${f.id}">Reativar</button></div>`}`;
}
function senhaCriada(res, email, titulo) {
  const login = res.login || email; const ehCPF = /^\d{11}$/.test(login || "");
  const nome = res.funcionario?.nome || res.nome || "";
  if (!res.senha_temporaria) return `<div class="sheet-head"><div><div class="eyebrow">${titulo || "Colaborador cadastrado"}</div><h2>${esc(nome)}</h2></div>
    <button class="btn btn-ghost btn-sm" data-fechar aria-label="Fechar">${icon("x")}</button></div>
  <div class="callout ok">Esta pessoa já tem login em outra loja do grupo. Ela entra com o mesmo ${ehCPF ? "CPF" : "e-mail"} e a mesma senha de sempre.</div>
  <div class="row"><button class="btn btn-primary grow" data-fechar>Concluir</button></div>`;
  return `<div class="sheet-head"><div><div class="eyebrow">${titulo || "Colaborador cadastrado"}</div><h2>${esc(nome)}</h2></div>
    <button class="btn btn-ghost btn-sm" data-fechar aria-label="Fechar">${icon("x")}</button></div>
  <div class="callout ok">${titulo ? "Senha nova gerada." : "O acesso foi criado."} Passe estes dados para a pessoa; a senha aparece só agora.</div>
  <div class="receipt"><dl><dt>${ehCPF ? "Entrar com o CPF" : "Entrar com o e-mail"}</dt><dd class="mono">${esc(ehCPF ? fmtCPF(login) : login)}</dd><dt>Senha temporária</dt><dd class="mono" id="senha-temp">${esc(res.senha_temporaria)}</dd></dl></div>
  <p class="small muted">Ao entrar, a pessoa cria uma senha só dela.</p>
  <div class="row"><button class="btn grow" id="copiar-senha">Copiar login e senha</button><button class="btn btn-primary grow" data-fechar>Concluir</button></div>`;
}

function marcosPendentes() {
  const hoje = hojeISO();
  return MARCOS_JORNADA.filter(([d]) => d >= hoje).map(([d, txt]) => ({ data: d, txt,
    fora: st.cols.filter((f) => ativo(f) && (!f.data_desligamento || f.data_desligamento >= d) && problemaJornada(jornadaPorId(jornadaEm(f, d, st.agendaJ)), d, f.empresa_id)) }));
}
function cartaoTransicao() {
  const ms = marcosPendentes(); if (!ms.length) return "";
  return `<section class="card stack" style="gap:10px">
    <div class="row" style="justify-content:space-between"><h3>Mudança de jornada configurada</h3>${ehRH() ? `<button class="btn btn-sm" id="ajustar-jornadas">${icon("calendar")} Ajustar jornadas</button>` : ""}</div>
    <p class="small muted">Regra configurada no sistema: limite de 44 h até 15/12/2026, 42 h com 2 folgas a partir de 16/12/2026 e 40 h a partir de 16/12/2027. <b>Pendente de revisão jurídica:</b> confirme datas e regras em fonte oficial com o contador ou advogado antes de agendar.</p>
    ${st.regrasDivergentes.length ? `<div class="callout bad">Os limites deste app não batem com os do banco em ${st.regrasDivergentes.map(fmtDataISO).join(", ")}. Vale o banco; avise o suporte.</div>` : ""}
    ${ms.map((m) => `<div class="row" style="justify-content:space-between"><span class="small"><b class="num">${fmtDataISO(m.data)}</b> · ${m.txt}</span>
      ${m.fora.length ? `<span class="chip bad">${m.fora.length} ${m.fora.length === 1 ? "pessoa precisa" : "pessoas precisam"} de nova jornada</span>` : `<span class="chip ok">Todos dentro do limite</span>`}</div>`).join("")}
  </section>`;
}
function telaTransicao(dataSel) {
  const ms = marcosPendentes();
  const data = dataSel || ms.find((m) => m.fora.length)?.data || ms[0]?.data || hojeISO();
  const rhEm = new Set(st.ctx.perfis.filter((p) => p.papel === "rh").map((p) => p.empresa_id));
  const pessoas = st.cols.filter((f) => ativo(f) && rhEm.has(f.empresa_id) && (!f.data_desligamento || f.data_desligamento >= data)).sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
  const futuras = st.agendaJ.filter((a) => a.a_partir_de > hojeISO()).sort((a, b) => a.a_partir_de.localeCompare(b.a_partir_de));
  const nomeF = (id) => st.cols.find((c) => c.id === id)?.nome || "—";
  return `<div class="sheet-head"><div><div class="eyebrow">Jornada</div><h2>Ajustar jornadas</h2></div>
    <button class="btn btn-ghost btn-sm" data-fechar aria-label="Fechar">${icon("x")}</button></div>
  <p class="small muted">A nova jornada vale a partir da data escolhida. Os dias anteriores continuam apurados pela jornada antiga.</p>
  <form class="form" id="form-transicao" novalidate>
    <div class="form-grid">
      <label class="field">A partir de<input type="date" id="t-data" value="${data}" min="${hojeISO()}"></label>
      <label class="field">Nova jornada<select id="t-jornada">${st.jornadas.map((j) => { const pr = problemaJornada(j, data);
        return `<option value="${j.id}" ${pr ? "disabled" : ""}>${esc(j.nome)}${pr ? " (acima do limite)" : ""}</option>`; }).join("")}</select></label>
    </div>
    <p class="small muted">Limite nessa data: <b>${limiteSemanal(data) / 60} h por semana</b>, até ${maxDiasSemana(data)} dias de trabalho. Limite configurado no sistema, pendente de revisão jurídica. Jornada de 8h24 por dia depende de acordo coletivo ou da regra de transição: confira com o contador.</p>
    <fieldset class="stack" style="gap:6px;border:0;padding:0;margin:0"><legend class="small"><b>Quem muda</b> · marcados os que ficam acima do limite</legend>
      <div class="list">${pessoas.map((f) => { const j = jornadaPorId(jornadaEm(f, data, st.agendaJ)); const pr = problemaJornada(j, data);
        return `<label class="li" style="cursor:pointer"><span class="row" style="gap:10px;min-width:0"><input type="checkbox" name="t-pessoa" value="${f.id}" ${pr ? "checked" : ""}>
          <span style="min-width:0"><span class="li-title">${esc(f.nome)}</span><span class="li-meta"><span>${esc(j?.nome || "—")}</span></span></span></span>
          ${pr ? `<span class="chip bad">Acima</span>` : `<span class="chip ok">Ok</span>`}</label>`; }).join("") || `<p class="small muted">Nenhum colaborador.</p>`}</div>
    </fieldset>
    <div class="callout bad" id="t-erro" role="alert" hidden></div>
    <button class="btn btn-primary" type="submit">Agendar nova jornada</button>
  </form>
  ${futuras.length ? `<div class="stack" style="border-top:1px solid var(--line);padding-top:14px;gap:8px"><h3>Mudanças agendadas</h3>
    <div class="list">${futuras.map((a) => `<div class="li"><span style="min-width:0"><span class="li-title">${esc(nomeF(a.funcionario_id))}</span>
      <span class="li-meta"><span class="num">a partir de ${fmtDataISO(a.a_partir_de)}</span><span>${esc(jornadaPorId(a.jornada_id)?.nome || "")}</span></span></span>
      ${rhEm.has(a.empresa_id) ? `<button class="btn btn-sm btn-ghost btn-danger" data-cancelar-jornada="${a.id}">Cancelar</button>` : ""}</div>`).join("")}</div></div>` : ""}`;
}

/* ---------- Horário padrão e pausas do colaborador (migração 19) ---------- */
async function carregarRegrasColab(id) {
  const box = $("#c-regras"); if (!box || box.dataset.id !== id) return;
  try {
    const [h, ms] = await Promise.all([api.horarioPadrao(id), api.motivosDe(id)]);
    if ($("#c-regras")?.dataset.id !== id) return;
    box.dataset.ok = "1";
    box.innerHTML = `<h3 style="margin:0">Horário e pausas</h3>
      <div class="form-grid"><label class="field">Entrada <span class="hint">vazio = sem horário fixo</span><input type="time" id="c-h-ini" value="${esc(hhmm(h?.inicio))}"></label>
        <label class="field">Saída<input type="time" id="c-h-fim" value="${esc(hhmm(h?.fim))}"></label></div>
      <p class="small muted">Vale nos dias sem escala. A escala do dia, quando existe, vale sobre este horário. Entrada a mais de ${REGRAS_MARCACAO_PADRAO.tolerancia_entrada_min} min do horário vai para a conferência do gestor.</p>
      <fieldset class="stack" style="gap:6px;border:0;padding:0;margin:0"><legend class="small"><b>Pausas que aparecem para esta pessoa</b></legend>
        ${ms.map((m) => `<label class="row small" style="gap:8px"><input type="checkbox" class="c-pausa" value="${esc(m.codigo)}" ${m.visivel ? "checked" : ""} ${m.codigo === "almoco" ? "disabled" : ""}>
          ${esc(m.nome)}${m.codigo === "almoco" ? ' <span class="muted">(sempre)</span>' : ""}</label>`).join("")}</fieldset>`;
    box.dataset.pausas = ms.filter((m) => m.visivel).map((m) => m.codigo).sort().join(",");
    box.dataset.horario = `${hhmm(h?.inicio)}-${hhmm(h?.fim)}`;
  } catch (e) {
    box.innerHTML = `<div class="callout ${e.integracaoAusente ? "warn" : "bad"} small">${esc(e.integracaoAusente ? `Horário e pausas por colaborador ainda não estão no banco (${e.integracaoAusente}).` : e.message)}</div>`;
  }
}
// Salva só o que mudou. Devolve a mensagem de erro, se houver.
async function salvarRegrasColab(id) {
  const box = $("#c-regras"); if (!box || box.dataset.ok !== "1") return null;
  const ini = $("#c-h-ini").value, fim = $("#c-h-fim").value;
  if (!!ini !== !!fim) return "Informe a entrada e a saída, ou deixe as duas vazias.";
  if (ini && fim <= ini) return "A saída precisa ser depois da entrada, no mesmo dia.";
  if (`${ini}-${fim}` !== box.dataset.horario) await api.definirHorario(id, ini || null, fim || null);
  const pausas = [...document.querySelectorAll(".c-pausa")].filter((c) => c.checked || c.value === "almoco").map((c) => c.value).sort();
  if (pausas.join(",") !== box.dataset.pausas) await api.definirPausas(id, pausas);
  return null;
}
// Gestor (sem RH na loja): só horário padrão e pausas visíveis
function formRegrasGestor(f) {
  const souEu = f.user_id === st.ctx.user_id;
  return `<div class="sheet-head"><div><div class="eyebrow">Horário e pausas</div><h2>${esc(f.nome)}</h2></div>
    <button class="btn btn-ghost btn-sm" data-fechar aria-label="Fechar">${icon("x")}</button></div>
  ${souEu ? `<div class="callout warn">Você não ajusta o próprio horário nem as próprias pausas. Peça a outro gestor ou ao RH.</div>`
    : `<form class="form" id="form-regras" data-id="${f.id}" novalidate>
      <div class="stack" id="c-regras" data-id="${f.id}" style="gap:10px"><p class="small muted">Carregando horário e pausas…</p></div>
      <div class="callout bad" id="c-erro" role="alert" hidden></div>
      <button class="btn btn-primary" type="submit">Salvar</button></form>`}`;
}
