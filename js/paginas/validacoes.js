"use strict";
/* ---------- Validações (gestor/RH) ---------- */
function telaValidacoes() {
  const rh = ehRH();
  if (!rh && st.valAba === "atestados") st.valAba = "marcacoes";
  const nM = st.vals.filter((v) => v.validacao === "pendente").length, nA = atestadosParaDecidir().length, nC = correcoesParaDecidir().length;
  const abas_ = `<div class="seg" role="group" aria-label="O que validar"><button data-val-aba="marcacoes" aria-pressed="${st.valAba === "marcacoes"}">Marcações (${nM})</button><button data-val-aba="correcoes" aria-pressed="${st.valAba === "correcoes"}">Correções (${nC})</button><button data-val-aba="regras" aria-pressed="${st.valAba === "regras"}">Fora da regra${st.regrasVal ? ` (${st.regrasVal.length})` : ""}</button>${rh ? `<button data-val-aba="atestados" aria-pressed="${st.valAba === "atestados"}">Atestados (${nA})</button>` : ""}</div>`;
  const filtro = `<div class="seg" role="group" aria-label="Filtro"><button data-fval="pendente" aria-pressed="${st.filtroVal === "pendente"}">Pendentes</button><button data-fval="decididas" aria-pressed="${st.filtroVal !== "pendente"}">Decididas</button></div>`;
  if (st.valAba === "atestados") {
    const at = st.filtroVal === "pendente" ? atestadosParaDecidir() : st.atestados.filter((a) => a.situacao !== "pendente" && !(st.ctx.meusIds || []).includes(a.funcionario_id));
    return `<div class="section-head"><div><h1>Validações</h1><p class="muted small">Atestados médicos: só Admin e Super admin veem. Não pedimos nem mostramos CID.</p></div></div>
      <div class="row">${abas_}${filtro}</div>
      ${falhaBox("horas", "Não foi possível carregar os atestados.")}
      ${at.length ? listaAtestados(at, true) : `<div class="card empty"><p>${st.filtroVal === "pendente" ? "Nenhum atestado para analisar." : "Nenhum atestado decidido ainda."}</p></div>`}`;
  }
  if (st.valAba === "regras") {
    if (st.regrasVal === undefined && !st.regrasValCarregando) setTimeout(carregarRegrasVal);
    const rv = st.regrasVal || [];
    return `<div class="section-head"><div><h1>Validações</h1><p class="muted small">Marcações dos últimos 7 dias fora das regras da loja: entrada a mais de 10 min do horário, almoço antes de 1h30 ou com menos de 55 min, café fora da tarde ou acima de 15 min no dia, pausa não liberada e marcações seguidas. Nada foi bloqueado: a marcação vale; o café acima do limite não conta como trabalhado.</p></div></div>
      <div class="row">${abas_}</div>
      ${st.regrasValErro ? `<div class="callout ${st.regrasValErro.integracaoAusente ? "warn" : "bad"} small">${esc(st.regrasValErro.message)}</div>`
        : st.regrasVal === undefined ? `<div class="card empty"><p>Conferindo as marcações…</p></div>`
        : rv.length ? `<div class="stack">${rv.map((c) => `<article class="card stack" style="gap:4px">
            <div class="row" style="justify-content:space-between"><h3>${esc(nomeCol(c.funcionario_id))}</h3><span class="chip warn">${esc(NOMES_REGRA[c.regra] || c.regra)}</span></div>
            <p class="small muted">${esc(fmtDataLonga(c.marcado_em))} · <span class="mono">${fmtHora(c.marcado_em)}</span> · ${esc(TIPOS[c.tipo]?.nome || c.tipo)}${c.motivo_pausa ? ` · ${esc(motivoNome(c.motivo_pausa))}` : ""}</p>
            <p class="small">${esc(c.mensagem)}</p></article>`).join("")}</div>`
        : `<div class="card empty"><p>Nenhuma marcação fora da regra nos últimos 7 dias.</p></div>`}
      <button class="btn btn-sm btn-ghost" id="regras-recarregar">Conferir de novo</button>`;
  }
  if (st.valAba === "correcoes") {
    const meus = st.ctx.meusIds || [];
    const cs = st.filtroVal === "pendente" ? correcoesParaDecidir() : (st.ajustesVal || []).filter((a) => a.situacao !== "pendente" && !meus.includes(a.funcionario_id));
    return `<div class="section-head"><div><h1>Validações</h1><p class="muted small">Pedidos de correção: incluir marcação esquecida ou desconsiderar marcação a mais. A marcação original continua guardada; a decisão fica registrada.</p></div></div>
      <div class="row">${abas_}${filtro}</div>
      ${falhaBox("ajustesVal", "Não foi possível carregar os pedidos de correção.")}
      ${cs.length ? listaCorrecoesVal(cs) : `<div class="card empty"><p>${st.filtroVal === "pendente" ? "Nenhum pedido de correção para decidir." : "Nenhuma correção decidida ainda."}</p></div>`}`;
  }
  const lista = st.vals.filter((v) => st.filtroVal === "pendente" ? v.validacao === "pendente" : v.validacao !== "pendente");
  return `<div class="section-head"><div><h1>Validações</h1><p class="muted small">Marcações em viagem, fora da loja ou sem GPS, e saídas combinadas ou serviço externo. A marcação já vale; aqui você confirma ou rejeita.</p></div></div>
  <div class="row">${abas_}${filtro}</div>
  ${falhaBox("vals", "Não foi possível carregar as validações.")}
  <div class="stack">${lista.length ? lista.map(cartaoValidacao).join("") : `<div class="card empty"><p>${st.filtroVal === "pendente" ? "Nada para validar agora." : "Nenhuma decisão ainda."}</p></div>`}</div>`;
}
function cartaoValidacao(v) {
  const sit = SITUACOES[v.situacao_geo] || SITUACOES.sem_geolocalizacao;
  const pend = v.validacao === "pendente";
  const pausa = v.razao === "pausa";
  return `<article class="card stack" data-val-card="${v.registro_id}">
    <div class="row" style="justify-content:space-between;align-items:start"><div class="grow"><h3>${esc(v.funcionario_nome)}</h3>
      <p class="small muted">${esc(fmtDataLonga(v.marcado_em))} · <span class="mono">${fmtHora(v.marcado_em)}</span> · ${esc(TIPOS[v.tipo].nome)}</p></div>
      ${pausa ? `<span class="chip warn">Pausa</span>` : `<span class="chip ${sit.cls}">${esc(sit.nome)}</span>`}</div>
    ${pausa ? `<p class="small"><b>${esc(v.motivo_pausa_nome || motivoNome(v.motivo_pausa))}</b>: saiu às <b class="mono">${fmtHora(v.marcado_em)}</b>. Se você aprovar, o tempo fora conta como trabalhado. Se rejeitar, sai do banco de horas.</p>` : ""}
    <p class="small ${pausa ? "muted" : ""}">${v.distancia_m != null ? `A <b>${v.distancia_m >= 1000 ? (v.distancia_m / 1000).toFixed(1).replace(".", ",") + " km" : Math.round(v.distancia_m) + " m"}</b> de ${esc(v.local_mais_proximo || "uma loja")}` : "Sem coordenadas."}${v.precisao_m != null ? ` · GPS ±${Math.round(v.precisao_m)} m` : ""}
      ${v.latitude != null ? ` · <a href="https://www.google.com/maps?q=${+v.latitude},${+v.longitude}" target="_blank" rel="noopener">ver no mapa</a>` : ""}</p>
    ${v.foto_path ? `<div data-foto-val="${v.registro_id}"><button class="btn btn-sm" data-ver-foto="${v.registro_id}">${icon("camera")} Ver foto do local</button></div>` : `<p class="small muted">Sem foto.</p>`}
    ${pend ? `<div class="stack" style="gap:8px">
        <div class="row"><button class="btn btn-ok grow" data-aprovar="${v.registro_id}">Aprovar</button><button class="btn btn-danger grow" data-rejeitar="${v.registro_id}">Rejeitar…</button></div>
        <div data-rej-box="${v.registro_id}" hidden class="stack" style="gap:8px">
          <label class="field">Motivo da rejeição<textarea id="motivo-${v.registro_id}" placeholder="${pausa ? "Ex.: a saída não foi combinada" : "Ex.: não havia viagem programada neste dia"}"></textarea></label>
          <button class="btn btn-danger" data-confirmar-rej="${v.registro_id}">Confirmar rejeição</button></div></div>`
    : `<p class="small">${v.validacao === "aprovado" ? `<span class="chip ok">Aprovada</span>` : `<span class="chip bad">Rejeitada</span>`} <span class="muted">${v.decidido_em ? "em " + fmtData(v.decidido_em) : ""}${v.motivo_validacao ? " · " + esc(v.motivo_validacao) : ""}</span></p>`}
  </article>`;
}


// Conferência das regras de marcação da equipe (migração 19), últimos 7 dias
async function carregarRegrasVal() {
  st.regrasValCarregando = true; st.regrasValErro = null;
  const de = somaDias(hojeISO(), -7), ate = hojeISO(); const meus = st.ctx.meusIds || [];
  try {
    const out = [];
    for (const c of (st.cols || []).filter((x) => ativo(x) && !meus.includes(x.id))) {
      (await api.conferir(c.id, de, ate)).forEach((x) => out.push({ ...x, funcionario_id: c.id }));
    }
    st.regrasVal = out.sort((a, b) => String(b.marcado_em).localeCompare(String(a.marcado_em)));
  } catch (e) { st.regrasVal = []; st.regrasValErro = e; }
  st.regrasValCarregando = false;
  if (st.tela === "validacoes") render();
}
