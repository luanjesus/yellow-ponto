"use strict";
/* =====================================================================
   Comum: datas, escala, jornada e regras de jornada (ACT/CCT)
   Usado por várias páginas e pelo modo demonstração. Carregado sempre pelo index.html.
   ===================================================================== */
const hhmm = (t) => (t || "").slice(0, 5);
const minDeHora = (t) => { const [h, m] = hhmm(t).split(":").map(Number); return h * 60 + m; };
const deMin = (m) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
function minutosEscala(e) {
  if (!e || e.folga) return 0;
  return minDeHora(e.fim) - minDeHora(e.inicio) - (e.almoco_inicio ? minDeHora(e.almoco_fim) - minDeHora(e.almoco_inicio) : 0);
}
const somaDias = (iso, n) => { const d = new Date(iso + "T12:00:00-03:00"); d.setDate(d.getDate() + n); return d.toLocaleDateString("sv-SE", { timeZone: TZ }); };
const diaSemana = (iso) => new Date(iso + "T12:00:00-03:00").getDay();
const segundaDe = (iso) => somaDias(iso, -((diaSemana(iso) + 6) % 7));
const cap1 = (t) => t.charAt(0).toUpperCase() + t.slice(1);
const nomeDia = (iso, longo) => cap1(new Date(iso + "T12:00:00-03:00").toLocaleDateString("pt-BR", { timeZone: TZ, weekday: longo ? "long" : "short" }).replace(".", ""));
const ultimoDoMes = (ym) => { const [y, m] = ym.split("-").map(Number); return somaDias(`${m === 12 ? y + 1 : y}-${String(m === 12 ? 1 : m + 1).padStart(2, "0")}-01`, -1); };
// Mesma regra da função app_ponto_gerar_escala: almoço quando passa de 6 h, pausa de 15 min entre 4 h e 6 h
function planoDia(min, ini, ai, almMin) {
  if (!min) return { folga: true, inicio: null, fim: null, almoco_inicio: null, almoco_fim: null };
  const pausa = min > 360 ? almMin : min > 240 ? 15 : 0; const i = minDeHora(ini);
  if (i + min + pausa > 1439) return null;
  let a = pausa === 0 ? null : pausa === 15 || !ai ? i + Math.floor(min / 2) : minDeHora(ai);
  if (a != null && (a < i || a + pausa > i + min + pausa)) a = i + Math.floor(min / 2);
  return { folga: false, inicio: deMin(i), fim: deMin(i + min + pausa), almoco_inicio: a == null ? null : deMin(a), almoco_fim: a == null ? null : deMin(a + pausa) };
}
function escalaDe(fid, d) { return st.escalas.find((e) => e.funcionario_id === fid && e.data === d); }
function escalaHojeTxt(f) {
  const d = hojeISO(); const e = escalaDe(f.id, d);
  if (e?.folga) return `<div class="esc-hoje"><span class="chip plain">Hoje é sua folga</span></div>`;
  if (e) return `<div class="esc-hoje">${icon("calendar")}<span>Escala de hoje: <b class="num">${hhmm(e.inicio)} – ${hhmm(e.fim)}</b>${e.almoco_inicio ? ` · almoço <span class="num">${hhmm(e.almoco_inicio)} – ${hhmm(e.almoco_fim)}</span>` : ""}</span></div>`;
  return "";
}
async function carregarEscala() {
  if (!st.escMes) st.escMes = hojeISO().slice(0, 7);
  if (!st.escSemana) st.escSemana = segundaDe(hojeISO());
  const de = [segundaDe(`${st.escMes}-01`), st.escSemana, hojeISO()].sort()[0];
  const ate = [somaDias(ultimoDoMes(st.escMes), 7), somaDias(st.escSemana, 6), hojeISO()].sort().pop();
  st.escalas = await api.escalas(de, ate);
}
const ehRHda = (empresaId) => (st.ctx.perfis || []).some((p) => p.empresa_id === empresaId && p.papel === "rh");

