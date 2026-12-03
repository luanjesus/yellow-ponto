"use strict";
/* ---------- Login ---------- */
function telaLogin() {
  return `<div class="shell"><div class="login"><div class="card">
    <div class="logo-box"><img src="img/logo.png" alt="Yellow Ponto · ponto eletrônico" width="320" height="282"></div>
    <div class="stack" style="gap:6px"><h1>Entrar</h1><p class="muted">Registro eletrônico de ponto das lojas.</p></div>
    ${api.demo ? `
      <div class="demo-bar">Esta é uma demonstração com dados de exemplo. Escolha quem você quer ver:</div>
      <div class="stack">${api.personas.map((p) => `
        <button class="persona" data-persona="${p.chave}"><span class="avatar">${esc(iniciais(p.nome))}</span>
          <span><b>${esc(p.nome)}</b><br><span class="small muted">${esc(p.papel)} · ${esc(p.desc)}</span></span>${icon("in")}</button>`).join("")}</div>`
    : `
      <form class="form" id="form-login" novalidate>
        ${formLoginHTML()}
      </form>`}
    ${api.demo ? `<button class="btn btn-ghost btn-sm" id="demo-ver-login">Ver como fica a tela de entrar</button>` : ""}
  </div></div></div>`;
}

function formLoginHTML() {
  return `<label class="field">CPF ou e-mail <span class="hint">CPF só com os números, ou o e-mail se você entra com e-mail</span>
      <input type="text" id="login-email" autocomplete="username" autocapitalize="none" spellcheck="false" placeholder="000.000.000-00" required value="${esc(st.loginDigitado || "")}"></label>
    <label class="field">Senha<input type="password" id="login-senha" autocomplete="current-password" required></label>
    ${st.erroLogin ? `<div class="callout bad" role="alert">${esc(st.erroLogin)}</div>` : ""}
    ${semInternet() ? `<div class="net" role="alert">Sem internet. Conecte-se para entrar.</div>` : ""}
    <button class="btn btn-primary" type="submit" ${st.entrando ? "disabled" : ""}>${st.entrando ? "Entrando…" : "Entrar"}</button>
    <p class="small muted">O login é pessoal e intransferível. Esqueceu a senha? Peça ao Admin da sua loja uma senha nova.</p>`;
}
// Primeiro acesso (ou senha redefinida pelo Admin): troca obrigatória
function telaTrocarSenha(demo) {
  return `<div class="shell"><div class="login"><div class="card">
    ${marca()}
    <div class="stack" style="gap:6px"><h1>Crie sua senha</h1><p class="muted">Você entrou com uma senha temporária. Escolha uma senha só sua para continuar.</p></div>
    <form class="form" id="form-trocar-senha" ${demo ? 'data-demo="1"' : ""} novalidate>
      <label class="field">Nova senha <span class="hint">pelo menos 8 caracteres, com letras e números</span><input type="password" id="ts-nova" autocomplete="new-password" required></label>
      <label class="field">Repita a nova senha<input type="password" id="ts-conf" autocomplete="new-password" required></label>
      <div class="callout bad" id="ts-erro" role="alert" hidden></div>
      <button class="btn btn-primary" type="submit">Salvar e entrar</button>
    </form>
    <button class="btn btn-ghost btn-sm" id="${demo ? "demo-voltar" : "sair"}">${demo ? "Voltar à demonstração" : "Sair"}</button>
  </div></div></div>`;
}
function telaLoginDemo() {
  return `<div class="shell"><div class="login"><div class="card">
    <div class="logo-box"><img src="img/logo.png" alt="Yellow Ponto · ponto eletrônico" width="320" height="282"></div>
    <div class="stack" style="gap:6px"><h1>Entrar</h1><p class="muted">Registro eletrônico de ponto das lojas.</p></div>
    <div class="demo-bar">Assim fica a tela de entrar no app real. Aqui qualquer CPF e senha levam à troca de senha do primeiro acesso.</div>
    <form class="form" id="form-login-demo" novalidate>${formLoginHTML()}</form>
    <button class="btn btn-ghost btn-sm" id="demo-voltar">Voltar à demonstração</button>
  </div></div></div>`;
}
// Confirmação do CPF (quem entra com e-mail e senha, umas duas vezes por semana)
function telaConfirmarCpf() {
  const bloq = st.ctx.cpfBloqueadoAte && new Date(st.ctx.cpfBloqueadoAte) > new Date() ? new Date(st.ctx.cpfBloqueadoAte) : null;
  return `<div class="shell"><div class="login"><div class="card">
    ${marca()}
    <div class="stack" style="gap:6px"><h1>Confirme que é você</h1>
      <p class="muted">Digite o seu CPF. Pedimos isso de vez em quando para garantir que ninguém está usando o seu acesso.</p></div>
    <form class="form" id="form-confirmar-cpf" novalidate>
      <label class="field">Seu CPF<input type="text" id="cpf-conf" inputmode="numeric" autocomplete="off" placeholder="000.000.000-00" maxlength="14" required ${bloq ? "disabled" : ""}></label>
      <div class="callout bad" id="cpf-conf-erro" role="alert" ${bloq ? "" : "hidden"}>${bloq ? `Muitas tentativas erradas. Tente de novo depois das <b>${bloq.toLocaleTimeString("pt-BR", { timeZone: TZ, hour: "2-digit", minute: "2-digit" })}</b> ou fale com o Admin da sua loja.` : ""}</div>
      <button class="btn btn-primary" type="submit" ${bloq ? "disabled" : ""}>Confirmar</button>
    </form>
    <button class="btn btn-ghost btn-sm" id="sair">Sair</button>
  </div></div></div>`;
}
// Vínculo encerrado em todos os CNPJs: o app não libera telas nem ações
function telaDesligado() {
  const f = st.ctx.funcionario; const emp = st.ctx.empresas?.find((e) => e.id === f?.empresa_id);
  return `<div class="shell"><div class="login"><div class="card">
    ${marca()}
    <div class="stack" style="gap:6px"><h1>Acesso encerrado</h1>
      <p>Seu vínculo${emp ? ` com <b>${esc(emp.razao_social)}</b>` : ""} terminou${f?.data_desligamento ? ` em <b class="num">${fmtDataISO(f.data_desligamento)}</b>` : ""}. Este login não pode mais marcar ponto nem usar o app.</p>
      <p class="small muted">Seus registros continuam guardados pela empresa. Para pedir uma cópia, fale com o RH.</p></div>
    <button class="btn btn-primary" id="sair">Sair</button>
  </div></div></div>`;
}

