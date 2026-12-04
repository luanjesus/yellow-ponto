# Ponto eletrônico REP-P no Supabase: etapa 1 (núcleo imutável)

## O que tem aqui
- `supabase/migrations/20261202000001_ponto_nucleo.sql`: tabelas, NSR, hash encadeado, append-only, auditoria.
- `supabase/migrations/20261202000002_ponto_seguranca_rpc.sql`: permissões, RLS por perfil, `registrar_ponto`, `verificar_cadeia`, `verificar_cadeia_auditoria`.
- `testes/`: shim que imita os roles do Supabase num Postgres local, testes automatizados e teste de concorrência (`rodar_local.sh`).

## Tabelas
| Tabela | Papel |
|---|---|
| `empresas` | Empregador (CNPJ/CPF). Cada loja com CNPJ próprio é uma empresa. Ao criar, nasce o `nsr_contador`. |
| `funcionarios` | Nome, CPF, matrícula, gestor, admissão/desligamento e a conta de login (`user_id`). |
| `perfis` | Papel de cada usuário por empresa: `funcionario`, `gestor`, `rh`, `auditor`. |
| `nsr_contador` | Último NSR e hash do último registro, por empresa (cabeça da cadeia). |
| `registros_ponto` | Marcações. Somente inclusão. NSR, hora, CPF e hash são sempre definidos pelo banco. |
| `ajustes` / `ajustes_decisoes` | Pedidos de inclusão/desconsideração e a decisão do gestor/RH. Somente inclusão; o registro original nunca muda. View `ajustes_situacao` mostra pendente/aprovado/rejeitado. |
| `auditoria` | Log com hash encadeado próprio, alimentado automaticamente por triggers. |

## Como a imutabilidade funciona
1. **Sem escrita pela API**: `anon`, `authenticated` e `service_role` não têm INSERT/UPDATE/DELETE em ponto, ajustes e auditoria. A marcação só entra por `registrar_ponto`.
2. **Triggers**: UPDATE, DELETE e TRUNCATE são recusados mesmo para o dono das tabelas.
3. **Banco define os campos críticos**: um trigger BEFORE INSERT trava o contador da empresa, atribui NSR = último + 1, hora = `clock_timestamp()` do servidor, copia o CPF e calcula `hash = SHA-256(dados | hash_anterior | NSR)`. Valores enviados pelo cliente nesses campos são ignorados.
4. **NSR sem lacunas**: contador em tabela (não SEQUENCE), na mesma transação. Rollback desfaz os dois.
5. **Detecção**: `verificar_cadeia(empresa_id)` recalcula tudo e aponta o primeiro NSR com problema: conteúdo alterado, cadeia quebrada, lacuna ou remoção do fim.

**Limite conhecido**: quem tem acesso de superusuário pode desligar triggers e até recalcular a cadeia inteira. Isso só é pego pelo selo diário externo (hash raiz guardado fora do Supabase), previsto para a etapa 7.

## Resultado dos testes (Postgres 16 local)
Todos passaram:
1. NSR 1, 2, 3… por empresa, independente entre empresas; IP e user agent vêm dos cabeçalhos, não do corpo.
2. Rollback não deixa lacuna.
3. Recusa tipo inválido, marcação em outra empresa, funcionário desligado e usuário anônimo.
4. INSERT/UPDATE/DELETE direto negado para usuários da API, inclusive RH.
5. UPDATE/DELETE/TRUNCATE bloqueados mesmo para o dono das tabelas.
6. INSERT direto pelo dono não consegue forjar NSR, hora, CPF ou hash.
7. RLS: funcionário vê só o seu, gestor vê a própria equipe, RH e auditor veem a empresa, RH da loja B não vê a loja A, anônimo não lê nada.
8. RH só cadastra na própria empresa; auditor não cadastra.
9. Cadeias íntegras; auditor só verifica a própria empresa.
10. Adulteração por superusuário detectada: alteração de campo, alteração com hash recalculado, remoção no meio, remoção no fim e adulteração da auditoria.
11. Geolocalização: limite de 50 m, outra loja do grupo, viagem, fora, sem GPS, GPS impreciso, validação por gestor/RH, local habitual aprendido, calibração e adulteração da situação detectada.
12. Concorrência: 500 marcações simultâneas em 20 conexões, NSR 1–505 sem lacunas, cadeia íntegra e hora em ordem com o NSR.

