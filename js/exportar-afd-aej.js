"use strict";
/* =====================================================================
   Geração do AFD e do AEJ (Portaria MTP 671/2021, leiautes oficiais: AFD versão 004, AEJ versão 002)
   Arquivo independente (não usa outras partes do app), para poder ser testado no Node.
   - AFD: largura fixa, ISO-8859-1, linhas com CRLF, CRC-16 (KERMIT) nos registros 1 a 5, SHA-256 encadeado no 7.
   - AEJ: campos separados por "|", ISO-8859-1, CRLF.
   O que ainda depende de decisão ou cadastro externo vem em "pendencias" (o app mostra antes do download).
   ===================================================================== */
const LEIAUTE = {
  fuso: "America/Sao_Paulo",
  offset: "-0300",                       // Brasil sem horário de verão desde 2019
  assinatura: "ASSINATURA_DIGITAL_EM_ARQUIVO_P7S",
};

/* ---------- utilidades de formatação ---------- */
const lfPad = (v, n) => String(v ?? "").slice(0, n).padEnd(n, " ");     // texto: à esquerda, completa com espaços
const lfNum = (v, n) => String(v ?? "").replace(/\D/g, "").slice(-n).padStart(n, "0");
const lfDig = (v) => String(v ?? "").replace(/\D/g, "");
// Partes da data/hora no fuso de Brasília
function lfPartes(iso) {
  const s = new Date(iso).toLocaleString("sv-SE", { timeZone: LEIAUTE.fuso, hour12: false });   // "AAAA-MM-DD hh:mm:ss"
  const [d, h] = s.split(" ");
  return { d, hh: h.slice(0, 2), mm: h.slice(3, 5) };
}
// DH do leiaute: AAAA-MM-ddThh:mm:00-0300 (segundos sempre 00)
const lfDH = (iso) => { const p = lfPartes(iso); return `${p.d}T${p.hh}:${p.mm}:00${LEIAUTE.offset}`; };
const lfData = (iso) => lfPartes(iso).d;
const lfHHMM = (t) => String(t || "").slice(0, 5).replace(":", "");

/* ---------- CRC-16/KERMIT (CCITT-TRUE): polinômio 0x1021 refletido, início 0, sem XOR final ---------- */
function crc16Kermit(bytes) {
  let crc = 0x0000;
  for (const b of bytes) {
    crc ^= b;
    for (let i = 0; i < 8; i++) crc = crc & 1 ? (crc >>> 1) ^ 0x8408 : crc >>> 1;
  }
  return crc.toString(16).toUpperCase().padStart(4, "0");
}

/* ---------- ISO-8859-1 ---------- */
// Caracteres fora do Latin-1 viram "?" (e são listados nas pendências)
function paraLatin1(txt) {
  const out = new Uint8Array(txt.length); let trocados = 0;
  for (let i = 0; i < txt.length; i++) { const c = txt.charCodeAt(i); if (c > 255) { out[i] = 63; trocados++; } else out[i] = c; }
  return { bytes: out, trocados };
}
const latin1 = (txt) => paraLatin1(txt).bytes;

async function sha256Hex(txt) {
  const b = await globalThis.crypto.subtle.digest("SHA-256", latin1(txt));
  return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
}

/* =====================================================================
   AFD
   dados = {
     empresa: { documento, tipo_documento ("cnpj"|"cpf"), razao_social, cno_caepf? },
     registros: [{ nsr, marcado_em, cpf, origem ("online"|"offline") }]   // TODAS as marcações da empresa até "ate" (para a cadeia de hash)
     de, ate: "AAAA-MM-DD", geradoEm: Date,
     cfg: { inpi, desenvolvedor: { tipo (1 CNPJ | 2 CPF), documento }, modelo, coletor ("01".."05") }
   }
   ===================================================================== */
