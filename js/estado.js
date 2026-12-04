"use strict";
/* =====================================================================
   Estado e telas
   ===================================================================== */
let api = null;
const st = { tela: "ponto", ctx: null, regs: [], vals: [], cols: [], offset: 0, geo: null, geoEstado: "idle", geoMsg: "",
  viagem: false, enviando: false, cenario: "na_loja", filtroCol: "ativos", buscaCol: "", filtroVal: "pendente", erroLogin: "",
  motivos: null, jornadas: [], saldos: [], minhaAp: [], meusLanc: [], filtroBH: "devendo", calendario: [], atestados: [], agendaJ: [], escalas: [], escModo: "semana", escPessoa: null, escLoja: "",
  escMes: null, escSemana: null,
  carregando: false, falhas: {}, marc: null, ultimoErroPonto: "", filtroReg: "todas", valAba: "marcacoes", empresaAtiva: null, regrasDivergentes: [],
  relogioOk: false, relogioEm: 0, instrumentos: [], ajustesVal: [],
  esp: { mes: null, func: null, dados: null, carregando: false, erro: "" }, exp: { empresa: "", de: "", ate: "", resultado: null, gerando: null, erro: "" } };
const ORDEM_PERFIL = { VENDEDOR: 1, ADMIN_LOJA: 2, ADMIN: 3, SUPER_ADMIN: 4 };
const perfilMax = () => (st.ctx?.perfis || []).map(perfilDe).reduce((m, p) => (ORDEM_PERFIL[p] > ORDEM_PERFIL[m] ? p : m), "VENDEDOR");
const ehSuperAdmin = () => (st.ctx?.perfis || []).some((p) => p.perfil === "SUPER_ADMIN");

function papelMax() {
  const ps = st.ctx?.perfis || [];
  return ps.reduce((m, p) => (ORDEM_PAPEL[p.papel] > ORDEM_PAPEL[m] ? p.papel : m), "funcionario");
}
const ehRH = () => (st.ctx?.perfis || []).some((p) => p.papel === "rh");
const ehGestor = () => (st.ctx?.perfis || []).some((p) => ["gestor", "rh"].includes(p.papel));
function abas() {
  const a = [];
  if (st.ctx?.funcionario) a.push(["ponto", "Ponto", "clock"], ["registros", "Registros", "list"]);
  if (st.ctx?.funcionario || ehGestor()) a.push(["espelho", "Espelho", "calendar"]);
  if (st.ctx?.funcionario || ehGestor()) a.push(["escala", "Escala", "calendar"], ["horas", "Horas", "scale"]);
  if (ehGestor()) a.push(["validacoes", "Validações", "check"]);
  if (ehGestor()) a.push(["colaboradores", "Equipe", "users"]);   // gestor: só horário e pausas; RH: cadastro completo
  if (ehGestor()) a.push(["lojas", "Lojas", "store"]);
  if (ehRH()) a.push(["arquivos", "Arquivos", "list"]);
  return a;
}

let toastT = null;
function toast(msg) {
  let t = $("#toast"); if (!t) { t = document.createElement("div"); t.id = "toast"; t.className = "toast"; t.setAttribute("role", "status"); document.body.append(t); }
  t.textContent = msg; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => (t.hidden = true), 3200);
}

