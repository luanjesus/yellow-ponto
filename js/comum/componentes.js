"use strict";
/* =====================================================================
   Comum: comprovante, situação das marcações, caixas de falha, câmera/foto e listas de decisão
   Usado por mais de uma página. Carregado sempre pelo index.html.
   ===================================================================== */
const NAO_INF = `<span class="muted">não informado pelo servidor</span>`;
function abrirComprovante(r, novo = false, extra = {}) {
  const f = (st.ctx.vinculos || []).find((v) => v.id === r.funcionario_id) || (st.ctx.funcionario?.id === r.funcionario_id ? st.ctx.funcionario : null);
  const emp = st.ctx.empresas.find((e) => e.id === r.empresa_id);
  const sit = SITUACOES[r.situacao_geo] || SITUACOES.sem_geolocalizacao;
  const loja = (st.ctx.locais || []).find((l) => l.id === r.local_id);
  const pend = precisaValidar(r);
  const pendPausa = pend && !EXIGE_VALIDACAO.includes(r.situacao_geo);
  const faltando = [!emp && "dados da empresa", !f && "nome do funcionário", !r.hash && "código de verificação"].filter(Boolean);
  abrirPainel(`
    <div class="sheet-head"><div><div class="eyebrow">${novo ? "Ponto registrado" : "Comprovante"}</div><h2>${esc(TIPOS[r.tipo]?.nome || r.tipo)} às ${fmtHora(r.marcado_em)}</h2></div>
      <button class="btn btn-ghost btn-sm" data-fechar aria-label="Fechar">${icon("x")}</button></div>
    ${novo ? `<div class="callout ok" role="status">${extra.repetida ? `Esta marcação já tinha chegado ao servidor na tentativa anterior (NSR ${nsr9(r.nsr)}). Nada foi duplicado.` : `O servidor confirmou a marcação com o NSR ${nsr9(r.nsr)}.`}</div>` : ""}
    ${(extra.avisos || []).length ? `<div class="callout warn stack" style="gap:4px"><b>Integração pendente</b>${extra.avisos.map((a) => `<span class="small">${esc(a)}</span>`).join("")}</div>` : ""}
    ${pendPausa ? `<div class="callout warn">Pausa registrada como <b>${esc(motivoNome(r.motivo_pausa).toLowerCase())}</b>. O tempo fora conta como trabalhado depois que o gestor aprovar.</div>`
      : pend ? `<div class="callout warn">Marcação registrada como <b>${esc(sit.nome.toLowerCase())}</b>. Ela vale normalmente e fica aguardando a validação do seu gestor.</div>` : ""}
    <div class="receipt">
      <div class="receipt-top"><b>Comprovante de registro de ponto</b><span class="mono">NSR ${nsr9(r.nsr)}</span></div>
      <dl>
        <dt>Empregador</dt><dd>${emp ? esc(emp.razao_social) : NAO_INF}</dd>
        <dt>CNPJ</dt><dd class="mono">${emp?.documento ? fmtCNPJ(emp.documento) : NAO_INF}</dd>
        ${emp?.local_prestacao ? `<dt>Local</dt><dd>${esc(emp.local_prestacao)}</dd>` : ""}
        <dt>Funcionário</dt><dd>${f ? esc(f.nome) : NAO_INF}</dd>
        <dt>CPF</dt><dd class="mono">${r.cpf ? fmtCPF(r.cpf) : NAO_INF}</dd>
        <dt>Data</dt><dd class="mono">${fmtData(r.marcado_em)}</dd>
        <dt>Hora</dt><dd class="mono">${fmtHoraSeg(r.marcado_em)}</dd>
        <dt>Marcação</dt><dd>${esc(TIPOS[r.tipo]?.nome || r.tipo)}</dd>
        ${r.motivo_pausa ? `<dt>Motivo</dt><dd>${esc(motivoNome(r.motivo_pausa))}</dd>` : ""}
        <dt>Localização</dt><dd><span class="chip ${sit.cls}">${esc(sit.nome)}</span>${loja ? ` <span class="small muted">${esc(loja.nome)}${r.distancia_m != null && !["na_loja", "local_habitual"].includes(r.situacao_geo) ? ` · ${Math.round(r.distancia_m)} m` : ""}</span>` : ""}</dd>
        <dt>Situação</dt><dd>${chipStatus(r)}</dd>
      </dl>
      ${r.foto_path ? `<div style="padding:0 14px 14px"><div class="eyebrow" style="margin-bottom:6px">Foto do local</div><div id="comp-foto" class="small muted">Carregando foto…</div></div>` : `<div style="padding:0 14px 14px" class="small muted">Marcação sem foto.</div>`}
      <div style="padding:0 14px 14px"><div class="eyebrow" style="margin-bottom:6px">Código de verificação (SHA-256)</div>
        ${r.hash ? `<div class="hash">${esc(r.hash.match(/.{1,8}/g).join(" "))}</div>` : `<p class="small">${NAO_INF}</p>`}</div>
      <div class="receipt-foot">Registro eletrônico de ponto via programa (REP-P), Portaria MTP 671/2021. Hora oficial do servidor. Este registro não pode ser alterado nem apagado.</div>
    </div>
    ${faltando.length ? `<p class="small muted">Não veio do servidor: ${esc(faltando.join(", "))}. Os demais dados acima são os registrados.</p>` : ""}
    <div class="row">${r.hash ? `<button class="btn grow" id="copiar-hash" data-hash="${esc(r.hash)}">Copiar código</button>` : ""}<button class="btn btn-primary grow" data-fechar>Fechar</button></div>
    ${!novo && (st.ctx.meusIds || []).includes(r.funcionario_id) ? `<button class="btn btn-ghost btn-sm" data-corrigir-reg="${r.id}">Esta marcação está errada? Pedir correção</button>` : ""}`);
  if (r.foto_path) api.urlFoto(r).then((u) => { const el = $("#comp-foto"); if (el) el.innerHTML = u ? `<img class="foto-mini" src="${esc(u)}" alt="Foto do local da marcação">` : fotoAusenteTxt(r); })
    .catch(() => { const el = $("#comp-foto"); if (el) el.textContent = fotoAusenteTxt(r); });
}