async function gerarAFD(dados) {
  const { empresa, de, ate, cfg } = dados;
  const geradoEm = dados.geradoEm || new Date();
  const pend = [];
  const linhas = [];
  const comCRC = (s) => s + crc16Kermit(latin1(s));

  if (!cfg.inpi) pend.push("Número de registro do REP-P no INPI não cadastrado: o campo vai em branco no cabeçalho e no nome do arquivo.");
  if (!cfg.desenvolvedor?.documento) pend.push("CNPJ/CPF do desenvolvedor do REP-P não cadastrado: o campo vai em branco no cabeçalho.");
  pend.push("Sem assinatura digital: o AFD oficial vai acompanhado do arquivo .p7s assinado com certificado ICP-Brasil do empregador (a fazer no servidor).");
  pend.push("Só há registros do tipo 7 (marcações). Os tipos 2 (empregador), 4 (ajuste do relógio), 5 (empregado) e 6 (eventos) precisam de NSR próprio no banco: hoje o NSR só conta marcações.");
  pend.push("O leiaute não diz como concatenar os campos para o hash do tipo 7. Aqui: os 73 primeiros caracteres da linha + hash anterior (em minúsculas). Confirmar com o validador oficial.");

  // Tipo 1: cabeçalho (302 caracteres)
  const tpEmp = empresa.tipo_documento === "cpf" ? "2" : "1";
  linhas.push(comCRC("000000000" + "1" + tpEmp + lfNum(empresa.documento, 14) + lfPad(lfDig(empresa.cno_caepf), 14)
    + lfPad(empresa.razao_social, 150) + lfPad(cfg.inpi, 17) + de + ate + lfDH(geradoEm.toISOString()) + "004"
    + lfPad(cfg.desenvolvedor?.tipo || "1", 1) + lfPad(lfDig(cfg.desenvolvedor?.documento), 14) + lfPad(cfg.modelo || "REP-P", 30)));

  // Tipo 7: marcações (137 caracteres). A cadeia começa no NSR 1, mesmo que o período comece depois.
  const regs = [...dados.registros].sort((a, b) => a.nsr - b.nsr);
  let anterior = "", esperado = 1, qtd7 = 0;
  for (const r of regs) {
    if (r.nsr !== esperado) pend.push(`NSR ${r.nsr} fora de sequência (esperado ${esperado}). Confira a cadeia no banco antes de entregar.`);
    esperado = r.nsr + 1;
    const dh = lfDH(r.marcado_em);
    const base = lfNum(r.nsr, 9) + "7" + dh + lfNum(r.cpf, 12) + dh + lfPad(cfg.coletor || "02", 2) + (r.origem === "offline" ? "1" : "0");
    const hash = await sha256Hex(base + anterior);
    anterior = hash;
    const dia = lfData(r.marcado_em);
    if (dia >= de && dia <= ate) { linhas.push(base + hash); qtd7++; }
  }

  // Tipo 9: trailer
  linhas.push("999999999" + [0, 0, 0, 0, 0, qtd7].map((n) => lfNum(n, 9)).join("") + "9");
  linhas.push(lfPad(LEIAUTE.assinatura, 100));

  const texto = linhas.join("\r\n") + "\r\n";
  const { bytes, trocados } = paraLatin1(texto);
  if (trocados) pend.push(`${trocados} caractere(s) fora do ISO-8859-1 trocados por "?".`);
  const nome = `AFD${lfNum(cfg.inpi, 17)}${lfNum(empresa.documento, 14)}REP_P.txt`;
  return { nome, texto, bytes, qtdMarcacoes: qtd7, pendencias: pend };
}

/* =====================================================================
   AEJ
   dados = {
     empresa, de, ate, geradoEm, cfg: { inpi, programa: { nome, versao }, desenvolvedor: { tipo, documento, razao_social, email } },
     vinculos: [{ id, cpf, nome, matricula }],
     registros: [{ id, funcionario_id, tipo, marcado_em }],                     // marcações originais do período
     ajustes:   [{ funcionario_id, tipo_ajuste, registro_id, tipo_marcacao, data_hora, motivo, situacao }],
     escalas:   [{ funcionario_id, data, folga, inicio, fim, almoco_inicio, almoco_fim }],
     apuracoes: { [funcionario_id]: [{ data, previsto_min, saldo_min, situacao }] },
     lancamentos: [{ funcionario_id, data, minutos (com sinal), motivo }]     // banco de horas manual
   }
   ===================================================================== */
