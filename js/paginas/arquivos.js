"use strict";
/* =====================================================================
   Arquivos fiscais (Admin/Super admin): AFD e AEJ, leiautes da Portaria 671/2021
   Os dados vêm só do que o RH já pode ler no banco (RLS). O gerador fica em js/exportar-afd-aej.js.
   ===================================================================== */
// Dados do REP-P: vêm do config.js (PONTO_CONFIG.rep). Sem eles, o arquivo sai com o campo em branco e a pendência aparece.
function configREP() {
  const r = (window.PONTO_CONFIG && window.PONTO_CONFIG.rep) || {};
  return { inpi: r.inpi || "", modelo: r.modelo || "Yellow Ponto REP-P", coletor: "02",
    programa: { nome: "Yellow Ponto", versao: r.versao || "1.0" },
    desenvolvedor: { tipo: r.desenvolvedor?.tipo || 1, documento: r.desenvolvedor?.documento || "", razao_social: r.desenvolvedor?.razao_social || "", email: r.desenvolvedor?.email || "" } };
}
function telaExportar() {
  const emps = st.ctx.empresas.filter((e) => st.ctx.perfis.some((p) => p.empresa_id === e.id && p.papel === "rh"));
  const x = st.exp;
  if (!x.empresa || !emps.some((e) => e.id === x.empresa)) x.empresa = emps[0]?.id || "";
  if (!x.de) { x.de = `${hojeISO().slice(0, 7)}-01`; x.ate = hojeISO(); }
  const res = x.resultado;
  return `<div class="section-head"><div><h1>Arquivos fiscais</h1><p class="muted small">AFD (todas as marcações, com hash encadeado) e AEJ (jornada tratada, com correções aprovadas), nos leiautes da Portaria 671/2021.</p></div></div>
  ${api.demo ? `<div class="callout info">Demonstração: os arquivos saem com dados fictícios e não servem para fiscalização.</div>` : ""}
  <section class="card stack" style="gap:10px">
    <label class="field">Empresa (CNPJ)<select id="exp-empresa">${emps.map((e) => `<option value="${e.id}" ${e.id === x.empresa ? "selected" : ""}>${esc(e.razao_social)} · ${fmtCNPJ(e.documento)}</option>`).join("")}</select></label>
    <div class="row"><label class="field grow">De<input type="date" id="exp-de" value="${x.de}" max="${hojeISO()}"></label><label class="field grow">Até<input type="date" id="exp-ate" value="${x.ate}" max="${hojeISO()}"></label></div>
    <div class="row"><button class="btn btn-primary grow" data-gerar="afd" ${x.gerando ? "disabled" : ""}>${x.gerando === "afd" ? "Gerando…" : "Gerar AFD"}</button>
      <button class="btn btn-primary grow" data-gerar="aej" ${x.gerando ? "disabled" : ""}>${x.gerando === "aej" ? "Gerando…" : "Gerar AEJ"}</button></div>
    ${x.erro ? `<div class="callout bad" role="alert"><b>Não foi possível gerar.</b> ${esc(x.erro)}</div>` : ""}
  </section>
  ${res ? `<section class="card stack" style="gap:10px">
    <div class="row" style="justify-content:space-between"><b class="mono small" style="word-break:break-all">${esc(res.nome)}</b><span class="chip warn">Sem assinatura digital</span></div>
    <p class="small">${res.tipo === "afd" ? `${res.qtdMarcacoes} marcação(ões) no período.` : `${res.qtd["03"]} vínculo(s), ${res.qtd["05"]} marcação(ões), ${res.qtd["07"]} ausência(s)/movimento(s) de banco de horas.`}
      ${(res.bytes.length / 1024).toFixed(1)} KB, ISO-8859-1.</p>
    ${res.pendencias.length ? `<div class="callout warn stack" style="gap:4px"><b>Antes de entregar à fiscalização:</b>${res.pendencias.map((p) => `<span class="small">• ${esc(p)}</span>`).join("")}</div>` : ""}
    <details><summary class="small"><b>Ver as primeiras linhas</b></summary><pre class="preview-arq">${esc(res.texto.split("\r\n").slice(0, 8).join("\n"))}</pre></details>
    <button class="btn" id="exp-baixar">${icon("list")} Baixar ${res.tipo.toUpperCase()}</button>
  </section>` : ""}
  <p class="small muted">A assinatura digital (.p7s) exige o certificado ICP-Brasil de cada CNPJ e precisa ser feita no servidor; o navegador não guarda certificado nem chave.</p>`;
}
async function gerarArquivo(tipo) {
  const x = st.exp; x.gerando = tipo; x.erro = ""; x.resultado = null; render();
  try {
    if (!x.de || !x.ate || x.ate < x.de) throw new Error("Escolha um período válido.");
    if (x.ate > hojeISO()) throw new Error("O período não pode passar de hoje.");
    const dados = await api.dadosExportacao(x.empresa, x.de, x.ate);
    const cfg = configREP();
    let res;
    if (tipo === "afd") res = await gerarAFD({ empresa: dados.empresa, registros: dados.registros, de: x.de, ate: x.ate, geradoEm: new Date(Date.now() + st.offset), cfg });
    else {
      const regsPeriodo = dados.registros.filter((r) => diaChave(r.marcado_em) >= x.de);
      res = gerarAEJ({ empresa: dados.empresa, de: x.de, ate: x.ate, geradoEm: new Date(Date.now() + st.offset), cfg,
        vinculos: dados.vinculos, registros: regsPeriodo, ajustes: dados.ajustes, escalas: dados.escalas, apuracoes: dados.apuracoes, lancamentos: dados.lancamentos });
    }
    for (const f of dados.faltando || []) res.pendencias.unshift(f);
    if (!st.relogioOk) res.pendencias.unshift("A hora do servidor não foi confirmada nesta sessão: a data de geração do arquivo usa o relógio do aparelho.");
    x.resultado = { ...res, tipo };
  } catch (e) { x.erro = traduzErro(e); }
  x.gerando = null; render();
}
function baixarArquivo() {
  const r = st.exp.resultado; if (!r) return;
  const url = URL.createObjectURL(new Blob([r.bytes], { type: "text/plain;charset=iso-8859-1" }));
  const a = document.createElement("a"); a.href = url; a.download = r.nome; document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
