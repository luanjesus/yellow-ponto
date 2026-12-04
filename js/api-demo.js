"use strict";
/* =====================================================================
   Camada de dados — modo demonstração (imita as regras do banco)
   ===================================================================== */
function criarDemo() {
  const uid = () => (crypto.randomUUID ? crypto.randomUUID() : String(Math.random()).slice(2));
  const hex = async (txt) => {
    if (crypto.subtle) { const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(txt)); return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join(""); }
    let out = ""; for (let k = 0; k < 8; k++) { let h = 2166136261 ^ k; for (const c of txt) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0; out += h.toString(16).padStart(8, "0"); } return out;
  };
  // Lojas: nomes e cidades do cadastro atual. Coordenadas e CNPJs são de EXEMPLO.
  const empresas = [
    ["YC-1", "YELLOW CELL", "MURIAÉ/MG", -21.13060, -42.36640],
    ["YC-2", "YELLOW CELL PREMIUM", "MURIAÉ/MG", -21.12880, -42.36920],
    ["MG-212", "YELLOW GROUP", "MURIAÉ/MG", -21.13350, -42.36260],
    ["CB-1346", "B&B TECH ACESSÓRIOS PREMIUM", "MURIAÉ/MG", -21.13410, -42.36330],
    ["MG-596", "YELLOW GROUP VIÇOSA", "VIÇOSA/MG", -20.75430, -42.88150],
    ["MG-283", "YELLOW GROUP PONTE NOVA", "PONTE NOVA/MG", -20.41580, -42.90860],
    ["MG-1621", "YELLOW GROUP ITAPERUNA", "ITAPERUNA/RJ", -21.20380, -41.88720],
  ].map(([cod, nome, cidade, lat, lon], i) => ({
    id: "emp-" + cod, razao_social: nome + " LTDA (exemplo)", documento: "1122233300" + String(1000 + i * 7).slice(-4),
    local_prestacao: cidade, codigo: cod, conglomerado: "YELLOW",
    local: { id: "loc-" + cod, empresa_id: "emp-" + cod, nome: nome, codigo_externo: cod, endereco: cidade,
      latitude: lat, longitude: lon, raio_metros: 20, origem_coordenada: i < 2 ? "calibracao" : "endereco",
      calibrado_em: i < 2 ? "2026-11-30T14:10:00Z" : null },
  }));
  const S = {
    empresas: empresas.map(({ local, codigo, ...e }) => e),
    locais: empresas.map((e) => e.local),
    funcionarios: [], perfis: [], registros: [], validacoes: [], nsr: {}, ultimoHash: {},
    usuarios: {}, sessao: null, banco: [], ajustes: [], atestados: [],
    calendario: [["2026-12-25", "Natal"], ["2027-01-01", "Confraternização Universal"], ["2027-03-26", "Sexta-feira Santa"], ["2027-04-21", "Tiradentes"],
      ["2027-05-01", "Dia do Trabalho"], ["2027-09-07", "Independência do Brasil"], ["2027-10-12", "Nossa Senhora Aparecida"], ["2027-11-02", "Finados"],
      ["2027-11-15", "Proclamação da República"], ["2027-11-20", "Dia Nacional de Zumbi e da Consciência Negra"], ["2027-12-25", "Natal"]]
      .map(([data, nome]) => ({ id: "fer-" + data, empresa_id: null, data, tipo: "feriado", nome, minutos_abonados: null, ativo: true })),
    jornadas: [
      { id: "jor-44", nome: "44h · seg a sex 8h, sáb 4h", dias: [0, 480, 480, 480, 480, 480, 240], tolerancia_min: 10, padrao: true },
      { id: "jor-4420", nome: "44h · seg a sáb 7h20", dias: [0, 440, 440, 440, 440, 440, 440], tolerancia_min: 10 },
      { id: "jor-36", nome: "36h · seg a sáb 6h", dias: [0, 360, 360, 360, 360, 360, 360], tolerancia_min: 10 },
      { id: "jor-30", nome: "30h · seg a sáb 5h", dias: [0, 300, 300, 300, 300, 300, 300], tolerancia_min: 10 },
      { id: "jor-42a", nome: "42h · 5x2 seg a sex 8h24", dias: [0, 504, 504, 504, 504, 504, 0], tolerancia_min: 10 },
      { id: "jor-42b", nome: "42h · 5x2 ter a sáb 8h24", dias: [0, 0, 504, 504, 504, 504, 504], tolerancia_min: 10 },
      { id: "jor-40a", nome: "40h · 5x2 seg a sex 8h", dias: [0, 480, 480, 480, 480, 480, 0], tolerancia_min: 10 },
      { id: "jor-40b", nome: "40h · 5x2 ter a sáb 8h", dias: [0, 0, 480, 480, 480, 480, 480], tolerancia_min: 10 },
      { id: "jor-42q", nome: "42h · 5x2 folga qua e dom 8h24", dias: [0, 504, 504, 0, 504, 504, 504], tolerancia_min: 10 },
      { id: "jor-42t", nome: "42h · 5x2 folga qui e dom 8h24", dias: [0, 504, 504, 504, 0, 504, 504], tolerancia_min: 10 },
      { id: "jor-40q", nome: "40h · 5x2 folga qua e dom 8h", dias: [0, 480, 480, 0, 480, 480, 480], tolerancia_min: 10 },
      { id: "jor-40t", nome: "40h · 5x2 folga qui e dom 8h", dias: [0, 480, 480, 480, 0, 480, 480], tolerancia_min: 10 },
      { id: "jor-42s", nome: "42h · 5x2 folga seg e dom 8h24", dias: [0, 0, 504, 504, 504, 504, 504], tolerancia_min: 10 },
      { id: "jor-42e", nome: "42h · 5x2 folga ter e dom 8h24", dias: [0, 504, 0, 504, 504, 504, 504], tolerancia_min: 10 },
      { id: "jor-42x", nome: "42h · 5x2 folga sex e dom 8h24", dias: [0, 504, 504, 504, 504, 0, 504], tolerancia_min: 10 },
      { id: "jor-40s", nome: "40h · 5x2 folga seg e dom 8h", dias: [0, 0, 480, 480, 480, 480, 480], tolerancia_min: 10 },
      { id: "jor-40e", nome: "40h · 5x2 folga ter e dom 8h", dias: [0, 480, 0, 480, 480, 480, 480], tolerancia_min: 10 },
      { id: "jor-40x", nome: "40h · 5x2 folga sex e dom 8h", dias: [0, 480, 480, 480, 480, 0, 480], tolerancia_min: 10 },
      { id: "jor-36b", nome: "36h · 5x2 seg a sex 7h12", dias: [0, 432, 432, 432, 432, 432, 0], tolerancia_min: 10 },
      { id: "jor-30b", nome: "30h · 5x2 seg a sex 6h", dias: [0, 360, 360, 360, 360, 360, 0], tolerancia_min: 10 },
    ].map(comCarga),
    agendaJ: [],
    escalas: [],
    horarios: {}, pausasOcultas: {},
  };
  const diasAtras = (n) => { const d = new Date(hojeISO() + "T12:00:00-03:00"); d.setDate(d.getDate() - n); return d.toLocaleDateString("sv-SE", { timeZone: TZ }); };
  const novoFunc = (o) => { const f = { id: uid(), user_id: uid(), data_desligamento: null, gestor_id: null, jornada_id: "jor-44", inicio_banco_horas: diasAtras(13), ...o }; S.funcionarios.push(f); return f; };
  // Pessoas de EXEMPLO (não são os seus colaboradores reais)
  const rh = novoFunc({ nome: "Você (Super admin)", cpf: "52998224725", matricula: "ADM1", empresa_id: "emp-YC-1", local_padrao_id: "loc-YC-1", data_admissao: "2022-03-01", email: "rh@exemplo.com", inicio_banco_horas: hojeISO() });
  const gestor = novoFunc({ nome: "Carlos Mendes", cpf: "39053344705", matricula: "G01", empresa_id: "emp-YC-1", local_padrao_id: "loc-YC-1", data_admissao: "2023-02-01", gestor_id: rh.id, email: "carlos@exemplo.com", inicio_banco_horas: hojeISO() });
  const ana = novoFunc({ nome: "Ana Paula Souza", cpf: "15350946056", matricula: "V07", empresa_id: "emp-YC-1", local_padrao_id: "loc-YC-1", data_admissao: "2024-05-13", gestor_id: gestor.id, email: "ana@exemplo.com" });
  const bruno = novoFunc({ nome: "Bruno Lima", cpf: "71428793860", matricula: "V12", empresa_id: "emp-MG-596", local_padrao_id: "loc-MG-596", data_admissao: "2025-01-06", gestor_id: gestor.id, email: "bruno@exemplo.com" });
  novoFunc({ user_id: null, nome: "Júlia Rocha", cpf: "28625587887", matricula: "V15", empresa_id: "emp-CB-1346", local_padrao_id: "loc-CB-1346", data_admissao: "2025-08-04", gestor_id: gestor.id, email: "julia@exemplo.com", inicio_banco_horas: hojeISO() });
  novoFunc({ nome: "Pedro Henrique Alves", cpf: "86288366757", matricula: "V03", empresa_id: "emp-MG-283", local_padrao_id: "loc-MG-283", data_admissao: "2023-09-11", data_desligamento: "2026-10-31", gestor_id: gestor.id, email: "pedro@exemplo.com" });
  const papelDoPerfil = (p) => ({ VENDEDOR: "funcionario", ADMIN_LOJA: "gestor", ADMIN: "rh", SUPER_ADMIN: "rh" })[p];
  const darPerfil = (user_id, empresa_id, perfil) => {
    const p = S.perfis.find((x) => x.user_id === user_id && x.empresa_id === empresa_id);
    if (p) Object.assign(p, { perfil, papel: papelDoPerfil(perfil) }); else S.perfis.push({ user_id, empresa_id, perfil, papel: papelDoPerfil(perfil) });
  };
  for (const e of S.empresas) {
    darPerfil(rh.user_id, e.id, "SUPER_ADMIN");
    darPerfil(gestor.user_id, e.id, "ADMIN_LOJA");
    S.nsr[e.id] = 0;
  }
  for (const f of S.funcionarios) if (f !== rh && f !== gestor && f.user_id) darPerfil(f.user_id, f.empresa_id, "VENDEDOR");
  S.usuarios = { rh: rh.user_id, gestor: gestor.user_id, funcionario: ana.user_id };

  const papelEm = (empresa_id) => S.perfis.find((p) => p.user_id === S.sessao && p.empresa_id === empresa_id)?.papel;
  const eSuperior = (funcId) => { let f = S.funcionarios.find((x) => x.id === funcId), n = 0;
    while (f && f.gestor_id && n++ < 10) { const g = S.funcionarios.find((x) => x.id === f.gestor_id); if (!g) break; if (g.user_id === S.sessao) return true; f = g; } return false; };
  const podeVer = (f) => f.user_id === S.sessao || ["rh", "auditor", "gestor"].includes(papelEm(f.empresa_id));
  const ehSuper = () => S.perfis.some((p) => p.user_id === S.sessao && p.perfil === "SUPER_ADMIN");
  const meuFunc = () => S.funcionarios.find((f) => f.user_id === S.sessao);
  const podeGerir = (f) => { if (!f || f.user_id === S.sessao || !["gestor", "rh"].includes(papelEm(f.empresa_id))) erro("Só o gestor ou o RH da loja ajustam este colaborador."); };
  const erro = (m) => { throw new Error(m); };

  function classificar(func, geo, viagem) {
    if (!geo) return { situacao_geo: "sem_localizacao" };
    const emp = S.empresas.find((e) => e.id === func.empresa_id);
    const padrao = S.locais.find((l) => l.id === func.local_padrao_id);
    if (padrao) { const d = distanciaM(geo.lat, geo.lon, padrao.latitude, padrao.longitude); if (d <= padrao.raio_metros) return { situacao_geo: "na_loja", local_id: padrao.id, distancia_m: d }; }
    const doGrupo = S.locais.filter((l) => S.empresas.find((e) => e.id === l.empresa_id)?.conglomerado === emp.conglomerado);
    let melhor = null; for (const l of doGrupo) { const d = distanciaM(geo.lat, geo.lon, l.latitude, l.longitude); if (!melhor || d < melhor.d) melhor = { l, d }; }
    if (melhor && melhor.d <= melhor.l.raio_metros) return { situacao_geo: melhor.l.id === func.local_padrao_id ? "na_loja" : "outra_loja", local_id: melhor.l.id, distancia_m: melhor.d };
    const base = { local_id: melhor?.l.id, distancia_m: melhor?.d };
    if (viagem) return { ...base, situacao_geo: "viagem" };
    if (geo.acc > 100) return { ...base, situacao_geo: "precisao_baixa" };
    return { ...base, situacao_geo: "fora_do_local" };
  }

  async function inserir(func, tipo, geo, viagem, quando, motivo) {
    const c = classificar(func, geo, viagem);
    if (tipo === "fim_intervalo" && !motivo) motivo = [...S.registros].reverse().find((x) => x.funcionario_id === func.id && x.tipo === "inicio_intervalo")?.motivo_pausa;
    motivo = tipo.endsWith("intervalo") ? (motivo || "almoco") : null;
    S.nsr[func.empresa_id] += 1;
    const r = { id: uid(), empresa_id: func.empresa_id, funcionario_id: func.id, cpf: func.cpf, nsr: S.nsr[func.empresa_id], tipo,
      marcado_em: (quando || new Date()).toISOString(), origem: "online", latitude: geo?.lat ?? null, longitude: geo?.lon ?? null,
      precisao_m: geo?.acc ?? null, em_viagem: !!viagem, local_id: c.local_id ?? null, distancia_m: c.distancia_m ?? null,
      situacao_geo: c.situacao_geo, motivo_pausa: motivo, hash_anterior: S.ultimoHash[func.empresa_id] || null };
    r.hash = await hex(JSON.stringify(r));
    S.ultimoHash[func.empresa_id] = r.hash;
    S.registros.push(r);
    return r;
  }

  // Histórico de exemplo dos últimos dias
  const semear = async () => {
    const lojaA = S.locais.find((l) => l.id === "loc-YC-1"), lojaV = S.locais.find((l) => l.id === "loc-MG-596");
    const perto = (l, m = 12) => ({ lat: l.latitude + (m / 111320), lon: l.longitude, acc: 9 });
    // Hora de Brasília, qualquer que seja o fuso do aparelho
    const dia = (off, h, m) => new Date(`${diasAtras(off)}T${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:00-03:00`);
    // Ana: duas semanas com café, um atraso, uma hora extra e uma saída combinada com o gestor
    for (let off = 13; off >= 1; off--) {
      const dow = new Date(diasAtras(off) + "T12:00:00-03:00").getDay();
      if (dow === 0) continue;
      if (off === 9) continue;                                                             // falta
      const sab = dow === 6;
      const ent = off === 6 ? [9, 40] : [8, 58];                                            // atraso de 40 min
      await inserir(ana, "entrada", perto(lojaA), false, dia(off, ...ent));
      if (sab) { await inserir(ana, "saida", perto(lojaA, 8), false, dia(off, 13, 2)); continue; }
      if (off % 2) { await inserir(ana, "inicio_intervalo", perto(lojaA, 18), false, dia(off, 10, 30), "cafe");
                     await inserir(ana, "fim_intervalo", perto(lojaA, 12), false, dia(off, 10, 42)); }
      if (off === 4) { await inserir(ana, "inicio_intervalo", perto(lojaA, 18), false, dia(off, 15, 0), "alinhado_gestor");
                       await inserir(ana, "fim_intervalo", perto(lojaA, 12), false, dia(off, 16, 30)); }
      await inserir(ana, "inicio_intervalo", perto(lojaA, 20), false, dia(off, 12, 2), "almoco");
      await inserir(ana, "fim_intervalo", perto(lojaA, 15), false, dia(off, 13, 1));
      await inserir(ana, "saida", perto(lojaA, 8), false, dia(off, off === 3 ? 19 : 18, off === 3 ? 35 : 4));   // hora extra no dia 3
    }
    S.registros.sort((a, b) => a.marcado_em.localeCompare(b.marcado_em));
    await inserir(bruno, "entrada", perto(lojaA, 10), false, dia(2, 9, 0));               // treinamento em outra loja
    await inserir(bruno, "saida", perto(lojaA, 14), false, dia(2, 17, 30));
    await inserir(bruno, "entrada", { lat: -20.6639, lon: -43.7860, acc: 12 }, true, dia(1, 8, 30));  // viagem
    await inserir(bruno, "saida", { lat: -20.6650, lon: -43.7870, acc: 15 }, true, dia(1, 17, 10));
    await inserir(bruno, "entrada", perto(lojaV, 160), false, dia(0, 8, 57));              // fora do raio
    const r1 = S.registros.find((r) => r.funcionario_id === bruno.id && r.situacao_geo === "viagem");
    S.validacoes.push({ registro_id: r1.id, empresa_id: r1.empresa_id, funcionario_id: bruno.id, decisao: "aprovado", motivo: "Visita ao fornecedor em BH", decidido_por: gestor.user_id, decidido_em: dia(1, 19, 0).toISOString() });
    // Correção de exemplo: Ana marcou a entrada duas vezes e pediu para desconsiderar a segunda (aguarda o gestor)
    { const off = [5, 6, 7, 8].find((o) => new Date(diasAtras(o) + "T12:00:00-03:00").getDay() !== 0);
      const dup = await inserir(ana, "entrada", perto(lojaA), false, dia(off, 9, 1));
      S.registros.sort((a, b) => a.marcado_em.localeCompare(b.marcado_em));
      S.ajustes.push({ id: uid(), empresa_id: ana.empresa_id, funcionario_id: ana.id, tipo_ajuste: "desconsideracao", registro_id: dup.id, tipo_marcacao: null, data_hora: null,
        motivo: "Marquei a entrada duas vezes sem querer", anexo_path: null, solicitado_por: ana.user_id, solicitado_em: dia(off, 9, 5).toISOString(), situacao: "pendente" }); }
    // Lançamentos de exemplo no banco de horas
    S.atestados.push({ id: uid(), empresa_id: ana.empresa_id, funcionario_id: ana.id, funcionario_nome: ana.nome, data_inicio: diasAtras(9), data_fim: diasAtras(9), minutos_por_dia: null,
      observacao: "Afastamento de 1 dia", anexo_path: "exemplo", anexo_url: null, enviado_por: ana.user_id, enviado_em: dia(8, 9, 0).toISOString(), situacao: "pendente" });
    S.calendario.push({ id: uid(), empresa_id: ana.empresa_id, data: diasAtras(-21), tipo: "abono", nome: "Véspera de Natal: saída 2 h mais cedo", minutos_abonados: 120, ativo: true });
    S.banco.push({ id: uid(), empresa_id: bruno.empresa_id, funcionario_id: bruno.id, data: diasAtras(5), tipo: "credito", minutos: 240, motivo: "Inventário no domingo", lancado_por: rh.user_id, lancado_em: dia(5, 10, 0).toISOString() });
  };
  const pronto = semear();

  const funcView = (f) => {
    const p = S.perfis.find((x) => x.user_id === f.user_id && x.empresa_id === f.empresa_id);
    return { ...f, papel: p?.papel || "funcionario", perfil: p?.perfil || "VENDEDOR" };
  };
  const minJornadaDemo = (f, d) => { const j = S.jornadas.find((x) => x.id === jornadaEm(f, d, S.agendaJ)) || S.jornadas[0]; return j.dias[new Date(d + "T12:00:00-03:00").getDay()]; };
  const salvarEscalaDemo = (f, data, v) => {
    S.escalas = S.escalas.filter((e) => !(e.funcionario_id === f.id && e.data === data));
    S.escalas.push({ id: uid(), empresa_id: f.empresa_id, funcionario_id: f.id, data, folga: !!v.folga, inicio: v.folga ? null : v.inicio, fim: v.folga ? null : v.fim,
      almoco_inicio: v.folga ? null : v.almoco_inicio || null, almoco_fim: v.folga ? null : v.almoco_fim || null, observacao: v.observacao || null });
  };
  // Mesma regra da função app_ponto_apuracao do banco
  // Regras de marcação (mesma conferência do banco, migração 19)
  function conferirDemo(f, de, ate) {
    const out = []; const ocultas = new Set(S.pausasOcultas[f.id] || []);
    for (let d = de; d <= ate; d = somaDias(d, 1)) {
      const regs = S.registros.filter((r) => r.funcionario_id === f.id && diaChave(r.marcado_em) === d);
      if (!regs.length) continue;
      const esc_ = S.escalas.find((e) => e.funcionario_id === f.id && e.data === d);
      out.push(...conferirDia(regs, horarioRefDia(esc_, S.horarios[f.id]), !!esc_?.folga, ocultas));
    }
    return out;
  }
  function apurar(f, de, ate) {
    const jornadaDia = (d) => S.jornadas.find((x) => x.id === jornadaEm(f, d, S.agendaJ)) || S.jornadas[0];
    const hoje = hojeISO(); const out = [];
    let d = [de, f.data_admissao, f.inicio_banco_horas].sort().pop();
    const fim = [ate, f.data_desligamento || ate, hoje].sort()[0];
    while (d <= fim) {
      const aprov = S.ajustes.filter((a) => a.funcionario_id === f.id && a.situacao === "aprovado");
      const marc = [...S.registros.filter((r) => r.funcionario_id === f.id && diaChave(r.marcado_em) === d && !aprov.some((a) => a.tipo_ajuste === "desconsideracao" && a.registro_id === r.id)),
        ...aprov.filter((a) => a.tipo_ajuste === "inclusao" && diaChave(a.data_hora) === d).map((a) => ({ id: a.id, tipo: a.tipo_marcacao, marcado_em: a.data_hora }))]
        .sort((a, b) => a.marcado_em.localeCompare(b.marcado_em));
      let est = "fora", t0, p0, paga = false, trab = 0, pago = 0, inc = false;
      for (const m of marc) {
        const t = new Date(m.marcado_em).getTime() / 60000;
        if (m.tipo === "entrada") { if (est !== "fora") inc = true; est = "trab"; t0 = t; }
        else if (m.tipo === "inicio_intervalo") { if (est === "trab") trab += t - t0; else inc = true; est = "pausa"; p0 = t;
          const mo = MOTIVOS_PADRAO.find((x) => x.codigo === m.motivo_pausa);
          paga = !!mo?.remunerado && (!mo.exige_validacao || S.validacoes.some((v) => v.registro_id === m.id && v.decisao === "aprovado")); }
        else if (m.tipo === "fim_intervalo") { if (est === "pausa") { if (paga) pago += t - p0; } else inc = true; est = "trab"; t0 = t; }
        else if (m.tipo === "saida") { if (est === "trab") trab += t - t0; else if (est === "pausa" && paga) pago += t - p0; else if (est !== "pausa") inc = true; est = "fora"; }
      }
      if (est !== "fora") inc = true;
      const j = jornadaDia(d);
      const esc_ = S.escalas.find((e) => e.funcionario_id === f.id && e.data === d);
      const bruto = esc_ ? minutosEscala(esc_) : j.dias[new Date(d + "T12:00:00-03:00").getDay()];
      const cal = S.calendario.filter((c) => c.ativo && c.data === d && (c.empresa_id === f.empresa_id || !c.empresa_id)).sort((a) => (a.empresa_id ? -1 : 1))[0];
      const at = S.atestados.find((a) => a.funcionario_id === f.id && a.situacao === "aprovado" && d >= a.data_inicio && d <= a.data_fim);
      let abono = 0, motivo = null;
      if (cal) { abono = cal.minutos_abonados ?? bruto; motivo = (cal.tipo === "feriado" ? "Feriado: " : "Abono: ") + cal.nome; }
      if (at) { abono += at.minutos_por_dia ?? bruto; motivo = [motivo, "Atestado médico"].filter(Boolean).join(" + "); }
      abono = Math.min(abono, bruto); const prev = bruto - abono;
      // Café acima do limite do dia não conta como trabalhado (tempo fora do quiosque)
      const exc = Math.min(Math.round(pago), conferirDemo(f, d, d).filter((c) => c.regra === "cafe_excedido").reduce((a, c) => a + c.minutos, 0));
      const linha = { data: d, previsto_min: bruto, abonado_min: abono, motivo_abono: motivo, trabalhado_min: Math.round(trab + pago) - exc, pausa_paga_min: Math.round(pago) - exc, marcacoes: marc.length, cafe_excedente_min: exc };
      if (d === hoje) Object.assign(linha, { saldo_min: 0, situacao: "em_andamento" });
      else if (!marc.length) Object.assign(linha, { saldo_min: -prev, situacao: prev > 0 ? "falta" : abono > 0 ? (at ? "atestado" : cal?.tipo === "feriado" ? "feriado" : "abono") : "folga" });
      else { let s = linha.trabalhado_min - prev; if (Math.abs(s) <= j.tolerancia_min) s = 0;
        Object.assign(linha, { saldo_min: s, situacao: inc ? "incompleto" : cal?.tipo === "feriado" && cal.minutos_abonados == null && s > 0 ? "feriado_trabalhado" : s > 0 ? "extra" : s < 0 ? "atraso_saida_antecipada" : "ok" }); }
      out.push(linha);
      const nd = new Date(d + "T12:00:00-03:00"); nd.setDate(nd.getDate() + 1); d = nd.toLocaleDateString("sv-SE", { timeZone: TZ });
    }
    return out;
  }
  const ontem = () => diasAtras(1);
  // Escala de exemplo: do início deste mês ao fim do próximo, pela jornada de cada um
  { const m0 = hojeISO().slice(0, 7); const fim = ultimoDoMes(somaDias(ultimoDoMes(m0), 1).slice(0, 7)); const entradas = ["09:00", "10:00", "08:00", "12:00"];
    S.funcionarios.filter((f) => !f.data_desligamento).forEach((f, i) => {
      for (let d = `${m0}-01`; d <= fim; d = somaDias(d, 1)) { const fer = S.calendario.some((c) => c.ativo && c.data === d && c.tipo === "feriado" && c.minutos_abonados == null && !c.empresa_id);
        const pl = planoDia(fer ? 0 : minJornadaDemo(f, d), entradas[i % 4], i % 4 === 3 ? "15:00" : "12:00", 60); if (pl) salvarEscalaDemo(f, d, pl); }
    }); }

  return {
    demo: true,
    personas: [
      { chave: "funcionario", nome: "Ana Paula Souza", papel: "Vendedor · Yellow Cell", desc: "Bate o ponto, escolhe o motivo da pausa e vê o saldo de horas" },
      { chave: "gestor", nome: "Carlos Mendes", papel: "Gestor", desc: "Aprova viagens e saídas combinadas; vê as horas da equipe" },
      { chave: "rh", nome: "Você", papel: "Super admin", desc: "Cadastra, inativa e lança no banco de horas" },
    ],
    async entrarDemo(chave) { await pronto; S.sessao = S.usuarios[chave]; },
    async entrar() { erro("No modo demonstração, escolha uma pessoa abaixo."); },
    async sair() { S.sessao = null; },
    async sessaoAtual() { await pronto; return S.sessao; },
    // Demonstração do aviso de relógio: "atrasado" = aparelho 7 min atrás do servidor; "sem" = servidor não responde
    async agora() { if (S.relogio === "sem") erro("Sem resposta do servidor de hora."); return new Date(Date.now() + (S.relogio === "atrasado" ? 7 * 60000 : 0)); },
    simularRelogio(modo) { S.relogio = modo; },
    async contexto() {
      const perfis = S.perfis.filter((p) => p.user_id === S.sessao);
      const func = meuFunc();
      const ativo_ = func && (!func.data_desligamento || func.data_desligamento >= hojeISO());
      return { user_id: S.sessao, funcionario: func ? funcView(func) : null, perfis, email: func?.email,
        vinculos: ativo_ ? [funcView(func)] : [], meusIds: func ? [func.id] : [], desligado: !!func && !ativo_,
        empresas: S.empresas.filter((e) => perfis.some((p) => p.empresa_id === e.id)), locais: S.locais.filter((l) => perfis.some((p) => p.empresa_id === l.empresa_id)) };
    },
    async conferirRegras(datas) { return datas.map((d) => ({ data: d, limite: limiteSemanal(d), max_dias: maxDiasSemana(d) })); },
    async registrar(tipo, geo, viagem, motivo, foto, chave) {
      if (semInternet()) erro(CONTINGENCIA);
      S.idem ||= {};
      if (chave && S.idem[S.sessao + chave]) return { ...S.idem[S.sessao + chave], _repetida: true };
      if (foto) { const b = new Uint8Array(await foto.blob.arrayBuffer());   // mesma conferência da Edge Function app-ponto-verificar-foto
        if (b.length < 1024 || !(b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff)) erro("O arquivo enviado não é uma foto válida.");
        const sha = [...new Uint8Array(await crypto.subtle.digest("SHA-256", b))].map((x) => x.toString(16).padStart(2, "0")).join("");
        if (sha !== foto.sha256) erro("A foto foi alterada no caminho. Tire outra."); }
      const f = meuFunc(); if (!f) erro("Você não tem cadastro de funcionário.");
      if (f.data_desligamento && f.data_desligamento < hojeISO()) erro("Seu vínculo está encerrado. Procure o RH.");
      await new Promise((r) => setTimeout(r, 350));
      const r = await inserir(f, tipo, geo, viagem, null, motivo);
      if (foto) Object.assign(r, { foto_path: S.sessao + "/" + uid() + ".jpg", foto_sha256: foto.sha256, foto_url: URL.createObjectURL(foto.blob) });
      if (chave) S.idem[S.sessao + chave] = r;
      return r;
    },
    async urlFoto(r) { return r.foto_url || null; },
    async motivos() { const f = meuFunc(); const oc = S.pausasOcultas[f?.id] || []; return MOTIVOS_PADRAO.filter((m) => !oc.includes(m.codigo)); },
    async motivosDe(id) { const f = S.funcionarios.find((x) => x.id === id); if (!f || !podeVer(f)) erro("Sem permissão.");
      const oc = S.pausasOcultas[id] || []; return MOTIVOS_PADRAO.map((m) => ({ ...m, visivel: !oc.includes(m.codigo) })); },
    async definirPausas(id, codigos) { const f = S.funcionarios.find((x) => x.id === id); podeGerir(f);
      S.pausasOcultas[id] = MOTIVOS_PADRAO.map((m) => m.codigo).filter((c) => c !== "almoco" && !codigos.includes(c)); },
    async horarioPadrao(id) { const f = S.funcionarios.find((x) => x.id === id); if (!f || !podeVer(f)) erro("Sem permissão."); return S.horarios[id] || null; },
    async definirHorario(id, ini, fim) { const f = S.funcionarios.find((x) => x.id === id); podeGerir(f);
      if (!!ini !== !!fim) erro("Informe a entrada e a saída."); if (ini && fim <= ini) erro("A saída precisa ser depois da entrada, no mesmo dia.");
      if (ini) S.horarios[id] = { inicio: ini, fim }; else delete S.horarios[id]; },
    async regrasMarcacao() { return [{ empresa_id: null, ...REGRAS_MARCACAO_PADRAO }]; },
    async conferir(id, de, ate) { const f = S.funcionarios.find((x) => x.id === id); if (!f || !podeVer(f)) erro("Sem permissão."); return conferirDemo(f, de, ate); },
    async cpfSituacao() { return { precisa: false }; },
    async confirmarCpf() { return { ok: true }; },
    async jornadas() { return S.jornadas; },
    async saldos() {
      return S.funcionarios.filter(podeVer).map((f) => {
        const ap = apurar(f, f.inicio_banco_horas, ontem());
        const apurado = ap.reduce((s, x) => s + x.saldo_min, 0);
        const lanc = S.banco.filter((b) => b.funcionario_id === f.id && b.data <= hojeISO()).reduce((s, b) => s + b.minutos, 0);
        return { funcionario_id: f.id, saldo_min: apurado + lanc, apurado_min: apurado, lancamentos_min: lanc,
          faltas: ap.filter((x) => x.situacao === "falta").length, dias_incompletos: ap.filter((x) => x.situacao === "incompleto").length,
          apurado_desde: [f.inicio_banco_horas, f.data_admissao].sort().pop(), cafe_excedente_min: ap.reduce((s, x) => s + (x.cafe_excedente_min || 0), 0) };
      });
    },
    async apuracao(id, de, ate) { const f = S.funcionarios.find((x) => x.id === id); if (!f || !podeVer(f)) erro("Sem permissão."); return apurar(f, de, ate); },
    async lancamentos(id) { return S.banco.filter((b) => b.funcionario_id === id).sort((a, b) => b.lancado_em.localeCompare(a.lancado_em)); },
    async calendario() { return S.calendario.filter((c) => c.ativo && (!c.empresa_id || papelEm(c.empresa_id))).sort((a, b) => a.data.localeCompare(b.data)); },
    async definirDia(empresas, data, tipo, nome, minutos) {
      if (!empresas.length) erro("Escolha ao menos uma loja.");
      if (!data || (nome || "").trim().length < 3) erro("Informe a data e o nome (mínimo 3 letras).");
      for (const e of empresas) {
        if (papelEm(e) !== "rh") erro("Só Admin ou Super admin definem feriados e abonos da loja.");
        S.calendario.filter((c) => c.empresa_id === e && c.data === data && c.ativo).forEach((c) => (c.ativo = false));
        S.calendario.push({ id: uid(), empresa_id: e, data, tipo, nome: nome.trim(), minutos_abonados: minutos || null, ativo: true });
      }
    },
    async removerDia(id) { const c = S.calendario.find((x) => x.id === id);
      if (!c.empresa_id) erro("Feriado nacional não pode ser removido. Se a loja abriu, o trabalho conta como hora extra.");
      if (papelEm(c.empresa_id) !== "rh") erro("Só Admin ou Super admin removem feriados e abonos."); c.ativo = false; },
    async atestados() {
      return S.atestados.filter((a) => { const f = S.funcionarios.find((x) => x.id === a.funcionario_id); return f.user_id === S.sessao || ["rh", "auditor"].includes(papelEm(f.empresa_id)); })
        .sort((a, b) => b.enviado_em.localeCompare(a.enviado_em));
    },
    async enviarAtestado(d) {
      const f = d.funcionario_id ? S.funcionarios.find((x) => x.id === d.funcionario_id) : meuFunc();
      const rhAqui = papelEm(f.empresa_id) === "rh";
      if (f.user_id !== S.sessao && !rhAqui) erro("Só o próprio colaborador ou Admin/Super admin enviam atestado.");
      if (!d.inicio || !d.fim || d.fim < d.inicio) erro("Período do atestado inválido.");
      if (!d.arquivo && !rhAqui) erro("Anexe a foto ou o PDF do atestado.");
      const auto = rhAqui && f.user_id !== S.sessao;
      S.atestados.push({ id: uid(), empresa_id: f.empresa_id, funcionario_id: f.id, funcionario_nome: f.nome, data_inicio: d.inicio, data_fim: d.fim,
        minutos_por_dia: d.minutos || null, observacao: d.observacao || null, anexo_path: d.arquivo ? "demo" : null, anexo_url: d.arquivo?.url || null,
        anexo_tipo: d.arquivo?.tipo, enviado_por: S.sessao, enviado_em: new Date().toISOString(), situacao: auto ? "aprovado" : "pendente" });
    },
    async decidirAtestado(id, aprovar, motivo) {
      const a = S.atestados.find((x) => x.id === id); const f = S.funcionarios.find((x) => x.id === a.funcionario_id);
      if (papelEm(a.empresa_id) !== "rh") erro("Só Admin ou Super admin aprovam atestados.");
      if (f.user_id === S.sessao) erro("Ninguém aprova o próprio atestado.");
      if (a.situacao !== "pendente") erro("Atestado já decidido.");
      if (!aprovar && (motivo || "").trim().length < 5) erro("Escreva o motivo da recusa (mínimo 5 letras).");
      Object.assign(a, { situacao: aprovar ? "aprovado" : "rejeitado", motivo_decisao: motivo || null, decidido_em: new Date().toISOString() });
    },
    async urlAnexo(a) { return a.anexo_url ? { url: a.anexo_url, tipo: a.anexo_tipo } : null; },
    async lancar(id, data, tipo, minutos, motivo) {
      const f = S.funcionarios.find((x) => x.id === id);
      if (papelEm(f.empresa_id) !== "rh") erro("Só Admin ou Super admin lançam no banco de horas.");
      if (f.user_id === S.sessao) erro("Você não pode lançar horas para si mesmo.");
      if (!(Math.abs(minutos) > 0)) erro("Informe a quantidade de horas.");
      if ((motivo || "").trim().length < 5) erro("Escreva o motivo (mínimo 5 letras).");
      S.banco.push({ id: uid(), empresa_id: f.empresa_id, funcionario_id: f.id, data: data || hojeISO(), tipo, minutos: TIPOS_LANC[tipo].sinal * Math.abs(minutos),
        motivo: motivo.trim(), lancado_por: S.sessao, lancado_em: new Date().toISOString() });
    },
    async meusRegistros() { const f = meuFunc(); return S.registros.filter((r) => r.funcionario_id === f?.id).map((r) => ({ ...r, validacao: S.validacoes.find((v) => v.registro_id === r.id) })).sort((a, b) => b.marcado_em.localeCompare(a.marcado_em)); },
    async validacoes() {
      return S.registros.filter((r) => precisaValidar(r)).map((r) => {
        const f = S.funcionarios.find((x) => x.id === r.funcionario_id); const v = S.validacoes.find((x) => x.registro_id === r.id);
        return podeVer(f) && f.user_id !== S.sessao ? { ...r, registro_id: r.id, foto_url: r.foto_url, funcionario_nome: f.nome, local_mais_proximo: S.locais.find((l) => l.id === r.local_id)?.nome,
          razao: EXIGE_VALIDACAO.includes(r.situacao_geo) ? "localizacao" : "pausa", motivo_pausa_nome: r.motivo_pausa ? motivoNome(r.motivo_pausa) : null,
          validacao: v?.decisao || "pendente", motivo_validacao: v?.motivo, decidido_em: v?.decidido_em } : null;
      }).filter(Boolean).sort((a, b) => b.marcado_em.localeCompare(a.marcado_em));
    },
    async validar(id, aprovar, motivo) {
      const r = S.registros.find((x) => x.id === id); const f = S.funcionarios.find((x) => x.id === r.funcionario_id);
      if (f.user_id === S.sessao) erro("Ninguém valida a própria marcação.");
      if (!["rh", "gestor"].includes(papelEm(r.empresa_id))) erro("Só Gestor, Admin ou Super admin da loja podem validar.");
      if (!aprovar && (motivo || "").trim().length < 5) erro("Escreva o motivo da rejeição (mínimo 5 letras).");
      if (S.validacoes.some((v) => v.registro_id === id)) erro("Esta marcação já foi validada.");
      S.validacoes.push({ registro_id: id, empresa_id: r.empresa_id, funcionario_id: f.id, decisao: aprovar ? "aprovado" : "rejeitado", motivo, decidido_por: S.sessao, decidido_em: new Date().toISOString() });
    },
    async colaboradores() { return S.funcionarios.filter(podeVer).map(funcView); },
    async escalas(de, ate) { return S.escalas.filter((e) => e.data >= de && e.data <= ate && podeVer(S.funcionarios.find((f) => f.id === e.funcionario_id))); },
    async salvarEscala(d) {
      const f = S.funcionarios.find((x) => x.id === d.funcionario_id);
      if (!["rh", "gestor"].includes(papelEm(f.empresa_id))) erro("Só Gestor, Admin ou Super admin montam a escala.");
      if (d.data < hojeISO()) erro("Escala de dia que já passou não muda.");
      salvarEscalaDemo(f, d.data, d);
    },
    async gerarEscala(ids, de, ate, ini, ai, min, sob) {
      if (ate < de || (new Date(ate) - new Date(de)) / 864e5 > 62) erro("Escolha um período de até 2 meses.");
      let n = 0;
      for (const id of ids) {
        const f = S.funcionarios.find((x) => x.id === id);
        if (!["rh", "gestor"].includes(papelEm(f.empresa_id))) erro("Só Gestor, Admin ou Super admin montam a escala.");
        for (let d = [de, hojeISO(), f.data_admissao].sort().pop(); d <= ate && (!f.data_desligamento || d <= f.data_desligamento); d = somaDias(d, 1)) {
          if (!sob && S.escalas.some((e) => e.funcionario_id === id && e.data === d)) continue;
          const fer = S.calendario.some((c) => c.ativo && c.data === d && c.tipo === "feriado" && c.minutos_abonados == null && (!c.empresa_id || c.empresa_id === f.empresa_id));
          const pl = planoDia(fer ? 0 : minJornadaDemo(f, d), ini, ai, min); if (!pl) erro(`Com entrada às ${ini}, o turno de ${f.nome} passa da meia-noite.`);
          salvarEscalaDemo(f, d, pl); n++;
        }
      }
      return n;
    },
    async agendaJornadas() { return S.agendaJ.filter((a) => podeVer(S.funcionarios.find((f) => f.id === a.funcionario_id))); },
    async agendarJornada(ids, jornadaId, data) {
      const j = S.jornadas.find((x) => x.id === jornadaId); if (!j) erro("Jornada não encontrada.");
      if (!data || data < hojeISO()) erro("Mudança de jornada só vale de hoje em diante.");
      for (const id of ids) {
        const f = S.funcionarios.find((x) => x.id === id);
        if (papelEm(f.empresa_id) !== "rh") erro("Só Admin ou Super admin mudam a jornada.");
        const pr = problemaJornada(j, data, f.empresa_id, S.instrumentos || []); if (pr) erro(pr);
        S.agendaJ = S.agendaJ.filter((a) => !(a.funcionario_id === id && a.a_partir_de === data));
        S.agendaJ.push({ id: uid(), empresa_id: f.empresa_id, funcionario_id: id, jornada_id: jornadaId, a_partir_de: data, criado_por: S.sessao });
      }
      return ids.length;
    },
    async cancelarJornada(id) {
      const a = S.agendaJ.find((x) => x.id === id); if (!a) erro("Mudança não encontrada.");
      if (papelEm(a.empresa_id) !== "rh") erro("Só Admin ou Super admin mudam a jornada.");
      if (a.a_partir_de <= hojeISO()) erro("Jornada que já começou a valer não pode ser removida.");
      S.agendaJ = S.agendaJ.filter((x) => x.id !== id);
    },
    async criarColaborador(d) {
      const loja = S.locais.find((l) => l.id === d.local_id); if (!loja) erro("Escolha a loja.");
      if (papelEm(loja.empresa_id) !== "rh") erro("Só Admin ou Super admin da loja cadastram colaboradores.");
      if (["ADMIN", "SUPER_ADMIN"].includes(d.perfil) && !ehSuper()) erro("Só Super admin concede perfil Admin ou Super admin.");
      if (!cpfValido(d.cpf)) erro("CPF inválido.");
      if (S.funcionarios.some((f) => f.empresa_id === loja.empresa_id && f.cpf === soDigitos(d.cpf))) erro("Já existe um colaborador com este CPF nesta loja.");
      if (d.email && S.funcionarios.some((f) => f.email === d.email)) erro("Já existe um login com este e-mail.");
      const f = novoFunc({ nome: d.nome.trim(), cpf: soDigitos(d.cpf), matricula: d.matricula || null, empresa_id: loja.empresa_id, local_padrao_id: loja.id,
        data_admissao: d.data_admissao || hojeISO(), gestor_id: d.gestor_id || null, email: d.email, jornada_id: d.jornada_id || "jor-44",
        inicio_banco_horas: [d.data_admissao || hojeISO(), hojeISO()].sort().pop() });
      darPerfil(f.user_id, f.empresa_id, d.perfil || "VENDEDOR");
      if (d.gestor_id) { const g = S.funcionarios.find((x) => x.id === d.gestor_id); const pg = S.perfis.find((x) => x.user_id === g.user_id && x.empresa_id === f.empresa_id);
        if (!pg || pg.perfil === "VENDEDOR") darPerfil(g.user_id, f.empresa_id, "ADMIN_LOJA"); }
      return { funcionario: f, login: d.email || soDigitos(d.cpf), senha_temporaria: "Yk" + Math.random().toString(36).slice(2, 12) };
    },
    async atualizarColaborador(id, d) {
      const f = S.funcionarios.find((x) => x.id === id); if (papelEm(f.empresa_id) !== "rh") erro("Só Admin ou Super admin editam colaboradores.");
      const atual = funcView(f).perfil;
      const loja = S.locais.find((l) => l.id === d.local_id);
      if (loja && loja.empresa_id !== f.empresa_id) erro("A loja padrão precisa ser do mesmo CNPJ do colaborador. Para mudar de CNPJ, desligue e cadastre de novo.");
      if (d.gestor_id === id) erro("O colaborador não pode ser gestor de si mesmo.");
      if (f.user_id === S.sessao && d.perfil !== atual) erro("Você não pode alterar o seu próprio perfil.");
      if (d.perfil !== atual && [d.perfil, atual].some((x) => ["ADMIN", "SUPER_ADMIN"].includes(x)) && !ehSuper()) erro("Só Super admin concede ou retira perfil Admin ou Super admin.");
      Object.assign(f, { nome: d.nome.trim(), matricula: d.matricula || null, local_padrao_id: d.local_id, gestor_id: d.gestor_id || null, jornada_id: d.jornada_id || f.jornada_id });
      darPerfil(f.user_id, f.empresa_id, d.perfil);
    },
    async criarAcesso(id, email, perfil) {
      const f = S.funcionarios.find((x) => x.id === id);
      if (papelEm(f.empresa_id) !== "rh") erro("Só Admin ou Super admin da loja criam acessos.");
      if (f.user_id) erro("Este colaborador já tem login.");
      if (email && S.funcionarios.some((x) => x.email === email)) erro("Já existe um login com este e-mail.");
      f.user_id = uid(); f.email = email || null; darPerfil(f.user_id, f.empresa_id, perfil || "VENDEDOR");
      return { funcionario: f, login: email || f.cpf, senha_temporaria: "Yk" + Math.random().toString(36).slice(2, 12) };
    },
    async redefinirSenha(id) {
      const f = S.funcionarios.find((x) => x.id === id);
      if (papelEm(f.empresa_id) !== "rh" || f.user_id === S.sessao) erro("Você não pode redefinir a senha desta pessoa.");
      const pf = S.perfis.find((x) => x.user_id === f.user_id && x.empresa_id === f.empresa_id);
      if (["ADMIN", "SUPER_ADMIN"].includes(pf?.perfil) && !ehSuper()) erro("Senha de Admin ou Super admin só o Super admin redefine.");
      return { login: f.email || f.cpf, senha_temporaria: "Yk" + Math.random().toString(36).slice(2, 12) };
    },
    async inativar(id, data) {
      const f = S.funcionarios.find((x) => x.id === id);
      if (f.user_id === S.sessao) erro("Você não pode inativar o próprio cadastro.");
      if (!data || data < f.data_admissao) erro("A data de desligamento não pode ser antes da admissão.");
      f.data_desligamento = data;
    },
    async reativar(id) { S.funcionarios.find((x) => x.id === id).data_desligamento = null; },
    // ---- Espelho e correções (mesmas regras das funções da migração 14) ----
    async registrosDe(funcId, de, ate) {
      const f = S.funcionarios.find((x) => x.id === funcId); if (!f || !podeVer(f)) erro("Sem permissão.");
      return S.registros.filter((r) => r.funcionario_id === funcId && diaChave(r.marcado_em) >= de && diaChave(r.marcado_em) <= ate)
        .map((r) => ({ ...r, validacao: S.validacoes.find((v) => v.registro_id === r.id) }));
    },
    async ajustes(o = {}) {
      return S.ajustes.filter((a) => podeVer(S.funcionarios.find((f) => f.id === a.funcionario_id)) && (!o.funcionarioId || a.funcionario_id === o.funcionarioId)
        && (!o.situacao || a.situacao === o.situacao)).sort((a, b) => b.solicitado_em.localeCompare(a.solicitado_em)).map((a) => ({ ...a }));
    },
    async solicitarAjuste(d) {
      if (!["inclusao", "desconsideracao"].includes(d.tipo_ajuste)) erro("Tipo de correção inválido");
      if ((d.motivo || "").trim().length < 5) erro("Explique o motivo (mínimo 5 letras)");
      let f, r = null;
      if (d.tipo_ajuste === "desconsideracao") { r = S.registros.find((x) => x.id === d.registro_id); if (!r) erro("Marcação não encontrada"); f = S.funcionarios.find((x) => x.id === r.funcionario_id);
        if (S.ajustes.some((a) => a.registro_id === r.id && ["pendente", "aprovado"].includes(a.situacao))) erro("Já existe uma correção pendente ou aprovada para esta marcação"); }
      else {
        if (!TIPOS[d.tipo_marcacao] || !d.data_hora) erro("Informe o tipo e a data e hora da marcação esquecida");
        if (new Date(d.data_hora) > new Date()) erro("Não é possível incluir marcação no futuro");
        f = d.funcionario_id ? S.funcionarios.find((x) => x.id === d.funcionario_id) : meuFunc();
        const dia = diaChave(d.data_hora);
        if (!f) erro("Colaborador não encontrado para esta data");
        if (dia < f.data_admissao || (f.data_desligamento && dia > f.data_desligamento)) erro("A data está fora do período do vínculo");
      }
      if (f.user_id !== S.sessao && papelEm(f.empresa_id) !== "rh") erro("Só o próprio colaborador ou Admin/Super admin solicitam correção");
      const dh = d.data_hora ? new Date(d.data_hora) : null; if (dh) dh.setSeconds(0, 0);
      const a = { id: uid(), empresa_id: f.empresa_id, funcionario_id: f.id, tipo_ajuste: d.tipo_ajuste, registro_id: r?.id || null,
        tipo_marcacao: r ? null : d.tipo_marcacao, data_hora: dh ? dh.toISOString() : null, motivo: d.motivo.trim(), anexo_path: null,
        solicitado_por: S.sessao, solicitado_em: new Date().toISOString(), situacao: "pendente" };
      S.ajustes.push(a); return { ...a };
    },
    async decidirAjuste(id, aprovar, motivo) {
      const a = S.ajustes.find((x) => x.id === id); if (!a) erro("Correção não encontrada");
      const f = S.funcionarios.find((x) => x.id === a.funcionario_id);
      if (a.solicitado_por === S.sessao || f.user_id === S.sessao) erro("Ninguém decide a própria correção");
      if (!(papelEm(f.empresa_id) === "rh" || (papelEm(f.empresa_id) === "gestor" && eSuperior(f.id)))) erro("Só o gestor do colaborador (ou superior) ou Admin/Super admin decidem");
      if (a.situacao !== "pendente") erro("Correção já decidida");
      if (!aprovar && (motivo || "").trim().length < 5) erro("Escreva o motivo da recusa (mínimo 5 letras)");
      Object.assign(a, { situacao: aprovar ? "aprovado" : "rejeitado", motivo_decisao: (motivo || "").trim() || null, decidido_por: S.sessao, decidido_em: new Date().toISOString() });
    },
    async dadosExportacao(empresaId, de, ate) {
      if (papelEm(empresaId) !== "rh") erro("Só Admin ou Super admin geram os arquivos fiscais.");
      const empresa = { ...S.empresas.find((e) => e.id === empresaId), tipo_documento: "cnpj" };
      const vinculos = S.funcionarios.filter((f) => f.empresa_id === empresaId && f.data_admissao <= ate && (!f.data_desligamento || f.data_desligamento >= de));
      const apuracoes = Object.fromEntries(vinculos.map((f) => [f.id, apurar(f, de, ate)]));
      return { empresa, registros: S.registros.filter((r) => r.empresa_id === empresaId && diaChave(r.marcado_em) <= ate).sort((a, b) => a.nsr - b.nsr),
        vinculos, ajustes: S.ajustes.filter((a) => a.empresa_id === empresaId), escalas: S.escalas.filter((e) => e.empresa_id === empresaId && e.data >= de && e.data <= ate),
        lancamentos: S.banco.filter((b) => b.empresa_id === empresaId && b.data >= de && b.data <= ate), apuracoes, faltando: [] };
    },
    // ---- Acordos e convenções (mesmas regras da migração 16) ----
    async instrumentos() { S.instrumentos ||= []; return S.instrumentos.filter((i) => i.empresas.some((e) => papelEm(e))).map((i) => ({ ...i })); },
    async registrarInstrumento(d) {
      S.instrumentos ||= [];
      if (!d.empresas?.length) erro("Escolha ao menos uma empresa");
      if (d.empresas.some((e) => papelEm(e) !== "rh")) erro("Só Admin ou Super admin de todas as empresas escolhidas cadastram acordo/convenção");
      if (!d.regras || !Object.keys(d.regras).length) erro("Informe ao menos uma regra que o instrumento muda");
      if ((d.numero_registro || "").trim().length < 3 || (d.sindicato || "").trim().length < 3) erro("Informe o número de registro e o sindicato");
      if (!d.vigencia_inicio || !d.vigencia_fim || d.vigencia_fim < d.vigencia_inicio) erro("Vigência inválida");
      const i = { id: uid(), ...d, criado_por: S.sessao, criado_em: new Date().toISOString(), cancelado: false };
      S.instrumentos.push(i); return i.id;
    },
    async cancelarInstrumento(id, motivo) {
      const i = (S.instrumentos || []).find((x) => x.id === id); if (!i) erro("Acordo/convenção não encontrado");
      if (i.empresas.some((e) => papelEm(e) !== "rh")) erro("Sem permissão");
      if ((motivo || "").trim().length < 5) erro("Explique o motivo (mínimo 5 letras)");
      Object.assign(i, { cancelado: true, motivo_cancelamento: motivo.trim(), cancelado_em: new Date().toISOString() });
    },
    async conferirEscala(funcId, de, ate) {
      const f = S.funcionarios.find((x) => x.id === funcId); if (!f || !podeVer(f)) erro("Sem permissão");
      return conferirEscalaLocal(f, de, ate, S.escalas.filter((e) => e.funcionario_id === funcId), S.instrumentos || [], S.calendario);
    },
    async registrosPorIds(ids) { return S.registros.filter((r) => ids.includes(r.id) && podeVer(S.funcionarios.find((f) => f.id === r.funcionario_id))); },
    async sugestaoCalibracao(localId) {
      const l = S.locais.find((x) => x.id === localId);
      const pts = S.registros.filter((r) => r.latitude != null && (r.precisao_m ?? 99) <= 30 && !r.em_viagem && S.funcionarios.find((f) => f.id === r.funcionario_id)?.local_padrao_id === localId);
      if (!pts.length) return { marcacoes: 0, colaboradores: 0, latitude: null };
      const med = (a) => { const o = a.slice().sort((x, y) => x - y); return o[Math.floor(o.length / 2)]; };
      const mlat = med(pts.map((p) => +p.latitude)), mlon = med(pts.map((p) => +p.longitude));
      const perto = pts.filter((p) => distanciaM(+p.latitude, +p.longitude, mlat, mlon) <= 60);
      const lat = perto.reduce((a, p) => a + +p.latitude, 0) / perto.length, lon = perto.reduce((a, p) => a + +p.longitude, 0) / perto.length;
      const ds = perto.map((p) => distanciaM(+p.latitude, +p.longitude, lat, lon)).sort((a, b) => a - b);
      return { latitude: lat, longitude: lon, marcacoes: perto.length, colaboradores: new Set(perto.map((p) => p.funcionario_id)).size,
        dispersao_m: ds[Math.floor(ds.length * 0.8)] || 0, distancia_atual_m: l.latitude != null ? distanciaM(lat, lon, l.latitude, l.longitude) : null };
    },
    async aplicarSugestao(localId) {
      const l = S.locais.find((x) => x.id === localId); if (!["gestor", "rh"].includes(papelEm(l.empresa_id))) erro("Só gestor ou RH da empresa calibra o local.");
      const s = await this.sugestaoCalibracao(localId);
      if (s.marcacoes < 5) erro("Ainda não há marcações suficientes nesta loja (mínimo 5 com GPS bom).");
      if (s.dispersao_m > 30) erro("As marcações estão muito espalhadas. Calibre no local.");
      Object.assign(l, { latitude: s.latitude, longitude: s.longitude, origem_coordenada: "calibracao", calibrado_em: new Date().toISOString() });
    },
    async salvarRaio(localId, raio) { const l = S.locais.find((x) => x.id === localId); if (papelEm(l.empresa_id) !== "rh") erro("Só Admin da loja muda o raio."); l.raio_metros = raio; },
    async calibrar(localId, geo) {
      if (geo.acc > 30) erro(`Precisão do GPS insuficiente (${Math.round(geo.acc)} m; máximo 30 m). Tente perto da porta ou da vitrine.`);
      Object.assign(S.locais.find((l) => l.id === localId), { latitude: geo.lat, longitude: geo.lon, origem_coordenada: "calibracao", calibrado_em: new Date().toISOString() });
    },
    // Localização simulada (o navegador da prévia não libera GPS)
    simularGeo(cenario) {
      const f = meuFunc(); const padrao = S.locais.find((l) => l.id === f?.local_padrao_id) || S.locais[0];
      const outra = S.locais.find((l) => l.id !== padrao.id && l.empresa_id !== padrao.empresa_id) || S.locais[1];
      const m = (l, metros, acc = 8) => ({ lat: l.latitude + metros / 111320, lon: l.longitude, acc });
      return ({ na_loja: m(padrao, 14), outra_loja: m(outra, 10), longe: { lat: -20.6639, lon: -43.786, acc: 11 }, perto: m(padrao, 95),
        impreciso: m(padrao, 400, 650), sem: null })[cenario];
    },
  };
}