## Geolocalização (migration 3)
A marcação **nunca é bloqueada** pelo local. O banco classifica cada marcação e isso entra no hash:

| Situação | Quando | Precisa de validação? |
|---|---|---|
| `na_loja` | até 50 m da loja padrão do funcionário | não |
| `local_habitual` | até 50 m do ponto médio das últimas 30 marcações aceitas dele (mínimo 5, inclui as aprovadas pelo gestor) | não |
| `outra_loja` | até 50 m de qualquer loja do mesmo grupo (treinamento) | não |
| `viagem` | funcionário marcou "estou em viagem" e está fora das lojas | sim |
| `fora_do_local` | fora de tudo, sem viagem | sim |
| `precisao_baixa` | fora e o GPS informou precisão pior que 100 m | sim |
| `sem_localizacao` | o aparelho não enviou localização | sim |

- **Validação depois, não antes**: o gestor da cadeia hierárquica (ou o RH) aprova ou rejeita em `validar_marcacao`. A decisão é append-only e não altera a marcação. Ninguém valida a própria marcação. Isso respeita a regra de não exigir autorização prévia para marcar.
- **Endereço errado se corrige sozinho**: se o endereço geocodificado cair longe do quiosque, as primeiras marcações ficam `fora_do_local`; depois de 5 aprovadas no mesmo ponto, o sistema passa a reconhecê-lo como `local_habitual`.
- **Calibração**: `calibrar_local` deixa o gestor/RH, em pé na loja, gravar a coordenada real (exige GPS com precisão de até 30 m).
- **Outra loja = outro CNPJ**: a marcação continua no NSR e na cadeia do empregador do funcionário; `local_id` registra em qual loja ele estava.
- View `marcacoes_validacao` lista as marcações que precisam de validação, com situação pendente/aprovado/rejeitado.

## Dados existentes no projeto "Yellow Group Apps" (lidos em 02/12/2026, sem alteração)
- `tb_yh_lojas`: 7 lojas, **cada uma com CNPJ próprio** (7 empregadores), em 3 grupos (Yellow Cell, Yellow Group, BB Tech). `dat_inativa = 1900-01-01` significa ativa.
- `tb_yh_local_loja`: 7 endereços com CEP, **sem latitude/longitude**; raio padrão 100 m.
- `tb_yh_colaborador`: 14 pessoas (10 ativas), CPF válido, `data_ativo` serve como admissão. Não há gestor por pessoa, só o perfil.
- Inconsistências de código: colaboradores usam `YC-01`/`YC-02`, mas as lojas são `YC-1`/`YC-2`; `MG-0000` e `CB-0000` não são lojas; `CB-1824` aparece em acessos mas não existe em lojas.
- `tb_yh_users`: 14 usuários com senha própria; só 3 têm conta no Supabase Auth (nenhum vendedor).
- `tb_yh_ponto`: existe, vazia; será substituída por `registros_ponto`.

Mapeamento proposto: loja → `empresas` + `locais` (conglomerado único "YELLOW"); colaborador → `funcionarios` (`cod_colaborador` = matrícula, `data_ativo` = admissão, `data_inativo` = desligamento); perfil VENDEDOR → funcionario, ADMIN_LOJA/ADMIN → gestor, SUPER_ADMIN → rh.

