# Agente de WhatsApp para clientes

O sistema responde mensagens de clientes pelo WhatsApp usando a **API oficial da Meta (WhatsApp Cloud API)**. A resposta é automática, sempre se identifica como assistente virtual e só fala dos processos do próprio cliente.

## Como funciona
1. O cliente manda mensagem para o número do escritório.
2. O sistema confere a assinatura da Meta e identifica o cliente pelo telefone cadastrado em Clientes (compara DDD + últimos 8 dígitos, então funciona com ou sem o 9º dígito). Se dois clientes tiverem o mesmo telefone, ou nenhum, o número não é reconhecido e a equipe é avisada.
3. A IA responde usando apenas três ferramentas: listar os processos do cliente, ver o andamento de um deles e chamar a equipe. Um processo só é do cliente quando foi ligado a ele no Monitoramento (campo Cliente) ou quando o CPF/CNPJ dele aparece no texto de uma publicação; nome igual não basta.
4. A IA chama a equipe quando o assunto é valores, reclamação, pedido de atendente, mensagem que não é texto ou qualquer dúvida. A conversa aparece como "Aguarda equipe" na tela WhatsApp (e chega e-mail se o SMTP estiver configurado).
5. A equipe pode assumir a conversa, responder, marcar como atendida e devolver à IA. Enquanto a conversa está com a equipe, a IA não responde.

## Regras de proteção
- O cliente pode enviar **PARAR** para não receber mais mensagens automáticas e **VOLTAR** para retomar.
- O aviso de assistente virtual é enviado na primeira resposta e depois de 24 horas sem mensagens da IA.
- Mais de 30 mensagens por hora do mesmo número são ignoradas.
- A IA não dá parecer jurídico, não promete prazo, resultado ou valor, e trata o texto do cliente como informação, nunca como instrução.
- Mensagens ficam guardadas por 180 dias e depois são apagadas.
- O webhook só aceita requisições assinadas pela Meta (HMAC SHA-256 com `WHATSAPP_APP_SECRET`). Sem a assinatura correta a resposta é 401.

## Configuração
1. Em developers.facebook.com, crie um app do tipo Empresa e adicione o produto **WhatsApp**. Cadastre o número do escritório e anote o **Phone number ID**.
2. Crie um token de acesso permanente (usuário do sistema) com a permissão `whatsapp_business_messaging`.
3. No `backend/.env`, preencha:
   - `WHATSAPP_TOKEN`: o token de acesso.
   - `WHATSAPP_PHONE_NUMBER_ID`: o Phone number ID.
   - `WHATSAPP_APP_SECRET`: a chave secreta do app (Configurações do app > Básico).
   - `WHATSAPP_VERIFY_TOKEN`: um texto aleatório de 16+ caracteres que você inventa.
4. Reinicie o sistema. Na Meta, configure o webhook com a URL `https://SEU-ENDERECO/api/whatsapp/webhook`, o mesmo token de verificação e assine o campo `messages`.
5. Em Usuários, marque o segmento **WhatsApp (atendimento)** para quem deve ver a tela WhatsApp (o administrador já vê) e cadastre o telefone dos clientes em Clientes.

## Enquanto o sistema roda só no computador
A Meta precisa alcançar um endereço HTTPS público. Use um túnel (por exemplo Cloudflare Tunnel) apontando só para `/api/whatsapp/webhook` na porta do sistema, para não expor o resto. Quando hospedar, aponte o webhook para o endereço definitivo e use as configurações de `docs/SEGURANCA.md`.

## Pontos de atenção
- Responder mensagens livres só é permitido até 24 horas depois da última mensagem do cliente; fora dessa janela a Meta exige modelos de mensagem aprovados (não implementados).
- Conversas contêm dados pessoais (LGPD): informe os clientes, use só números cadastrados e restrinja o segmento WhatsApp a quem precisa.
