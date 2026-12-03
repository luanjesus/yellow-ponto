"use strict";
/* ---------- Meus registros ---------- */
function telaRegistros() {
  const cont = { pendentes: st.regs.filter((r) => statusMarc(r) === "pendente").length, fora: st.regs.filter(foraDoPadrao).length };
  const filtro = { todas: () => true, pendentes: (r) => statusMarc(r) === "pendente", fora: foraDoPadrao }[st.filtroReg] || (() => true);
  const porDia = {};
  for (const r of st.regs.filter(filtro)) (porDia[diaChave(r.marcado_em)] ||= []).push(r);
  const dias = Object.keys(porDia).sort().reverse();
  return `<div class="section-head"><div><h1>Meus registros</h1><p class="muted small">Toque em uma marcação para ver o comprovante.</p></div></div>
  ${falhaBox("regs", "Não foi possível carregar suas marcações.")}
  <div class="seg" role="group" aria-label="Filtro">${[["todas", "Todas"], ["pendentes", `Pendentes (${cont.pendentes})`], ["fora", `Fora do padrão (${cont.fora})`]]
    .map(([k, n]) => `<button data-freg="${k}" aria-pressed="${st.filtroReg === k}">${n}</button>`).join("")}</div>
  <div class="legenda"><span><span class="chip ok">Válida</span> conta normalmente</span><span><span class="chip warn">Pendente</span> vale, aguarda o gestor</span><span><span class="chip bad">Rejeitada</span> o gestor recusou</span></div>
  <section class="card" style="padding-top:4px">
    ${dias.length ? dias.map((d) => `<div class="day-head">${esc(fmtDataLonga(d + "T12:00:00-03:00"))}</div>
      <div class="list">${porDia[d].slice().reverse().map((r) => linhaRegistro(r)).join("")}</div>`).join("")
    : `<div class="empty"><p>${st.falhas.regs ? "Sem dados para mostrar." : st.filtroReg === "todas" ? "Você ainda não tem marcações." : "Nenhuma marcação neste filtro."}</p></div>`}
  </section>`;
}
function linhaRegistro(r) {
  const sit = SITUACOES[r.situacao_geo] || SITUACOES.sem_geolocalizacao;
  const v = r.validacao;
  const emp = (st.ctx.vinculos || []).length > 1 ? st.ctx.empresas.find((e) => e.id === r.empresa_id) : null;
  return `<button class="li li-btn" data-comprovante="${r.id}">
    <span style="min-width:0"><span class="li-title"><span class="mono">${fmtHora(r.marcado_em)}</span> · ${esc(TIPOS[r.tipo]?.nome || r.tipo)}${r.motivo_pausa ? ` <span class="muted">(${esc(motivoNome(r.motivo_pausa))})</span>` : ""}</span>
      <span class="li-meta"><span class="mono">NSR ${nsr9(r.nsr)}</span><span class="chip ${sit.cls}">${esc(sit.nome)}</span>${emp ? `<span>${esc(emp.razao_social)}</span>` : ""}${v?.motivo && v.decisao === "rejeitado" ? `<span>Motivo: ${esc(v.motivo)}</span>` : ""}</span></span>
    <span class="row" style="justify-content:end">${chipStatus(r)}</span></button>`;
}