## Decisões de projeto para validar
- **Ajustes não entram em `registros_ponto`**. Pela Portaria 671, o AFD guarda só as marcações originais; inclusões e desconsiderações ficam no tratamento (AEJ/espelho). Por isso ficam em `ajustes`.
- **Cadeia por empresa (CNPJ)**, como o NSR. As marcações de uma mesma empresa são serializadas (~100 por segundo no teste, folgado para lojas).
- **Geolocalização** só é gravada se `empresas.geolocalizacao_habilitada = true`.
- **Fuso**: datas de vínculo são avaliadas no horário de São Paulo; hashes usam UTC.

## Próximas etapas
2. Autenticação (CPF → login, MFA TOTP, bloqueio por tentativas, alerta de dispositivo novo) e cadastro de empresas e jornadas.
3. Tela de marcação + comprovante (PDF/e-mail) + página pública de verificação pelo código.
4. Espelho e aceite. 5. Fluxo de ajustes. 6. AFD/AEJ e relatórios. 7. Selo diário externo, backups, LGPD. 8. Offline e documentação.

## App (pasta `app/`)
- `ponto.html`: o app inteiro (HTML + CSS + JS, sem build). Sem configuração abre em **modo demonstração** com dados de exemplo.
- `montar.sh` gera `index.html` para hospedar; copie `config.exemplo.js` para `config.js` com a URL e a chave anon do projeto.
- Telas: login; **Ponto** (relógio do servidor, 4 marcações, “estou em viagem”, GPS com precisão); **comprovante** (empregador, CNPJ, local, funcionário, CPF, data/hora, NSR de 9 dígitos, tipo, situação da localização, código SHA-256); **Registros**; **Validações** (gestor/RH aprova ou rejeita com motivo); **Equipe** (RH: novo colaborador com criação de login e senha temporária, editar, inativar com data do último dia, reativar); **Lojas** (calibrar a coordenada no local, exige GPS ±30 m).
- `supabase/functions/criar-colaborador`: Edge Function que cria o login no Supabase Auth e chama `vincular_colaborador`. Só RH da loja.

## Migration 4 (cadastro)
- Gestor pode ser de outro CNPJ (ex.: escritório); ao ser escolhido, ganha perfil gestor na empresa do subordinado.
- Gestor vê e valida toda a cadeia abaixo dele.
- `atualizar_colaborador`, `inativar_colaborador` (data = último dia trabalhado; continua entrando para ver os registros), `reativar_colaborador`, `cpf_valido`, `agora()`.

## Atualização 02/12/2026 (noite): perfis, pausas, banco de horas e foto

Aplicado no projeto **Yellow Group Apps** (migrations `app_ponto_03` a `app_ponto_07`).

- **Perfis iguais ao `tb_yh_colaborador`**: VENDEDOR → funcionário; ADMIN_LOJA → gestor (vê e valida a loja inteira); ADMIN → RH; SUPER_ADMIN → RH e concede Admin/Super admin. Ninguém muda o próprio perfil. Quem foi desligado perde os acessos de gestão.
- **Motivos de pausa** (`app_ponto_motivos_pausa`): almoço, café (paga), saída combinada com o gestor e serviço externo (pagas se o gestor aprovar), consulta médica, assunto particular. A volta herda o motivo.
- **Jornadas** (`app_ponto_jornadas`) e **apuração diária** (`app_ponto_apuracao`): previsto x trabalhado, tolerância de 10 min/dia, falta, dia incompleto, hora extra.
- **Banco de horas** (`app_ponto_banco_horas`, só inclusão): crédito, débito, abono, horas extras pagas, horas devidas descontadas em folha. Saldo em `app_ponto_saldos_banco_horas` (negativo = horas devidas à empresa). Começa a contar a partir de `inicio_banco_horas` (data da importação para quem já existia).
- **Foto do local**: bucket privado `app_ponto_fotos`, pasta por usuário, sem alteração nem exclusão pela API. O SHA-256 da foto entra no hash da marcação.
- **Importação**: 7 lojas (empresas + locais, raio 50 m, sem coordenada: calibrar na loja), 8 colaboradores ativos das lojas (1 com login), perfis do escritório MG-0000 em todas as lojas. Login para os importados: botão "Criar acesso" na Equipe (Edge Function `app-ponto-criar-colaborador`).
- Limitações conhecidas: jornada que passa da meia-noite e feriados ainda não entram na apuração.