// As fotos ficam guardadas por 90 dias; depois o arquivo é apagado e fica só o código (SHA-256) na marcação
const fotoAusenteTxt = (r) => (Date.now() - new Date(r.marcado_em).getTime() > 90 * 864e5)
  ? "Foto apagada após 90 dias. A marcação e o código da foto continuam guardados." : "Foto indisponível.";
/* ---------- Situação de cada marcação ---------- */
// valida: não precisa de validação · pendente: aguarda o gestor · aprovada / rejeitada: já decidida
function statusMarc(r) {
  if (!precisaValidar(r)) return "valida";
  const v = r.validacao; const dec = v?.decisao || (typeof v === "string" ? v : null);
  return dec === "aprovado" ? "aprovada" : dec === "rejeitado" ? "rejeitada" : "pendente";
}
const STATUS_MARC = { valida: ["ok", "Válida"], aprovada: ["ok", "Validada pelo gestor"], rejeitada: ["bad", "Rejeitada"], pendente: ["warn", "Pendente de validação"] };
const chipStatus = (r) => { const [c, n] = STATUS_MARC[statusMarc(r)]; return `<span class="chip ${c}">${n}</span>`; };
const foraDoPadrao = (r) => EXIGE_VALIDACAO.includes(r.situacao_geo);

/* ---------- Falha ao carregar uma área ---------- */
function falhaBox(area, txt) {
  if (!st.falhas[area]) return "";
  return `<div class="callout bad stack" role="alert" style="gap:8px"><span><b>${esc(txt || "Não foi possível carregar estes dados.")}</b> ${esc(st.falhas[area])}</span>
    <button class="btn btn-sm" data-recarregar-area="${area}">Tentar de novo</button></div>`;
}

