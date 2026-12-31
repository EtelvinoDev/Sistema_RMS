# Sistema RMS — Engenharia de Software, Quadro de Tarefas e Financeiro (v1.5)

## 1. O sistema tinha conceitos de engenharia de software?

Sim, em boa parte — mas faltavam justamente os que garantem manutenção segura ao longo do tempo (testes e separação de responsabilidades).

| Conceito | Antes | Agora |
|---|---|---|
| Levantamento de requisitos (RF, RNF, RN) | Presente (documentação v1.x) | Mantido |
| Arquitetura em camadas | Descrita no README, mas o back-end era **um arquivo de 410 linhas** (rotas, SQL, regras, sessão e ciclo de vida juntos) | Camadas reais: domínio → serviços → repositórios → HTTP |
| Modelagem de dados | Relacional, 8 tabelas, chaves estrangeiras, índices, `UNIQUE` | Mantido (esquema aplicado de forma idempotente na inicialização) |
| Segurança | bcrypt, cookie HttpOnly + SameSite, consultas parametrizadas, upload com nome aleatório e `nosniff` | + limite de tentativas de login, defesa contra enumeração de usuários por tempo de resposta, cabeçalhos de segurança, validação de ids |
| Integridade (transações) | Presente | Padrão Unit of Work (transação por serviço) |
| Auditoria | Histórico de ações por protocolo | Mantido |
| Controle de versão | Git/GitHub | Mantido |
| Análise estática | ESLint no front-end | ESLint no front-end **e** no back-end |
| **Testes automatizados** | **Inexistentes** | **417 testes** (ver seção 5) |
| Clean code / baixo acoplamento | Lógica nos handlers, SQL misturado às regras, validação duplicada | Funções pequenas e puras, injeção de dependência, um motivo para mudar por módulo |

## 2. Arquitetura

```
backend/src
├── server.js            Raiz de composição + ciclo de vida do processo (ponto de entrada inalterado)
├── app.js               criarApp(): monta o Express sem iniciar (testável)
├── config/              lerConfiguracao(env): configuração imutável
├── dominio/             Regras puras, sem banco nem HTTP (status, protocolo, tarefa, notificação, documento)
├── servicos/            Casos de uso: autenticação, protocolos, tarefas, documentos, notificações, responsáveis
├── repositorios/        Todo o SQL, por agregado (processos, tarefas, documentos, histórico, notificações, responsáveis, usuários)
├── infra/               Banco (pool + transação), armazenamento em disco, esquema, MySQL embutido
├── http/                Rotas finas, middlewares (sessão, erros, ids), upload
└── compartilhado/       Erros tipados, datas, coleções, relógio

frontend/src
├── pages/               Telas (finas: compõem componentes e hooks)
├── components/          Peças de interface reutilizáveis (inclui o quadro: coluna, cartão e formulário de tarefa)
├── hooks/               useProtocolo, useTarefas, useNotificacoes, useResponsaveis, useFecharAoClicarFora, useTitulo
├── services/            Cliente da API, sessão, eventos, contexto
└── utils/               Funções puras: datas, filtros, validação, formatação
```

Regra de dependência: `http → servicos → repositorios/dominio`. O domínio não conhece Express nem MySQL.

## 3. Técnicas aplicadas (e onde)

- **Injeção de dependência / raiz de composição** — `server.js` e `servicos/index.js` montam tudo; nos testes trocam-se banco, disco e relógio.
- **Repository + Unit of Work** — `repositorios/*` e `infra/banco.js` (`transacao(trabalho)` recebe repositórios presos a uma conexão; commit/rollback automáticos).
- **Camada de serviço (casos de uso)** — regras de negócio fora das rotas.
- **Núcleo funcional, casca imperativa** — `dominio/` e `frontend/utils/` são funções puras, testadas sem mocks.
- **Regras de validação como lista de funções** (`dominio/protocolo.js`) — nova regra = nova função na lista.
- **Máquina de estados** (`dominio/status.js`) — transições permitidas em uma tabela, não em `if` espalhados.
- **Hierarquia de erros + cadeia de tradutores** (`compartilhado/erros.js`, `http/middlewares/erros.js`) — o serviço lança erro tipado; um único ponto converte em HTTP.
- **Composição de predicados** (`frontend/utils/protocolos.js`) — cada filtro preenchido vira um critério; o item precisa satisfazer todos.
- **Classes com campos privados (`#`)** — `RepositorioDeSessoes`, `LimitadorDeTentativas`, `ArmazenamentoDeArquivos`, `MysqlEmbutido`.
- **Imutabilidade** (`Object.freeze`) em configuração, constantes e protocolos normalizados.
- **Relógio injetável** — testes de expiração de sessão e de prazos sem esperar nem depender da data real.
- **Hooks customizados e atualização otimista** (sino de notificações).
- **Dublê de banco em memória** (`tests/helpers`) para testar serviços e API sem MySQL.

