"use strict";
/* ---------- Lojas (gestor/RH) ---------- */
function telaLojas() {
  const podeCal = (l) => st.ctx.perfis.some((p) => p.empresa_id === l.empresa_id && ["gestor", "rh"].includes(p.papel));
  return `<div class="section-head"><div><h1>Lojas</h1><p class="muted small">Raio de ${50} m. Para acertar a posição, vá até a loja e toque em “Calibrar aqui”.</p></div></div>
  <section class="card" style="padding-block:4px"><div class="list">
    ${st.ctx.locais.map((l) => `<div class="li"><span style="min-width:0"><span class="li-title">${esc(l.nome)}</span>
      <span class="li-meta">${l.codigo_externo ? `<span>${esc(l.codigo_externo)}</span>` : ""}<span>${esc(l.endereco || "")}</span><span>Raio ${l.raio_metros} m</span>${(() => { const e = st.ctx.empresas.find((x) => x.id === l.empresa_id); return e?.documento ? `<span class="mono">CNPJ ${fmtCNPJ(e.documento)}</span>` : ""; })()}
      ${l.latitude == null ? `<span class="chip bad">Sem coordenada</span>` : l.origem_coordenada === "calibracao" ? `<span class="chip ok">Calibrada${l.calibrado_em ? " em " + fmtData(l.calibrado_em) : ""}</span>` : `<span class="chip warn">Pelo endereço</span>`}</span></span>
      ${podeCal(l) ? `<button class="btn btn-sm" data-calibrar="${l.id}">${icon("pin")} Calibrar aqui</button>` : ""}</div>`).join("")}
  </div></section>
  <p class="small muted">A posição pelo endereço pode errar dezenas de metros em shopping. Enquanto a loja não for calibrada, marcações aprovadas no mesmo ponto ensinam o sistema: depois de 5 aprovações, aquele ponto passa a valer sozinho.</p>
  ${blocoAcordos()}`;
}


/* =====================================================================
   Regras de jornada e exceções por acordo (ACT) ou convenção coletiva (CCT)
   Cópia das regras da migração 16 (app_ponto_regras_jornada / app_ponto_conferir_escala), só para avisos na tela.
   Quem decide é o banco. Os valores-base são parâmetros do sistema, não lei confirmada.
   ===================================================================== */
