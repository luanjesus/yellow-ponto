"use strict";
/* ---------- Bater ponto ---------- */
function proximoTipo() {
  const hoje = st.regs.filter((r) => diaChave(r.marcado_em) === hojeISO() && r.empresa_id === st.ctx.funcionario?.empresa_id);
  const ult = hoje[0]?.tipo;
  return { undefined: "entrada", entrada: "inicio_intervalo", inicio_intervalo: "fim_intervalo", fim_intervalo: "saida", saida: "entrada" }[ult];
}
const ACAO_TIPO = { entrada: "Registrar entrada", inicio_intervalo: "Iniciar pausa", fim_intervalo: "Voltar da pausa", saida: "Registrar saída" };
// Antes de tocar em marcar, não mostramos se a pessoa está dentro ou fora da loja nem a distância
function chipGeo() {
  if (api.demo) return "";
  if (st.geoEstado === "erro") return `<div class="geo">${icon("pin")}<span class="grow"><b>Sem localização.</b> <span class="muted small">${esc(st.geoMsg)} Você pode marcar assim mesmo; o gestor vai validar.</span></span><button class="btn btn-sm" id="geo-tentar">Tentar de novo</button></div>`;
  return `<div class="geo">${icon("pin")}<span class="grow small muted">A localização é conferida na hora de marcar, junto com a foto.</span></div>`;
}
// Empresa (CNPJ) em que a marcação será registrada; troca quando a pessoa tem mais de um vínculo ativo
function blocoVinculo(f) {
  const vs = st.ctx.vinculos || [];
  const emp = st.ctx.empresas.find((e) => e.id === f.empresa_id);
  const nomeEmp = (e) => e ? `${e.razao_social}${e.documento ? " · CNPJ " + fmtCNPJ(e.documento) : ""}` : "Empresa não informada pelo servidor";
  return `<div class="vinculo"><span><b>Registrando em:</b> ${esc(nomeEmp(emp))}</span>
    ${vs.length > 1 ? `<label class="field" style="font-weight:600">Você trabalha em ${vs.length} empresas do grupo. Escolha onde está agora:
      <select id="vinculo">${vs.map((v) => { const e = st.ctx.empresas.find((x) => x.id === v.empresa_id);
        return `<option value="${v.empresa_id}" ${v.empresa_id === f.empresa_id ? "selected" : ""}>${esc(e?.razao_social || "Empresa")}${e?.documento ? " · " + fmtCNPJ(e.documento) : ""}</option>`; }).join("")}</select></label>` : ""}</div>`;
}
function telaPonto() {
  const f = st.ctx.funcionario;
  if (!f) return `<div class="card empty"><h2>Você não tem cadastro de funcionário</h2><p>Use as abas de gestão.</p></div>`;
  const desligado = f.data_desligamento && f.data_desligamento < hojeISO();
  const emp = st.ctx.empresas.find((e) => e.id === f.empresa_id);
  const loja = st.ctx.locais.find((l) => l.id === f.local_padrao_id);
  const prox = proximoTipo();
  const hoje = st.regs.filter((r) => diaChave(r.marcado_em) === hojeISO()).slice().reverse();
  const ult = st.regs[0];
  const off = semInternet();
  const bloqueado = st.enviando || off || !!st.falhas.regs;
  return `
  <section class="card clock-card" aria-label="Registrar ponto">
    <div class="row" style="justify-content:space-between">
      <div><div class="eyebrow">${esc(loja?.nome || emp?.razao_social || "")}</div><div class="small muted" id="data-hoje">${esc(fmtDataLonga(new Date()))}</div></div>
      ${chipRelogio()}
    </div>
    <div class="clock" id="relogio" aria-live="off">--:--<small>:--</small></div>
    ${avisoRelogio()}
    ${blocoVinculo(f)}
    ${escalaHojeTxt(f) || `<div class="esc-hoje small muted">${icon("calendar")}<span>Sem horário de escala para hoje.</span></div>`}
    <div class="ultima">${ult ? `<span class="muted">Última marcação:</span> <b>${esc(TIPOS[ult.tipo]?.nome || ult.tipo)}</b> <span class="num">${diaChave(ult.marcado_em) === hojeISO() ? "hoje" : fmtData(ult.marcado_em)} às ${fmtHora(ult.marcado_em)}</span>
      <button class="btn btn-sm btn-ghost" data-comprovante="${ult.id}">Comprovante</button>` : `<span class="muted">Nenhuma marcação ainda.</span>`}</div>
    ${falhaBox("regs", "Não foi possível carregar suas marcações. Sem elas não dá para saber a próxima marcação.")}
    ${desligado ? `<div class="callout bad">Seu vínculo com esta empresa foi encerrado em ${fmtDataISO(f.data_desligamento)}.</div>` : `
    ${off ? `<div class="net" role="alert"><b>Marcação indisponível.</b> ${esc(CONTINGENCIA)}</div>` : ""}
    ${st.ultimoErroPonto && !off ? `<div class="callout bad" role="alert"><b>A última tentativa não foi registrada.</b> ${esc(st.ultimoErroPonto)}</div>` : ""}
    ${api.demo ? `<label class="field">Onde você está agora? <span class="hint">Demonstração: o GPS é simulado. Escolha um cenário.</span>
      <select id="cenario">
        ${[["na_loja", "Na minha loja (14 m)"], ["perto", "Do lado de fora, a 95 m da loja"], ["outra_loja", "Em outra loja do grupo (treinamento)"], ["longe", "Em outra cidade"], ["impreciso", "GPS ruim (±650 m)"], ["sem", "GPS desligado"]]
          .map(([k, n]) => `<option value="${k}" ${st.cenario === k ? "selected" : ""}>${n}</option>`).join("")}
      </select></label>
      <label class="field">Relógio <span class="hint">Demonstração: veja o aviso quando a hora não está sincronizada.</span>
      <select id="demo-relogio">${[["ok", "Sincronizado com o servidor"], ["atrasado", "Aparelho 7 min atrasado"], ["sem", "Servidor de hora sem resposta"]]
        .map(([k, n]) => `<option value="${k}" ${(st.demoRelogio || "ok") === k ? "selected" : ""}>${n}</option>`).join("")}</select></label>` : chipGeo()}
    <label class="switch" for="viagem"><span><b>Estou em viagem a trabalho</b><br><span class="small muted">Pode marcar de qualquer lugar. O gestor aprova depois.</span></span>
      <input type="checkbox" id="viagem" ${st.viagem ? "checked" : ""}></label>
    <button class="btn btn-primary punch-main" data-punch="${prox}" ${bloqueado ? "disabled" : ""}>${icon(TIPOS[prox].ico)} ${st.enviando ? "Registrando…" : ACAO_TIPO[prox]}</button>
    <p class="small muted">A marcação usa a câmera (foto do local) e a localização do aparelho. Antes de pedir a permissão, explicamos para que servem.</p>
    <details><summary class="small"><b>Outro tipo de marcação</b></summary>
      <div class="punch-grid secundario" style="margin-top:10px">
      ${Object.entries(TIPOS).filter(([k]) => k !== prox).map(([k, t]) => `<button class="punch" data-punch="${k}" ${bloqueado ? "disabled" : ""}>
        ${icon(t.ico, "ico")}<strong>${k === "inicio_intervalo" ? "Pausa" : k === "fim_intervalo" ? "Volta da pausa" : t.nome}</strong></button>`).join("")}
      </div></details>`}
  </section>
  <section class="card">
    <div class="section-head"><h2>Hoje</h2><span class="small muted">${hoje.length} ${hoje.length === 1 ? "marcação" : "marcações"}</span></div>
    ${hoje.length ? `<div class="timeline" style="margin-top:8px">${hoje.map((r) => `
      <div class="tl-item"><span class="tl-time">${fmtHora(r.marcado_em)}</span><span>${esc(TIPOS[r.tipo].nome)}${r.motivo_pausa ? ` · ${esc(motivoNome(r.motivo_pausa))}` : ""}<br><span class="small muted mono">NSR ${nsr9(r.nsr)}</span> ${chipStatus(r)}</span>
      <button class="btn btn-sm btn-ghost" data-comprovante="${r.id}">Comprovante</button></div>`).join("")}</div>`
    : `<div class="empty"><p>Nenhuma marcação hoje.</p><p class="small">Toque em <b>Registrar entrada</b> quando começar o expediente.</p></div>`}
  </section>`;
}

