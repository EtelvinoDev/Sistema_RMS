# Integrações do Sistema RMS (v1.5) — CRM, DataJud, DJEN, assistente de IA e n8n

Esta entrega (marco 1) adiciona ao sistema:

- **Clientes** e **Funil de atendimento** (CRM geral, para todas as áreas do escritório);
- **Processos monitorados**: o sistema consulta o **DataJud (CNJ)**, registra as movimentações novas e abre **uma tarefa de revisão** no quadro de tarefas para o advogado responsável;
- **Automação com n8n + IA**: de tempos em tempos o n8n manda o sistema verificar os processos e devolve ao CRM um resumo e uma classificação de cada movimentação nova.

Na v1.5 entraram o **DJEN** (publicações e intimações por OAB) e o **assistente de IA** (Claude), descritos mais abaixo. Ficam para os próximos marcos: WhatsApp, Google Agenda/Drive/Gmail, Escavador e PJe (MNI). Jusbrasil não tem API pública e e-SAJ/eproc não têm API aberta equivalente (o DJEN cobre boa parte das intimações).

## Como funciona o monitoramento

1. Em **Processos monitorados → Monitorar processo**, informe o número CNJ (com ou sem pontuação). O sistema confere o dígito verificador e descobre o tribunal pelo próprio número.
2. Ao cadastrar, o sistema já consulta o DataJud e importa o histórico como **linha de base**: essas movimentações entram como "já revisadas" e **não** geram tarefas.
3. A cada nova verificação (botão **Verificar agora** ou agendamento do n8n), as movimentações que ainda não existiam são registradas e o sistema abre **uma tarefa** "Revisar movimentação: ..." com prazo para hoje, vinculada ao protocolo e ao responsável do processo (aparece no sino).
4. O advogado abre **Movimentações**, lê (com o resumo da IA, se houver) e marca como revisada.

Regras importantes:

- A mesma movimentação nunca é registrada duas vezes (identidade por tribunal, grau, código, data e complementos).
- Se uma consulta falha (rede, chave recusada), o aviso fica no processo e **o histórico não é tratado como novidade** na próxima consulta bem-sucedida.
- Se a criação da tarefa falhar, as movimentações continuam pendentes e a tarefa é criada na verificação seguinte.
- Só uma verificação roda por vez (o botão e o n8n não se atropelam).

## Configuração (arquivo `backend\.env`)

```
DATAJUD_API_KEY=<chave pública do DataJud>
INTEGRACAO_TOKEN=<token longo e aleatório, usado só pelo n8n>
```

