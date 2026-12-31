# Segurança, desempenho e hospedagem

## Controle de acesso
- Login com senha (bcrypt), sessão em cookie `HttpOnly` + `SameSite=Strict` (e `Secure` quando `HTTPS=true`) e bloqueio por tentativas.
- Perfis: administrador (tudo) e funcionário (só os segmentos marcados pelo administrador em Usuários). Segmentos: protocolos, tarefas, clientes, funil, monitoramento, publicações, calendário e compromissos, financeiro e assistente.
- Toda rota da API tem regra de acesso (`backend/src/http/regras-de-acesso.js`); rota sem regra só o administrador acessa. Um teste falha se uma rota nova ficar sem regra.
- O assistente de IA só oferece e executa as ferramentas dos segmentos da pessoa, e confirmar uma ação exige o segmento dela. As notificações (sininho) também são filtradas por segmento.

## Validação e limites no servidor
- Entradas de rotas novas passam por `backend/src/http/validacao.js` (tipo, tamanho, data, opções e listas); o corpo JSON é limitado a 256 KB.
- Limite de requisições (`http/middlewares/limite-de-requisicoes.js`): 600/min por IP, 400/min por usuário e 20/min nas operações pesadas (IA, DJEN, documentos, verificações). Excedeu: resposta 429 com `Retry-After`. Login tem bloqueio próprio por tentativas.

## Chaves e domínios
- Chaves (IA, DataJud, SMTP, integração) ficam só no `.env` do servidor e nunca vão ao navegador nem aos logs. Nenhum domínio ou chave é embutido no frontend.
- Arquivos `.env*` são ignorados pelo Git e nunca entram nos pacotes. O servidor de arquivos estáticos ignora arquivos ocultos.
- Cabeçalhos: Content-Security-Policy restritiva, `X-Frame-Options`, `nosniff`, `Referrer-Policy`, `Permissions-Policy`, HSTS (com HTTPS) e `Cache-Control: no-store` nas respostas da API.

## Banco fechado
- O MySQL embutido escuta só em `127.0.0.1`, sem X Protocol, sem `LOAD DATA LOCAL`, sem resolução de nomes e sem log binário.
- Para usar um usuário com privilégios mínimos (sem DROP, GRANT, FILE nem SUPER): `npm run db:restringir -- --aplicar --mysql-embutido` (cria `rms_app`, gera senha aleatória e grava no `.env`; guarde a cópia `.env.backup-*` fora da pasta ou apague-a). Em MySQL separado, use `database/usuario-restrito.sql`.

## WhatsApp
- O único endpoint público é `POST/GET /api/whatsapp/webhook`: exige assinatura HMAC da Meta e token de verificação; as demais rotas do WhatsApp exigem login e o segmento WhatsApp. Detalhes em `docs/WHATSAPP.md`.

## Hospedar depois
1. Rode atrás de um proxy HTTPS (Caddy, Nginx) e defina `HTTPS=true`, `TRUST_PROXY=true` e `HOST=127.0.0.1` (o proxy conversa com o sistema pela mesma máquina).
2. Se `HOST` não for local, o servidor **recusa iniciar** sem HTTPS, com banco remoto sem senha, usando `root` em banco remoto ou com `ADMIN_SENHA` fraca.
3. Use senhas longas, `INTEGRACAO_TOKEN` com 24+ caracteres, backups do banco e um firewall que deixe a porta do MySQL fechada.

## Desempenho
- Compressão gzip nas respostas; arquivos da interface com cache longo (`/assets`, com hash) e `index.html` sempre revalidado.
- Telas carregadas sob demanda (lazy loading) e consultas de notificações pausadas com a aba oculta.
- Índices em publicações (por processo e pendentes) e movimentações; bibliotecas de Word/PDF e e-mail só carregam quando usadas.
- MySQL embutido com buffer de 64 MB, `performance_schema` desligado e no máximo 40 conexões (menos RAM e disco).
