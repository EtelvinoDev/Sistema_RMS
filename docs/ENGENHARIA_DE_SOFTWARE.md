# Sistema RMS — Avaliação de Engenharia de Software e Refatoração (v1.1)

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
| **Testes automatizados** | **Inexistentes** | **172 testes** (ver seção 5) |
| Clean code / baixo acoplamento | Lógica nos handlers, SQL misturado às regras, validação duplicada | Funções pequenas e puras, injeção de dependência, um motivo para mudar por módulo |

## 2. Arquitetura

```
backend/src
├── server.js            Raiz de composição + ciclo de vida do processo (ponto de entrada inalterado)
├── app.js               criarApp(): monta o Express sem iniciar (testável)
├── config/              lerConfiguracao(env): configuração imutável
├── dominio/             Regras puras, sem banco nem HTTP (status, protocolo, documento)
├── servicos/            Casos de uso: autenticação, protocolos, documentos, notificações
├── repositorios/        Todo o SQL, por agregado (processos, documentos, histórico, notificações, usuários)
├── infra/               Banco (pool + transação), armazenamento em disco, esquema, MySQL embutido
├── http/                Rotas finas, middlewares (sessão, erros, ids), upload
└── compartilhado/       Erros tipados, datas, coleções, relógio

frontend/src
├── pages/               Telas (finas: compõem componentes e hooks)
├── components/          Peças de interface reutilizáveis
├── hooks/               useProtocolo, useNotificacoes, useFecharAoClicarFora, useTitulo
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
| Valor do contexto recriado a cada render | `useMemo`/`useCallback` |

**Compatibilidade:** todas as rotas, formatos de resposta e o contrato com os executáveis (`src/server.js`, `.env`, `servidor.pid`, `storage/`, `parar.txt`, variáveis `MYSQL_*`) foram preservados. Os 35 testes de caracterização escritos **antes** da refatoração passam idênticos antes e depois.

## 5. Testes

| Suíte | Onde | Quantidade | Precisa de MySQL |
|---|---|---|---|
| Unitários (domínio, infraestrutura, serviços) | `backend/tests/unit` | 55 | Não |
| API HTTP (rotas, sessão, erros, upload) | `backend/tests/api` | 13 | Não |
| Ponta a ponta (servidor real + SQL real) | `backend/tests/e2e` | 35 | **Sim** (banco de teste) |
| Front-end (utils, serviços, hooks, componentes, páginas) | `frontend/src/**/*.test.*` | 69 | Não |

Cobertura medida: back-end sem banco, 98,7% das linhas no conjunto (módulos de `src` entre 85% e 100%; o que falta nas rotas é exercitado pela suíte ponta a ponta); front-end, 98,7% das instruções. Os repositórios (SQL) e o `server.js` não entram nesse número: são verificados pela suíte ponta a ponta.

### Como executar

```
cd backend
npm install
npm test                  # unitários + API (sem banco)
npm run test:coverage     # com relatório de cobertura
npm run lint

# ponta a ponta: crie um banco de teste e copie .env.test.example para .env.test
npm run db:init           # (com o .env de teste) cria banco e tabelas
npm run test:e2e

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
- O arquivo `backend/.env` do zip original contém credenciais; ele **não** está no pacote refatorado. Mantenha o seu e não compartilhe o zip original publicamente.

## 7. Próximos passos sugeridos

1. Executar a suíte ponta a ponta em integração contínua (GitHub Actions com serviço MySQL).
2. Migrações versionadas do banco (ex.: tabela `versao_esquema`) quando o modelo mudar com a v1.2.
3. Sessões persistidas em banco e papéis de usuário, ao implementar o multiusuário.