const AEJ_TIPO = { entrada: "E", fim_intervalo: "E", inicio_intervalo: "S", saida: "S" };
function gerarAEJ(dados) {
  const { empresa, de, ate, cfg } = dados;
  const geradoEm = dados.geradoEm || new Date();
  const pend = [];
  const L = { "01": [], "02": [], "03": [], "04": [], "05": [], "06": [], "07": [], "08": [] };
  const add = (t, campos) => L[t].push([t, ...campos].map((c) => String(c ?? "").replace(/[|\r\n]/g, " ")).join("|"));

  if (!cfg.inpi) pend.push("Número do REP-P no INPI não cadastrado (registro 02).");
  if (!cfg.desenvolvedor?.documento || !cfg.desenvolvedor?.email) pend.push("Dados do desenvolvedor do programa (registro 08) incompletos.");
  pend.push("Sem assinatura digital (.p7s com certificado ICP-Brasil): a fazer no servidor.");
  pend.push("Ausências e banco de horas (registro 07) seguem um mapeamento proposto: revisar com o contador.");

  add("01", [empresa.tipo_documento === "cpf" ? 2 : 1, lfDig(empresa.documento), lfDig(empresa.caepf), lfDig(empresa.cno), empresa.razao_social,
    de, ate, lfDH(geradoEm.toISOString()), "002"]);
  add("02", [1, 3, cfg.inpi || ""]);   // idRepAej 1; tpRep 3 = REP-P

  // Horários contratuais (04) a partir da escala do dia
  const horarios = new Map();
  const codHorario = (e) => {
    if (!e || e.folga) return "";
    const chave = [e.inicio, e.fim, e.almoco_inicio, e.almoco_fim].map(lfHHMM).join("-");
    if (!horarios.has(chave)) {
      const cod = "H" + String(horarios.size + 1).padStart(3, "0");
      const toMin = (t) => { const [h, m] = String(t).split(":").map(Number); return h * 60 + m; };
      const dur = toMin(e.fim) - toMin(e.inicio) - (e.almoco_inicio ? toMin(e.almoco_fim) - toMin(e.almoco_inicio) : 0);
      const pares = e.almoco_inicio ? [e.inicio, e.almoco_inicio, e.almoco_fim, e.fim] : [e.inicio, e.fim];
      horarios.set(chave, { cod, campos: [cod, dur, ...pares.map(lfHHMM)] });
    }
    return horarios.get(chave).cod;
  };

  const semHorario = new Set();
  dados.vinculos.forEach((v, i) => {
    const idv = i + 1;
    add("03", [idv, lfDig(v.cpf), v.nome]);
    if (v.matricula) add("06", [idv, v.matricula]);

    // Marcações do vínculo: originais (O), incluídas aprovadas (I), desconsideradas aprovadas (D)
    const desc = new Map(dados.ajustes.filter((a) => a.funcionario_id === v.id && a.situacao === "aprovado" && a.tipo_ajuste === "desconsideracao").map((a) => [a.registro_id, a]));
    const marc = [
      ...dados.registros.filter((r) => r.funcionario_id === v.id).map((r) => ({ quando: r.marcado_em, tipo: r.tipo, fonte: desc.has(r.id) ? "D" : "O", motivo: desc.get(r.id)?.motivo })),
      ...dados.ajustes.filter((a) => a.funcionario_id === v.id && a.situacao === "aprovado" && a.tipo_ajuste === "inclusao")
        .map((a) => ({ quando: a.data_hora, tipo: a.tipo_marcacao, fonte: "I", motivo: a.motivo })),
    ].filter((m) => { const d = lfData(m.quando); return d >= de && d <= ate; }).sort((a, b) => String(a.quando).localeCompare(String(b.quando)));

    let dia = null, seq = 0, primeiraE = true;
    for (const m of marc) {
      const d = lfData(m.quando);
      if (d !== dia) { dia = d; seq = 0; primeiraE = true; }
      if (m.fonte === "D") { add("05", [idv, lfDH(m.quando), 1, "D", "", "O", "", m.motivo || ""]); continue; }
      const tp = AEJ_TIPO[m.tipo];
      if (tp === "E") seq++;
      let cod = "";
      if (tp === "E" && primeiraE) {
        cod = codHorario(dados.escalas.find((e) => e.funcionario_id === v.id && e.data === d));
        if (!cod) semHorario.add(`${v.nome} em ${d.split("-").reverse().join("/")}`);
        primeiraE = false;
      }
      add("05", [idv, lfDH(m.quando), 1, tp, String(Math.max(seq, 1)).padStart(3, "0"), m.fonte, cod, m.fonte === "I" ? m.motivo || "" : ""]);
    }

    // Ausências e banco de horas (07)
    for (const a of dados.apuracoes[v.id] || []) {
      if (a.data < de || a.data > ate || a.situacao === "em_andamento") continue;
      if (a.situacao === "falta") add("07", [idv, 2, a.data, a.previsto_min, ""]);
      else if (a.situacao === "folga") add("07", [idv, 1, a.data, "", ""]);
      if (a.saldo_min && a.situacao !== "falta") add("07", [idv, 3, a.data, Math.abs(a.saldo_min), a.saldo_min > 0 ? 1 : 2]);
    }
    for (const l of dados.lancamentos.filter((x) => x.funcionario_id === v.id && x.data >= de && x.data <= ate)) {
      add("07", [idv, 3, l.data, Math.abs(l.minutos), l.minutos > 0 ? 1 : 2]);
    }
  });
  for (const h of horarios.values()) add("04", h.campos);
  if (semHorario.size) pend.push(`Sem horário contratual (escala) no dia: ${[...semHorario].slice(0, 8).join("; ")}${semHorario.size > 8 ? ` e mais ${semHorario.size - 8}` : ""}. O leiaute exige o código do horário na primeira entrada do dia.`);

  const p = cfg.programa || {}, dv = cfg.desenvolvedor || {};
  add("08", [p.nome || "Yellow Ponto", p.versao || "1.0", dv.tipo || 1, lfDig(dv.documento), dv.razao_social || "", dv.email || ""]);
  const tipos = ["01", "02", "03", "04", "05", "06", "07", "08"];
  const linhas = [...tipos.flatMap((t) => L[t]), ["99", ...tipos.map((t) => L[t].length)].join("|"), LEIAUTE.assinatura];
  const texto = linhas.join("\r\n") + "\r\n";
  const { bytes, trocados } = paraLatin1(texto);
  if (trocados) pend.push(`${trocados} caractere(s) fora do ISO-8859-1 trocados por "?".`);
  const nome = `AEJ_${lfDig(empresa.documento)}_${de}_${ate}.txt`;
  return { nome, texto, bytes, qtd: Object.fromEntries(tipos.map((t) => [t, L[t].length])), pendencias: pend };
}

if (typeof module !== "undefined") module.exports = { crc16Kermit, latin1, lfDH, gerarAFD, gerarAEJ, sha256Hex };