/* ---------- Tela: cadastro de acordos e convenções (dentro de Lojas) ---------- */
function blocoAcordos() {
  const rh = ehRH();
  const lista = st.instrumentos || [];
  const emp = (id) => st.ctx.empresas.find((e) => e.id === id)?.razao_social || "empresa sem acesso";
  return `<div class="section-head" style="margin-top:18px"><div><h2>Acordos e convenções coletivas</h2>
      <p class="muted small">Exceções de jornada autorizadas por ACT ou CCT. A escala mostra “autorizado” com o número do instrumento. Valores-base do sistema pendentes de revisão jurídica.</p></div>
      ${rh && !st.falhas.acordos ? `<button class="btn" id="novo-acordo">${icon("plus")} Cadastrar</button>` : ""}</div>
    ${st.falhas.acordos ? `<div class="callout warn" role="status"><b>${esc(st.falhas.acordos)}</b> Enquanto isso, a escala usa só os valores-base.</div>` : ""}
    ${lista.length ? `<section class="card" style="padding-block:4px"><div class="list">${lista.map((i) => `
      <div class="li"><span style="min-width:0"><span class="li-title">${i.tipo.toUpperCase()} nº ${esc(i.numero_registro)} ${i.cancelado ? `<span class="chip bad">Cancelado</span>` : ""}</span>
        <span class="li-meta"><span>${esc(i.sindicato)}</span><span class="num">${fmtDataISO(i.vigencia_inicio)} a ${fmtDataISO(i.vigencia_fim)}</span><span>${i.empresas.map((e) => esc(emp(e))).join(", ")}</span></span>
        <span class="li-meta">${Object.entries(i.regras || {}).map(([k, v]) => `<span class="chip info">${esc(REGRAS_JORNADA[k]?.nome || k)}: ${esc(fmtRegra(k, v.valor))} (${esc(v.clausula)})</span>`).join("")}</span>
        ${i.cancelado && i.motivo_cancelamento ? `<span class="small muted">Cancelado: ${esc(i.motivo_cancelamento)}</span>` : ""}</span>
        ${rh && !i.cancelado ? `<button class="btn btn-sm btn-ghost" data-cancelar-acordo="${i.id}">Cancelar</button>` : ""}</div>`).join("")}</div></section>`
    : st.falhas.acordos ? "" : `<div class="card empty"><p>Nenhum acordo ou convenção cadastrado. A escala usa os valores-base.</p></div>`}`;
}
function formAcordo() {
  const emps = st.ctx.empresas.filter((e) => st.ctx.perfis.some((p) => p.empresa_id === e.id && p.papel === "rh"));
  const campo = (k) => { const r = REGRAS_JORNADA[k]; const base = regraBase(k, hojeISO());
    const inp = k === "feriado_trabalho" ? `<input type="hidden" id="ac-v-${k}" value="1"><span class="small">autorizado</span>`
      : `<input id="ac-v-${k}" inputmode="decimal" placeholder="${["limite_semanal_min", "jornada_diaria_max_min", "interjornada_min_min"].includes(k) ? base / 60 : base}" style="max-width:90px"> <span class="small muted">${r.un}</span>`;
    return `<div class="stack" style="gap:4px;border-top:1px solid var(--line);padding-top:8px">
      <label class="row" style="gap:8px"><input type="checkbox" data-ac-regra="${k}"> <b>${esc(r.nome)}</b> <span class="small muted">base ${esc(fmtRegra(k, base))}</span></label>
      <div class="row" data-ac-box="${k}" hidden>${inp}<input id="ac-c-${k}" placeholder="Cláusula (ex.: Cl. 12)" class="grow"></div></div>`; };
  return `<div class="sheet-head"><div><div class="eyebrow">Acordo ou convenção</div><h2>Cadastrar exceção de jornada</h2></div>
    <button class="btn btn-ghost btn-sm" data-fechar aria-label="Fechar">${icon("x")}</button></div>
  <form id="form-acordo" class="stack">
    <div class="seg" role="group" aria-label="Tipo"><button type="button" data-ac-tipo="act" aria-pressed="true">Acordo (ACT)</button><button type="button" data-ac-tipo="cct" aria-pressed="false">Convenção (CCT)</button></div>
    <input type="hidden" id="ac-tipo" value="act">
    <label class="field">Número de registro no Mediador<input id="ac-num" required minlength="3" placeholder="MG000000/2026"></label>
    <label class="field">Sindicato<input id="ac-sind" required minlength="3"></label>
    <div class="row"><label class="field grow">Vale de<input type="date" id="ac-ini" required></label><label class="field grow">até<input type="date" id="ac-fim" required></label></div>
    <fieldset class="field"><legend>Empresas cobertas</legend>${emps.map((e) => `<label class="row" style="gap:8px"><input type="checkbox" name="ac-emp" value="${e.id}"> ${esc(e.razao_social)}</label>`).join("")}</fieldset>
    <div><b>O que o instrumento muda</b><p class="small muted">Marque só o que está escrito no documento, com a cláusula.</p>${Object.keys(REGRAS_JORNADA).map(campo).join("")}</div>
    <label class="field">Observação<textarea id="ac-desc" rows="2" maxlength="2000"></textarea></label>
    <div id="ac-erro" class="callout bad" role="alert" hidden></div>
    <button class="btn btn-primary" type="submit">Cadastrar</button>
  </form>`;
}
// Lê o formulário e devolve o que vai para app_ponto_registrar_instrumento
function lerFormAcordo() {
  const regras = {};
  document.querySelectorAll("[data-ac-regra]:checked").forEach((c) => {
    const k = c.dataset.acRegra; const bruto = $(`#ac-v-${k}`).value.replace(",", ".");
    const n = Number(bruto); if (!bruto || !isFinite(n) || n < 0) throw new Error(`Informe o valor de “${REGRAS_JORNADA[k].nome}”.`);
    const valor = ["limite_semanal_min", "jornada_diaria_max_min", "interjornada_min_min"].includes(k) ? Math.round(n * 60) : Math.round(n);
    const clausula = $(`#ac-c-${k}`).value.trim(); if (!clausula) throw new Error(`Informe a cláusula de “${REGRAS_JORNADA[k].nome}”.`);
    regras[k] = { valor, clausula };
  });
  const empresas = [...document.querySelectorAll("[name=ac-emp]:checked")].map((c) => c.value);
  if (!empresas.length) throw new Error("Escolha ao menos uma empresa.");
  if (!Object.keys(regras).length) throw new Error("Marque ao menos uma regra que o instrumento muda.");
  return { tipo: $("#ac-tipo").value, numero_registro: $("#ac-num").value.trim(), sindicato: $("#ac-sind").value.trim(), empresas,
    vigencia_inicio: $("#ac-ini").value, vigencia_fim: $("#ac-fim").value, descricao: $("#ac-desc").value.trim(), regras };
}