function render() {
  const app = $("#app");
  if (st.demoTela === "login") { app.innerHTML = telaLoginDemo(); return; }
  if (st.demoTela === "trocar") { app.innerHTML = telaTrocarSenha(true); return; }
  if (st.carregando) { app.innerHTML = `<div class="shell"><div class="carregando" role="status"><div><div class="spin" aria-hidden="true"></div>Carregando…</div></div></div>`; return; }
  if (!st.ctx) { app.innerHTML = telaLogin(); return; }
  if (st.ctx.precisaTrocarSenha) { app.innerHTML = telaTrocarSenha(false); return; }
  if (st.ctx.confirmarCpf) { app.innerHTML = telaConfirmarCpf(); return; }
  if (st.ctx.desligado) { app.innerHTML = telaDesligado(); return; }
  const tabs = abas();
  if (!tabs.some((t) => t[0] === st.tela)) { st.tela = tabs[0]?.[0] || "ponto"; trocarHash(st.tela); }
  const pend = st.vals.filter((v) => v.validacao === "pendente").length + atestadosParaDecidir().length + correcoesParaDecidir().length;
  const nome = st.ctx.funcionario?.nome || st.ctx.email || "Usuário";
  app.innerHTML = `
  <div class="shell">
    <header class="topbar">
      ${marca()}
      <div class="who">
        ${(st.ctx.vinculos || []).length > 1 ? `<span class="chip info" title="Empresa ativa">${esc(st.ctx.empresas.find((e) => e.id === st.ctx.funcionario?.empresa_id)?.razao_social || "")}</span>` : ""}
        <span class="chip plain">${esc(st.ctx.perfis?.length ? PERFIS[perfilMax()].nome : PAPEIS[papelMax()])}</span>
        <span class="who-name">${esc(nome)}</span>
        <button class="btn btn-ghost btn-sm" id="sair">Sair</button>
      </div>
    </header>
    ${api.demo ? `<div class="demo-bar"><b>Demonstração com dados fictícios.</b> Nada aqui é real nem fica salvo. <span class="muted">Troque de pessoa em “Sair”.</span></div>` : ""}
    ${semInternet() ? `<div class="net" role="alert"><b>Sem internet.</b> Nada pode ser registrado ou salvo agora.${st.tela === "ponto" ? "" : " " + esc(CONTINGENCIA)}</div>` : ""}
    <nav class="tabs" aria-label="Seções"><div class="tabs-in">
      ${tabs.map(([k, n, i]) => `<button class="tab" data-tab="${k}" ${st.tela === k ? 'aria-current="page"' : ""}>
        <span class="tab-ico">${icon(i)}${k === "validacoes" && pend ? `<span class="badge">${pend}</span>` : ""}</span>${n}</button>`).join("")}
    </div></nav>
    <main id="main">${conteudoDaTela()}</main>
  </div>`;
  tickRelogio();
}

/* ---------- Painel ---------- */
function abrirPainel(html) {
  pararCamera(); $("#overlay")?.remove();
  const o = document.createElement("div"); o.className = "overlay"; o.id = "overlay";
  o.innerHTML = `<div class="sheet" role="dialog" aria-modal="true">${html}</div>`;
  const h2 = o.querySelector(".sheet-head h2"); if (h2) { h2.id ||= "painel-titulo"; o.firstElementChild.setAttribute("aria-labelledby", h2.id); }
  document.body.append(o);
  const foco = o.querySelector("input:not([disabled]),select,button:not([disabled])"); foco?.focus();
}
// Fecha o painel; durante o envio de uma marcação só fecha quando o envio termina
function fecharPainel(forcar) {
  if (st.marc?.enviando && !forcar) return;
  pararCamera(); st.marc = null; $("#overlay")?.remove();
}

/* ---------- Relógio (hora do servidor) ---------- */
// A marcação sempre usa a hora do servidor. Aqui só se mostra a hora e se avisa quando não deu para sincronizar.
const DESVIO_AVISO_MS = 2 * 60000;
async function sincronizarRelogio() {
  const antes = Date.now();
  try { const s = await api.agora(); const ida = (Date.now() - antes) / 2; st.offset = s.getTime() + ida - Date.now(); st.relogioOk = true; }
  catch (_) { st.relogioOk = false; st.offset = 0; }
  st.relogioEm = Date.now();
}
// Situação do relógio para a tela: ok | desvio (aparelho diferente do servidor) | sem (não foi possível confirmar)
function estadoRelogio() {
  if (!st.relogioOk) return { tipo: "sem" };
  if (Math.abs(st.offset) > DESVIO_AVISO_MS) return { tipo: "desvio", min: Math.round(Math.abs(st.offset) / 60000), adiantado: st.offset < 0 };
  return { tipo: "ok" };
}
let relogioT = null;
function tickRelogio() {
  clearInterval(relogioT);
  const upd = () => { const el = $("#relogio"); if (!el) return; const d = new Date(Date.now() + st.offset);
    const t = d.toLocaleTimeString("pt-BR", { timeZone: TZ }); el.innerHTML = `${t.slice(0, 5)}<small>${t.slice(5)}</small>`;
    // Ressincroniza a cada 5 minutos enquanto a tela de ponto está aberta
    if (st.ctx && !semInternet() && Date.now() - st.relogioEm > 300000) { st.relogioEm = Date.now(); const era = estadoRelogio().tipo;
      sincronizarRelogio().then(() => { if (estadoRelogio().tipo !== era && st.tela === "ponto" && !st.marc) render(); }); } };
  upd(); relogioT = setInterval(upd, 1000);
}