## Atualização 02/12: atestados, feriados e abonos (migration 8, aplicada como app_ponto_08_atestados_feriados)

- **Calendário da empresa** (`app_ponto_calendario`): feriados nacionais já carregados (Natal 2026 e todos de 2027, válidos para todas as lojas). Admin/Super admin incluem feriados estaduais/municipais e abonos do dia por loja, para o dia inteiro ou parte (ex.: saída 2 h mais cedo). Feriado nacional não pode ser removido.
- **Atestados** (`app_ponto_atestados` + `app_ponto_atestados_decisoes`, só acréscimo): o colaborador envia com foto ou PDF (bucket privado `app_ponto_atestados`); Admin/Super admin aprovam ou recusam com motivo. Lançado pelo Admin para outra pessoa já entra aprovado. Não pedimos CID. Admin loja não vê atestados (dado de saúde, LGPD art. 11).
- **Apuração v2** (`app_ponto_apuracao_v2`): feriado, abono e atestado aprovado reduzem a jornada prevista do dia (nada de falta). Trabalho em feriado de dia inteiro conta como hora extra (`feriado_trabalhado`). `app_ponto_saldos_banco_horas` já usa a v2; a apuração antiga foi revogada.
- Testes: `testes/06_testes_atestados_feriados.sql`.

## Atualização 03/12: jornada 42h/40h (migration 9, aplicada como app_ponto_09_jornada_42h_40h)

- Base: EC 141/2026 e Decreto 13.173/2026. Limite semanal por data (`app_ponto_limite_semanal_min`): 44h até 15/12/2026, 42h de 16/12/2026 a 15/12/2027, 40h depois. A partir de 16/12/2026, no máximo 5 dias de trabalho (`app_ponto_max_dias_semana`).
- `app_ponto_jornadas` ganhou `carga_semanal_min` e `dias_semana` (colunas geradas) e 6 jornadas 5x2 novas.
- `app_ponto_jornadas_agendadas`: jornada por colaborador com data de início (só de hoje em diante). Linha que já começou a valer não muda; cancelar marca `cancelado_em` (sem DELETE). `app_ponto_jornada_em` dá a jornada de cada dia, e a apuração v2 usa ela.
- `app_ponto_agendar_jornada` (só Admin/Super admin; barra jornada acima do limite da data) e `app_ponto_cancelar_jornada_agendada`. `app_ponto_conferir_jornadas` lista quem fica acima do limite em cada marco.
- App: Equipe › "Ajustar jornadas"; ao editar a jornada no cadastro, escolhe-se a data em que passa a valer.
- Ressalvas: 8h24 em 5 dias depende de acordo coletivo ou da regra de transição; regime do comércio depende de ato do MTE.
- Testes: `testes/07_testes_jornada_transicao.sql`. Os testes passaram a usar a data de São Paulo em vez de `current_date`.

## Atualização 03/12: escala (migration 10, aplicada como app_ponto_10_escalas)

- `app_ponto_escalas`: por pessoa e por dia, folga ou entrada/saída/almoço (turno no mesmo dia, até 12 h). Dia que já passou não muda.
- `app_ponto_salvar_escala` (um dia) e `app_ponto_gerar_escala` (período de até 2 meses pela jornada de cada pessoa; feriado de dia inteiro vira folga; almoço quando passa de 6 h, pausa de 15 min entre 4 h e 6 h). Montam a escala: Admin loja, Admin e Super admin da loja. O colaborador vê só a própria.
- A apuração passa a usar a escala do dia quando existe (`app_ponto_previsto_dia`); sem escala, vale a jornada.
- App: aba Escala com Semana, Mês e Equipe (quem trabalha em cada dia e quem folga), alertas de mais de 10 h, almoço menor que 1 h, menos de 11 h entre jornadas, semana acima do limite e folgas a menos. A tela do ponto mostra a escala de hoje.
- Testes: `testes/08_testes_escalas.sql`.

