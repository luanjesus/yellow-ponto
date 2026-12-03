"use strict";
/* ---------- Escala ---------- */
function previstoJornada(f, d) { const j = jornadaPorId(jornadaEm(f, d, st.agendaJ)); return j ? j.dias[diaSemana(d)] : 0; }
function previstoDia(f, d) { const e = escalaDe(f.id, d); return e ? minutosEscala(e) : previstoJornada(f, d); }
function feriadoDe(f, d) { return st.calendario.find((c) => c.data === d && c.empresa_id === f.empresa_id) || st.calendario.find((c) => c.data === d && !c.empresa_id); }
const podeEditarEscala = (f) => (st.ctx.perfis || []).some((p) => p.empresa_id === f.empresa_id && ["gestor", "rh"].includes(p.papel));
function pessoasEscala() {
  const lista = ehGestor() ? st.cols.filter((f) => ativo(f) && podeEditarEscala(f)) : [];
  const eu = st.ctx.funcionario; if (eu && !lista.some((f) => f.id === eu.id)) lista.push(eu);
  return lista.sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
}
// Alertas da semana com a regra vigente; o que só passa por acordo/convenção aparece como "autorizado"
function alertasSemana(f, seg) {
  const out = []; let total = 0, folgas = 0, fimAnt = null;
  const R = (d, r) => regraVigente(f.empresa_id, d, r);
  const chk = (alerta, autorizado, txtA, txtOk, ref) => { if (alerta) out.push({ txt: txtA, aut: false }); else if (autorizado) out.push({ txt: txtOk, aut: true, ref }); };
  for (let i = 0; i < 7; i++) {
    const d = somaDias(seg, i); const e = escalaDe(f.id, d); const min = previstoDia(f, d); total += min; if (!min) folgas++;
    if (e && !e.folga) {
      const alm = e.almoco_inicio ? minDeHora(e.almoco_fim) - minDeHora(e.almoco_inicio) : 0;
      let r = R(d, "jornada_diaria_max_min");
      chk(min > r.valor, min > r.base, `${nomeDia(d)}: mais de ${fmtMin(r.valor, false)} de trabalho`, `${nomeDia(d)}: ${fmtMin(min, false)} de trabalho`, r.ref);
      r = R(d, "intervalo_min_min");
      if (min > 360) chk(alm < r.valor, alm < r.base, `${nomeDia(d)}: intervalo de ${alm} min, menor que ${r.valor} min${r.ref ? "" : " (só com acordo coletivo)"}`, `${nomeDia(d)}: intervalo de ${alm} min`, r.ref);
      r = R(d, "interjornada_min_min");
      if (fimAnt != null) { const desc = 1440 - fimAnt + minDeHora(e.inicio);
        chk(desc < r.valor, desc < r.base, `${nomeDia(d)}: menos de ${fmtMin(r.valor, false)} de descanso desde a saída anterior`, `${nomeDia(d)}: ${fmtMin(desc, false)} de descanso`, r.ref); }
      fimAnt = minDeHora(e.fim);
    } else fimAnt = null;
  }
  let r = R(seg, "limite_semanal_min");
  chk(total > r.valor, total > r.base, `Semana com ${fmtMin(total, false)}: passa de ${fmtMin(r.valor, false)}`, `Semana com ${fmtMin(total, false)}`, r.ref);
  r = R(seg, "max_dias_semana"); const dias = 7 - folgas;
  chk(dias > r.valor, dias > r.base, `Só ${folgas} folga${folgas === 1 ? "" : "s"} na semana (mínimo ${7 - r.valor})`, `${dias} dias de trabalho na semana`, r.ref);
  return out;
}
// Lista de alertas para a tela: alertas em amarelo, exceções autorizadas com a referência do instrumento
function htmlAlertas(al) {
  const a = al.filter((x) => !x.aut), ok = al.filter((x) => x.aut);
  return (a.length ? `<div class="callout warn">${a.map((x) => esc(x.txt)).join("<br>")}<br><span class="small">Alertas informativos para montar a escala. A apuração oficial é feita pelo banco.</span></div>` : "")
    + (ok.length ? `<div class="callout info">${ok.map((x) => `${esc(x.txt)}: <b>autorizado</b> <span class="small">(${esc(x.ref)})</span>`).join("<br>")}</div>` : "");
}
function telaEscala() {
  const pessoas = pessoasEscala();
  if (!pessoas.length) return falhaBox("cols", "Não foi possível carregar a equipe.") + `<div class="card empty"><p>Nenhum colaborador para mostrar.</p></div>`;
  if (!pessoas.some((p) => p.id === st.escPessoa)) st.escPessoa = st.ctx.funcionario && pessoas.some((p) => p.id === st.ctx.funcionario.id) ? st.ctx.funcionario.id : pessoas[0].id;
  const gestor = pessoas.some(podeEditarEscala);
  if (st.escModo === "loja" && !gestor) st.escModo = "semana";
  const modos = [["semana", "Semana"], ["mes", "Mês"]]; if (gestor) modos.push(["loja", "Equipe"]);
  const lojas = [...new Set(pessoas.map((p) => p.local_padrao_id))].map((id) => st.ctx.locais.find((l) => l.id === id)).filter(Boolean);
  return `<div class="section-head"><div><h1>Escala</h1><p class="muted small">Entrada, saída e almoço de cada dia.${gestor ? " Toque num dia para mudar." : ""}</p></div>
      ${gestor ? `<button class="btn" id="gerar-escala">${icon("calendar")} Gerar pela jornada</button>` : ""}</div>
    <div class="row"><div class="seg" role="group" aria-label="Visão">${modos.map(([k, n]) => `<button data-esc-modo="${k}" aria-pressed="${st.escModo === k}">${n}</button>`).join("")}</div>
      ${st.escModo !== "loja" && pessoas.length > 1 ? `<select id="esc-pessoa" class="grow" style="min-width:170px" aria-label="Colaborador">${pessoas.map((p) => `<option value="${p.id}" ${p.id === st.escPessoa ? "selected" : ""}>${esc(p.nome)}</option>`).join("")}</select>` : ""}
      ${st.escModo === "loja" && lojas.length > 1 ? `<select id="esc-loja" class="grow" style="min-width:170px" aria-label="Loja"><option value="">Todas as lojas</option>${lojas.map((l) => `<option value="${l.id}" ${l.id === st.escLoja ? "selected" : ""}>${esc(l.nome)}</option>`).join("")}</select>` : ""}</div>
    ${falhaBox("escala", "Não foi possível carregar a escala. Os dias abaixo podem estar sem horário.")}
    ${st.escModo === "mes" ? escalaMes(pessoas) : st.escModo === "loja" ? escalaEquipe(pessoas) : escalaSemana(pessoas)}`;
}
function navSemana() {
  const seg = st.escSemana;
  return `<div class="row" style="justify-content:space-between"><button class="btn btn-sm" data-esc-sem="-7" aria-label="Semana anterior">‹</button>
    <span class="row" style="gap:8px"><b class="num">${fmtDataISO(seg).slice(0, 5)} a ${fmtDataISO(somaDias(seg, 6)).slice(0, 5)}</b>${seg !== segundaDe(hojeISO()) ? `<button class="btn btn-sm btn-ghost" data-esc-sem="0">Esta semana</button>` : ""}</span>
    <button class="btn btn-sm" data-esc-sem="7" aria-label="Próxima semana">›</button></div>`;
}
function textoEscala(f, d, curto) {
  const e = escalaDe(f.id, d);
  if (e?.folga || (!e && !previstoJornada(f, d))) return curto ? "Folga" : `<span><span class="chip plain">Folga</span></span>`;
  if (!e) return curto ? "—" : `<span class="small muted">Sem horário definido · jornada de ${fmtMin(previstoJornada(f, d), false)}</span>`;
  if (curto) return `${hhmm(e.inicio)}<br>${hhmm(e.fim)}`;
  return `<span class="num"><b>${hhmm(e.inicio)} – ${hhmm(e.fim)}</b></span>${e.almoco_inicio ? `<span class="small muted num">Almoço ${hhmm(e.almoco_inicio)} – ${hhmm(e.almoco_fim)}</span>` : ""}`;
}
function escalaSemana(pessoas) {
  const f = pessoas.find((p) => p.id === st.escPessoa); const seg = st.escSemana;
  const dias = [...Array(7)].map((_, i) => somaDias(seg, i));
  const total = dias.reduce((a, d) => a + previstoDia(f, d), 0);
  const al = podeEditarEscala(f) ? alertasSemana(f, seg) : [];
  const jor = jornadaPorId(jornadaEm(f, seg, st.agendaJ));
  return `<section class="card stack" style="gap:10px">${navSemana()}
    ${jor ? `<p class="small"><span class="muted">Jornada vigente:</span> <b>${esc(jor.nome)}</b></p>` : ""}
    <div class="list">${dias.map((d) => { const fer = feriadoDe(f, d); const e = escalaDe(f.id, d); const hoje = d === hojeISO(); const tot = previstoDia(f, d);
      return `<button class="li li-btn" data-esc-dia="${f.id}|${d}" ${hoje ? 'style="background:var(--accent-soft)"' : ""}>
        <span style="min-width:0;display:flex;flex-direction:column;gap:3px"><span class="li-title">${nomeDia(d, true)}, ${fmtDataISO(d).slice(0, 5)}${hoje ? " · hoje" : ""}</span>
          ${textoEscala(f, d)}${fer ? `<span><span class="chip warn">${fer.tipo === "feriado" ? "Feriado" : "Abono"}: ${esc(fer.nome)}</span></span>` : ""}${e?.observacao ? `<span class="small muted">${esc(e.observacao)}</span>` : ""}</span>
        <span class="num small muted">${tot ? fmtMin(tot, false) : ""}</span></button>`; }).join("")}</div>
    <div class="row" style="justify-content:space-between"><span class="small muted">Previsto na semana <span class="info-tag">informativo</span></span><b class="num">${fmtMin(total, false)}</b></div>
    ${htmlAlertas(al)}
    ${podeEditarEscala(f) ? `<div class="row"><button class="btn btn-sm" data-conferir-escala="${f.id}|${seg}">${icon("check")} Conferir no servidor</button></div><div id="conf-escala" class="stack" style="gap:6px"></div>` : ""}</section>`;
}
function escalaMes(pessoas) {
  const f = pessoas.find((p) => p.id === st.escPessoa); const prim = `${st.escMes}-01`; const ult = ultimoDoMes(st.escMes);
  const cells = []; for (let d = segundaDe(prim); d <= ult || diaSemana(d) !== 1; d = somaDias(d, 1)) cells.push(d);
  const nomeMes = new Date(prim + "T12:00:00-03:00").toLocaleDateString("pt-BR", { timeZone: TZ, month: "long", year: "numeric" });
  const total = cells.filter((d) => d.slice(0, 7) === st.escMes).reduce((a, d) => a + previstoDia(f, d), 0);
  return `<section class="card stack" style="gap:10px">
    <div class="row" style="justify-content:space-between"><button class="btn btn-sm" data-esc-mes="-1" aria-label="Mês anterior">‹</button>
      <b>${cap1(nomeMes)}</b><button class="btn btn-sm" data-esc-mes="1" aria-label="Próximo mês">›</button></div>
    <div class="cal">${["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"].map((n) => `<div class="cal-h">${n}</div>`).join("")}
      ${cells.map((d) => { const fora = d.slice(0, 7) !== st.escMes; const folga = !previstoDia(f, d);
        const cls = `cal-d${fora ? " fora" : ""}${d === hojeISO() ? " hoje" : ""}${folga ? " folga" : ""}${feriadoDe(f, d) ? " feriado" : ""}`;
        return fora ? `<div class="${cls}"></div>` : `<button class="${cls}" data-esc-dia="${f.id}|${d}" aria-label="${fmtDataISO(d)}"><span class="cal-n">${Number(d.slice(8))}</span><span class="cal-t">${textoEscala(f, d, true)}</span></button>`; }).join("")}</div>
    <div class="row" style="justify-content:space-between"><span class="small muted">Previsto no mês <span class="info-tag">informativo</span></span><b class="num">${fmtMin(total, false)}</b></div>
    <div class="legenda"><span>“—” dia sem horário definido (vale a jornada)</span><span>Fundo cinza: folga</span><span>Borda amarela: feriado ou abono</span><span>Toque no dia para ver detalhes</span></div></section>`;
}
function escalaEquipe(pessoas) {
  const seg = st.escSemana; const dias = [...Array(7)].map((_, i) => somaDias(seg, i));
  const ps = pessoas.filter((p) => podeEditarEscala(p) && (!st.escLoja || p.local_padrao_id === st.escLoja));
  const alertas = ps.map((p) => [p, alertasSemana(p, seg).filter((x) => !x.aut)]).filter(([, a]) => a.length);
  return `<section class="card stack" style="gap:10px">${navSemana()}
    ${alertas.length ? `<div class="callout warn stack" style="gap:6px">${alertas.map(([p, a]) => `<span><b>${esc(p.nome)}</b>: ${a.map((x) => esc(x.txt)).join("; ")}</span>`).join("")}<span class="small">Alertas informativos. A apuração oficial é feita pelo banco.</span></div>` : ps.length ? `<p class="small"><span class="chip ok">Semana sem alertas</span></p>` : ""}
    ${dias.map((d) => { const trab = ps.filter((p) => previstoDia(p, d)).sort((a, b) => (hhmm(escalaDe(a.id, d)?.inicio) || "99").localeCompare(hhmm(escalaDe(b.id, d)?.inicio) || "99"));
      const folga = ps.filter((p) => !previstoDia(p, d)); const fer = ps[0] && feriadoDe(ps[0], d);
      return `<div class="stack" style="gap:4px;border-top:1px solid var(--line);padding-top:10px">
        <div class="row" style="justify-content:space-between"><b>${nomeDia(d, true)}, ${fmtDataISO(d).slice(0, 5)}${d === hojeISO() ? " · hoje" : ""}</b>${fer ? `<span class="chip warn">${esc(fer.nome)}</span>` : ""}</div>
        ${trab.map((p) => { const e = escalaDe(p.id, d); return `<button class="li li-btn" style="padding:6px 4px" data-esc-dia="${p.id}|${d}"><span class="li-title">${esc(p.nome)}</span>
          <span class="num small">${e ? `${hhmm(e.inicio)} – ${hhmm(e.fim)}${e.almoco_inicio ? ` <span class="muted">· almoço ${hhmm(e.almoco_inicio)}</span>` : ""}` : `<span class="muted">${fmtMin(previstoJornada(p, d), false)} (sem horário)</span>`}</span></button>`; }).join("") || `<p class="small muted">Ninguém escalado.</p>`}
        ${folga.length ? `<p class="small muted">Folga: ${folga.map((p) => esc(p.nome)).join(", ")}</p>` : ""}</div>`; }).join("")}
  </section>`;
}
function telaDiaEscala(fid, d) {
  const f = pessoasEscala().find((p) => p.id === fid); const e = escalaDe(fid, d); const edit = podeEditarEscala(f) && d >= hojeISO();
  const prev = previstoJornada(f, d); const fer = feriadoDe(f, d);
  const base = e || (prev ? planoDia(prev, "09:00", "12:00", 60) : planoDia(0)) || planoDia(0);
  const folga = e ? e.folga : !prev;
  const head = `<div class="sheet-head"><div><div class="eyebrow">${esc(f.nome)}</div><h2>${nomeDia(d, true)}, ${fmtDataISO(d)}</h2></div>
    <button class="btn btn-ghost btn-sm" data-fechar aria-label="Fechar">${icon("x")}</button></div>
    ${avisoDiaEditavel(f, d, fer)}`;
  if (!edit) return head + `<div class="card stack" style="gap:6px">${textoEscala(f, d)}${e?.observacao ? `<p class="small muted">${esc(e.observacao)}</p>` : ""}
    <p class="small muted">${d < hojeISO() ? "Dia que já passou." : "Só Admin loja, Admin ou Super admin mudam a escala."}</p></div>`;
  return head + `<form class="form" id="form-escala" data-f="${fid}" data-d="${d}" novalidate>
    <div class="seg" role="group" aria-label="Tipo do dia"><button type="button" data-e-tipo="trabalho" aria-pressed="${!folga}">Trabalho</button><button type="button" data-e-tipo="folga" aria-pressed="${folga}">Folga</button></div>
    <input type="hidden" id="e-folga" value="${folga ? "1" : ""}">
    <div class="stack" id="e-horas" style="gap:12px" ${folga ? "hidden" : ""}>
      <div class="form-grid"><label class="field">Entrada<input type="time" id="e-ini" value="${hhmm(base.inicio) || "09:00"}"></label>
        <label class="field">Saída<input type="time" id="e-fim" value="${hhmm(base.fim) || "18:00"}"></label></div>
      <div class="form-grid"><label class="field">Início do almoço <span class="hint">vazio = sem almoço</span><input type="time" id="e-ai" value="${hhmm(base.almoco_inicio)}"></label>
        <label class="field">Volta do almoço<input type="time" id="e-af" value="${hhmm(base.almoco_fim)}"></label></div>
      <p class="small" id="e-total"></p>
    </div>
    <label class="field">Observação <span class="hint">opcional</span><input type="text" id="e-obs" maxlength="200" value="${esc(e?.observacao || "")}" placeholder="Ex.: inventário, troca de folga com Ana" autocomplete="off"></label>
    ${!e ? `<p class="small muted">Sem horário salvo: hoje vale a jornada${prev ? ` de ${fmtMin(prev, false)}` : " (folga)"}.</p>` : ""}
    <div class="callout bad" id="e-erro" role="alert" hidden></div>
    <button class="btn btn-primary" type="submit">Salvar dia</button>
  </form>`;
}
function textoAviso(fer) {
  return fer.tipo === "feriado"
    ? `Feriado: ${esc(fer.nome)}${fer.minutos_abonados ? ` (abona ${fmtMin(fer.minutos_abonados, false)})` : ". Quem trabalhar ganha as horas como extra."}`
    : `Abono: ${esc(fer.nome)}${fer.minutos_abonados ? ` (${fmtMin(fer.minutos_abonados, false)} abonadas)` : " (dia inteiro)"}`;
}
// Aviso de feriado/abono do dia; o Admin da loja edita ali mesmo (vale para a loja inteira)
function avisoDiaEditavel(f, d, fer) {
  const pode = ehRHda(f.empresa_id) && d >= hojeISO();
  if (!fer && !pode) return "";
  const form = !pode ? "" : `<form class="stack" id="form-aviso-dia" data-emp="${f.empresa_id}" data-d="${d}" data-f="${f.id}" hidden style="gap:10px;margin-top:10px" novalidate>
      <div class="form-grid"><label class="field">Tipo<select id="av-tipo"><option value="feriado" ${fer?.tipo === "feriado" ? "selected" : ""}>Feriado</option><option value="abono" ${fer?.tipo === "abono" ? "selected" : ""}>Abono do dia</option></select></label>
        <label class="field">Quanto abona<select id="av-quanto"><option value="">Dia inteiro</option><option value="parte" ${fer?.minutos_abonados ? "selected" : ""}>Parte do dia</option></select></label></div>
      <label class="field" id="av-horas-box" ${fer?.minutos_abonados ? "" : "hidden"}>Horas abonadas<input type="number" id="av-horas" min="0.5" max="12" step="0.5" value="${fer?.minutos_abonados ? fer.minutos_abonados / 60 : 2}"></label>
      <label class="field">Texto do aviso<input type="text" id="av-nome" value="${esc(fer?.nome || "")}" maxlength="80" placeholder="Ex.: Véspera de Natal: saída 2 h mais cedo" autocomplete="off"></label>
      <p class="small muted">Vale para ${esc(nomeLoja(f.empresa_id))} inteira${fer && !fer.empresa_id ? ". O feriado nacional continua valendo nas outras lojas" : ""}.</p>
      <div class="callout bad" id="av-erro" role="alert" hidden></div>
      <div class="row"><button class="btn btn-primary" type="submit">Salvar aviso</button>
        ${fer?.empresa_id ? `<button class="btn btn-ghost btn-danger" type="button" data-remover-aviso="${fer.id}" data-f="${f.id}" data-d="${d}">Remover</button>` : ""}</div>
    </form>`;
  if (!fer) return `<div><button class="btn btn-sm btn-ghost" id="av-abrir">${icon("plus")} Marcar feriado ou abono neste dia</button>${form}</div>`;
  return `<div class="callout warn"><div class="row" style="justify-content:space-between;align-items:start;flex-wrap:nowrap"><span>${textoAviso(fer)}</span>
      ${pode ? `<button class="btn btn-sm" id="av-abrir">Editar</button>` : ""}</div>${form}</div>`;
}
function atualizarTotalEscala() {
  const box = $("#e-total"); if (!box) return;
  const ini = $("#e-ini").value, fim = $("#e-fim").value, ai = $("#e-ai").value, af = $("#e-af").value;
  if (!ini || !fim || fim <= ini) { box.textContent = "A saída precisa ser depois da entrada, no mesmo dia."; return; }
  const alm = ai && af && af > ai ? minDeHora(af) - minDeHora(ai) : 0; const tot = minDeHora(fim) - minDeHora(ini) - alm;
  box.innerHTML = `Trabalho: <b class="num">${fmtMin(tot, false)}</b>${alm ? ` · almoço de ${fmtMin(alm, false)}` : ""}${tot > 360 && alm < 60 ? ` <span class="chip warn">almoço menor que 1 h</span>` : ""}${tot > 600 ? ` <span class="chip bad">mais de 10 h</span>` : ""}`;
}
function telaGerarEscala() {
  const ps = pessoasEscala().filter(podeEditarEscala);
  const de = [hojeISO(), `${st.escMes}-01`].sort().pop(); const ate = ultimoDoMes(st.escMes);
  return `<div class="sheet-head"><div><div class="eyebrow">Escala</div><h2>Gerar pela jornada</h2></div>
    <button class="btn btn-ghost btn-sm" data-fechar aria-label="Fechar">${icon("x")}</button></div>
  <p class="small muted">Monta os dias pela jornada de cada pessoa: dia de 0 h e feriado vira folga, e quem passa de 6 h ganha o almoço. Depois você ajusta dia a dia.</p>
  <form class="form" id="form-gerar-escala" novalidate>
    <div class="form-grid"><label class="field">De<input type="date" id="g-de" value="${de}" min="${hojeISO()}"></label><label class="field">Até<input type="date" id="g-ate" value="${ate}" min="${hojeISO()}"></label></div>
    <div class="form-grid"><label class="field">Entrada<input type="time" id="g-ini" value="09:00"></label><label class="field">Início do almoço<input type="time" id="g-ai" value="12:00"></label></div>
    <label class="field">Duração do almoço<select id="g-min"><option value="60">1 h</option><option value="90">1h30</option><option value="120">2 h</option><option value="30">30 min (só com acordo coletivo)</option></select></label>
    <fieldset class="stack" style="gap:6px;border:0;padding:0;margin:0"><legend class="small"><b>Quem</b></legend>
      <div class="list">${ps.map((f) => `<label class="li" style="cursor:pointer;grid-template-columns:auto 1fr"><input type="checkbox" name="g-pessoa" value="${f.id}" checked><span class="li-title">${esc(f.nome)}</span></label>`).join("")}</div></fieldset>
    <label class="switch" for="g-sob"><span><b>Refazer dias que já têm horário</b><br><span class="small muted">Desligado, só preenche os dias vazios.</span></span><input type="checkbox" id="g-sob"></label>
    <div class="callout bad" id="g-erro" role="alert" hidden></div>
    <button class="btn btn-primary" type="submit">Gerar escala</button>
  </form>`;
}