/* ---------- Relógio: aviso quando não está sincronizado ---------- */
function chipRelogio() {
  const r = estadoRelogio();
  return r.tipo === "ok" ? `<span class="chip ok small" title="Hora confirmada com o servidor">Hora do servidor</span>`
    : r.tipo === "desvio" ? `<span class="chip warn small">Relógio do aparelho diferente</span>` : `<span class="chip bad small">Relógio não sincronizado</span>`;
}
function avisoRelogio() {
  const r = estadoRelogio();
  if (r.tipo === "sem") return `<div class="callout bad stack" role="alert" style="gap:8px"><span><b>Relógio não sincronizado.</b> Não foi possível confirmar a hora do servidor. A hora acima é a do aparelho e pode estar errada. A marcação, quando registrada, usa sempre a hora do servidor.</span>
    <button class="btn btn-sm" id="relogio-sync">Sincronizar agora</button></div>`;
  if (r.tipo === "desvio") return `<div class="callout warn" role="status"><b>O relógio deste aparelho está ${r.min} min ${r.adiantado ? "adiantado" : "atrasado"} em relação ao servidor.</b> A hora acima e a da marcação são as do servidor. Ative a hora automática no aparelho.</div>`;
  return "";
}

async function permissoesConcedidas() {
  try {
    const [g, c] = await Promise.all([navigator.permissions.query({ name: "geolocation" }), navigator.permissions.query({ name: "camera" })]);
    return g.state === "granted" && c.state === "granted";
  } catch (_) { return false; }
}
// Prévia das regras para a marcação que a pessoa vai fazer agora (o servidor confere de novo depois)
function avisosAntesDeMarcar(tipo, motivo) {
  const f = st.ctx.funcionario; if (!f) return [];
  const hoje = hojeISO();
  const regs = st.regs.filter((r) => diaChave(r.marcado_em) === hoje && r.empresa_id === f.empresa_id);
  const agora = new Date(Date.now() + (st.offset || 0)).toISOString();
  const esc_ = escalaDe(f.id, hoje);
  return conferirDia([...regs, { id: "_nova", tipo, marcado_em: agora, motivo_pausa: tipo === "inicio_intervalo" ? motivo || "almoco" : null }],
    horarioRefDia(esc_, st.horarioPadrao), !!esc_?.folga, null).filter((a) => a.registro_id === "_nova");
}
function telaAvisoRegras(tipo, motivo, avisos) {
  return `<div class="sheet-head"><div><div class="eyebrow">${esc(nomeMarcacao(tipo, motivo))}</div><h2>Fora da regra da loja</h2></div>
    <button class="btn btn-ghost btn-sm" data-fechar aria-label="Fechar">${icon("x")}</button></div>
  <div class="callout warn stack" style="gap:6px">${avisos.map((a) => `<span><b>${esc(NOMES_REGRA[a.regra] || a.regra)}.</b> ${esc(a.mensagem)}</span>`).join("")}</div>
  <p class="small">Você pode marcar assim mesmo: a marcação vale com a hora do servidor e aparece para o seu gestor conferir.</p>
  <div class="row"><button class="btn grow" data-fechar>Agora não</button>
    <button class="btn btn-primary grow" data-punch="${tipo}" ${motivo ? `data-motivo="${esc(motivo)}"` : ""} data-confirmado="1">Marcar mesmo assim</button></div>`;
}
async function iniciarMarcacao(tipo, motivo, confirmado) {
  if (semInternet()) { st.ultimoErroPonto = CONTINGENCIA; render(); return; }
  if (!confirmado) { const av = avisosAntesDeMarcar(tipo, motivo); if (av.length) { abrirPainel(telaAvisoRegras(tipo, motivo, av)); return; } }
  // chave: identifica esta marcação em todas as tentativas; repetir com a mesma chave não cria outra marcação
  const chave = crypto.randomUUID ? crypto.randomUUID() : "10000000-1000-4000-8000-100000000000".replace(/[018]/g, (c) => (c ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (c / 4)))).toString(16));
  st.marc = { tipo, motivo: motivo || null, etapa: "explica", cam: "idle", camMsg: "", gps: "idle", gpsMsg: "", geo: null, foto: null, enviando: false, erro: "", chave, tentativas: 0 };
  abrirPainel(telaMarcar());
  if (await permissoesConcedidas()) comecarCaptura();
}
function atualizarPainelMarcar() {
  const sh = $("#overlay .sheet"); if (!sh || !st.marc) return;
  sh.innerHTML = telaMarcar();
  const v = $("#cam-video"); if (v && camStream) { v.srcObject = camStream; v.play().catch(() => {}); }
}
function comecarCaptura() {
  if (!st.marc) return;
  st.marc.etapa = "captura"; atualizarPainelMarcar();
  lerLocalMarcacao(); abrirCamera();
}
async function lerLocalMarcacao() {
  const m = st.marc; if (!m) return;
  m.gps = "buscando"; m.gpsMsg = ""; atualizarPainelMarcar();
  try {
    if (api.demo) { await new Promise((r) => setTimeout(r, 250)); const g = api.simularGeo(st.cenario); if (!g) throw new Error("GPS desligado (cenário da demonstração)."); m.geo = { ...g, t: Date.now() }; }
    else { const g = await lerGPS(); m.geo = { ...g, t: Date.now() }; st.geo = g; st.geoEstado = "ok"; }
    m.gps = "ok";
  } catch (e) { m.geo = null; m.gps = "erro"; m.gpsMsg = e.message; m.gpsNegado = !!e.negado; m.gpsBloqueado = m.gpsNegado && (await estadoPermissao("geolocation")) === "denied"; }
  if (st.marc === m) atualizarPainelMarcar();
}
// "Tentar de novo" da localização ou da câmera depois de uma recusa
async function tentarDeNovo(qual) {
  const m = st.marc; if (!m) return;
  const negado = qual === "gps" ? m.gpsNegado : m.camNegada;
  if (!negado) { if (qual === "gps") lerLocalMarcacao(); else abrirCamera(); return; }
  recarregarRetomando(m);
}
async function abrirCamera() {
  const m = st.marc; if (!m) return;
  pararCamera(); m.cam = "abrindo"; m.camMsg = ""; atualizarPainelMarcar();
  try {
    if (!navigator.mediaDevices?.getUserMedia) throw Object.assign(new Error(), { name: "SemSuporte" });
    const s = await abrirCameraFrontal();
    if (st.marc !== m) { s.getTracks().forEach((t) => t.stop()); return; }
    camStream = s; m.cam = "ao_vivo";
    abrirZoomMinimo(s);
  } catch (e) {
    m.cam = "erro"; m.camNegada = e.name === "NotAllowedError" || e.name === "SecurityError";
    m.camBloqueada = m.camNegada && (await estadoPermissao("camera")) === "denied";
    m.camMsg = e.name === "NotAllowedError" || e.name === "SecurityError" ? "A permissão da câmera foi recusada."
      : e.name === "SemFrontal" ? "Este aparelho não tem câmera frontal disponível para o navegador."
      : e.name === "NotFoundError" || e.name === "OverconstrainedError" ? "Não encontramos a câmera frontal neste aparelho."
      : e.name === "NotReadableError" ? "A câmera está sendo usada por outro aplicativo. Feche-o e tente de novo."
      : e.name === "SemSuporte" ? "Este navegador não abre a câmera direto no app."
      : "Não foi possível abrir a câmera.";
  }
  if (st.marc === m) atualizarPainelMarcar();
}
// Só a câmera frontal (selfie). Pede imagem 4:3 em alta resolução, que no celular mostra mais do ambiente que o 16:9.
// "exact" garante a frontal no celular; computador sem essa informação cai na webcam (que já é frontal).
async function abrirCameraFrontal() {
  const base = { width: { ideal: 1920 }, height: { ideal: 1440 }, aspectRatio: { ideal: 4 / 3 } };
  try { return await navigator.mediaDevices.getUserMedia({ video: { ...base, facingMode: { exact: "user" } }, audio: false }); }
  catch (e) {
    if (e.name !== "OverconstrainedError" && e.name !== "NotFoundError") throw e;
    const s = await navigator.mediaDevices.getUserMedia({ video: { ...base, facingMode: "user" }, audio: false });
    const lado = s.getVideoTracks()[0]?.getSettings?.().facingMode;
    if (lado === "environment") { s.getTracks().forEach((t) => t.stop()); throw Object.assign(new Error(), { name: "SemFrontal" }); }
    return s;
  }
}
// Imagem mais ampla: usa o menor zoom que a câmera aceita (alguns celulares abrem a frontal já com zoom)
async function abrirZoomMinimo(s) {
  try { const t = s.getVideoTracks()[0]; const c = t.getCapabilities?.(); if (c?.zoom) await t.applyConstraints({ advanced: [{ zoom: c.zoom.min }] }); } catch (_) {}
}
async function capturarFoto() {
  const v = $("#cam-video"); const m = st.marc;
  if (!v || !v.videoWidth) { toast("A câmera ainda está abrindo. Espere um instante."); return; }
  const c = document.createElement("canvas"); c.width = v.videoWidth; c.height = v.videoHeight;
  c.getContext("2d").drawImage(v, 0, 0, c.width, c.height);
  const blob = await new Promise((res) => c.toBlob(res, "image/jpeg", 0.85));
  if (!blob) { m.cam = "erro"; m.camMsg = "A foto não foi capturada."; atualizarPainelMarcar(); return; }
  m.foto = await prepararFoto(blob); pararCamera(); m.cam = "feita"; atualizarPainelMarcar();
}
function nomeMarcacao(tipo, motivo) {
  return tipo === "inicio_intervalo" ? `Pausa · ${motivoNome(motivo || "almoco")}` : tipo === "fim_intervalo" ? "Volta da pausa" : TIPOS[tipo].nome;
}
function telaMarcar() {
  const m = st.marc; const nome = nomeMarcacao(m.tipo, m.motivo);
  const head = `<div class="sheet-head"><div><div class="eyebrow">${esc(nome)}</div><h2 id="marc-titulo">${m.etapa === "explica" ? "Antes de marcar" : "Foto e localização"}</h2></div>
    <button class="btn btn-ghost btn-sm" data-fechar aria-label="Fechar" ${m.enviando ? "disabled" : ""}>${icon("x")}</button></div>`;
  if (m.etapa === "explica") return head + `
    <div class="passo">${icon("camera")}<span><b>Câmera</b><br><span class="small">Tiramos uma foto com a câmera frontal, mostrando você e o local, na hora da marcação. Ela fica em área privada; só o seu gestor e o RH podem ver.</span></span></div>
    <div class="passo">${icon("pin")}<span><b>Localização</b><br><span class="small">Confere se você está na loja. Fora da loja ou sem GPS, a marcação vale do mesmo jeito e vai para a validação do gestor.</span></span></div>
    <p class="small muted">O aparelho vai pedir sua permissão. Se você recusar, mostramos como seguir.</p>
    <button class="btn btn-primary" id="marc-continuar">Continuar</button>`;
  // Depois de tocar em marcar: dentro da loja, só "localização confirmada" (sem metros, para não revelar o raio);
  // fora, mostra a distância. É uma prévia; quem classifica é o servidor.
  const loja = (st.ctx.locais || []).find((l) => l.id === st.ctx.funcionario?.local_padrao_id);
  const dist = m.geo && loja?.latitude != null ? distanciaM(m.geo.lat, m.geo.lon, +loja.latitude, +loja.longitude) : null;
  const fora = dist != null && dist > (loja.raio_metros || 20);
  const gps = m.gps === "ok" ? (fora
      ? `<div class="passo erro">${icon("pin")}<span><b>Você está a ${dist >= 1000 ? (dist / 1000).toFixed(1).replace(".", ",") + " km" : Math.round(dist) + " m"} da sua loja</b><br><span class="small">Pode marcar assim mesmo: a marcação vale e vai para o gestor validar. Em viagem a trabalho, ligue a opção na tela anterior.</span></span></div>`
      : `<div class="passo ok">${icon("ok")}<span><b>Localização confirmada</b></span></div>`)
    : m.gps === "erro" ? `<div class="passo erro">${icon("alert")}<span><b>Sem localização</b><br><span class="small">${esc(m.gpsMsg)} ${m.gpsBloqueado ? esc(AJUDA_PERMISSAO) : m.gpsNegado ? "Toque em Tentar de novo: o app abre de novo e pede a permissão." : ""} Você também pode marcar sem localização: a marcação vai para a validação do gestor.</span>
        <br><button class="btn btn-sm" id="gps-tentar" style="margin-top:6px">${m.gpsBloqueado ? "Recarregar" : "Tentar de novo"}</button></span></div>`
    : `<div class="passo">${icon("pin")}<span><b>Buscando sua localização…</b></span></div>`;
  let cam;
  if (m.foto) cam = `<div class="cam"><img src="${m.foto.url}" alt="Foto do local que vai com a marcação"></div>
    <button class="btn" id="cam-outra" ${m.enviando ? "disabled" : ""}>${icon("camera")} Tirar outra</button>`;
  else if (m.cam === "ao_vivo") cam = `<div class="cam"><video id="cam-video" class="espelhado" playsinline muted autoplay aria-label="Imagem da câmera frontal"></video></div>
    <p class="small muted">Segure o celular com o braço esticado: a foto deve mostrar você e a loja ao redor.</p>
    <button class="btn btn-primary" id="cam-foto">${icon("camera")} Tirar foto</button>`;
  else if (m.cam === "erro") cam = `<div class="passo erro">${icon("alert")}<span><b>Câmera indisponível</b><br><span class="small">${esc(m.camMsg)} ${m.camBloqueada ? esc(AJUDA_PERMISSAO) : m.camNegada ? "Toque em Tentar de novo: o app abre de novo e pede a permissão." : ""}</span></span></div>
    <div class="row"><button class="btn grow" id="cam-tentar">${m.camBloqueada ? "Recarregar" : "Tentar de novo"}</button>
      <label class="btn grow file-btn">${icon("camera")} Câmera do celular<input type="file" id="foto-input" accept="image/*" capture="user"></label></div>`;
  else cam = `<div class="cam"><span class="small" style="color:#fff">Abrindo a câmera…</span></div>`;
  const off = semInternet();
  const pronto = !m.enviando && m.gps !== "buscando" && !off;
  return head + gps + cam + `
    ${api.demo && !m.foto ? `<button class="btn btn-sm" data-foto-exemplo>Demonstração: usar foto de exemplo</button>` : ""}
    ${off ? `<div class="net" role="alert">${esc(CONTINGENCIA)}</div>` : ""}
    ${m.erro ? `<div class="callout bad" role="alert"><b>A marcação não foi registrada.</b> ${esc(m.erro)}${m.tentativas ? ` <span class="small">Pode tentar de novo: se a anterior chegou ao servidor, ela não será duplicada.</span>` : ""}</div>` : ""}
    ${estadoRelogio().tipo === "sem" ? `<p class="small muted">Relógio não sincronizado neste aparelho. A marcação usará a hora do servidor.</p>` : ""}
    <button class="btn btn-primary punch-main" id="marc-registrar" ${pronto && m.foto ? "" : "disabled"}>${m.enviando ? "Registrando…" : `Registrar ${esc(nome.toLowerCase())}`}</button>
    ${!m.foto && m.cam === "erro" ? `<button class="btn btn-ghost btn-sm" id="marc-sem-foto" ${pronto ? "" : "disabled"}>Registrar sem foto</button>` : ""}
    ${m.enviando ? `<p class="small muted" role="status">Enviando a foto e a marcação. Não feche esta tela.</p>` : ""}`;
}
async function enviarMarcacao(comFoto) {
  const m = st.marc; if (!m || m.enviando) return;
  if (semInternet()) { m.erro = CONTINGENCIA; atualizarPainelMarcar(); return; }
  m.enviando = true; m.erro = ""; st.enviando = true; atualizarPainelMarcar(); render();
  let geo = m.geo;
  if (!api.demo && geo && Date.now() - geo.t > 120000) { try { geo = { ...(await lerGPS()), t: Date.now() }; } catch (_) { geo = null; } }
  m.tentativas++; m.enviadoEm = Date.now() + st.offset;
  try {
    const r = await api.registrar(m.tipo, geo ? { lat: geo.lat, lon: geo.lon, acc: geo.acc } : null, st.viagem, m.motivo, comFoto ? m.foto : null, m.chave);
    if (!r?.id || r.nsr == null) throw new Error("O servidor não confirmou a marcação. Confira em Registros antes de tentar de novo.");
    // Mesma chave de uma tentativa anterior que já tinha chegado: o servidor devolve a marcação original
    const repetida = !!r._repetida || (m.tentativas > 1 && new Date(r.marcado_em).getTime() < m.enviadoEm - 5000);
    st.enviando = false; st.ultimoErroPonto = ""; fecharPainel(true);
    await recarregar("regs", "vals").catch(() => {});
    if (!st.regs.some((x) => x.id === r.id)) st.regs.unshift(r);
    render(); abrirComprovante(r, true, { avisos: r._avisos || [], repetida }); recarregar("horas").catch(() => {});
  } catch (e) {
    m.enviando = false; st.enviando = false; m.erro = e.message; st.ultimoErroPonto = e.message;
    render(); atualizarPainelMarcar();
  }
}