- Migration 11 (aplicada como app_ponto_11_jornadas_folga_meio_semana): jornadas 42h e 40h com folga no domingo e na quarta ou na quinta (todos trabalham no sábado).
- Migration 12 (aplicada como app_ponto_12_jornadas_mais_folgas): jornadas 42h e 40h com folga no domingo e na segunda, terça ou sexta.

## Atualização 03/12: entrar com CPF (migration 13 e Edge Functions)

- Login por CPF: no Supabase Auth o usuário recebe o e-mail técnico `<cpf>@cpf.ponto.invalid` (domínio `.invalid` é reservado, nada é enviado). Quem já entra com e-mail continua com o e-mail; o campo de entrar aceita os dois.
- `app-ponto-criar-colaborador` (versão 2): e-mail opcional; sem e-mail o login é o CPF. Se a pessoa já tem login por CPF (outro CNPJ do grupo), o mesmo login é reaproveitado. Login por e-mail só é reaproveitado se já for da mesma pessoa (mesmo CPF).
- `app-ponto-senha` (nova): `trocar` (troca obrigatória no primeiro acesso; mínimo 8 caracteres com letras e números) e `redefinir` (Admin gera senha temporária nova). Quem pode redefinir: `app_ponto_pode_redefinir_senha` (Admin da loja, nunca a própria; senha de Admin/Super admin só o Super admin redefine).
- `app_ponto_user_id_por_login`: só service_role.
- Testes: `testes/09_testes_login_cpf.sql`.

## Atualização 03/12/2026 · app conforme a especificação (sem mudanças no banco)

- Ponto: botão principal da próxima marcação; explicação antes de pedir câmera e localização; câmera ao vivo (getUserMedia) com alternativa da câmera do celular; trata recusa, falta de câmera e GPS; a marcação só é dada como feita quando a RPC responde com id e NSR; o erro fica na tela.
- Sem internet: aviso fixo e marcação bloqueada (texto em `CONTINGENCIA`, ajustável).
- Dois CNPJs: seletor "Registrando em" e envio de `p_empresa_id` (o banco exige quando há mais de um vínculo ativo).
- Desligado em todos os vínculos: tela "Acesso encerrado", sem abas nem ações. O login do Auth não é bloqueado no servidor.
- Registros: situação (válida, pendente, rejeitada) e filtro de fora do padrão. Validações: abas separadas para marcações e atestados (só Admin/Super admin).
- Falha ao carregar cada área aparece com "Tentar de novo". Cálculos da escala marcados como informativos; limites de jornada conferidos com `app_ponto_limite_semanal_min` / `app_ponto_max_dias_semana`; datas da transição sinalizadas para revisão jurídica.

## Atualização 03/12/2026 · espelho, correções, AFD/AEJ, marcação idempotente, ACT/CCT e app em arquivos

### App separado em páginas (`app/`)
- `index.html`: **só o gerenciador**. Carrega o núcleo (CSS, config, cliente Supabase, código comum, roteador) e abre a página pedida no endereço (`index.html#/espelho`, `#/ponto`, `#/arquivos`...). Voltar e avançar do navegador funcionam.
- `paginas/<tela>.html`: uma página por tela (entrar, ponto, registros, espelho, escala, horas, validacoes, equipe, lojas, arquivos). Cada uma só declara o script da tela. Se alguém abrir o arquivo direto, ela redireciona para `index.html#/<tela>`.
- `js/paginas/<tela>.js`: o código de cada tela. Só é baixado quando a tela é aberta.
- `js/roteador.js`: lista de páginas (`PAGINAS`), carregamento sob demanda e rotas `#/`.
- `js/comum/jornada.js` (regras de jornada, escala, ACT/CCT) e `js/comum/componentes.js` (comprovante, câmera, listas de atestados e correções): usados por várias telas.
- `js/util.js`, `js/api-demo.js` (modo demonstração), `js/api-supabase.js` (modo real), `js/estado.js`, `js/eventos.js`, `js/inicio.js`, `js/exportar-afd-aej.js`.
- `css/app.css`: todo o visual (inclui impressão do espelho).
- `img/`: logo Yellow Ponto (`logo.png`, tela de entrada) e ícones 32/64/192/512 (cabeçalho, favicon, ícone do app). `manifest.webmanifest` permite instalar no celular.
- `config.js`: copie de `config.exemplo.js` para o modo real. **Sem ele o app abre em demonstração** (dados fictícios, faixa amarela). `config.demo.js` é o usado na prévia.
- `legado/`: o arquivo único v10, só para consulta.

