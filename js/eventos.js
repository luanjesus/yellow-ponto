"use strict";
/* ---------- Eventos ---------- */
document.addEventListener("click", async (ev) => {
  const t = ev.target.closest("button, [data-fechar]"); if (!t) { if (ev.target.id === "overlay") fecharPainel(); return; }
  const d = t.dataset;
  try {
    if (d.persona) { st.carregando = true; render(); try { await api.entrarDemo(d.persona); await carregar(); } finally { st.carregando = false; } await abrirTela(abas()[0]?.[0] || "ponto"); return; }
    if (t.id === "sair") { fecharPainel(true); try { await api.sair(); } catch (_) {}
      Object.assign(st, { ctx: null, regs: [], vals: [], cols: [], saldos: [], minhaAp: [], meusLanc: [], atestados: [], escalas: [], calendario: [], falhas: {}, empresaAtiva: null, ultimoErroPonto: "", geo: null, geoEstado: "idle",
        instrumentos: [], ajustesVal: [], esp: { mes: null, func: null, dados: null, carregando: false, erro: "" }, exp: { empresa: "", de: "", ate: "", resultado: null, gerando: null, erro: "" } });
      render(); return; }
    if (d.tab) { irPara(d.tab); return; }
    // Relógio
    if (t.id === "relogio-sync") { t.disabled = true; await sincronizarRelogio(); render(); toast(st.relogioOk ? "Hora sincronizada com o servidor" : "Ainda sem resposta do servidor"); return; }
    // Espelho e correções
    if (d.espMes) { const [y, m] = st.esp.mes.split("-").map(Number); const n = new Date(y, m - 1 + +d.espMes, 1);
      st.esp.mes = `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, "0")}`; st.esp.carregando = true; render(); await carregarEspelho(); render(); return; }
    if (d.espRecarregar !== undefined) { st.esp.carregando = true; render(); await carregarEspelho(); render(); return; }
    if (t.id === "esp-imprimir") { window.print(); return; }
    if (d.pedirCorrecao) { const [fid, dia] = d.pedirCorrecao.split("|"); abrirPainel(formCorrecao(fid, dia)); return; }
    if (d.corrigirReg) { const r = st.regs.find((x) => x.id === d.corrigirReg); if (!r) return; const dia = diaChave(r.marcado_em);
      fecharPainel(true); Object.assign(st.esp, { func: r.funcionario_id, mes: dia.slice(0, 7), dados: null });
      await abrirTela("espelho", true); abrirPainel(formCorrecao(r.funcionario_id, dia));
      $("[data-corr-tipo=desconsideracao]")?.click(); const op = $(`[name=corr-reg][value="${r.id}"]`); if (op && !op.disabled) op.checked = true; return; }
    if (d.corrTipo) { $("#corr-tipo").value = d.corrTipo; $("#corr-inc").hidden = d.corrTipo !== "inclusao"; $("#corr-desc").hidden = d.corrTipo !== "desconsideracao";
      $("#corr-hora").required = d.corrTipo === "inclusao"; document.querySelectorAll("[data-corr-tipo]").forEach((b) => b.setAttribute("aria-pressed", String(b === t))); return; }
    if (d.aprovarAj) { t.disabled = true; await api.decidirAjuste(d.aprovarAj, true); await recarregar("ajustesVal", "horas"); st.esp.dados = null; render(); toast("Correção aprovada"); return; }
    if (d.recusarAj) { const b = $(`[data-recaj-box="${d.recusarAj}"]`); b.hidden = !b.hidden; if (!b.hidden) $(`#recaj-${d.recusarAj}`).focus(); return; }
    if (d.confirmarRecaj) { await api.decidirAjuste(d.confirmarRecaj, false, $(`#recaj-${d.confirmarRecaj}`).value); await recarregar("ajustesVal"); render(); toast("Correção recusada"); return; }
    // Acordos e convenções
    if (t.id === "novo-acordo") { abrirPainel(formAcordo()); return; }
    if (d.acTipo) { $("#ac-tipo").value = d.acTipo; document.querySelectorAll("[data-ac-tipo]").forEach((b) => b.setAttribute("aria-pressed", String(b === t))); return; }
    if (d.cancelarAcordo) { const i = st.instrumentos.find((x) => x.id === d.cancelarAcordo);
      abrirPainel(`<div class="sheet-head"><div><div class="eyebrow">${esc(i.tipo.toUpperCase())} nº ${esc(i.numero_registro)}</div><h2>Cancelar este instrumento?</h2></div><button class="btn btn-ghost btn-sm" data-fechar aria-label="Fechar">${icon("x")}</button></div>
        <p class="small">Ele deixa de valer para a escala e para a jornada. O cadastro continua no histórico.</p>
        <label class="field">Motivo<input id="ac-cancel-motivo" minlength="5"></label><div id="c-erro" class="callout bad" role="alert" hidden></div>
        <button class="btn btn-primary" data-confirmar-cancel-acordo="${i.id}">Cancelar instrumento</button>`); return; }
    if (d.confirmarCancelAcordo) { await api.cancelarInstrumento(d.confirmarCancelAcordo, $("#ac-cancel-motivo").value); await recarregar("acordos"); fecharPainel(); render(); toast("Instrumento cancelado"); return; }
    if (d.conferirEscala) { const [fid, seg] = d.conferirEscala.split("|"); const box = $("#conf-escala"); t.disabled = true;
      try { const al = await api.conferirEscala(fid, seg, somaDias(seg, 6));
        box.innerHTML = !al.length ? `<span class="chip ok">O servidor não encontrou alertas nesta semana</span>` : al.map((a) => `<div class="callout ${a.situacao === "alerta" ? "warn" : "info"} small"><b>${fmtDataISO(a.data).slice(0, 5)}</b> ${esc(a.mensagem)}${a.referencia ? ` <span class="small">(${esc(a.referencia)})</span>` : ""}</div>`).join(""); }
      catch (e) { box.innerHTML = `<div class="callout ${e.integracaoAusente ? "warn" : "bad"} small">${esc(e.message)}</div>`; }
      t.disabled = false; return; }
    // Arquivos fiscais
    if (d.gerar) { await gerarArquivo(d.gerar); return; }
    if (t.id === "exp-baixar") { baixarArquivo(); return; }
    if (d.fechar !== undefined) { fecharPainel(); return; }
    if (t.id === "geo-tentar") { if (st.geoNegado) recarregarRetomando(null); else atualizarGPS(true); return; }
    if (t.id === "regras-recarregar") { st.regrasVal = undefined; render(); return; }
    if (d.fotoExemplo !== undefined && st.marc) { st.marc.foto = await fotoExemplo(); pararCamera(); st.marc.cam = "feita"; atualizarPainelMarcar(); return; }
    if (d.punch === "inicio_intervalo" && !d.motivo) { abrirPainel(escolherMotivo()); return; }
    if (d.punch) { if (!st.enviando) await iniciarMarcacao(d.punch, d.motivo, d.confirmado === "1"); return; }
    if (t.id === "marc-continuar") { comecarCaptura(); return; }
    if (t.id === "gps-tentar") { tentarDeNovo("gps"); return; }
    if (t.id === "cam-tentar") { tentarDeNovo("cam"); return; }
    if (t.id === "cam-foto") { await capturarFoto(); return; }
    if (t.id === "cam-outra") { st.marc.foto = null; abrirCamera(); return; }
    if (t.id === "marc-registrar") { await enviarMarcacao(true); return; }
    if (t.id === "marc-sem-foto") { await enviarMarcacao(false); return; }
    if (d.recarregarArea) { await recarregarArea(d.recarregarArea); return; }
    if (d.freg) { st.filtroReg = d.freg; render(); return; }
    if (d.valAba) { st.valAba = d.valAba; render(); return; }
    if (d.comprovante) { const r = st.regs.find((x) => x.id === d.comprovante); if (r) abrirComprovante(r); return; }
    if (t.id === "copiar-hash") { copiar(d.hash, "Código copiado"); return; }
    if (d.fval) { st.filtroVal = d.fval; render(); return; }
    if (d.fbh) { st.filtroBH = d.fbh; render(); return; }
    if (t.id === "novo-atestado") { arquivoAtestado = null; abrirPainel(formAtestado(null)); return; }
    if (d.atestadoPara) { arquivoAtestado = null; abrirPainel(formAtestado(d.atestadoPara)); return; }
    if (t.id === "ver-calendario") { abrirPainel(telaCalendario()); return; }
    if (d.removerDia) { await api.removerDia(d.removerDia); await recarregar("horas"); render(); abrirPainel(telaCalendario()); toast("Removido do calendário"); return; }
    if (d.verAnexo) { const a = st.atestados.find((x) => x.id === d.verAnexo); const u = await api.urlAnexo(a); const box = $(`[data-anexo-box="${d.verAnexo}"]`);
      if (box) box.innerHTML = !u ? `<p class="small muted">Arquivo indisponível.</p>` : u.tipo === "application/pdf" ? `<a class="btn btn-sm" href="${esc(u.url)}" target="_blank" rel="noopener">Abrir PDF</a>` : `<img class="foto-mini" src="${esc(u.url)}" alt="Atestado de ${esc(a.funcionario_nome || "")}">`; return; }
    if (d.aprovarAt) { await api.decidirAtestado(d.aprovarAt, true); await recarregar("horas"); render(); toast("Atestado aprovado"); return; }
    if (d.recusarAt) { const b = $(`[data-rec-box="${d.recusarAt}"]`); b.hidden = !b.hidden; if (!b.hidden) $(`#rec-${d.recusarAt}`).focus(); return; }
    if (d.confirmarRec) { await api.decidirAtestado(d.confirmarRec, false, $(`#rec-${d.confirmarRec}`).value); await recarregar("horas"); render(); toast("Atestado recusado"); return; }
    if (d.verFoto) { const v = st.vals.find((x) => x.registro_id === d.verFoto); const u = await api.urlFoto(v);
      const box = $(`[data-foto-val="${d.verFoto}"]`); if (box) box.innerHTML = u ? `<img class="foto-mini" src="${esc(u)}" alt="Foto do local da marcação de ${esc(v.funcionario_nome)}">` : `<p class="small muted">Foto indisponível.</p>`; return; }
    if (d.extrato) { await abrirExtrato(d.extrato); return; }
    if (d.aprovar) { await api.validar(d.aprovar, true); await recarregar("vals", "horas"); render(); toast("Marcação aprovada"); return; }
    if (d.rejeitar) { const b = $(`[data-rej-box="${d.rejeitar}"]`); b.hidden = !b.hidden; if (!b.hidden) $(`#motivo-${d.rejeitar}`).focus(); return; }
    if (d.confirmarRej) { await api.validar(d.confirmarRej, false, $(`#motivo-${d.confirmarRej}`).value); await recarregar("vals", "horas"); render(); toast("Marcação rejeitada"); return; }
    if (d.fcol) { st.filtroCol = d.fcol; render(); return; }
    if (t.id === "novo-col") { abrirPainel(formColaborador(null)); return; }
    if (t.id === "ajustar-jornadas") { abrirPainel(telaTransicao()); return; }
    if (d.escModo) { st.escModo = d.escModo; render(); return; }
    if (d.escSem) { st.escSemana = d.escSem === "0" ? segundaDe(hojeISO()) : somaDias(st.escSemana, +d.escSem); await carregarEscala(); render(); return; }
    if (d.escMes) { const [y, m] = st.escMes.split("-").map(Number); const n = new Date(y, m - 1 + +d.escMes, 1);
      st.escMes = `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, "0")}`; await carregarEscala(); render(); return; }
    if (d.escDia) { const [fid, dia] = d.escDia.split("|"); abrirPainel(telaDiaEscala(fid, dia)); atualizarTotalEscala(); return; }
    if (d.eTipo) { const folga = d.eTipo === "folga"; $("#e-folga").value = folga ? "1" : ""; $("#e-horas").hidden = folga;
      document.querySelectorAll("[data-e-tipo]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.eTipo === d.eTipo))); return; }
    if (t.id === "gerar-escala") { abrirPainel(telaGerarEscala()); return; }
    if (t.id === "av-abrir") { const fm = $("#form-aviso-dia"); fm.hidden = !fm.hidden; if (!fm.hidden) $("#av-nome").focus(); return; }
    if (d.removerAviso) { await api.removerDia(d.removerAviso); await recarregar("horas", "escala"); render(); abrirPainel(telaDiaEscala(d.f, d.d)); atualizarTotalEscala(); toast("Aviso removido"); return; }
    if (d.cancelarJornada) { await api.cancelarJornada(d.cancelarJornada); await recarregar("cols", "horas"); render(); abrirPainel(telaTransicao($("#t-data")?.value)); toast("Mudança cancelada"); return; }
    if (d.col) { abrirPainel(formColaborador(st.cols.find((c) => c.id === d.col))); carregarRegrasColab(d.col); return; }
    if (t.id === "criar-acesso") {
      const email = $("#acesso-email").value.trim().toLowerCase();
      if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { toast("E-mail inválido. Deixe vazio para entrar com o CPF."); return; }
      t.disabled = true;
      try { const res = await api.criarAcesso(d.id, email || null, $("#c-perfil")?.value); await recarregar("cols"); render(); abrirPainel(senhaCriada(res, email)); }
      catch (e) { t.disabled = false; throw e; }
      return;
    }
    if (t.id === "nova-senha-1") { $("#senha-passo1").hidden = true; $("#senha-passo2").hidden = false; return; }
    if (t.id === "nova-senha-nao") { $("#senha-passo1").hidden = false; $("#senha-passo2").hidden = true; return; }
    if (t.id === "nova-senha-sim") { t.disabled = true; const f = st.cols.find((c) => c.id === d.id);
      try { const res = await api.redefinirSenha(d.id); abrirPainel(senhaCriada({ ...res, nome: f?.nome }, null, "Senha redefinida")); }
      catch (e) { t.disabled = false; throw e; } return; }
    if (t.id === "demo-ver-login") { st.demoTela = "login"; render(); return; }
    if (t.id === "demo-voltar") { st.demoTela = null; render(); return; }
    if (t.id === "inativar-1") { $("#inat-passo1").hidden = true; $("#inat-passo2").hidden = false; return; }
    if (t.id === "inativar-nao") { $("#inat-passo1").hidden = false; $("#inat-passo2").hidden = true; return; }
    if (t.id === "inativar-sim") { await api.inativar(d.id, $("#c-desl").value); await recarregar("cols"); fecharPainel(); render(); toast("Colaborador inativado"); return; }
    if (t.id === "reativar") { await api.reativar(d.id); await recarregar("cols"); fecharPainel(); render(); toast("Colaborador reativado"); return; }
    if (t.id === "copiar-senha") { copiar(`Entrar em: ${location.href.split("#")[0]}\n${$("#senha-temp").closest("dl").querySelector("dt").textContent}: ${$("#senha-temp").closest("dl").querySelector("dd").textContent}\nSenha temporária: ${$("#senha-temp").textContent}`, "Login e senha copiados"); return; }
    if (d.usarSugestao) { try { await api.aplicarSugestao(d.usarSugestao); } catch (e) { toast(e.message); return; }
      await recarregar("ctx"); st.sugCal = undefined; render(); toast("Posição da loja atualizada"); return; }
    if (d.salvarRaio) { const v = +$("#raio-" + d.salvarRaio).value;
      if (!(v >= 10 && v <= 1000)) { toast("O raio vai de 10 a 1000 m."); return; }
      try { await api.salvarRaio(d.salvarRaio, Math.round(v)); } catch (e) { toast(e.message); return; }
      await recarregar("ctx"); render(); toast(`Raio de ${Math.round(v)} m salvo`); return; }
    if (d.calibrar) {
      let geo; t.disabled = true; t.textContent = "Lendo GPS…";
      try { geo = api.demo ? { lat: -21.1307, lon: -42.3665, acc: 7 } : await lerGPS(); }
      catch (e) { toast(e.message); render(); return; }
      try { await api.calibrar(d.calibrar, geo); } catch (e) { toast(e.message); render(); return; } await recarregar("ctx"); st.sugCal = undefined; render(); toast(`Loja calibrada (GPS ±${Math.round(geo.acc)} m)`); return;
    }
  } catch (e) { toast(e.message); const er = $("#c-erro"); if (er && $("#overlay")) { er.textContent = e.message; er.hidden = false; } if (ev.target.closest("[data-calibrar]")) render(); }
});
document.addEventListener("change", (ev) => {
  if (ev.target.id === "viagem") st.viagem = ev.target.checked;
  if (ev.target.id === "cenario") st.cenario = ev.target.value;
  if (ev.target.id === "demo-relogio" && api.demo) { st.demoRelogio = ev.target.value; api.simularRelogio(ev.target.value); sincronizarRelogio().then(render); }
  if (ev.target.id === "esp-func") { st.esp.func = ev.target.value; st.esp.carregando = true; render(); carregarEspelho().then(render); }
  if (ev.target.id === "exp-empresa") { st.exp.empresa = ev.target.value; st.exp.resultado = null; }
  if (ev.target.id === "exp-de") { st.exp.de = ev.target.value; st.exp.resultado = null; }
  if (ev.target.id === "exp-ate") { st.exp.ate = ev.target.value; st.exp.resultado = null; }
  if (ev.target.dataset?.acRegra) $(`[data-ac-box="${ev.target.dataset.acRegra}"]`).hidden = !ev.target.checked;
  if (ev.target.id === "foto-input" && ev.target.files?.[0] && st.marc) {
    const m = st.marc;
    prepararFoto(ev.target.files[0]).then((f) => { if (st.marc !== m) return; m.foto = f; m.cam = "feita"; atualizarPainelMarcar(); })
      .catch(() => toast("Não foi possível ler a foto. Tente de novo."));
  }
  if (ev.target.id === "vinculo") trocarVinculo(ev.target.value);
  if (ev.target.id === "c-perfil") $("#c-perfil-desc").textContent = PERFIS[ev.target.value]?.desc || "";
  if (ev.target.id === "av-quanto") $("#av-horas-box").hidden = !ev.target.value;
  if (ev.target.id === "esc-pessoa") { st.escPessoa = ev.target.value; render(); }
  if (ev.target.id === "esc-loja") { st.escLoja = ev.target.value; render(); }
  if (["e-ini", "e-fim", "e-ai", "e-af"].includes(ev.target.id)) atualizarTotalEscala();
  if (ev.target.id === "c-jornada" && $("#c-jdata-box")) $("#c-jdata-box").hidden = ev.target.value === ev.target.dataset.atual;
  if (ev.target.id === "t-data" && ev.target.value) { abrirPainel(telaTransicao(ev.target.value < hojeISO() ? hojeISO() : ev.target.value)); }
  if (ev.target.id === "a-quanto") $("#a-horas-box").hidden = !ev.target.value;
  if (ev.target.id === "d-quanto") $("#d-horas-box").hidden = !ev.target.value;
  if (ev.target.id === "a-arquivo" && ev.target.files?.[0]) {
    const func = $("#form-atestado")?.dataset.func || null;
    const keep = { ini: $("#a-ini").value, fim: $("#a-fim").value, quanto: $("#a-quanto").value, horas: $("#a-horas").value, obs: $("#a-obs").value };
    prepararArquivo(ev.target.files[0]).then((a) => { arquivoAtestado = a; abrirPainel(formAtestado(func));
      $("#a-ini").value = keep.ini; $("#a-fim").value = keep.fim; $("#a-quanto").value = keep.quanto; $("#a-horas").value = keep.horas; $("#a-obs").value = keep.obs;
      $("#a-horas-box").hidden = !keep.quanto; }).catch((e) => toast(e.message || "Não foi possível ler o arquivo."));
  }
  if (ev.target.id === "l-tipo") $("#l-tipo-desc").textContent = TIPOS_LANC[ev.target.value]?.desc || "";
});
document.addEventListener("input", (ev) => {
  if (ev.target.id === "busca-col") { st.buscaCol = ev.target.value; const pos = ev.target.selectionStart; render(); const b = $("#busca-col"); b.focus(); b.setSelectionRange(pos, pos); }
  if (ev.target.id === "c-cpf") {
    const d = soDigitos(ev.target.value).slice(0, 11);
    ev.target.value = d.length > 9 ? `${d.slice(0,3)}.${d.slice(3,6)}.${d.slice(6,9)}-${d.slice(9)}` : d.length > 6 ? `${d.slice(0,3)}.${d.slice(3,6)}.${d.slice(6)}` : d.length > 3 ? `${d.slice(0,3)}.${d.slice(3)}` : d;
    const err = $("#c-cpf-err"); const bad = d.length === 11 && !cpfValido(d);
    err.hidden = !bad; err.textContent = "CPF inválido. Confira os números."; ev.target.classList.toggle("invalid", bad);
  }
});
document.addEventListener("submit", async (ev) => {
  ev.preventDefault();
  if (ev.target.id === "form-correcao" || ev.target.id === "form-acordo") {
    const fm = ev.target; const btn = fm.querySelector("button[type=submit]"); const er = fm.querySelector(".callout.bad"); btn.disabled = true; er.hidden = true;
    try {
      if (fm.id === "form-correcao") { await enviarCorrecao(fm); fecharPainel(); toast("Pedido de correção enviado");
        if (ehGestor()) await recarregar("ajustesVal").catch(() => {}); st.esp.carregando = true; render(); await carregarEspelho(); render(); }
      else { await api.registrarInstrumento(lerFormAcordo()); await recarregar("acordos"); fecharPainel(); render(); toast("Acordo/convenção cadastrado"); }
    } catch (e) { er.textContent = e.message; er.hidden = false; btn.disabled = false; }
    return;
  }
  if (ev.target.id === "form-login-demo") {
    try { loginParaEmail($("#login-email").value); st.erroLogin = ""; st.demoTela = "trocar"; } catch (e) { st.erroLogin = e.message; }
    render(); return;
  }
  if (ev.target.id === "form-trocar-senha") {
    const er = $("#ts-erro"); er.hidden = true; const falha = (m) => { er.textContent = m; er.hidden = false; };
    const nova = $("#ts-nova").value;
    if (nova.length < 8 || !/\d/.test(nova) || !/[A-Za-z]/.test(nova)) return falha("A senha precisa ter pelo menos 8 caracteres, com letras e números.");
    if (nova !== $("#ts-conf").value) return falha("As duas senhas não são iguais.");
    if (ev.target.dataset.demo) { st.demoTela = null; render(); toast("Na demonstração a senha não é salva"); return; }
    const btn = ev.target.querySelector("button[type=submit]"); btn.disabled = true;
    btn.textContent = "Salvando…";
    try { await api.trocarSenha(nova); } catch (e) { btn.disabled = false; btn.textContent = "Salvar e entrar"; return falha(traduzErro(e)); }
    st.carregando = true; render();
    try { await carregar(); toast("Senha criada"); } catch (e) { st.ctx = null; st.erroLogin = "Senha criada, mas não foi possível abrir o app: " + traduzErro(e) + " Entre de novo com a nova senha."; }
    st.carregando = false; render(); if (st.ctx && !st.ctx.desligado) atualizarGPS();
    return;
  }
  if (ev.target.id === "form-cpf") {
    const cpf = ($("#cpf-conf").value || "").replace(/\D/g, ""); const c = st.ctx.confirmarCpf;
    if (cpf.length !== 11) { c.erro = "Digite os 11 números do CPF."; render(); return; }
    const btn = ev.target.querySelector("button[type=submit]"); btn.disabled = true;
    try {
      const r = await api.confirmarCpf(cpf);
      if (r?.ok) { st.ctx.confirmarCpf = null; await abrirTela(telaDoEndereco() || st.tela); toast("CPF confirmado"); atualizarGPS(); return; }
      Object.assign(c, { bloqueado_ate: r?.bloqueado_ate || null, erro: r?.bloqueado_ate ? "" : `CPF não confere com o cadastro. ${r?.restantes ?? 0} ${r?.restantes === 1 ? "tentativa restante" : "tentativas restantes"}.` });
    } catch (e) { c.erro = traduzErro(e); }
    render(); return;
  }
  if (ev.target.id === "form-login") {
    if (st.entrando) return;
    st.loginDigitado = $("#login-email").value; const senha = $("#login-senha").value;
    if (!st.loginDigitado.trim() || !senha) { st.erroLogin = "Informe o e-mail (ou CPF) e a senha."; render(); return; }
    st.entrando = true; st.erroLogin = ""; render();
    try { await api.entrar(st.loginDigitado, senha); st.carregando = true; render(); await carregar(); st.loginDigitado = ""; }
    catch (e) { st.erroLogin = traduzErro(e); }
    st.entrando = false; st.carregando = false; render();
    if (st.ctx && !st.ctx.precisaTrocarSenha && !st.ctx.desligado && !st.ctx.confirmarCpf) atualizarGPS();
    if (st.ctx && !st.ctx.confirmarCpf) await abrirTela(telaDoEndereco() || st.tela);
    return;
  }
  if (ev.target.id === "form-atestado") {
    const er = $("#a-erro"); er.hidden = true; const falha = (m) => { er.textContent = m; er.hidden = false; };
    const dados = { inicio: $("#a-ini").value, fim: $("#a-fim").value, minutos: $("#a-quanto").value ? Math.round(+$("#a-horas").value * 60) : null,
      observacao: $("#a-obs").value.trim(), arquivo: arquivoAtestado, funcionario_id: ev.target.dataset.func || null };
    if (!dados.inicio || !dados.fim || dados.fim < dados.inicio) return falha("Confira as datas do atestado.");
    if (dados.minutos !== null && !(dados.minutos > 0)) return falha("Informe as horas por dia.");
    const btn = ev.target.querySelector("button[type=submit]"); btn.disabled = true;
    try { await api.enviarAtestado(dados); arquivoAtestado = null; await recarregar("horas"); fecharPainel(); render();
      toast(dados.funcionario_id && dados.funcionario_id !== st.ctx.funcionario?.id ? "Atestado lançado" : "Atestado enviado para aprovação"); }
    catch (e) { btn.disabled = false; falha(e.message); }
    return;
  }
  if (ev.target.id === "form-dia") {
    const er = $("#d-erro"); er.hidden = true; const falha = (m) => { er.textContent = m; er.hidden = false; };
    const lojas = [...document.querySelectorAll(".d-loja:checked")].map((x) => x.value);
    const minutos = $("#d-quanto").value ? Math.round(+$("#d-horas").value * 60) : null;
    if (!$("#d-data").value) return falha("Informe a data.");
    if ($("#d-nome").value.trim().length < 3) return falha("Informe o nome (mínimo 3 letras).");
    if (!lojas.length) return falha("Escolha ao menos uma loja.");
    const btn = ev.target.querySelector("button[type=submit]"); btn.disabled = true;
    try { await api.definirDia(lojas, $("#d-data").value, $("#d-tipo").value, $("#d-nome").value.trim(), minutos); await recarregar("horas"); render(); abrirPainel(telaCalendario()); toast("Salvo no calendário"); }
    catch (e) { btn.disabled = false; falha(e.message); }
    return;
  }
  if (ev.target.id === "form-lanc") {
    const id = ev.target.dataset.id; const er = $("#l-erro"); er.hidden = true;
    const min = (+$("#l-h").value || 0) * 60 + (+$("#l-m").value || 0);
    const falha = (m) => { er.textContent = m; er.hidden = false; };
    if (!(min > 0)) return falha("Informe as horas ou os minutos.");
    if ($("#l-motivo").value.trim().length < 5) return falha("Escreva o motivo (mínimo 5 letras).");
    const btn = ev.target.querySelector("button[type=submit]"); btn.disabled = true;
    try { await api.lancar(id, $("#l-data").value, $("#l-tipo").value, min, $("#l-motivo").value.trim()); await recarregar("horas"); render(); await abrirExtrato(id); toast("Lançamento registrado"); }
    catch (e) { btn.disabled = false; falha(e.message); }
    return;
  }
  if (ev.target.id === "form-aviso-dia") {
    const fm = ev.target; const er = $("#av-erro"); er.hidden = true; const falha = (m) => { er.textContent = m; er.hidden = false; };
    const nome = $("#av-nome").value.trim(); if (nome.length < 3) return falha("Escreva o texto do aviso (mínimo 3 letras).");
    const minutos = $("#av-quanto").value ? Math.round(+$("#av-horas").value * 60) : null;
    if (minutos !== null && !(minutos > 0 && minutos <= 720)) return falha("Horas abonadas entre 0,5 e 12.");
    const btn = fm.querySelector("button[type=submit]"); btn.disabled = true;
    try { await api.definirDia([fm.dataset.emp], fm.dataset.d, $("#av-tipo").value, nome, minutos); await recarregar("horas", "escala"); render();
      abrirPainel(telaDiaEscala(fm.dataset.f, fm.dataset.d)); atualizarTotalEscala(); toast("Aviso salvo"); }
    catch (e) { btn.disabled = false; falha(e.message); }
    return;
  }
  if (ev.target.id === "form-escala") {
    const er = $("#e-erro"); er.hidden = true; const falha = (m) => { er.textContent = m; er.hidden = false; };
    const folga = !!$("#e-folga").value; const ai = $("#e-ai").value || null, af = $("#e-af").value || null;
    const dados = { funcionario_id: ev.target.dataset.f, data: ev.target.dataset.d, folga, inicio: folga ? null : $("#e-ini").value, fim: folga ? null : $("#e-fim").value,
      almoco_inicio: folga ? null : ai, almoco_fim: folga ? null : af, observacao: $("#e-obs").value.trim() || null };
    if (!folga) {
      if (!dados.inicio || !dados.fim || dados.fim <= dados.inicio) return falha("A saída precisa ser depois da entrada, no mesmo dia.");
      if (!!ai !== !!af) return falha("Preencha o início e a volta do almoço, ou deixe os dois vazios.");
      if (ai && (ai < dados.inicio || af <= ai || af > dados.fim)) return falha("O almoço precisa ficar dentro do horário de trabalho.");
    }
    const btn = ev.target.querySelector("button[type=submit]"); btn.disabled = true;
    try { await api.salvarEscala(dados); await recarregar("escala", "horas"); fecharPainel(); render(); toast("Escala salva"); }
    catch (e) { btn.disabled = false; falha(e.message); }
    return;
  }
  if (ev.target.id === "form-gerar-escala") {
    const er = $("#g-erro"); er.hidden = true; const falha = (m) => { er.textContent = m; er.hidden = false; };
    const ids = [...document.querySelectorAll("[name=g-pessoa]:checked")].map((x) => x.value);
    const de = $("#g-de").value, ate = $("#g-ate").value;
    if (!ids.length) return falha("Marque ao menos uma pessoa.");
    if (!de || !ate || ate < de) return falha("Confira o período.");
    if (!$("#g-ini").value) return falha("Informe a hora de entrada.");
    const btn = ev.target.querySelector("button[type=submit]"); btn.disabled = true;
    try { const n = await api.gerarEscala(ids, de, ate, $("#g-ini").value, $("#g-ai").value || null, +$("#g-min").value, $("#g-sob").checked);
      await recarregar("escala", "horas"); fecharPainel(); render(); toast(n ? `Escala gerada: ${n} ${n === 1 ? "dia" : "dias"}` : "Nenhum dia vazio no período"); }
    catch (e) { btn.disabled = false; falha(e.message); }
    return;
  }
  if (ev.target.id === "form-transicao") {
    const er = $("#t-erro"); er.hidden = true; const falha = (m) => { er.textContent = m; er.hidden = false; };
    const ids = [...document.querySelectorAll("[name=t-pessoa]:checked")].map((x) => x.value);
    const data = $("#t-data").value, jor = $("#t-jornada").value;
    if (!ids.length) return falha("Marque ao menos uma pessoa.");
    const pr = problemaJornada(jornadaPorId(jor), data); if (pr) return falha(pr + ".");
    const btn = ev.target.querySelector("button[type=submit]"); btn.disabled = true;
    try { const n = await api.agendarJornada(ids, jor, data); await recarregar("cols", "horas"); render(); abrirPainel(telaTransicao(data));
      toast(`Nova jornada agendada para ${n} ${n === 1 ? "pessoa" : "pessoas"}`); }
    catch (e) { btn.disabled = false; falha(e.message); }
    return;
  }
  if (ev.target.id === "form-regras") {
    const er = $("#c-erro"); er.hidden = true; const btn = ev.target.querySelector("button[type=submit]"); btn.disabled = true;
    try { const m = await salvarRegrasColab(ev.target.dataset.id); if (m) { er.textContent = m; er.hidden = false; btn.disabled = false; return; }
      fecharPainel(); toast("Horário e pausas salvos"); }
    catch (e) { er.textContent = e.message; er.hidden = false; btn.disabled = false; }
    return;
  }
  if (ev.target.id === "form-col") {
    const id = ev.target.dataset.id; const er = $("#c-erro"); er.hidden = true;
    const dados = { nome: $("#c-nome").value, matricula: $("#c-mat").value.trim(), local_id: $("#c-loja").value, gestor_id: $("#c-gestor").value || null,
      perfil: $("#c-perfil").value, jornada_id: $("#c-jornada").value || null };
    const falha = (m) => { er.textContent = m; er.hidden = false; };
    if (dados.nome.trim().length < 3) return falha("Informe o nome completo.");
    if (!dados.local_id) return falha("Escolha a loja padrão.");
    const btn = ev.target.querySelector("button[type=submit]"); btn.disabled = true;
    try {
      if (!id) {
        dados.cpf = $("#c-cpf").value; dados.email = $("#c-email").value.trim().toLowerCase(); dados.data_admissao = $("#c-adm").value;
        if (!cpfValido(dados.cpf)) { btn.disabled = false; return falha("CPF inválido. Confira os números."); }
        if (dados.email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(dados.email)) { btn.disabled = false; return falha("E-mail inválido. Deixe vazio para entrar só com o CPF."); }
        const res = await api.criarColaborador(dados); await recarregar("cols"); render(); abrirPainel(senhaCriada(res, dados.email));
      } else {
        const sel = $("#c-jornada"); const mudouJ = sel && sel.value !== sel.dataset.atual;
        if (mudouJ) { const dj = $("#c-jdata").value; const pr = problemaJornada(jornadaPorId(sel.value), dj);
          if (!dj || dj < hojeISO()) { btn.disabled = false; return falha("A nova jornada vale de hoje em diante."); }
          if (pr) { btn.disabled = false; return falha(pr + "."); } }
        const ini = $("#c-h-ini")?.value, fim = $("#c-h-fim")?.value;
        if (ini !== undefined && (!!ini !== !!fim || (ini && fim <= ini))) { btn.disabled = false; return falha(!!ini !== !!fim ? "Informe a entrada e a saída, ou deixe as duas vazias." : "A saída precisa ser depois da entrada, no mesmo dia."); }
        await api.atualizarColaborador(id, { ...dados, jornada_id: null });
        const erroRegras = await salvarRegrasColab(id).catch((e) => e.message);
        if (erroRegras) { btn.disabled = false; return falha("Cadastro salvo, mas o horário e as pausas não: " + erroRegras); }
        if (mudouJ) await api.agendarJornada([id], sel.value, $("#c-jdata").value);
        await recarregar("cols", "ctx", "horas"); fecharPainel(); render(); toast("Alterações salvas");
      }
    } catch (e) { btn.disabled = false; falha(e.message); }
  }
});
document.addEventListener("keydown", (ev) => { if (ev.key === "Escape") fecharPainel(); });
function copiar(txt, msg) {
  const fallback = () => toast("Selecione e copie o texto manualmente.");
  try { navigator.clipboard.writeText(txt).then(() => toast(msg), fallback); } catch (_) { fallback(); }
}