async function fotoExemplo() {
  const c = document.createElement("canvas"); c.width = 960; c.height = 720; const g = c.getContext("2d");
  const gr = g.createLinearGradient(0, 0, 0, 720); gr.addColorStop(0, "#f7e7a1"); gr.addColorStop(1, "#c9a227"); g.fillStyle = gr; g.fillRect(0, 0, 960, 720);
  g.fillStyle = "#2b2b2b"; g.fillRect(180, 260, 600, 460); g.fillStyle = "#f2c200"; g.fillRect(150, 200, 660, 90);
  g.fillStyle = "#1b1b1b"; g.font = "bold 56px sans-serif"; g.textAlign = "center"; g.fillText("LOJA (exemplo)", 480, 262);
  g.fillStyle = "#9fd3ff"; g.fillRect(230, 340, 220, 260); g.fillRect(510, 340, 220, 260);
  const blob = await new Promise((res) => c.toBlob(res, "image/jpeg", 0.8));
  return prepararFoto(blob);
}
/* ---------- Motivo da pausa ---------- */
function escolherMotivo() {
  return `<div class="sheet-head"><div><div class="eyebrow">Pausa</div><h2>Qual o motivo da pausa?</h2></div>
    <button class="btn btn-ghost btn-sm" data-fechar aria-label="Fechar">${icon("x")}</button></div>
  <div class="motivos">${(st.motivos || MOTIVOS_PADRAO).map((m) => `
    <button class="motivo" data-punch="inicio_intervalo" data-motivo="${esc(m.codigo)}">
      <span class="grow"><b>${esc(m.nome)}</b><br><span class="small muted">${esc(m.descricao || "")}</span></span>
      ${m.exige_validacao ? `<span class="chip warn">Gestor aprova</span>` : m.remunerado ? `<span class="chip ok">Conta como trabalhada</span>` : ""}
    </button>`).join("")}</div>
  <p class="small muted">Na volta, toque em <b>Volta da pausa</b>. O motivo é o mesmo da saída.</p>`;
}