**Para criar uma tela nova:** crie `paginas/nova.html` (copie uma existente), `js/paginas/nova.js` com a função da tela e acrescente uma linha em `PAGINAS` no `js/roteador.js`.

**Hospedagem:** sirva a pasta por http(s) (Supabase Storage, Netlify, GitHub Pages, `python3 -m http.server`). Abrindo o `index.html` direto do disco (file://) também funciona: o roteador carrega `js/paginas/<tela>.js` sem passar pelo HTML.

### Migrações novas (PROPOSTAS, ainda não aplicadas)
| Arquivo | O que faz |
|---|---|
| 14 `ponto_solicitar_ajuste` | `app_ponto_solicitar_ajuste` e `app_ponto_decidir_ajuste`: grava nas tabelas de ajustes que já existiam. Original nunca muda. |
| 15 `ponto_marcacao_idempotente_foto` | `app_ponto_registrar_ponto_v2` (chave por tentativa; repetir devolve a mesma marcação) e `app_ponto_fotos_verificadas` (só a Edge Function grava). |
| 16 `ponto_acordos_coletivos` | ACT/CCT com regras e cláusulas, `app_ponto_regras_jornada`, `app_ponto_conferir_escala` (avisa, não bloqueia) e `app_ponto_agendar_jornada_v2`. |
| 17 `ponto_revogar_registrar_v1` | Aplicar só depois do app novo no ar: tira a v1 do app. |

Edge Function nova (não publicada): `supabase/functions/verificar-foto` → `app-ponto-verificar-foto`.

Sem a migração ou a função, o app mostra "Integração pendente" e não simula nada (a marcação cai na v1 e avisa).

### Testes
- Banco: `PGHOST=... PGPORT=... PGUSER=postgres bash testes/rodar_local.sh` (42 blocos OK + 500 marcações simultâneas pela v2, cadeia íntegra).
- Gerador: `node testes/app/teste_afd_aej.js`.
- App: `node testes/app/teste_app.js [pasta]` (38 verificações, incluindo rotas, carregamento sob demanda e logo, celular e desktop, demonstração e modo real com cliente falso `testes/app/mock_supabase.js`).

## Atualização 04/12/2026 · câmera frontal, entrada por e-mail, permissões e regras de marcação

### App
- **Câmera:** só a frontal (`facingMode: exact "user"`), imagem 4:3 em alta resolução e menor zoom disponível, para mostrar a pessoa e o ambiente. Prévia espelhada; a foto sai sem espelhar.
- **Entrar:** o campo agora é **E-mail** (quem ainda entra com CPF pode digitar o CPF). Depois do login, quem entra com e-mail confirma o CPF a cada 84 h (`app_ponto_cpf_situacao` / `app_ponto_confirmar_cpf`, já aplicadas como `app_ponto_18_confirmar_cpf`).
- **Abas no topo** (fixas ao rolar), também no celular: o selo da hospedagem no canto de baixo não cobre mais os ícones.
- **Permissão recusada:** "Tentar de novo" recarrega o app e retoma a marcação (o Safari/iPhone só pergunta de novo numa nova abertura). Se o navegador marcou o site como bloqueado, o app mostra onde liberar.
- **Regras de marcação:** antes de marcar, o app avisa se a marcação sai da regra e deixa marcar assim mesmo. Gestor tem a aba **Validações > Fora da regra** (últimos 7 dias) e, em **Equipe**, ajusta o horário de entrada/saída e as pausas que aparecem para cada pessoa (o gestor vê só isso; o cadastro completo segue com o RH).

### Migração 19 `ponto_regras_marcacao` (PROPOSTA, ainda não aplicada)
Nenhuma regra bloqueia a marcação: o Decreto 10.854/2021, art. 31, §2º, I, b, proíbe "restrições de horário às marcações de ponto". O banco confere depois:
| Regra | Padrão |
|---|---|
| Entrada a mais de X min do horário (escala do dia; sem escala, horário padrão do colaborador) | 10 min |
| Almoço iniciado antes de X min da entrada | 90 min |
| Volta do almoço antes de X min | 55 min |
| Café só depois do almoço e X min depois da volta | 60 min |
| Café no dia acima de X min: o excedente **não conta como trabalhado** | 15 min |
| Pausa não liberada pelo gestor; duas marcações com menos de X min | 1 min |

Cria: `app_ponto_regras_marcacao` (linha geral; uma por empresa sobrepõe), `app_ponto_pausas_colaborador`, `app_ponto_horarios_padrao`, `app_ponto_definir_pausas_visiveis`, `app_ponto_motivos_visiveis`, `app_ponto_definir_horario_padrao`, `app_ponto_conferir_marcacoes`, `app_ponto_apuracao_v3` e `app_ponto_saldos_banco_horas_v2`. Não altera nenhuma função existente e não depende das migrações 14 a 17. Sem ela, o app mostra "Integração pendente" nessas telas e usa as funções antigas.

### Testes
- Banco: `testes/12_testes_regras_marcacao.sql` (R1 a R5), rodado depois do 11 em `rodar_local.sh`. A migração 19 também foi aplicada num banco sem as 14 a 17, como o de produção.
- App: `node testes/app/teste_regras.js` (prévia igual à do banco) e `node testes/app/teste_app.js` (51 verificações).

### Atualização 04/12 (noite): raio de 20 m, posição da loja pelas marcações e distância só ao marcar
- **Migração 20 `ponto_raio_calibracao_automatica` (PROPOSTA, ainda não aplicada):** raio padrão 20 m (lojas com 50 m vão para 20 m); `app_ponto_sugerir_calibracao(local)` calcula a posição do quiosque pela mediana das marcações dos últimos 60 dias (GPS até 30 m, sem viagem, de quem tem a loja como padrão, descartando pontos a mais de 60 m); `app_ponto_aplicar_calibracao_sugerida(local)` aplica recalculando no servidor (mínimo 5 marcações, dispersão até 30 m). Testes: `testes/13_testes_calibracao_raio.sql`.
- **Lojas:** cada loja mostra a sugestão ("Pelas marcações: N marcações de K pessoas…") com o botão **Usar esta posição**. O RH muda o raio de cada loja.
- **Ponto:** antes de tocar em marcar, o app não mostra distância nem se a pessoa está na loja. Depois, na loja aparece só "Localização confirmada"; fora, aparece a distância. O comprovante também não mostra metros quando a marcação foi na loja.

### Atualização 04/12 (madrugada): fotos leves e guardadas por 90 dias (APLICADO)
- App: a foto sai com no máximo 800 px e JPEG 0,6 (cerca de 50 KB), mantendo o enquadramento amplo da câmera frontal.
- Migração 21 `ponto_fotos_90_dias` (aplicada como `app_ponto_21_fotos_90_dias`) e Edge Function `app-ponto-limpar-fotos` (pasta `supabase/functions/limpar-fotos`, publicada): todo dia às 3h30 o pg_cron apaga do bucket as fotos com mais de 90 dias. A marcação continua com `foto_path` e `foto_sha256`. A chamada usa um segredo gerado dentro do Vault do banco. O comprovante avisa "Foto apagada após 90 dias".
