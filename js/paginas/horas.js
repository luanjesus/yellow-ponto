"use strict";
/* ---------- Banco de horas ---------- */
function cartaoSaldo(sd, titulo) {
  if (!sd) return `<section class="card empty"><p>Saldo ainda não calculado.</p></section>`;
  const m = sd.saldo_min;
  return `<section class="card stack" style="gap:6px">
    <div class="eyebrow">${esc(titulo)}</div>
    <div class="saldo ${m > 0 ? "pos" : m < 0 ? "neg" : ""}">${m === 0 ? "0h00" : fmtMin(m)}</div>
    <p><b>${m < 0 ? "Horas devidas à empresa" : m > 0 ? "Horas a favor do colaborador" : "Banco de horas em dia"}</b></p>
    <p class="small muted">Desde ${fmtDataISO(sd.apurado_desde)}, até ontem · dias: ${fmtMin(sd.apurado_min)} · lançamentos do RH: ${fmtMin(sd.lancamentos_min)}</p>
    ${sd.faltas || sd.dias_incompletos ? `<div class="row" style="gap:6px">${sd.faltas ? `<span class="chip bad">${sd.faltas} ${sd.faltas === 1 ? "falta" : "faltas"}</span>` : ""}${sd.dias_incompletos ? `<span class="chip warn">${sd.dias_incompletos} ${sd.dias_incompletos === 1 ? "dia incompleto" : "dias incompletos"}</span>` : ""}</div>` : ""}
    ${sd.dias_incompletos ? `<p class="small muted">Dia incompleto (faltou marcar a saída, por exemplo) conta só os períodos fechados. Peça um ajuste para corrigir.</p>` : ""}
  </section>`;
}
function tabelaDias(ap) {
  const linhas = ap.slice().reverse();
  if (!linhas.length) return `<div class="empty"><p>Nenhum dia apurado ainda.</p></div>`;
  return `<div class="table-wrap"><table class="dias"><thead><tr><th>Dia</th><th class="r">Previsto</th><th class="r">Trabalhado</th><th class="r">Saldo</th></tr></thead><tbody>
    ${linhas.map((d) => { const sd = SIT_DIA[d.situacao] || SIT_DIA.ok; const dt = new Date(d.data + "T12:00:00-03:00");
      return `<tr><td><span class="num">${dt.toLocaleDateString("pt-BR", { timeZone: TZ, weekday: "short" }).replace(".", "")} ${fmtDataISO(d.data).slice(0, 5)}</span>
        ${["ok", "folga"].includes(d.situacao) ? "" : `<br><span class="chip ${sd.cls}" style="margin-top:4px">${sd.nome}</span>`}
        ${d.motivo_abono ? `<br><span class="small muted">${esc(d.motivo_abono)}</span>` : ""}</td>
      <td class="r num">${d.previsto_min ? fmtMin(d.previsto_min - (d.abonado_min || 0), false) : "—"}${d.abonado_min ? `<br><span class="small muted">abonado ${fmtMin(d.abonado_min, false)}</span>` : ""}</td>
      <td class="r num">${d.marcacoes && d.situacao !== "em_andamento" ? fmtMin(d.trabalhado_min, false) : "—"}${d.pausa_paga_min ? `<br><span class="small muted">pausa paga ${fmtMin(d.pausa_paga_min, false)}</span>` : ""}</td>
      <td class="r num ${d.saldo_min > 0 ? "pos" : d.saldo_min < 0 ? "neg" : ""}">${d.situacao === "em_andamento" ? "—" : d.saldo_min ? fmtMin(d.saldo_min) : "0h00"}</td></tr>`; }).join("")}
  </tbody></table></div>`;
}
function listaLanc(ls) {
  if (!ls.length) return `<p class="small muted">Nenhum lançamento do RH.</p>`;
  return `<div class="list">${ls.map((l) => `<div class="li"><span style="min-width:0"><span class="li-title">${esc(TIPOS_LANC[l.tipo]?.nome || l.tipo)}</span>
    <span class="li-meta"><span>${fmtDataISO(l.data)}</span><span>${esc(l.motivo)}</span></span></span>
    <span class="num ${l.minutos > 0 ? "pos" : "neg"}"><b>${fmtMin(l.minutos)}</b></span></div>`).join("")}</div>`;
}
function telaHoras() {
  const f = st.ctx.funcionario;
  const meu = f ? st.saldos.find((x) => x.funcionario_id === f.id) : null;
  const equipe = ehGestor() ? st.saldos.filter((x) => x.funcionario_id !== f?.id) : [];
  let html = `<div class="section-head"><div><h1>Banco de horas</h1><p class="muted small">${api.demo ? "Demonstração: valores simulados com dados fictícios." : "Valores calculados pelo banco (apuração oficial). O app só exibe."} Saldo = horas trabalhadas − jornada prevista, com a tolerância diária configurada, mais os lançamentos do RH.</p></div></div>
    ${falhaBox("horas", "Não foi possível carregar o banco de horas. Os valores abaixo podem estar desatualizados.")}`;
  const meusAt = f ? st.atestados.filter((a) => a.funcionario_id === f.id) : [];
  const proximos = st.calendario.filter((c) => c.data >= hojeISO()).slice(0, 4);
  html += `<div class="row" style="gap:8px">${f ? `<button class="btn" id="novo-atestado">${icon("plus")} Enviar atestado</button>` : ""}
    <button class="btn" id="ver-calendario">${icon("calendar")} Feriados e abonos</button></div>`;
  if (f) html += cartaoSaldo(meu, "Meu saldo") + `
    <section class="card"><div class="section-head"><h2>Meus dias</h2><span class="small muted">últimos 31 dias</span></div>${tabelaDias(st.minhaAp)}</section>
    ${st.meusLanc.length ? `<section class="card"><h2>Lançamentos do RH</h2>${listaLanc(st.meusLanc)}</section>` : ""}
    ${meusAt.length ? `<section class="card"><h2>Meus atestados</h2>${listaAtestados(meusAt, false)}</section>` : ""}`;
  if (proximos.length) html += `<section class="card"><div class="section-head"><h2>Próximos feriados e abonos</h2></div>${listaCalendario(proximos, false)}</section>`;
  if (equipe.length) {
    const dev = equipe.filter((x) => x.saldo_min < 0), fav = equipe.filter((x) => x.saldo_min > 0);
    const lista = (st.filtroBH === "devendo" ? dev : st.filtroBH === "favor" ? fav : equipe).slice().sort((a, b) => a.saldo_min - b.saldo_min);
    const loja = (id) => { const c = st.cols.find((x) => x.id === id); return st.ctx.locais.find((l) => l.id === c?.local_padrao_id)?.nome || ""; };
    html += `<div class="section-head" style="margin-top:8px"><div><h2>Equipe</h2></div>
      <div class="seg" role="group" aria-label="Filtro">${[["devendo", `Devendo (${dev.length})`], ["favor", `A favor (${fav.length})`], ["todos", "Todos"]].map(([k, n]) => `<button data-fbh="${k}" aria-pressed="${st.filtroBH === k}">${n}</button>`).join("")}</div></div>
    <div class="kpis">
      <div class="kpi"><span class="small muted">Devem à empresa</span><b class="num neg">${fmtMin(dev.reduce((s, x) => s + x.saldo_min, 0))}</b><span class="small muted">${dev.length} ${dev.length === 1 ? "pessoa" : "pessoas"}</span></div>
      <div class="kpi"><span class="small muted">A favor da equipe</span><b class="num pos">${fmtMin(fav.reduce((s, x) => s + x.saldo_min, 0))}</b><span class="small muted">${fav.length} ${fav.length === 1 ? "pessoa" : "pessoas"}</span></div>
      <div class="kpi"><span class="small muted">Faltas no período</span><b>${equipe.reduce((s, x) => s + x.faltas, 0)}</b><span class="small muted">${equipe.reduce((s, x) => s + x.dias_incompletos, 0)} dias incompletos</span></div>
    </div>
    <section class="card" style="padding-block:4px">${lista.length ? `<div class="list">${lista.map((x) => `
      <button class="li li-btn" data-extrato="${x.funcionario_id}"><span style="min-width:0"><span class="li-title">${esc(nomeCol(x.funcionario_id))}</span>
        <span class="li-meta"><span>${esc(loja(x.funcionario_id))}</span>${x.faltas ? `<span>${x.faltas} ${x.faltas === 1 ? "falta" : "faltas"}</span>` : ""}${x.dias_incompletos ? `<span>${x.dias_incompletos} incompleto${x.dias_incompletos > 1 ? "s" : ""}</span>` : ""}</span></span>
        <span class="num ${x.saldo_min > 0 ? "pos" : x.saldo_min < 0 ? "neg" : ""}"><b>${x.saldo_min ? fmtMin(x.saldo_min) : "0h00"}</b></span></button>`).join("")}</div>`
      : `<div class="empty"><p>${st.filtroBH === "devendo" ? "Ninguém está devendo horas." : "Ninguém nesta lista."}</p></div>`}</section>`;
  }
  return html;
}
async function abrirExtrato(id) {
  const sd = st.saldos.find((x) => x.funcionario_id === id);
  const ate = hojeISO(); const d = new Date(ate + "T12:00:00-03:00"); d.setDate(d.getDate() - 30);
  const de = d.toLocaleDateString("sv-SE", { timeZone: TZ });
  const [ap, ls] = await Promise.all([api.apuracao(id, de, ate), api.lancamentos(id)]);
  const col = st.cols.find((c) => c.id === id);
  const podeLancar = ehRH() && col && col.user_id !== st.ctx.user_id && st.ctx.perfis.some((p) => p.empresa_id === col.empresa_id && p.papel === "rh");
  abrirPainel(`<div class="sheet-head"><div><div class="eyebrow">Banco de horas</div><h2>${esc(nomeCol(id))}</h2></div>
    <button class="btn btn-ghost btn-sm" data-fechar aria-label="Fechar">${icon("x")}</button></div>
    ${cartaoSaldo(sd, "Saldo")}
    ${podeLancar ? `<button class="btn" data-atestado-para="${id}">${icon("plus")} Lançar atestado</button>` : ""}
    ${podeLancar ? `<details class="card"><summary><b>Lançar horas</b> <span class="small muted">crédito, débito, abono, pagamento ou desconto em folha</span></summary>
      <form class="form" id="form-lanc" data-id="${id}" novalidate style="margin-top:12px">
        <label class="field">Tipo<select id="l-tipo">${Object.entries(TIPOS_LANC).map(([k, t]) => `<option value="${k}">${t.nome}</option>`).join("")}</select>
          <span class="hint" id="l-tipo-desc">${esc(TIPOS_LANC.credito.desc)}</span></label>
        <div class="form-grid">
          <label class="field">Horas<input type="number" id="l-h" min="0" max="300" step="1" inputmode="numeric" value="0"></label>
          <label class="field">Minutos<input type="number" id="l-m" min="0" max="59" step="1" inputmode="numeric" value="0"></label>
        </div>
        <label class="field">Data de referência<input type="date" id="l-data" value="${hojeISO()}"></label>
        <label class="field">Motivo <span class="hint">fica registrado e não pode ser apagado</span><textarea id="l-motivo" placeholder="Ex.: inventário no domingo 30/11"></textarea></label>
        <div class="callout bad" id="l-erro" role="alert" hidden></div>
        <button class="btn btn-primary" type="submit">Lançar</button>
      </form></details>` : ""}
    <section class="stack" style="gap:8px"><h3>Dias (últimos 31)</h3>${tabelaDias(ap)}</section>
    <section class="stack" style="gap:8px"><h3>Lançamentos</h3>${listaLanc(ls)}</section>`);
}

