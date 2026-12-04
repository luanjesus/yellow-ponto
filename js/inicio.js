"use strict";
/* ---------- Início ---------- */
(async function iniciar() {
  try {
    if (DEMO) api = criarDemo();
    else {
      if (!window.supabase) throw new Error("Biblioteca do Supabase não carregou. Verifique a internet.");
      api = criarSupabase(window.supabase.createClient(CONFIG.url, CONFIG.anonKey));
    }
    await carregarPagina("entrar");   // tela de entrar (e troca de senha) vem antes de tudo
    if (await api.sessaoAtual()) { st.carregando = true; render(); await carregar(); atualizarGPS(); }
  } catch (e) { st.ctx = null; st.erroLogin = traduzErro(e); }
  st.carregando = false;
  if (st.ctx) await abrirTela(telaDoEndereco() || st.tela); else render();
  // Voltou de um "Tentar de novo" depois de recusar a permissão: retoma a marcação
  const ret = retomadaPendente();
  if (ret?.tipo && st.ctx && !st.ctx.confirmarCpf && !st.ctx.desligado) { await abrirTela("ponto"); if (typeof iniciarMarcacao === "function") iniciarMarcacao(ret.tipo, ret.motivo, true); }
})();
// Conexão: o app avisa quando cai e recarrega quando volta
window.addEventListener("offline", () => { render(); if (st.marc && typeof atualizarPainelMarcar === "function") atualizarPainelMarcar(); });
window.addEventListener("online", async () => { if (st.marc && typeof atualizarPainelMarcar === "function") atualizarPainelMarcar(); if (st.ctx && !st.ctx.desligado) { try { await recarregar("regs"); } catch (_) {} } render(); toast("Conexão de volta"); });