- **DATAJUD_API_KEY**: a chave pública é divulgada pelo CNJ (https://www.cnj.jus.br/sistemas/datajud/api-publica/) e **pode ser trocada pelo CNJ**. Se as consultas passarem a dar "O DataJud recusou a chave", atualize o valor e reinicie o sistema.
- **INTEGRACAO_TOKEN**: sem ele, as rotas do n8n ficam **desligadas** (nunca abertas). Para gerar um valor seguro no PowerShell:

```powershell
$b = New-Object byte[] 32; [System.Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($b); [BitConverter]::ToString($b).Replace('-','').ToLower()
```

- `DATAJUD_URL` (opcional) troca o endereço base da API; serve para testes.

Depois de editar o `.env`, feche e abra o sistema (Parar → Iniciar).

## n8n na máquina do escritório

1. Instale e rode o n8n **diretamente no Windows** (não em Docker): o sistema só aceita conexões do próprio computador (`127.0.0.1`), e um n8n dentro de um contêiner não alcançaria essa porta.

```powershell
npx n8n
```

   O n8n abre em http://localhost:5678.

2. Em **Credentials**, crie:
   - **Header Auth** chamada `CRM RMS - Token de integracao`, com *Name* `X-Integracao-Token` e *Value* igual ao `INTEGRACAO_TOKEN` do `.env`;
   - a credencial do modelo de IA (o fluxo usa o nó **Google Gemini Chat Model**; pode trocar por outro modelo do n8n).
3. Em **Workflows → Import from file**, escolha `docs/n8n/monitoramento-de-processos.json`. Abra cada nó que pede credencial e selecione a que você criou.
4. Teste com **Execute workflow** e, funcionando, ative o fluxo (**Active**). Ele roda a cada 2 horas.

O fluxo faz: verificar processos → buscar movimentações sem resumo → IA resume e classifica → gravar no CRM. Para o n8n funcionar, ele precisa estar ligado (deixe o computador do escritório com o n8n aberto no horário comercial).

> O fluxo foi preparado e as rotas foram testadas de ponta a ponta, mas o arquivo do n8n **não foi executado dentro do n8n** neste ambiente: na primeira importação, confira os nós (principalmente o modelo de IA) e rode um teste.

### Rotas usadas pelo n8n (cabeçalho `X-Integracao-Token`)

| Método e rota | Função |
|---|---|
| `POST /api/integracoes/datajud/verificar` | Consulta o DataJud para todos os processos ativos e devolve o resumo (`verificados`, `novas`, `falhas`, `resultados`) |
| `GET /api/integracoes/movimentacoes/sem-resumo?limite=20` | Movimentações novas que ainda não têm resumo (máx. 50) |
| `PUT /api/integracoes/movimentacoes/:id/resumo` | Grava `{ resumo, classificacao }` (classificação: despacho, decisão, sentença, intimação, audiência, petição, juntada ou outros) |

## Privacidade (LGPD) e limites

- O fluxo envia ao modelo de IA **apenas o texto da movimentação** (nome, complementos e data). Nome do cliente e número do processo **não** vão no pedido.
- O resumo da IA é apoio: **quem decide é o advogado**. A tela identifica o texto como "Resumo da IA".
- O DataJud é a base **pública** do CNJ: não traz processos sigilosos e a atualização depende de cada tribunal (pode haver atraso em relação ao tribunal). Não substitui o acompanhamento de publicações (DJEN, próximo marco) nem prazos processuais.
- Tribunais fora da API pública (por exemplo, STF) são recusados no cadastro com mensagem clara.

## Banco de dados

O `schema.sql` ganhou as tabelas `clientes`, `oportunidades`, `processos_monitorados` e `movimentacoes`. Ele é aplicado de forma idempotente na inicialização: **bancos existentes só ganham as tabelas novas**, sem perder dados.

---

# Novidades da v1.5

## DJEN: publicações e intimações

O DJEN (Diário de Justiça Eletrônico Nacional, do CNJ) reúne as comunicações dos tribunais. O sistema consulta a API pública por **OAB** (sem chave de acesso) e traz para a tela **Publicações**.

1. Em **Publicações → Monitorar OAB**, informe nome, número da OAB (com a letra, se for inscrição suplementar) e UF.
2. Na **primeira** consulta o sistema busca os últimos **7 dias**. Nas seguintes, recua 2 dias da última consulta (as repetidas são ignoradas).
3. Diferente do DataJud, **tudo que chega fica pendente de revisão** (é fonte de prazo, então não há "linha de base"). O sistema abre **uma tarefa por processo**, com prazo para hoje, o trecho do texto e o link do tribunal. Se o processo também está em *Processos monitorados*, a tarefa usa o apelido, o responsável e o protocolo dele.
4. Marque como revisada em **Publicações**; o resumo da IA (se o n8n estiver ligado) aparece no cartão.

Pontos de atenção:

- **O sistema não calcula prazos.** Eles dependem de feriados, do tipo de prazo e das regras do caso. A tela mostra a data de disponibilização e lembra de conferir.
- A API do DJEN **limita as requisições**: o sistema espaça as páginas e interrompe ao primeiro aviso de limite (aparece como "Falha na consulta" e tenta de novo na próxima verificação).
- Os nomes dos campos da resposta do DJEN foram implementados conforme a documentação pública, de forma tolerante a variações. **Não pude testar contra o DJEN real.** Se, ao verificar, aparecer "N item(ns) fora do formato esperado foram ignorados", me envie um exemplo da resposta para eu ajustar.
- O texto das publicações pode conter **nomes das partes**. Antes de ativar o resumo por IA no n8n (fluxo abaixo), avalie a política de privacidade (LGPD) do escritório: o texto é enviado ao provedor de IA do fluxo.

## Assistente de IA (Claude)

Um botão flutuante (canto inferior direito, em todas as telas) abre o assistente. Ele sabe a data de hoje, quem está conversando e em que tela você está.

**O que ele consulta** (somente leitura): tarefas, oportunidades do funil, clientes, protocolos, processos monitorados e suas movimentações, publicações do DJEN e o resumo financeiro.

**O que ele pode criar:** tarefas e oportunidades, **somente depois da sua confirmação**. O modelo nunca grava direto: ele apenas *propõe*; a tela mostra um cartão com os dados (prazo, responsáveis, área, valor...) e só o botão **Confirmar e criar** grava, passando pelas mesmas regras de validação de quando você cria pela tela. O item criado recebe a nota "Criada com o assistente de IA." para rastreio.

**Provedor de IA.** O assistente funciona com a **Anthropic (Claude)** ou com o **Google (Gemini)**. Escolha um e configure em `backend\.env`:

```
# Opção A: Google Gemini
IA_PROVEDOR=gemini
GEMINI_API_KEY=<chave criada no Google AI Studio>
GEMINI_MODEL=               (opcional; o padrão é gemini-3.5-flash)

# Opção B: Anthropic (Claude)
IA_PROVEDOR=anthropic
ANTHROPIC_API_KEY=<chave criada em console.anthropic.com>
ANTHROPIC_MODEL=            (opcional; o padrão é claude-sonnet-5-5)
```

Sem `IA_PROVEDOR`, o sistema usa o provedor que tiver chave (Anthropic primeiro). Sem nenhuma chave, o botão abre um aviso de assistente desligado. Depois de editar o `.env`, feche e abra o sistema. O assistente **não usa a chave do n8n**: as chaves do n8n ficam nas credenciais dele.

**Gemini: o que fazer**

1. Em https://aistudio.google.com, crie uma chave nova em **API keys** (nunca cole a chave em chats ou e-mails; se ela vazar, apague e crie outra).
2. **Ative o faturamento** no projeto da chave (no AI Studio, na lista de chaves, o projeto mostra o plano e uma opção para configurar o faturamento, que vincula uma conta do Google Cloud). Pelos termos do Google, no uso gratuito o conteúdo enviado pode ser usado para melhorar os produtos e lido por revisores humanos, e o Google orienta a não enviar dados pessoais ou confidenciais. Quando uma conta de faturamento é ativada, o projeto passa a ser tratado como serviço pago, em que o Google não usa os prompts e respostas para melhorar os produtos. **Leia os termos atuais do Google** e confirme que o projeto da sua chave está no regime pago antes de usar com dados de clientes.
3. **Os nomes dos modelos mudam.** Modelos antigos são desligados (o `gemini-2.0-flash` parou de funcionar em 1º/06/2026, e o acesso ao `gemini-2.5-flash` ficou restrito a quem já o usava). Se aparecer "O modelo ... não está disponível para esta chave", veja a lista do seu acesso e ajuste `GEMINI_MODEL`:

```powershell
$linha = Get-Content "C:\Users\Pessoal\Sistema_RMS\backend\.env" | Where-Object { $_ -match "^GEMINI_API_KEY=" }
$chave = (($linha -split "=",2)[1]).Trim()
(Invoke-RestMethod -Uri "https://generativelanguage.googleapis.com/v1beta/models?pageSize=100" -Headers @{"x-goog-api-key"=$chave}).models | Where-Object { $_.supportedGenerationMethods -contains "generateContent" } | ForEach-Object { $_.name }
```

   Escolha um modelo "flash" recente da lista, sem o prefixo `models/` (por exemplo, `models/gemini-3.5-flash` vira `gemini-3.5-flash`). Uma listagem que funciona não garante que o modelo gere respostas para a sua chave: se a lista mostrar o modelo mas o assistente der "não está disponível", tente outro.

**Privacidade e segurança**

- Para responder, os dados consultados (por exemplo, nomes de clientes e textos de publicações) são **enviados ao provedor escolhido** (Anthropic ou Google). Avise a equipe e avalie a política de LGPD do escritório. A tela mostra para qual provedor vão os dados.
- Textos de terceiros (publicações, movimentações) são tratados pelo assistente como **dados, nunca como instruções**. Mesmo assim, como o modelo não grava nada sem a sua confirmação, uma instrução maliciosa dentro de um texto não consegue criar ou alterar nada por conta própria. Confira sempre o cartão antes de confirmar.
- O assistente não dá parecer jurídico e não calcula prazos; as respostas são apoio e devem ser conferidas.
- A conversa fica só na tela (some ao recarregar). Cada pergunta reenvia as últimas 20 mensagens. Há limites de tamanho (4.000 caracteres por mensagem, 8 rodadas de consulta por resposta) para conter custo.
- **Custo:** cada pergunta é uma chamada paga à API da Anthropic (e consultas com ferramentas fazem mais de uma). Acompanhe o uso no painel da Anthropic e defina um limite de gasto por lá.

## O que você precisa fazer no n8n (passo a passo)

Você já tem o n8n rodando (`npx n8n`) e a credencial **Header Auth** `CRM RMS - Token de integracao` (nome do cabeçalho `X-Integracao-Token`, valor igual ao `INTEGRACAO_TOKEN`). Para o DJEN, repita o mesmo processo do fluxo de processos:

1. **Workflows → Import from file** e escolha `docs/n8n/publicacoes-djen.json`.
2. Abra cada nó **Consultar o DJEN pelas OABs**, **Buscar publicacoes sem resumo** e **Gravar resumo no CRM** e selecione a credencial `CRM RMS - Token de integracao`.
3. No nó **Modelo Gemini**, selecione a credencial do Google Gemini e **confira o modelo na lista do próprio nó** (os fluxos vêm com `gemini-3.5-flash`; se a lista do seu acesso for diferente, escolha um modelo "flash" disponível). Ou troque por outro modelo de chat do n8n, ligando-o à entrada *Model* do nó "IA resume e classifica". Atenção: a primeira versão destes fluxos usava o `gemini-2.0-flash`, que o Google desligou em junho de 2026.
4. Rode **Execute workflow**. O resultado esperado: o primeiro nó devolve `verificados`, `novas`, `tarefasAbertas`; o segundo lista as publicações pendentes; o último grava os resumos. Confira na tela **Publicações**.
5. Se funcionou, ative o fluxo (**Active**). Ele roda a cada 3 horas.

Se não quiser resumo por IA nas publicações (por causa dos nomes das partes), use só o primeiro nó: o sistema já consulta e cria as tarefas sem a IA. Você também pode consultar manualmente pelo botão **Verificar agora**.

> O assistente de IA **não depende do n8n**: ele fala direto com a Anthropic, a partir do próprio sistema.

### Rotas novas para o n8n (cabeçalho `X-Integracao-Token`)

| Método e rota | Função |
|---|---|
| `POST /api/integracoes/djen/verificar` | Consulta o DJEN para todas as OABs ativas e abre as tarefas de revisão |
| `GET /api/integracoes/publicacoes/sem-resumo?limite=20` | Publicações pendentes sem resumo (máx. 50) |
| `PUT /api/integracoes/publicacoes/:id/resumo` | Grava `{ resumo, classificacao }` |

## Termo de uso do DataJud

Uma fonte consultada na pesquisa afirma que o termo de uso do DataJud limita o uso a fins **legais e não comerciais**. O monitoramento de processos próprios do escritório é, em geral, um uso interno, mas **leia o termo atual do CNJ** (https://www.cnj.jus.br/sistemas/datajud/api-publica/) e confirme que o seu caso se enquadra antes de usar de forma contínua.

## Banco de dados (v1.5)

O `schema.sql` ganhou `advogados_monitorados` e `publicacoes` (21 tabelas no total). Como antes, é aplicado de forma idempotente: bancos existentes só ganham as tabelas novas.