const ativo = (f) => !f.data_desligamento || f.data_desligamento >= hojeISO();
/* ---------- Transição da jornada (EC 141/2026) ---------- */
// 44h até 15/12/2026, 42h até 15/12/2027, 40h depois; 2 folgas por semana a partir de 16/12/2026
const MARCOS_JORNADA = [["2026-12-16", "42 h por semana e 2 folgas"], ["2027-12-16", "40 h por semana"]];
function limiteSemanal(d) { return d < "2026-12-16" ? 2640 : d < "2027-12-16" ? 2520 : 2400; }
function maxDiasSemana(d) { return d < "2026-12-16" ? 6 : 5; }
function comCarga(j) { return { ...j, carga_semanal_min: j.dias.reduce((a, b) => a + b, 0), dias_semana: j.dias.filter((x) => x > 0).length }; }
// Com empresa: usa a regra vigente (acordo/convenção pode autorizar outro limite)
function problemaJornada(j, d, empresaId, lista) {
  if (!j) return null;
  const lim = empresaId ? regraVigente(empresaId, d, "limite_semanal_min", lista) : { valor: limiteSemanal(d) };
  const dias = empresaId ? regraVigente(empresaId, d, "max_dias_semana", lista) : { valor: maxDiasSemana(d) };
  if (j.carga_semanal_min > lim.valor) return `Passa de ${fmtMin(lim.valor, false)} por semana a partir de ${fmtDataISO(d)}${lim.ref ? ` (${lim.ref})` : ""}`;
  if (j.dias_semana > dias.valor) return `Trabalha ${j.dias_semana} dias: o máximo nessa data é ${dias.valor}${dias.ref ? ` (${dias.ref})` : ""}`;
  return null;
}
function jornadaEm(f, d, agenda) {
  const a = agenda.filter((x) => x.funcionario_id === f.id && x.a_partir_de <= d).sort((x, y) => y.a_partir_de.localeCompare(x.a_partir_de))[0];
  return a?.jornada_id || f.jornada_id || st.jornadas?.find?.((j) => j.padrao)?.id;
}
const jornadaPorId = (id) => st.jornadas.find((j) => j.id === id) || st.jornadas.find((j) => j.padrao);

const REGRAS_JORNADA = {
  limite_semanal_min:     { nome: "Horas por semana (máximo)", un: "h" },
  max_dias_semana:        { nome: "Dias de trabalho por semana (máximo)", un: "dias" },
  jornada_diaria_max_min: { nome: "Horas no dia (máximo, com extras)", un: "h" },
  intervalo_min_min:      { nome: "Intervalo em turno acima de 6 h (mínimo)", un: "min" },
  interjornada_min_min:   { nome: "Descanso entre um dia e outro (mínimo)", un: "h" },
  domingos_seguidos_max:  { nome: "Domingos seguidos de trabalho (máximo)", un: "domingos" },
  feriado_trabalho:       { nome: "Trabalho em feriado", un: "autorizado" },
};
function regraBase(regra, d) {
  return { limite_semanal_min: limiteSemanal(d), max_dias_semana: maxDiasSemana(d), jornada_diaria_max_min: 600, intervalo_min_min: 60,
    interjornada_min_min: 660, domingos_seguidos_max: 2, feriado_trabalho: 0 }[regra];
}
// Valor da regra na data para a empresa: ACT prevalece sobre CCT; entre iguais, o de vigência mais recente
function regraVigente(empresaId, d, regra, lista = st.instrumentos) {
  const base = regraBase(regra, d);
  const i = (lista || []).filter((x) => !x.cancelado && x.empresas.includes(empresaId) && d >= x.vigencia_inicio && d <= x.vigencia_fim && x.regras?.[regra])
    .sort((a, b) => (b.tipo === "act") - (a.tipo === "act") || b.vigencia_inicio.localeCompare(a.vigencia_inicio) || String(b.criado_em).localeCompare(String(a.criado_em)))[0];
  return i ? { valor: i.regras[regra].valor, base, ref: `${i.tipo.toUpperCase()} nº ${i.numero_registro}, ${i.regras[regra].clausula}` } : { valor: base, base, ref: null };
}
const fmtRegra = (regra, v) => regra === "feriado_trabalho" ? (v ? "sim" : "não") : ["limite_semanal_min", "jornada_diaria_max_min", "interjornada_min_min"].includes(regra)
  ? fmtMin(v, false) : regra === "intervalo_min_min" ? `${v} min` : String(v);