/* ---------- Marcação: permissões, foto e localização ---------- */
let camStream = null;
function pararCamera() { camStream?.getTracks().forEach((t) => t.stop()); camStream = null; }
/* ---------- Foto do local ---------- */
// Foto leve (cerca de 50 KB): no máximo 800 px no lado maior, JPEG qualidade 0,6. Mantém o enquadramento amplo.
async function prepararFoto(file) {
  const bmp = await createImageBitmap(file);
  const esc_ = Math.min(1, 800 / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas"); c.width = Math.round(bmp.width * esc_); c.height = Math.round(bmp.height * esc_);
  c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
  const blob = await new Promise((res) => c.toBlob(res, "image/jpeg", 0.6));
  const sha256 = [...new Uint8Array(await crypto.subtle.digest("SHA-256", await blob.arrayBuffer()))].map((x) => x.toString(16).padStart(2, "0")).join("");
  return { blob, sha256, url: URL.createObjectURL(blob) };
}

const nomeCol = (id) => st.cols.find((c) => c.id === id)?.nome || (st.ctx.funcionario?.id === id ? st.ctx.funcionario.nome : "Colaborador");
/* ---------- Feriados, abonos e atestados ---------- */
const nomeLoja = (empresaId) => empresaId ? (st.ctx.locais.find((l) => l.empresa_id === empresaId)?.nome || "Loja") : "Todas as lojas";
const periodoTxt = (a) => a.data_inicio === a.data_fim ? fmtDataISO(a.data_inicio) : `${fmtDataISO(a.data_inicio)} a ${fmtDataISO(a.data_fim)}`;
const atestadosParaDecidir = () => ehRH() ? st.atestados.filter((a) => a.situacao === "pendente" && a.funcionario_id !== st.ctx.funcionario?.id) : [];
function listaAtestados(lista, decidir) {
  return `<div class="stack" style="gap:10px">${lista.map((a) => `<article class="${decidir ? "card " : ""}stack" style="gap:6px" data-at-card="${a.id}">
    <div class="row" style="justify-content:space-between;align-items:start"><div class="grow">${decidir ? `<h3>${esc(a.funcionario_nome)}</h3>` : ""}
      <p class="small"><b class="num">${periodoTxt(a)}</b> · ${a.minutos_por_dia ? `${fmtMin(a.minutos_por_dia, false)} por dia` : "dia inteiro"}${a.observacao ? ` · ${esc(a.observacao)}` : ""}</p></div>
      <span class="chip ${a.situacao === "aprovado" ? "ok" : a.situacao === "rejeitado" ? "bad" : "warn"}">${a.situacao === "aprovado" ? "Aprovado" : a.situacao === "rejeitado" ? "Recusado" : "Aguardando Admin"}</span></div>
    ${a.situacao === "rejeitado" && a.motivo_decisao ? `<p class="small muted">Motivo: ${esc(a.motivo_decisao)}</p>` : ""}
    ${a.anexo_path ? `<div data-anexo-box="${a.id}"><button class="btn btn-sm" data-ver-anexo="${a.id}">Ver arquivo</button></div>` : `<p class="small muted">Sem arquivo.</p>`}
    ${decidir && a.situacao === "pendente" ? `<div class="row"><button class="btn btn-ok grow" data-aprovar-at="${a.id}">Aprovar</button><button class="btn btn-danger grow" data-recusar-at="${a.id}">Recusar…</button></div>
      <div data-rec-box="${a.id}" hidden class="stack" style="gap:8px"><label class="field">Motivo da recusa<textarea id="rec-${a.id}" placeholder="Ex.: atestado ilegível, envie outra foto"></textarea></label>
      <button class="btn btn-danger" data-confirmar-rec="${a.id}">Confirmar recusa</button></div>` : ""}
  </article>`).join("")}</div>`;
}

/* ---------- Validações: correções para decidir (gestor/RH) ---------- */
function correcoesParaDecidir() {
  return (st.ajustesVal || []).filter((a) => a.situacao === "pendente" && !(st.ctx.meusIds || []).includes(a.funcionario_id) && a.solicitado_por !== st.ctx.user_id);
}
function listaCorrecoesVal(lista) {
  const nome = (id) => st.cols.find((c) => c.id === id)?.nome || "Colaborador";
  return `<div class="stack">${lista.map((a) => `<article class="card stack" style="gap:8px">
    <div class="row" style="justify-content:space-between"><b>${esc(nome(a.funcionario_id))}</b><span class="small muted">pedido em ${fmtData(a.solicitado_em)}</span></div>
    <div>${a.tipo_ajuste === "inclusao" ? `<span class="chip info">Incluir</span> ${esc(TIPOS[a.tipo_marcacao]?.nome || "")} em <b class="num">${fmtDataISO(diaChave(a.data_hora))} às ${fmtHora(a.data_hora)}</b>`
      : `<span class="chip warn">Desconsiderar</span> marcação ${a.registro_nsr ? `NSR ${nsr9(a.registro_nsr)}` : ""}${a.registro_marcado_em ? ` de <b class="num">${fmtDataISO(diaChave(a.registro_marcado_em))} às ${fmtHora(a.registro_marcado_em)}</b>` : ""}`}</div>
    <p class="small">Motivo: ${esc(a.motivo)}</p>
    ${a.situacao === "pendente" ? `<div class="row"><button class="btn btn-sm btn-primary" data-aprovar-aj="${a.id}">Aprovar</button><button class="btn btn-sm" data-recusar-aj="${a.id}">Recusar</button></div>
    <div class="stack" data-recaj-box="${a.id}" hidden style="gap:6px"><label class="field">Motivo da recusa<input id="recaj-${a.id}" minlength="5"></label><button class="btn btn-sm" data-confirmar-recaj="${a.id}">Confirmar recusa</button></div>`
    : `<span class="chip ${a.situacao === "aprovado" ? "ok" : "bad"}">${a.situacao === "aprovado" ? "Aprovada" : "Recusada"}</span>${a.motivo_decisao ? ` <span class="small muted">${esc(a.motivo_decisao)}</span>` : ""}`}
  </article>`).join("")}</div>`;
}