/* ---------- GPS ---------- */
function lerGPS(alta = true) {
  return new Promise((res, rej) => {
    if (!navigator.geolocation) return rej(new Error("Este aparelho não informa localização."));
    navigator.geolocation.getCurrentPosition((p) => res({ lat: p.coords.latitude, lon: p.coords.longitude, acc: p.coords.accuracy }),
      (e) => rej(Object.assign(new Error(e.code === 1 ? "Permissão de localização negada." : e.code === 3 ? "O GPS demorou para responder." : "Não foi possível obter a localização."), { negado: e.code === 1 })),
      { enableHighAccuracy: alta, timeout: 15000, maximumAge: 0 });
  });
}
// Sem "forcar", só lê o GPS se a permissão já foi dada antes (a primeira vez é pedida na marcação, com explicação)
async function atualizarGPS(forcar) {
  if (api.demo || !st.ctx?.funcionario) return;
  if (!forcar) { try { if ((await navigator.permissions.query({ name: "geolocation" })).state !== "granted") return; } catch (_) { return; } }
  st.geoEstado = "buscando"; render();
  try { st.geo = await lerGPS(); st.geoEstado = "ok"; st.geoNegado = false; } catch (e) { st.geo = null; st.geoEstado = "erro"; st.geoMsg = e.message; st.geoNegado = !!e.negado; }
  render();
}