// Mesma conferência de app_ponto_conferir_escala (usada no modo demonstração e para comparar)
function conferirEscalaLocal(f, de, ate, escalas, lista, calendario) {
  const out = []; const R = (d, r) => regraVigente(f.empresa_id, d, r, lista);
  const push = (data, regra, alerta, msgA, msgOk, ref) => out.push({ data, regra, situacao: alerta ? "alerta" : "autorizado", mensagem: alerta ? msgA : msgOk, referencia: ref });
  const doF = escalas.filter((e) => e.funcionario_id === f.id && e.data >= somaDias(de, -21) && e.data <= ate).sort((a, b) => a.data.localeCompare(b.data));
  let ant = null, dom = 0;
  for (const e of doF) {
    const d = e.data;
    if (e.folga) { if (diaSemana(d) === 0) dom = 0; ant = null; continue; }
    const alm = e.almoco_inicio ? minDeHora(e.almoco_fim) - minDeHora(e.almoco_inicio) : 0;
    const min = minDeHora(e.fim) - minDeHora(e.inicio) - alm;
    if (diaSemana(d) === 0) dom++;
    if (d >= de) {
      let r = R(d, "jornada_diaria_max_min");
      if (min > Math.min(r.base, r.valor)) push(d, "jornada_diaria_max_min", min > r.valor, `Turno de ${fmtMin(min, false)} passa do máximo de ${fmtMin(r.valor, false)}`, `Turno de ${fmtMin(min, false)} acima do padrão, autorizado`, r.ref);
      r = R(d, "intervalo_min_min");
      if (min + alm > 360 && alm < Math.max(r.base, r.valor)) push(d, "intervalo_min_min", alm < r.valor, `Intervalo de ${alm} min; o mínimo é ${r.valor} min`, `Intervalo reduzido para ${alm} min, autorizado`, r.ref);
      r = R(d, "interjornada_min_min");
      if (ant && ant.data === somaDias(d, -1)) { const desc = 1440 - minDeHora(ant.fim) + minDeHora(e.inicio);
        if (desc < Math.max(r.base, r.valor)) push(d, "interjornada_min_min", desc < r.valor, `Só ${fmtMin(desc, false)} de descanso desde o dia anterior`, `Descanso de ${fmtMin(desc, false)} entre os dias, autorizado`, r.ref); }
      r = R(d, "domingos_seguidos_max");
      if (diaSemana(d) === 0 && dom > Math.min(r.base, r.valor)) push(d, "domingos_seguidos_max", dom > r.valor, `${dom}º domingo seguido trabalhando`, `${dom}º domingo seguido, autorizado`, r.ref);
      r = R(d, "feriado_trabalho");
      if ((calendario || []).some((c) => c.ativo && c.data === d && c.tipo === "feriado" && c.minutos_abonados == null && (!c.empresa_id || c.empresa_id === f.empresa_id)))
        push(d, "feriado_trabalho", !r.valor, "Trabalho em feriado sem autorização em acordo/convenção cadastrada", "Trabalho em feriado autorizado", r.ref);
    }
    ant = e;
  }
  for (let seg = segundaDe(de); seg <= ate; seg = somaDias(seg, 7)) {
    const sem = doF.filter((e) => !e.folga && e.data >= seg && e.data <= somaDias(seg, 6) && e.data >= de && e.data <= ate);
    if (!sem.length) continue;
    const tot = sem.reduce((a, e) => a + minutosEscala(e), 0);
    let r = R(seg, "limite_semanal_min");
    if (tot > Math.min(r.base, r.valor)) push(seg, "limite_semanal_min", tot > r.valor, `Semana com ${fmtMin(tot, false)} planejadas; limite ${fmtMin(r.valor, false)}`, `Semana com ${fmtMin(tot, false)}, autorizado`, r.ref);
    r = R(seg, "max_dias_semana");
    if (sem.length > Math.min(r.base, r.valor)) push(seg, "max_dias_semana", sem.length > r.valor, `Semana com ${sem.length} dias de trabalho; máximo ${r.valor}`, `Semana com ${sem.length} dias, autorizado`, r.ref);
  }
  return out;
}

/* ---------- Regras de marcação (migração 19) ----------
   Mesma conferência que o banco faz em app_ponto_conferir_marcacoes. Aqui serve para:
   avisar ANTES de marcar (prévia; quem decide é o servidor) e para o modo demonstração.
   Nenhuma regra bloqueia a marcação (Decreto 10.854/2021, art. 31, §2º, I, b). */
const REGRAS_MARCACAO_PADRAO = { tolerancia_entrada_min: 10, almoco_apos_entrada_min: 90, almoco_minimo_min: 55,
  cafe_maximo_dia_min: 15, cafe_apos_almoco_min: 60, intervalo_entre_marcacoes_min: 1 };