## 4. Problemas encontrados e corrigidos

| Problema | Correção |
|---|---|
| Responsáveis gravados com 3 consultas **por nome** (N+1) | Inserção e vínculo em lote (3 consultas no total) |
| Dois responsáveis que só diferem em maiúsculas (`Ana`/`ana`) causavam erro de chave duplicada, exibido ao usuário como "número já existe" | Vínculo por id único; sem erro |
| Tabela `notificacoes` definida duas vezes (no `schema.sql` e dentro do `server.js`) | Fonte única: `schema.sql`, aplicado na inicialização |
| Sessões nunca eram descartadas da memória | Descarte de sessões vencidas |
| Login sem limite de tentativas; usuário inexistente respondia mais rápido que senha errada | Limitador (10 falhas/15 min por origem+usuário) e comparação com hash descartável |
| `id` não numérico na URL (`/api/processos/abc`) gerava erro 500 | 400 "Identificador inválido." |
| Upload gravado em disco permanecia se o banco falhasse | Arquivo removido em qualquer falha |
| Arquivo ausente no disco gerava 500 | 404 "Arquivo não encontrado no servidor." |
| Campos acima do tamanho das colunas causavam 500 | Validação (número 50, título 255, responsável 100) |
| Filtro "próximos N dias" usava data UTC (errado à noite no Brasil) | Cálculo com data local |
| Código morto (`Cabecalho.jsx/.css`) | Removido |
| Contador vermelho do sino **nunca aparecia** com o menu recolhido (a regra `.menu.recolhido span` escondia todos os `span`) — encontrado no teste visual | Regra restrita aos rótulos do menu |
| Valor do contexto recriado a cada render | `useMemo`/`useCallback` |

**Compatibilidade:** todas as rotas, formatos de resposta e o contrato com os executáveis (`src/server.js`, `.env`, `servidor.pid`, `storage/`, `parar.txt`, variáveis `MYSQL_*`) foram preservados. Os 35 testes de caracterização escritos **antes** da refatoração passam idênticos antes e depois.

## 5. Testes

| Suíte | Onde | Quantidade | Precisa de MySQL |
|---|---|---|---|
| Unitários (domínio, infraestrutura, serviços, PDF) | `backend/tests/unit` | 131 | Não |
| API HTTP (rotas, sessão, erros, upload, tarefas, financeiro) | `backend/tests/api` | 25 | Não |
| Ponta a ponta (servidor real + SQL real) | `backend/tests/e2e` | 69 | **Sim** (banco de teste) |
| Front-end (utils, serviços, hooks, componentes, páginas) | `frontend/src/**/*.test.*` | 192 | Não |

Cobertura medida: front-end, 98,9% das instruções; back-end sem banco, acima de 98% das linhas. Os repositórios (SQL) e o `server.js` não entram nesse número: são verificados pela suíte ponta a ponta. Além dos testes automatizados, as telas foram exercitadas em um Chromium real (login, criação de dados, arrastar e soltar, filtro de período, lançamento de despesa e download do PDF), sem erros no console.

### Como executar

```
cd backend
npm install
npm test                  # unitários + API (sem banco)
npm run test:coverage     # com relatório de cobertura
npm run lint

# ponta a ponta: crie um banco de teste e copie .env.test.example para .env.test
npm run db:init           # (com o .env de teste) cria banco e tabelas
npm run test:e2e          # os arquivos rodam um por vez (compartilham o banco)

cd ../frontend
npm install
npm test
npm run test:coverage
npm run lint
```

> Os testes ponta a ponta usam o banco indicado em `.env.test` (padrão `rms_teste`). Nunca aponte para o banco real: eles criam protocolos.

## 6. Limitações conhecidas (honestidade técnica)

