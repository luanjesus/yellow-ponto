"use strict";
/* =====================================================================
   Roteador: o index.html só carrega o núcleo (utilidades, dados, estado, eventos).
   Cada tela é uma página em paginas/<nome>.html, carregada na primeira vez que é aberta.
   O endereço mostra a tela atual (#/ponto, #/espelho...), então voltar e recarregar funcionam.
   Para criar uma tela nova: crie paginas/<nome>.html + js/paginas/<nome>.js e registre aqui.
   ===================================================================== */
const PAGINAS = {
  entrar:        { html: "paginas/entrar.html",     tela: null },
  ponto:         { html: "paginas/ponto.html",      tela: "telaPonto" },
  registros:     { html: "paginas/registros.html",  tela: "telaRegistros" },
  espelho:       { html: "paginas/espelho.html",    tela: "telaEspelho",       aoAbrir: () => !st.esp.dados && !st.esp.carregando && carregarEspelho() },
  escala:        { html: "paginas/escala.html",     tela: "telaEscala" },
  horas:         { html: "paginas/horas.html",      tela: "telaHoras" },
  validacoes:    { html: "paginas/validacoes.html", tela: "telaValidacoes" },
  colaboradores: { html: "paginas/equipe.html",     tela: "telaColaboradores" },
  lojas:         { html: "paginas/lojas.html",      tela: "telaLojas" },
  arquivos:      { html: "paginas/arquivos.html",   tela: "telaExportar" },
};
const paginasCarregando = {};
const carregarScript = (src) => new Promise((ok, ko) => {
  const s = document.createElement("script"); s.src = src; s.onload = ok;
  s.onerror = () => ko(new Error("Não foi possível abrir esta tela. Verifique a internet e tente de novo."));
  document.body.append(s);
});
// Lê os <script src> da página HTML e carrega na ordem. Sem servidor (arquivo aberto direto, file://),
// o navegador não deixa ler o HTML: aí carrega js/paginas/<nome>.js, que segue a mesma convenção de nomes.
function carregarPagina(nome) {
  const p = PAGINAS[nome]; if (!p) return Promise.reject(new Error("Tela não encontrada."));
  return (paginasCarregando[p.html] ||= (async () => {
    const base = new URL(p.html, location.href);
    let scripts;
    try {
      if (location.protocol === "file:") throw new Error("arquivo local");
      const r = await fetch(base, { cache: "no-cache" }); if (!r.ok) throw new Error(String(r.status));
      const doc = new DOMParser().parseFromString(await r.text(), "text/html");
      scripts = [...doc.querySelectorAll("script[src]")].map((s) => new URL(s.getAttribute("src"), base).href);
    } catch (_) { scripts = [new URL(`js/paginas/${p.html.split("/").pop().replace(/\.html$/, ".js")}`, location.href).href]; }
    for (const src of scripts) await carregarScript(src);
  })().catch((e) => { delete paginasCarregando[p.html]; throw e; }));
}
const telaPronta = (nome) => { const p = PAGINAS[nome]; return !!p && (!p.tela || typeof window[p.tela] === "function"); };
const telaDoEndereco = () => { const n = decodeURIComponent(location.hash.replace(/^#\/?/, "")); return PAGINAS[n] && n !== "entrar" ? n : null; };
function trocarHash(nome) { if (location.hash !== "#/" + nome) history.replaceState(null, "", "#/" + nome); }
// Clique numa aba: muda o endereço; o hashchange abre a tela
function irPara(nome) { if (location.hash === "#/" + nome) abrirTela(nome); else location.hash = "#/" + nome; }
async function abrirTela(nome, rolarTopo = true) {
  if (!PAGINAS[nome] || nome === "entrar") nome = "ponto";
  st.tela = nome; trocarHash(nome); st.erroPagina = "";
  if (!telaPronta(nome)) {
    render();
    try { await carregarPagina(nome); } catch (e) { st.erroPagina = e.message; }
  }
  render(); if (rolarTopo) window.scrollTo(0, 0);
  if (!st.erroPagina) {
    if (nome === "ponto" && !st.geo) atualizarGPS();
    const r = PAGINAS[nome].aoAbrir?.(); if (r?.then) { await r; render(); }
  }
}
// Conteúdo do <main>: a tela carregada, "carregando" enquanto chega, ou o erro com "Tentar de novo"
function conteudoDaTela() {
  if (st.erroPagina) return `<div class="callout bad stack" role="alert" style="gap:8px"><span><b>${esc(st.erroPagina)}</b></span><button class="btn btn-sm" data-tab="${st.tela}">Tentar de novo</button></div>`;
  if (!telaPronta(st.tela)) { if (!paginasCarregando[PAGINAS[st.tela]?.html]) setTimeout(() => abrirTela(st.tela, false)); return `<div class="carregando" role="status"><div><div class="spin" aria-hidden="true"></div>Abrindo…</div></div>`; }
  return window[PAGINAS[st.tela].tela]();
}
window.addEventListener("hashchange", () => { const n = telaDoEndereco(); if (n && st.ctx && n !== st.tela) abrirTela(n); });