const NOMES_REGRA = { entrada_fora_janela: "Entrada fora do horário", entrada_em_folga: "Entrada em dia de folga", almoco_cedo: "Almoço cedo demais",
  almoco_curto: "Almoço curto", cafe_antes_almoco: "Café antes do almoço", cafe_cedo: "Café logo depois do almoço",
  cafe_excedido: "Café acima do limite", pausa_nao_liberada: "Pausa não liberada", marcacao_seguida: "Marcações seguidas" };
const minDoDiaSP = (t) => { const [h, m, s] = fmtHoraSeg(t).split(":").map(Number); return h * 60 + m + (s || 0) / 60; };
// regs: marcações do dia (qualquer ordem); ref: "HH:MM" da escala ou do horário padrão; folga: escala do dia é folga
function conferirDia(regs, ref, folga, ocultas, rg) {
  rg = { ...REGRAS_MARCACAO_PADRAO, ...(rg || {}) }; ocultas = ocultas || new Set();
  const out = []; const add = (r, regra, mensagem, minutos) => out.push({ registro_id: r.id, data: diaChave(r.marcado_em), marcado_em: r.marcado_em, tipo: r.tipo, motivo_pausa: r.motivo_pausa || null, regra, mensagem, minutos: minutos ?? null });
  const ord = regs.slice().sort((a, b) => new Date(a.marcado_em) - new Date(b.marcado_em));
  let ant = null, ent = null, pini = null, pmot = null, almFim = null, cafe = 0;
  const min = (a, b) => (new Date(b) - new Date(a)) / 60000;
  for (const r of ord) {
    if (ant && min(ant, r.marcado_em) < rg.intervalo_entre_marcacoes_min) add(r, "marcacao_seguida", `Marcação feita menos de ${rg.intervalo_entre_marcacoes_min} min depois da anterior.`, Math.floor(min(ant, r.marcado_em)));
    if (r.tipo === "entrada" && !ent) {
      ent = r.marcado_em;
      if (folga) add(r, "entrada_em_folga", "Entrada em dia de folga na escala.");
      else if (ref) { const dif = Math.round(minDoDiaSP(r.marcado_em) - minDeHora(ref));
        if (Math.abs(dif) > rg.tolerancia_entrada_min) add(r, "entrada_fora_janela", `Entrada ${Math.abs(dif)} min ${dif < 0 ? "antes" : "depois"} do horário (${hhmm(ref)}). Tolerância: ${rg.tolerancia_entrada_min} min.`, dif); }
    } else if (r.tipo === "inicio_intervalo") {
      pini = r.marcado_em; pmot = r.motivo_pausa || "almoco";
      if (ocultas.has(pmot)) add(r, "pausa_nao_liberada", "Pausa que o gestor não liberou para este colaborador.");
      if (pmot === "almoco" && ent && min(ent, r.marcado_em) < rg.almoco_apos_entrada_min) { const m = Math.floor(min(ent, r.marcado_em)); add(r, "almoco_cedo", `Almoço iniciado ${m} min depois da entrada (mínimo ${rg.almoco_apos_entrada_min} min).`, m); }
      else if (pmot === "cafe") {
        if (!almFim) add(r, "cafe_antes_almoco", "Café só à tarde, depois da volta do almoço.");
        else if (min(almFim, r.marcado_em) < rg.cafe_apos_almoco_min) { const m = Math.floor(min(almFim, r.marcado_em)); add(r, "cafe_cedo", `Café ${m} min depois da volta do almoço (mínimo ${rg.cafe_apos_almoco_min} min).`, m); }
      }
    } else if (r.tipo === "fim_intervalo" && pini) {
      const dur = min(pini, r.marcado_em);
      if (pmot === "almoco") { almFim = r.marcado_em; if (dur < rg.almoco_minimo_min) add(r, "almoco_curto", `Almoço de ${Math.floor(dur)} min (mínimo ${rg.almoco_minimo_min} min).`, Math.floor(dur)); }
      else if (pmot === "cafe") {
        if (cafe + dur > rg.cafe_maximo_dia_min) { const m = Math.ceil(cafe + dur - Math.max(cafe, rg.cafe_maximo_dia_min)); add(r, "cafe_excedido", `${m} min de café acima do limite de ${rg.cafe_maximo_dia_min} min no dia: conta como tempo fora do quiosque.`, m); }
        cafe += dur;
      }
      pini = null; pmot = null;
    }
    ant = r.marcado_em;
  }
  return out;
}
// Horário de referência da entrada no dia: escala do dia; sem escala, o horário padrão do colaborador
function horarioRefDia(esc, padrao) { return esc?.folga ? null : esc?.inicio || padrao?.inicio || null; }