- Os testes foram executados em Linux com MariaDB (compatível com o esquema); **não** foram executados no Windows, e o pacote portátil/executáveis (`.exe`, `montar-pacote.ps1`, MySQL embutido) **não foram retestados**. Recomenda-se rodar `compilar.ps1` e abrir o sistema uma vez antes de distribuir.
- O front-end foi testado com jsdom (simulação de navegador), não em navegador real.
- `mudarStatus` verifica o status e depois atualiza (duas etapas): em uso simultâneo por duas pessoas poderia haver corrida. Com um usuário, sem impacto; para vários usuários, usar `UPDATE ... WHERE status = 'em aberto'`.
- `GET /api/notificacoes` cria notificações pendentes (efeito colateral em leitura). Mantido para não mudar o comportamento.
- Sessões ficam em memória (reiniciar o servidor desloga todos).
- O arquivo `backend/.env` do zip original contém credenciais; ele **não** está no pacote. Mantenha o seu e não compartilhe o zip original publicamente.

## 7. Quadro de tarefas (v1.2)

Tela `/tarefas`, estilo Trello, para distribuir tarefas entre os funcionários.

**Decisões acordadas:** colunas fixas (A fazer, Em andamento, Concluído); tarefa opcionalmente vinculada a um protocolo; vários responsáveis por tarefa, escolhidos por etiqueta como nos protocolos.

**Premissas adotadas:** um único quadro para o escritório; "funcionários" são os mesmos responsáveis (etiquetas) já usados nos protocolos, com sugestão dos nomes existentes (`GET /api/responsaveis`); prazo obrigatório; tarefa concluída nunca gera notificação.

| Tema | Como ficou |
|---|---|
| Banco | `tarefas`, `tarefa_responsaveis`, `notificacoes_tarefas` (criadas automaticamente na inicialização, inclusive em bancos antigos). Ao excluir um protocolo, as tarefas vinculadas permanecem (`ON DELETE SET NULL`) |
| API | `GET/POST /api/tarefas`, `PUT/DELETE /api/tarefas/:id`, `POST /api/tarefas/:id/mover`, `GET /api/responsaveis`, `POST /api/notificacoes/tarefas/:id/lida` |
| Ordem das colunas | Coluna `posicao`; ao mover, a ordem da coluna de destino é regravada em uma única consulta, dentro de transação |
| Notificações | O sino mostra protocolos **e** tarefas pendentes com prazo vencido ou para hoje (campo `tipo`); a notificação some ao concluir e volta se a tarefa for reaberta ou o prazo mudar para outra data vencida |
| Interface | Arrastar e soltar (HTML5, sem dependências) e setas ‹ › em cada cartão para uso pelo teclado; atualização otimista com retorno ao estado real se o servidor recusar; filtro por responsável e busca; cores por situação (atrasada, vence hoje, no prazo, concluída) |

Reaproveitamento (clean code): o vínculo com responsáveis virou um helper único usado por protocolos e tarefas (`repositorios/responsaveis.js`); a regra de reposicionamento é uma função pura (`dominio/tarefa.js`, `reposicionar`), com versão espelhada e testada no front-end; as notificações das duas origens são unidas por uma função pura de ordenação (`dominio/notificacao.js`).

Compatibilidade: as rotas e respostas existentes não mudaram; os itens de notificação de protocolo ganharam apenas o campo `tipo: "protocolo"`. Fora do escopo desta entrega: histórico de alterações das tarefas, comentários e anexos.

## 8. Financeiro (v1.3)

Telas `/financeiro` (visão geral) e `/financeiro/:id` (um protocolo), com gráficos, filtro de período e relatório em PDF.

**Decisões acordadas:** lançamentos completos (categoria e situação paga/pendente); **saldo = valor contratado do protocolo − despesas**; relatório e gráficos com filtro de data inicial e final.

**Premissas adotadas:** não há lançamento de "entrada" (o saldo vem do valor contratado); categorias fixas (Custas judiciais, Honorários, Perícia, Diligências, Cartório e certidões, Deslocamento, Outras), definidas em um único lugar no servidor e enviadas ao front-end; valores em reais; todos os protocolos aparecem, mesmo sem lançamentos.

**Regra do período:** o filtro vale para as **despesas** (data do lançamento, limites inclusivos). O valor contratado não depende do período; portanto, no período filtrado, saldo = contratado − despesas do período. A tela de um protocolo mostra todas as despesas, sem filtro.