/* ---------- Carregamento ---------- */
// Cada área guarda a própria falha: a tela mostra "não foi possível carregar" em vez de uma lista vazia
const area = (nome, p) => p.then((v) => { delete st.falhas[nome]; return v; }).catch((e) => { st.falhas[nome] = traduzErro(e); });
async function carregar() {
  st.ctx = await api.contexto(st.empresaAtiva);
  try { const c = await api.cpfSituacao(); st.ctx.confirmarCpf = c?.precisa ? c : null; } catch (_) { st.ctx.confirmarCpf = null; }
  await sincronizarRelogio();
  if (st.ctx.desligado) return;
  if (!st.esp.mes) st.esp.mes = hojeISO().slice(0, 7);
  const tarefas = [area("regs", api.meusRegistros().then((r) => (st.regs = r))), api.motivos().then((m) => (st.motivos = m)).catch(() => {}),
    api.jornadas().then((j) => (st.jornadas = j)).catch(() => {})];
  if (ehGestor()) tarefas.push(area("vals", api.validacoes().then((v) => (st.vals = v))));
  if (ehGestor()) tarefas.push(area("cols", api.colaboradores().then((c) => (st.cols = c))));
  tarefas.push(api.agendaJornadas().then((a) => (st.agendaJ = a)).catch(() => {}));
  // Horário padrão da própria pessoa (migração 19): usado só no aviso antes de marcar
  if (st.ctx.funcionario) tarefas.push(api.horarioPadrao(st.ctx.funcionario.id).then((h) => (st.horarioPadrao = h)).catch(() => (st.horarioPadrao = null)));
  tarefas.push(area("acordos", api.instrumentos().then((i) => (st.instrumentos = i)).catch((e) => { st.instrumentos = []; throw e; })));
  if (ehGestor()) tarefas.push(area("ajustesVal", carregarCorrecoesVal()));
  await Promise.all(tarefas);
  await Promise.all([area("horas", carregarHoras()), area("escala", carregarEscala())]);
  if (ehRH()) conferirRegras();
}
async function carregarHoras() {
  const f = st.ctx.funcionario;
  const d = new Date(hojeISO() + "T12:00:00-03:00"); d.setDate(d.getDate() - 30);
  const [sd, ap, ls] = await Promise.all([api.saldos(), f ? api.apuracao(f.id, d.toLocaleDateString("sv-SE", { timeZone: TZ }), hojeISO()) : [], f ? api.lancamentos(f.id) : []]);
  st.saldos = sd; st.minhaAp = ap; st.meusLanc = ls;
  const [cal, at] = await Promise.all([api.calendario().catch(() => []), api.atestados().catch(() => [])]);
  st.calendario = cal; st.atestados = at;
}
async function recarregar(...quais) {
  for (const q of quais) {
    if (q === "regs") { st.regs = await api.meusRegistros(); delete st.falhas.regs; }
    if (q === "vals" && ehGestor()) { st.vals = await api.validacoes(); delete st.falhas.vals; }
    if (q === "cols" && ehGestor()) { st.cols = await api.colaboradores(); delete st.falhas.cols; st.agendaJ = await api.agendaJornadas().catch(() => []); }
    if (q === "horas") { await carregarHoras(); delete st.falhas.horas; }
    if (q === "escala") { await carregarEscala(); delete st.falhas.escala; }
    if (q === "ctx") st.ctx = await api.contexto(st.empresaAtiva);
    if (q === "ajustesVal" && ehGestor()) { await carregarCorrecoesVal(); delete st.falhas.ajustesVal; }
    if (q === "acordos") { st.instrumentos = await api.instrumentos(); delete st.falhas.acordos; }
    if (q === "espelho" && typeof carregarEspelho === "function") await carregarEspelho();
  }
}
// Botão "Tentar de novo" de uma área que falhou
async function recarregarArea(nome) {
  await area(nome, recarregar(nome)); render();
  if (st.falhas[nome]) toast("Ainda não foi possível carregar.");
}
// Pessoa com vínculo em mais de um CNPJ escolhe em qual está trabalhando agora
async function trocarVinculo(empresaId) {
  st.empresaAtiva = empresaId; st.carregando = true; render();
  try { await carregar(); } catch (e) { toast(traduzErro(e)); }
  st.carregando = false; render();
}
// As datas e limites de jornada são do banco (app_ponto_limite_semanal_min / app_ponto_max_dias_semana).
// O app usa uma cópia só para avisos; aqui confere se a cópia bate com o banco.
async function conferirRegras() {
  const datas = [hojeISO(), ...MARCOS_JORNADA.map(([d]) => d), ...MARCOS_JORNADA.map(([d]) => somaDias(d, -1))];
  try {
    const rs = await api.conferirRegras(datas);
    st.regrasDivergentes = rs.filter((r) => r.limite !== limiteSemanal(r.data) || r.max_dias !== maxDiasSemana(r.data)).map((r) => r.data);
  } catch (_) { st.regrasDivergentes = []; }
  if (st.regrasDivergentes.length && st.tela === "colaboradores") render();
}
// Correções pendentes da equipe (gestor/RH), com a marcação original de cada pedido de desconsiderar
async function carregarCorrecoesVal() {
  const aj = await api.ajustes({});
  const ids = aj.filter((a) => a.tipo_ajuste === "desconsideracao").map((a) => a.registro_id);
  const regs = ids.length ? await api.registrosPorIds(ids) : [];
  st.ajustesVal = aj.map((a) => { const r = regs.find((x) => x.id === a.registro_id); return r ? { ...a, registro_nsr: r.nsr, registro_marcado_em: r.marcado_em } : a; });
}

/* ---------- Permissão recusada: tentar de novo ----------
   Depois de um "Não permitir", vários navegadores (Safari/iPhone, app instalado) só perguntam de novo quando a
   página é aberta outra vez. Então "Tentar de novo" recarrega o app e retoma a marcação que estava sendo feita.
   Se o navegador marcou o site como bloqueado, recarregar não adianta: mostramos onde liberar. */
async function estadoPermissao(nome) {
  try { return (await navigator.permissions.query({ name: nome })).state; } catch (_) { return "desconhecido"; }
}
function recarregarRetomando(marc) {
  try { sessionStorage.setItem("yp_retomar", JSON.stringify({ tipo: marc?.tipo || null, motivo: marc?.motivo || null, t: Date.now() })); } catch (_) {}
  location.reload();
}
function retomadaPendente() {
  try { const v = JSON.parse(sessionStorage.getItem("yp_retomar") || "null"); sessionStorage.removeItem("yp_retomar");
    return v && Date.now() - v.t < 120000 ? v : null; } catch (_) { return null; }
}
const AJUDA_PERMISSAO = "No iPhone: Ajustes > Safari > Localização/Câmera > Perguntar (ou Permitir). No Android/Chrome: toque no cadeado ao lado do endereço > Permissões > Permitir. Depois toque em Recarregar.";
