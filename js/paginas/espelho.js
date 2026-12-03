"use strict";
/* =====================================================================
   Espelho de ponto mensal
   Dados: app_ponto_apuracao_v2 (dia a dia), marcações do mês e correções (app_ponto_ajustes_situacao).
   A marcação original nunca muda: a correção aprovada aparece ao lado (incluída "I" ou desconsiderada "D").
   ===================================================================== */
function pessoasEspelho() {
  const eu = st.ctx.funcionario ? [st.ctx.funcionario] : [];
  const equipe = ehGestor() ? st.cols.filter((c) => !eu.some((e) => e.id === c.id)) : [];
  return [...eu, ...equipe.sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"))];
}
async function carregarEspelho() {
  const e = st.esp;
  if (!e.func) e.func = pessoasEspelho()[0]?.id || null;
  if (!e.func) return;
  const de = `${e.mes}-01`, ate = [ultimoDoMes(e.mes), hojeISO()].sort()[0];
  e.carregando = true; e.erro = ""; e.erroAjustes = "";
  try {
    const [ap, regs] = await Promise.all([api.apuracao(e.func, de, ate), api.registrosDe(e.func, de, ultimoDoMes(e.mes))]);
    let aj = [];
    try { aj = await api.ajustes({ funcionarioId: e.func }); } catch (x) { e.erroAjustes = x.message; }
    e.dados = { ap, regs, aj, de, ate, func: e.func, mes: e.mes };
  } catch (x) { e.erro = traduzErro(x); e.dados = null; }
  e.carregando = false;
}
// Marcações do dia já com as correções por cima (sem mudar a original)
function marcasDoDia(dados, d) {
  const aj = dados.aj;
  const desc = (id) => aj.filter((a) => a.tipo_ajuste === "desconsideracao" && a.registro_id === id).sort((a, b) => b.solicitado_em.localeCompare(a.solicitado_em))[0];
  return [
    ...dados.regs.filter((r) => diaChave(r.marcado_em) === d).map((r) => ({ quando: r.marcado_em, tipo: r.tipo, reg: r, aj: desc(r.id), fonte: "O" })),
    ...aj.filter((a) => a.tipo_ajuste === "inclusao" && a.situacao !== "rejeitado" && diaChave(a.data_hora) === d)
      .map((a) => ({ quando: a.data_hora, tipo: a.tipo_marcacao, aj: a, fonte: "I" })),
  ].sort((a, b) => a.quando.localeCompare(b.quando));
}
function htmlMarca(m) {
  const h = `<span class="num">${fmtHora(m.quando)}</span>`; const t = TIPOS[m.tipo]?.curto || TIPOS[m.tipo]?.nome || m.tipo;
  if (m.fonte === "I") return `<span class="marca ${m.aj.situacao === "pendente" ? "pend" : "inc"}" title="${esc(t)} incluída: ${esc(m.aj.motivo)}">${h}<sup>I</sup>${m.aj.situacao === "pendente" ? `<span class="sr-only"> (inclusão pendente)</span>` : ""}</span>`;
  const d = m.aj;
  if (d?.situacao === "aprovado") return `<span class="marca desc" title="Desconsiderada: ${esc(d.motivo)}"><s>${h}</s><sup>D</sup></span>`;
  return `<span class="marca${d?.situacao === "pendente" ? " pend" : ""}" title="${esc(t)}${d?.situacao === "pendente" ? " (pedido de desconsiderar pendente)" : ""}">${h}</span>`;
}
function telaEspelho() {
  const pessoas = pessoasEspelho();
  if (!pessoas.length) return `<div class="card empty"><p>Nenhum colaborador para mostrar.</p></div>`;
  const e = st.esp; const f = pessoas.find((p) => p.id === e.func) || pessoas[0];
  const emp = st.ctx.empresas.find((x) => x.id === f.empresa_id);
  const proprio = (st.ctx.meusIds || []).includes(f.id);
  const podePedir = proprio || st.ctx.perfis.some((p) => p.empresa_id === f.empresa_id && p.papel === "rh");
  const nomeMes = cap1(new Date(`${e.mes}-01T12:00:00-03:00`).toLocaleDateString("pt-BR", { timeZone: TZ, month: "long", year: "numeric" }));
  const D = e.dados && e.dados.func === f.id && e.dados.mes === e.mes ? e.dados : null;
  const jor = jornadaPorId(jornadaEm(f, `${e.mes}-01`, st.agendaJ));
  let corpo = "";
  if (e.carregando) corpo = `<div class="carregando" role="status"><div><div class="spin" aria-hidden="true"></div>Carregando o espelho…</div></div>`;
  else if (e.erro) corpo = `<div class="callout bad stack" role="alert" style="gap:8px"><span><b>Não foi possível carregar o espelho.</b> ${esc(e.erro)}</span><button class="btn btn-sm" data-esp-recarregar>Tentar de novo</button></div>`;
  else if (D) {
    const dias = []; for (let d = D.de; d <= ultimoDoMes(e.mes) && d <= hojeISO(); d = somaDias(d, 1)) dias.push(d);
    const tot = { prev: 0, trab: 0, abono: 0, saldo: 0 };
    const linhas = dias.map((d) => {
      const a = D.ap.find((x) => x.data === d); const ms = marcasDoDia(D, d);
      if (a) { tot.prev += a.previsto_min; tot.trab += a.trabalhado_min; tot.abono += a.abonado_min; tot.saldo += a.saldo_min || 0; }
      const sit = a ? SIT_DIA[a.situacao] : null;
      return `<tr${d === hojeISO() ? ' class="hoje"' : ""}><td class="nowrap"><b class="num">${d.slice(8)}</b> <span class="muted small">${nomeDia(d)}</span></td>
        <td class="marcas">${ms.length ? ms.map(htmlMarca).join(" ") : `<span class="muted">—</span>`}</td>
        <td class="r num" data-l="Previsto">${a ? fmtMin(a.previsto_min, false) : ""}</td><td class="r num" data-l="Trabalhado">${a ? fmtMin(a.trabalhado_min, false) : ""}</td>
        <td data-l="Saldo" class="r num ${a?.saldo_min > 0 ? "pos" : a?.saldo_min < 0 ? "neg" : ""}">${a && a.situacao !== "em_andamento" ? fmtMin(a.saldo_min) : ""}</td>
        <td>${sit ? `<span class="chip ${sit.cls}">${esc(sit.nome)}</span>` : a ? "" : `<span class="small muted">fora do período apurado</span>`}${a?.motivo_abono ? `<br><span class="small muted">${esc(a.motivo_abono)}</span>` : ""}</td>
        ${podePedir ? `<td class="nao-imprimir"><button class="btn btn-sm btn-ghost" data-pedir-correcao="${f.id}|${d}" aria-label="Pedir correção em ${fmtDataISO(d)}">Corrigir</button></td>` : ""}</tr>`;
    }).join("");
    const doMes = D.aj.filter((a) => { const d = a.tipo_ajuste === "inclusao" ? diaChave(a.data_hora) : diaChave(D.regs.find((r) => r.id === a.registro_id)?.marcado_em || a.solicitado_em); return d.slice(0, 7) === e.mes; });
    corpo = `<div class="table-wrap"><table class="dias espelho"><thead><tr><th>Dia</th><th>Marcações</th><th class="r">Previsto</th><th class="r">Trabalhado</th><th class="r">Saldo</th><th>Situação</th>${podePedir ? `<th class="nao-imprimir"><span class="sr-only">Ações</span></th>` : ""}</tr></thead>
      <tbody>${linhas || `<tr><td colspan="7" class="muted">Sem dias apurados neste mês.</td></tr>`}</tbody>
      <tfoot><tr><th colspan="2">Total do mês</th><th class="r num" data-l="Previsto">${fmtMin(tot.prev, false)}</th><th class="r num" data-l="Trabalhado">${fmtMin(tot.trab, false)}</th><th class="r num" data-l="Saldo">${fmtMin(tot.saldo)}</th><th>${tot.abono ? `<span class="small">Abonado ${fmtMin(tot.abono, false)}</span>` : ""}</th>${podePedir ? `<th class="nao-imprimir"></th>` : ""}</tr></tfoot></table></div>
      <div class="legenda"><span><sup>I</sup> incluída por correção aprovada</span><span><s>00:00</s><sup>D</sup> desconsiderada (continua no registro original)</span><span class="marca pend">sublinhado</span> correção aguardando decisão</div>
      ${e.erroAjustes ? `<div class="callout warn" role="status"><b>Correções não carregadas.</b> ${esc(e.erroAjustes)} O espelho mostra só as marcações originais.</div>` : ""}
      <h3 style="margin-top:6px">Correções deste mês</h3>
      ${doMes.length ? `<div class="list">${doMes.map(linhaCorrecao).join("")}</div>` : `<p class="small muted">Nenhuma correção pedida neste mês.</p>`}
      <div class="assinaturas so-imprimir"><div>Colaborador</div><div>Empregador</div></div>`;
  }
  return `<div class="section-head nao-imprimir"><div><h1>Espelho de ponto</h1><p class="muted small">Mês a mês, com as marcações originais e as correções aprovadas.</p></div>
      <button class="btn" id="esp-imprimir" ${D ? "" : "disabled"}>${icon("list")} Imprimir ou salvar PDF</button></div>
    <div class="row nao-imprimir">${pessoas.length > 1 ? `<label class="field grow" style="margin:0;min-width:220px">Colaborador<select id="esp-func">${pessoas.map((p) => `<option value="${p.id}" ${p.id === f.id ? "selected" : ""}>${esc(p.nome)}${(st.ctx.meusIds || []).includes(p.id) ? " (você)" : ""}</option>`).join("")}</select></label>` : ""}
      <div class="row" style="gap:6px"><button class="btn btn-sm" data-esp-mes="-1" aria-label="Mês anterior">‹</button><b style="min-width:9em;text-align:center">${esc(nomeMes)}</b><button class="btn btn-sm" data-esp-mes="1" aria-label="Próximo mês" ${e.mes >= hojeISO().slice(0, 7) ? "disabled" : ""}>›</button></div></div>
    <section class="card stack espelho-card" style="gap:10px">
      <div class="esp-cab">
        <div><span class="eyebrow">Empregador</span><b>${esc(emp?.razao_social || "—")}</b><span class="mono small">${emp?.documento ? "CNPJ " + fmtCNPJ(emp.documento) : ""}</span></div>
        <div><span class="eyebrow">Colaborador</span><b>${esc(f.nome)}</b><span class="mono small">CPF ${fmtCPF(f.cpf)}${f.matricula ? ` · Matrícula ${esc(f.matricula)}` : ""}</span></div>
        <div><span class="eyebrow">Período</span><b>${esc(nomeMes)}</b><span class="small">Admissão ${fmtDataISO(f.data_admissao)}${jor ? ` · ${esc(jor.nome)}` : ""}</span></div>
      </div>
      ${corpo}
    </section>
    <p class="small muted nao-imprimir">Espelho para conferência. Os arquivos oficiais para fiscalização são o AFD e o AEJ.</p>`;
}
function linhaCorrecao(a) {
  const ch = { pendente: ["warn", "Aguardando decisão"], aprovado: ["ok", "Aprovada"], rejeitado: ["bad", "Recusada"] }[a.situacao] || ["plain", a.situacao];
  const quando = a.tipo_ajuste === "inclusao" ? `${fmtDataISO(diaChave(a.data_hora))} às ${fmtHora(a.data_hora)}` : "";
  const reg = a.tipo_ajuste === "desconsideracao" ? (st.esp.dados?.regs || st.regs).find((r) => r.id === a.registro_id) : null;
  return `<div class="li"><span style="min-width:0"><span class="li-title">${a.tipo_ajuste === "inclusao" ? `Incluir ${esc((TIPOS[a.tipo_marcacao]?.nome || "").toLowerCase())} em ${quando}`
      : `Desconsiderar ${reg ? `${esc((TIPOS[reg.tipo]?.nome || "").toLowerCase())} de ${fmtDataISO(diaChave(reg.marcado_em))} às ${fmtHora(reg.marcado_em)} (NSR ${nsr9(reg.nsr)})` : "marcação"}`}</span>
    <span class="li-meta"><span>Motivo: ${esc(a.motivo)}</span>${a.motivo_decisao ? `<span>Decisão: ${esc(a.motivo_decisao)}</span>` : ""}</span></span>
    <span class="chip ${ch[0]}">${ch[1]}</span></div>`;
}

/* ---------- Pedir correção ---------- */
function formCorrecao(funcId, dia) {
  const dados = st.esp.dados; const f = pessoasEspelho().find((p) => p.id === funcId);
  const ms = dados ? marcasDoDia(dados, dia).filter((m) => m.fonte === "O") : [];
  const outro = !(st.ctx.meusIds || []).includes(funcId);
  return `<div class="sheet-head"><div><div class="eyebrow">Correção de marcação · ${fmtDataISO(dia)}</div><h2>O que precisa corrigir?</h2></div>
    <button class="btn btn-ghost btn-sm" data-fechar aria-label="Fechar">${icon("x")}</button></div>
  <div class="callout info">A marcação original nunca é alterada nem apagada. A correção fica registrada ao lado, com o motivo, e só vale depois que ${outro ? "o gestor ou outro Admin" : "seu gestor ou o RH"} aprovar.</div>
  <form id="form-correcao" class="stack" data-func="${funcId}" data-dia="${dia}" data-outro="${outro ? 1 : ""}">
    <div class="seg" role="group" aria-label="Tipo de correção"><button type="button" data-corr-tipo="inclusao" aria-pressed="true">Esqueci de marcar</button><button type="button" data-corr-tipo="desconsideracao" aria-pressed="false" ${ms.length ? "" : "disabled"}>Marcação a mais</button></div>
    <input type="hidden" id="corr-tipo" value="inclusao">
    <div id="corr-inc" class="row">
      <label class="field grow">Marcação esquecida<select id="corr-marc">${Object.entries(TIPOS).map(([k, t]) => `<option value="${k}">${esc(t.nome)}</option>`).join("")}</select></label>
      <label class="field">Hora<input type="time" id="corr-hora" required></label></div>
    <fieldset id="corr-desc" class="field" hidden><legend>Qual marcação desconsiderar?</legend>
      ${ms.map((m) => `<label class="row" style="gap:8px"><input type="radio" name="corr-reg" value="${m.reg.id}" ${m.aj && m.aj.situacao !== "rejeitado" ? "disabled" : ""}>
        <span class="num">${fmtHora(m.quando)}</span> ${esc(TIPOS[m.tipo]?.nome || m.tipo)} <span class="small muted mono">NSR ${nsr9(m.reg.nsr)}</span>${m.aj && m.aj.situacao !== "rejeitado" ? ` <span class="chip plain">já pedida</span>` : ""}</label>`).join("")}</fieldset>
    <label class="field">Motivo<textarea id="corr-motivo" rows="2" required minlength="5" maxlength="500" placeholder="Ex.: esqueci de marcar a saída; saí às 18h"></textarea></label>
    ${outro ? `<p class="small muted">Pedido em nome de <b>${esc(f?.nome || "")}</b>. Você não poderá aprovar este pedido.</p>` : ""}
    <div id="corr-erro" class="callout bad" role="alert" hidden></div>
    <button class="btn btn-primary" type="submit">Enviar pedido</button>
  </form>`;
}
async function enviarCorrecao(fm) {
  const tipo = $("#corr-tipo").value; const dia = fm.dataset.dia;
  const d = { tipo_ajuste: tipo, motivo: $("#corr-motivo").value.trim() };
  if (tipo === "inclusao") {
    const h = $("#corr-hora").value; if (!h) throw new Error("Informe a hora da marcação esquecida.");
    d.tipo_marcacao = $("#corr-marc").value; d.data_hora = new Date(`${dia}T${h}:00-03:00`).toISOString();
    if (fm.dataset.outro) d.funcionario_id = fm.dataset.func;
  } else {
    d.registro_id = document.querySelector("[name=corr-reg]:checked")?.value;
    if (!d.registro_id) throw new Error("Escolha a marcação que deve ser desconsiderada.");
  }
  if (d.motivo.length < 5) throw new Error("Explique o motivo (mínimo 5 letras).");
  await api.solicitarAjuste(d);
}