| Tema | Como ficou |
|---|---|
| Dinheiro | Armazenado e somado em **centavos inteiros** (sem erro de ponto flutuante); a API troca valores em reais com até 2 casas, e valores com mais casas são recusados |
| Banco | `processo_financeiro` (valor contratado) e `despesas`; criadas automaticamente na inicialização, sem alterar a tabela `processos` (não exige migração em bancos existentes). Excluir um protocolo apaga seus lançamentos (`ON DELETE CASCADE`) |
| API | `GET /api/financeiro/resumo`, `GET /api/financeiro/categorias`, `GET /api/financeiro/relatorio.pdf` (todos aceitam `?de=&ate=`), `GET/PUT /api/processos/:id/financeiro`, `POST /api/processos/:id/despesas`, `PUT/DELETE /api/despesas/:id` |
| Gráficos | Rosca "despesas x saldo" (com % consumido), rosca "despesas por categoria", rosca "participação de cada protocolo" (5 maiores + Outros) e barras "despesas x contratado" por protocolo, todos com valor e percentual; tabela de todos os protocolos, ordenável. Desenhados em SVG, sem biblioteca externa |
| Relatório PDF | Gerado no servidor (`pdfkit`, A4): cabeçalho, 6 indicadores, os 4 gráficos, tabela por protocolo com totais e detalhamento de **todas** as despesas de cada protocolo; paginado, com cabeçalho de tabela repetido e rodapé numerado. O PDF respeita o mesmo período da tela |

Clean code: a consolidação (`dominio/financeiro.js`, `consolidar`) é uma função pura, sem banco; o serviço só carrega dados e a entrega do PDF recebe o renderizador por injeção (nos testes, um dublê); a geometria dos gráficos é uma função pura testada nos dois lados (PDF e tela).

Fora do escopo desta entrega: lançamento de entradas/recebimentos, anexo de comprovantes, histórico de alterações dos lançamentos e exportação em planilha.

## 9. CRM e monitoramento de processos (v1.4)

Novos agregados, seguindo as mesmas camadas: `dominio/` (regras puras), `repositorios/` (SQL), `servicos/` (casos de uso) e `http/rotas/`.

- **Clientes** (`dominio/cliente.js`): validação de CPF/CNPJ pelos dígitos verificadores, normalização (documento e telefone só com dígitos), documento único; cliente com oportunidades não é excluído.
- **Funil** (`dominio/oportunidade.js`): etapas fixas e áreas de atuação com fonte única no servidor; a data de encerramento é preenchida ao entrar em *contratado/perdido* e limpa ao sair.
- **Número CNJ** (`dominio/processo-judicial.js`): valida o dígito verificador (módulo 97) e deduz o tribunal (segmento J + TR) para o endereço do DataJud.
- **DataJud** (`infra/datajud.js`): cliente HTTP com `fetch` injetável (nos testes, nenhuma chamada de rede), tempo limite e mensagens de erro traduzidas; junta as movimentações dos graus sem repetir.
- **Monitoramento** (`servicos/monitoramento.js`): linha de base na primeira consulta bem-sucedida, deduplicação por assinatura (`INSERT IGNORE` + chave única), **uma tarefa por verificação**, recuperação da tarefa quando a criação falha e trava contra verificações simultâneas.
- **Integração com o n8n**: rotas em `/api/integracoes/*` com token (`X-Integracao-Token`, comparação em tempo constante); sem `INTEGRACAO_TOKEN` ficam desligadas. O CRM faz a consulta e o registro; o n8n só agenda e devolve o resumo da IA.

Decisões: o CRM consulta o DataJud (e não o n8n) para que a regra de negócio fique testada e versionada junto do sistema; a IA entra como camada opcional e **nunca** recebe dados do cliente.

Testes: +15 de domínio, +23 de serviços/DataJud, +8 de API (rotas e token), +5 ponta a ponta com um DataJud simulado em servidor HTTP local, e +29 no front-end (utilitários e as três páginas).

Fora do escopo desta entrega: DJEN, WhatsApp, Google (Agenda, Drive, Gmail), Jusbrasil/Escavador e PJe/e-SAJ/eproc; automações de atendimento de leads e de prazos processuais.

## 10. DJEN e assistente de IA (v1.5)

