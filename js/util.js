"use strict";
/* =====================================================================
   Yellow Ponto — app web do ponto eletrônico (REP-P)
   Modo real: window.PONTO_CONFIG = { url, anonKey } antes deste script.
   Sem configuração: modo demonstração com dados de exemplo em memória.
   ===================================================================== */
const CONFIG = window.PONTO_CONFIG || null;
// Endereço *.netlify.app: o Netlify põe o selo "Powered by Netlify" no canto de baixo; o CSS sobe o conteúdo acima dele
if (/\.netlify\.app$/i.test(location.hostname)) document.documentElement.classList.add("selo-netlify");
const DEMO = !CONFIG;

/* ---------- utilidades ---------- */
const $ = (s, el = document) => el.querySelector(s);
const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const soDigitos = (s) => String(s ?? "").replace(/\D/g, "");
const fmtCPF = (c) => { const d = soDigitos(c); return d.length === 11 ? `${d.slice(0,3)}.${d.slice(3,6)}.${d.slice(6,9)}-${d.slice(9)}` : esc(c); };
const mascaraCPF = (c) => { const d = soDigitos(c); return d.length === 11 ? `***.${d.slice(3,6)}.${d.slice(6,9)}-**` : ""; };
const fmtCNPJ = (c) => { const d = soDigitos(c); return d.length === 14 ? `${d.slice(0,2)}.${d.slice(2,5)}.${d.slice(5,8)}/${d.slice(8,12)}-${d.slice(12)}` : fmtCPF(c); };
const TZ = "America/Sao_Paulo";
const fmtHora = (d) => new Date(d).toLocaleTimeString("pt-BR", { timeZone: TZ, hour: "2-digit", minute: "2-digit" });
const fmtHoraSeg = (d) => new Date(d).toLocaleTimeString("pt-BR", { timeZone: TZ });
const fmtData = (d) => new Date(d).toLocaleDateString("pt-BR", { timeZone: TZ });
const fmtDataLonga = (d) => new Date(d).toLocaleDateString("pt-BR", { timeZone: TZ, weekday: "long", day: "numeric", month: "long" });
const diaChave = (d) => new Date(d).toLocaleDateString("sv-SE", { timeZone: TZ });
const hojeISO = () => new Date().toLocaleDateString("sv-SE", { timeZone: TZ });
const fmtDataISO = (iso) => iso ? iso.split("-").reverse().join("/") : "";
const nsr9 = (n) => String(n).padStart(9, "0");
const iniciais = (n) => String(n || "?").split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]).join("").toUpperCase();