function listaCalendario(lista, podeRemover) {
  if (!podeRemover) { // mesmo dia em várias lojas: uma linha só, com as lojas juntas
    const grupos = new Map();
    for (const c of lista) { const k = [c.data, c.tipo, c.nome, c.minutos_abonados ?? ""].join("|");
      const g = grupos.get(k); if (g) g.lojas.push(c.empresa_id); else grupos.set(k, { ...c, lojas: [c.empresa_id] }); }
    lista = [...grupos.values()].map((g) => ({ ...g, nomeLojas: g.lojas.includes(null) ? nomeLoja(null) : g.lojas.map(nomeLoja).join(", ") }));
  }
  return `<div class="list">${lista.map((c) => { const dt = new Date(c.data + "T12:00:00-03:00");
    return `<div class="li"><span style="min-width:0"><span class="li-title">${esc(c.nome)}</span>
      <span class="li-meta"><span class="num">${dt.toLocaleDateString("pt-BR", { timeZone: TZ, weekday: "short" }).replace(".", "")} ${fmtDataISO(c.data)}</span>
      <span>${c.tipo === "feriado" ? "Feriado" : "Abono"}${c.minutos_abonados ? ` de ${fmtMin(c.minutos_abonados, false)}` : " (dia inteiro)"}</span><span>${esc(c.nomeLojas ?? nomeLoja(c.empresa_id))}</span></span></span>
      ${podeRemover && c.empresa_id && st.ctx.perfis.some((p) => p.empresa_id === c.empresa_id && p.papel === "rh") ? `<button class="btn btn-sm btn-ghost btn-danger" data-remover-dia="${c.id}">Remover</button>` : ""}</div>`; }).join("")}</div>`;
}
function telaCalendario() {
  const rhEm = [...new Set(st.ctx.perfis.filter((p) => p.papel === "rh").map((p) => p.empresa_id))];
  const futuros = st.calendario.filter((c) => c.data >= hojeISO()), passados = st.calendario.filter((c) => c.data < hojeISO()).reverse();
  return `<div class="sheet-head"><div><div class="eyebrow">Calendário da empresa</div><h2>Feriados e abonos</h2></div>
    <button class="btn btn-ghost btn-sm" data-fechar aria-label="Fechar">${icon("x")}</button></div>
  <p class="small muted">Em feriado e dia abonado ninguém fica devendo horas. Quem trabalha em feriado ganha as horas como extra. Os feriados nacionais já estão cadastrados; inclua os do estado e da cidade.</p>
  ${rhEm.length ? `<details class="card"><summary><b>Incluir feriado ou abono</b></summary>
    <form class="form" id="form-dia" novalidate style="margin-top:12px">
      <div class="form-grid">
        <label class="field">Data<input type="date" id="d-data" value="${hojeISO()}"></label>
        <label class="field">Tipo<select id="d-tipo"><option value="feriado">Feriado (estadual ou municipal)</option><option value="abono">Abono do dia pela empresa</option></select></label>
      </div>
      <label class="field">Nome<input type="text" id="d-nome" placeholder="Ex.: Aniversário de Muriaé" autocomplete="off"></label>
      <div class="form-grid">
        <label class="field">Quanto abona<select id="d-quanto"><option value="">Dia inteiro</option><option value="parte">Parte do dia</option></select></label>
        <label class="field" id="d-horas-box" hidden>Horas abonadas<input type="number" id="d-horas" min="0.5" max="12" step="0.5" value="2"></label>
      </div>
      <fieldset class="field" style="border:0;padding:0;margin:0"><legend>Lojas</legend>
        <div class="stack" style="gap:4px">${rhEm.map((e) => `<label class="row small" style="gap:8px"><input type="checkbox" class="d-loja" value="${e}" checked> ${esc(nomeLoja(e))}</label>`).join("")}</div></fieldset>
      <div class="callout bad" id="d-erro" role="alert" hidden></div>
      <button class="btn btn-primary" type="submit">Salvar no calendário</button>
    </form></details>` : ""}
  <section class="stack" style="gap:8px"><h3>Próximos</h3>${futuros.length ? listaCalendario(futuros, true) : `<p class="small muted">Nada marcado.</p>`}</section>
  ${passados.length ? `<section class="stack" style="gap:8px"><h3>Últimos 60 dias</h3>${listaCalendario(passados, true)}</section>` : ""}`;
}
let arquivoAtestado = null;   // { blob, sha256, url, tipo, nome }
async function prepararArquivo(file) {
  if (file.type === "application/pdf") {
    if (file.size > 5 * 1024 * 1024) throw new Error("PDF maior que 5 MB.");
    const buf = await file.arrayBuffer();
    const sha256 = [...new Uint8Array(await crypto.subtle.digest("SHA-256", buf))].map((x) => x.toString(16).padStart(2, "0")).join("");
    return { blob: file, sha256, url: URL.createObjectURL(file), tipo: "application/pdf", nome: file.name };
  }
  const f = await prepararFoto(file); return { ...f, tipo: "image/jpeg", nome: "foto do atestado" };
}
function formAtestado(funcionarioId) {
  const para = funcionarioId && funcionarioId !== st.ctx.funcionario?.id ? nomeCol(funcionarioId) : null;
  return `<div class="sheet-head"><div><div class="eyebrow">Atestado médico</div><h2>${para ? `Lançar para ${esc(para)}` : "Enviar atestado"}</h2></div>
    <button class="btn btn-ghost btn-sm" data-fechar aria-label="Fechar">${icon("x")}</button></div>
  <p class="small muted">${para ? "Lançado por você, o atestado já entra aprovado." : "O Admin da loja confere e aprova. Depois de aprovado, as horas do atestado não ficam devendo."} Não é preciso informar o CID nem a doença.</p>
  <form class="form" id="form-atestado" data-func="${esc(funcionarioId || "")}" novalidate>
    <div class="form-grid">
      <label class="field">Primeiro dia<input type="date" id="a-ini" value="${hojeISO()}"></label>
      <label class="field">Último dia<input type="date" id="a-fim" value="${hojeISO()}"></label>
    </div>
    <div class="form-grid">
      <label class="field">Afastamento<select id="a-quanto"><option value="">Dia inteiro</option><option value="parte">Parte do dia (consulta, exame)</option></select></label>
      <label class="field" id="a-horas-box" hidden>Horas por dia<input type="number" id="a-horas" min="0.5" max="12" step="0.5" value="2"></label>
    </div>
    <label class="field">Observação <span class="hint">opcional; não escreva a doença nem o CID</span><input type="text" id="a-obs" placeholder="Ex.: consulta às 14 h" autocomplete="off"></label>
    <div class="field">Foto ou PDF do atestado ${para ? `<span class="hint">opcional</span>` : ""}
      <div id="a-arquivo-box" class="small muted">${arquivoAtestado ? (arquivoAtestado.tipo === "application/pdf" ? `PDF: ${esc(arquivoAtestado.nome)}` : `<img class="foto-mini" src="${arquivoAtestado.url}" alt="Foto do atestado">`) : "Nenhum arquivo ainda."}</div>
      <label class="btn file-btn" style="margin-top:6px">${icon("camera")} ${arquivoAtestado ? "Trocar arquivo" : "Fotografar ou escolher arquivo"}<input type="file" id="a-arquivo" accept="image/*,application/pdf"></label>
    </div>
    <div class="callout bad" id="a-erro" role="alert" hidden></div>
    <button class="btn btn-primary" type="submit">${para ? "Lançar atestado" : "Enviar para aprovação"}</button>
  </form>`;
}