- **DJEN** (`dominio/publicacao.js`, `infra/djen.js`, `servicos/publicacoes.js`): consulta pública por OAB, com `fetch` injetável, espaçamento entre páginas e parada ao aviso de limite. A normalização dos itens é tolerante a variações de nome de campo e o serviço informa quantos itens foram ignorados, para que uma mudança no formato apareça em vez de falhar em silêncio. Sem linha de base: tudo que chega fica pendente (fonte de prazo); uma tarefa por processo; recuperação da tarefa que falhou; trava contra verificações simultâneas. **Prazos não são calculados.**
- **Assistente** (`infra/claude.js`, `infra/gemini.js`, `infra/ia.js`, `servicos/agente.js`, `servicos/agente-ferramentas.js`): laço de uso de ferramentas com dois provedores atrás do mesmo contrato (blocos `text`/`tool_use`; o adaptador do Gemini traduz para `functionCall`/`functionResponse`, preserva a assinatura de raciocínio e ajusta o esquema das ferramentas). `infra/ia.js` escolhe o provedor pela configuração (`IA_PROVEDOR`). O laço tem no máximo 8 rodadas. Ferramentas de consulta são somente leitura e compactas (até 30 itens). As ferramentas `propor_*` **não gravam**: validam pelos mesmos serviços (`validarEntrada`) e devolvem uma proposta; a gravação só ocorre em `confirmar`, acionado pela pessoa, usando os mesmos serviços e regras das telas. Dados de ferramentas são tratados como não confiáveis (injeção de instruções) e a segurança não depende do modelo obedecer: ele simplesmente não tem como gravar.
- **Front-end**: página Publicações (links só http/https), painel flutuante do assistente com cartões de proposta (confirmar/descartar), erro visível dentro de cada janela.
- Testes: back-end sem banco 263, e2e 84 (com DJEN, Anthropic e Gemini simulados em servidores HTTP locais), front-end 266.

Fora do escopo: WhatsApp, Google (Agenda, Drive, Gmail), Escavador, PJe/MNI; cálculo de prazos processuais.

## 11. Contas e permissões por segmento (v1.6)

- **Modelo** (`dominio/usuario.js`): papel (administrador | funcionário), situação (ativa/desativada) e segmentos liberados por conta (`usuario_segmentos`). Administrador tem todos os segmentos; os segmentos de uma conta administradora são ignorados.
- **Acesso lido a cada requisição** (`servicos/autenticacao.js#acessoDaSessao`): a sessão guarda só o login; papel, situação e segmentos vêm do banco a cada chamada. Por isso editar segmentos, desativar ou excluir vale na hora, sem esperar novo login.
- **Autorização em um só lugar** (`http/regras-de-acesso.js` + `controlarAcesso`): tabela de regras por caminho, avaliada antes de qualquer rota. Caminho sem regra é **negado** a funcionários (padrão fechado). Leitura e escrita podem ter segmentos diferentes (clientes: o Funil e o Monitoramento só leem). Um teste percorre todas as rotas registradas e exige que cada uma tenha regra.
- **Gestão de contas** (`servicos/usuarios.js`): ninguém altera o próprio papel, desativa ou exclui a própria conta, e sempre sobra um administrador ativo (checagem também no banco, contra alterações simultâneas); redefinir a senha, desativar e excluir encerram as sessões da conta.
- **Assistente de IA**: as ferramentas têm segmento; o modelo só recebe as que a pessoa pode usar, a execução confere de novo e a confirmação de criação confere o segmento do item.
- **Migração** (`infra/migracoes.js`): banco antigo ganha as colunas e as contas existentes viram administradoras; segura para repetir a cada inicialização.
- **Front-end**: o Layout lê `/api/sessao` ao abrir e a cada troca de tela, filtra o menu e esconde sino e assistente; `RotaDeSegmento` redireciona. A segurança de verdade está no servidor.
- Testes: back-end sem banco 315, e2e 88 (incluindo a migração de um banco antigo no MySQL), front-end 298.

## 12. Próximos passos sugeridos

1. Executar a suíte ponta a ponta em integração contínua (GitHub Actions com serviço MySQL).
2. Migrações versionadas do banco (ex.: tabela `versao_esquema`) quando o modelo mudar com a v1.2.
3. Sessões persistidas em banco e papéis de usuário, ao implementar o multiusuário.