function cpfValido(c) {
  const d = soDigitos(c);
  if (d.length !== 11 || /^(\d)\1{10}$/.test(d)) return false;
  const calc = (n) => { let s = 0; for (let i = 0; i < n; i++) s += +d[i] * (n + 1 - i); const r = (s * 10) % 11; return r === 10 ? 0 : r; };
  return calc(9) === +d[9] && calc(10) === +d[10];
}
function distanciaM(lat1, lon1, lat2, lon2) {
  const R = 6371008.8, rad = (x) => x * Math.PI / 180;
  const a = Math.sin(rad(lat2 - lat1) / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(rad(lon2 - lon1) / 2) ** 2;
  return Math.round(2 * R * Math.asin(Math.sqrt(a)) * 10) / 10;
}

const TIPOS = {
  entrada: { nome: "Entrada", ico: "in" },
  inicio_intervalo: { nome: "Início do intervalo", ico: "pause" },
  fim_intervalo: { nome: "Fim do intervalo", ico: "play" },
  saida: { nome: "Saída", ico: "out" },
};
const SITUACOES = {
  na_loja: { nome: "Na loja", cls: "ok" },
  local_habitual: { nome: "Local de costume", cls: "ok" },
  outra_loja: { nome: "Outra loja do grupo", cls: "info" },
  viagem: { nome: "Viagem", cls: "warn" },
  fora_do_local: { nome: "Fora do local", cls: "bad" },
  precisao_baixa: { nome: "GPS impreciso", cls: "warn" },
  sem_localizacao: { nome: "Sem localização", cls: "warn" },
  sem_geolocalizacao: { nome: "Sem cerca virtual", cls: "plain" },
};
const EXIGE_VALIDACAO = ["viagem", "fora_do_local", "precisao_baixa", "sem_localizacao"];
const PAPEIS = { funcionario: "Funcionário", gestor: "Gestor", rh: "RH", auditor: "Auditor" };
// Perfis iguais aos do cadastro atual (tb_yh_colaborador)
const PERFIS = {
  VENDEDOR: { nome: "Vendedor", desc: "Marca ponto e vê os próprios registros e horas" },
  ADMIN_LOJA: { nome: "Admin loja", desc: "Também valida marcações e vê as horas da equipe da loja" },
  ADMIN: { nome: "Admin", desc: "Também cadastra, inativa e lança no banco de horas" },
  SUPER_ADMIN: { nome: "Super admin", desc: "Tudo do Admin e concede perfis Admin" },
};
const PERFIL_DO_PAPEL = { funcionario: "VENDEDOR", gestor: "ADMIN_LOJA", rh: "ADMIN" };
const perfilDe = (p) => p?.perfil || PERFIL_DO_PAPEL[p?.papel] || "VENDEDOR";
// Motivos de pausa (o banco é a fonte; esta lista é o padrão)
const MOTIVOS_PADRAO = [
  { codigo: "almoco", nome: "Almoço / refeição", descricao: "Intervalo para refeição. Não conta como hora trabalhada.", remunerado: false, exige_validacao: false },
  { codigo: "cafe", nome: "Pausa para café", descricao: "Pausa curta. Conta como hora trabalhada.", remunerado: true, exige_validacao: false },
  { codigo: "alinhado_gestor", nome: "Saída combinada com o gestor", descricao: "Saída no meio do expediente combinada antes. Conta como trabalhada se o gestor aprovar.", remunerado: true, exige_validacao: true },
  { codigo: "servico_externo", nome: "Serviço externo da loja", descricao: "Banco, correio, entrega, outra loja. Conta como trabalhada se o gestor aprovar.", remunerado: true, exige_validacao: true },
  { codigo: "medico", nome: "Consulta médica", descricao: "Leve o atestado ao RH para abonar as horas.", remunerado: false, exige_validacao: false },
  { codigo: "particular", nome: "Assunto particular", descricao: "Saída por motivo pessoal. As horas saem do banco de horas.", remunerado: false, exige_validacao: false },
];
const motivoNome = (c) => (st.motivos || MOTIVOS_PADRAO).find((m) => m.codigo === c)?.nome || c;
const precisaValidar = (r) => EXIGE_VALIDACAO.includes(r.situacao_geo) ||
  (r.tipo === "inicio_intervalo" && !!(st.motivos || MOTIVOS_PADRAO).find((m) => m.codigo === r.motivo_pausa)?.exige_validacao);
const TIPOS_LANC = {
  credito: { nome: "Crédito de horas", desc: "Horas a favor do colaborador (ex.: inventário, evento)", sinal: 1 },
  debito: { nome: "Débito de horas", desc: "Horas que o colaborador passa a dever", sinal: -1 },
  abono: { nome: "Abono", desc: "Atestado ou falta justificada: zera horas devidas", sinal: 1 },
  pagamento_horas: { nome: "Horas extras pagas na folha", desc: "Tira do banco as horas que foram pagas", sinal: -1 },
  desconto_folha: { nome: "Horas devidas descontadas na folha", desc: "Tira do banco as horas que foram descontadas do salário", sinal: 1 },
};
const SIT_DIA = {
  ok: { nome: "Ok", cls: "ok" }, extra: { nome: "Hora extra", cls: "info" }, atraso_saida_antecipada: { nome: "Faltaram horas", cls: "warn" },
  falta: { nome: "Falta", cls: "bad" }, incompleto: { nome: "Marcação incompleta", cls: "bad" }, folga: { nome: "Folga", cls: "plain" },
  em_andamento: { nome: "Hoje", cls: "plain" }, feriado: { nome: "Feriado", cls: "info" }, abono: { nome: "Abono da empresa", cls: "info" },
  atestado: { nome: "Atestado", cls: "info" }, feriado_trabalhado: { nome: "Trabalhou no feriado", cls: "info" },
};
const fmtMin = (m, sinal = true) => { const a = Math.abs(Math.round(m || 0)); const t = `${Math.floor(a / 60)}h${String(a % 60).padStart(2, "0")}`;
  return (sinal && m > 0 ? "+" : m < 0 ? "−" : "") + t; };
const ORDEM_PAPEL = { funcionario: 1, auditor: 2, gestor: 3, rh: 4 };
// Texto exibido quando não há internet. O procedimento de contingência é definido pela empresa: ajuste aqui.
const CONTINGENCIA = "Sem internet, a marcação não é registrada. Anote o horário e siga o procedimento de contingência definido pela empresa. Tente de novo quando a conexão voltar.";
const semInternet = () => navigator.onLine === false;

const ICONES = {
  in: '<path d="M10 17l5-5-5-5M15 12H3M14 3h5a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-5"/>',
  out: '<path d="M14 17l5-5-5-5M19 12H7M10 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5"/>',
  pause: '<circle cx="12" cy="12" r="9"/><path d="M10 9v6M14 9v6"/>',
  play: '<circle cx="12" cy="12" r="9"/><path d="M10 8.5l5 3.5-5 3.5z"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  list: '<path d="M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01"/>',
  check: '<path d="M9 11l3 3 8-8"/><path d="M20 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/>',
  users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>',
  pin: '<path d="M12 21s-7-6.1-7-11.5a7 7 0 0 1 14 0C19 14.9 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>',
  store: '<path d="M3 9l1.5-5h15L21 9M3 9v11h18V9M3 9h18M9 20v-6h6v6"/>',
  x: '<path d="M18 6L6 18M6 6l12 12"/>',
  scale: '<path d="M12 3v18M5 21h14M6 7h12M6 7l-3 7a3 3 0 0 0 6 0zM18 7l-3 7a3 3 0 0 0 6 0z"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  camera: '<path d="M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z"/><circle cx="12" cy="13.5" r="3.5"/>',
  plane: '<path d="M10.5 13.5L3 11l1.5-1.5 7 1L17 5a2 2 0 0 1 3 3l-5.5 5.5 1 7L14 22l-2.5-7.5"/>',
  ok: '<circle cx="12" cy="12" r="9"/><path d="M8 12.5l2.5 2.5L16 9.5"/>',
  alert: '<path d="M12 3l9.5 17h-19z"/><path d="M12 10v4M12 17h.01"/>',
};
const icon = (n, cls = "") => `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONES[n]}</svg>`;
// Marca do app (ícone da logo + nome)
const marca = () => `<div class="brand"><img class="brand-mark" src="img/icone-64.png" alt="" width="30" height="30">Yellow Ponto</div>`;
