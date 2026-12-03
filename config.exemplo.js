// Copie para config.js e preencha com os dados do projeto Supabase (Project Settings > API).
// A chave "anon/publishable" é pública por natureza; NUNCA coloque a service_role aqui.
// Sem config.js (ou com config.demo.js no lugar) o app abre em modo demonstração, só com dados fictícios.
window.PONTO_CONFIG = {
  url: "https://SEU-PROJETO.supabase.co",
  anonKey: "SUA-CHAVE-ANON",
  // Dados do REP-P para o cabeçalho do AFD/AEJ. Em branco, o arquivo sai com o campo vazio e a pendência aparece na tela.
  rep: {
    inpi: "",                       // número de registro do programa no INPI (17 caracteres)
    modelo: "Yellow Ponto REP-P",
    versao: "1.0",
    desenvolvedor: { tipo: 1, documento: "", razao_social: "", email: "" },   // tipo 1 = CNPJ, 2 = CPF
  },
};
