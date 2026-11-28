# Sistema RMS

Sistema de gestão de protocolos de processos, feito para um escritório de advocacia. Organiza em um só lugar os protocolos, os documentos de cada ação e o histórico de alterações.

## Funcionalidades
- Login do administrador (senha armazenada com hash)
- Cadastro, edição, busca e filtros de protocolos (status, responsável e prazo)
- Status: em aberto, deferido e arquivado, escolhido já na criação
- Botões **Arquivar** e **Encerrar (deferido)** para protocolos em aberto
- Responsáveis em formato de etiquetas
- Documentos anexados a cada processo
- Histórico de edições e movimentações
- Sino de notificações: protocolos em aberto com prazo de entrega hoje ou em atraso
- Menu lateral retrátil

## Tecnologias
- **Front-end:** React 19, Vite, React Router, JavaScript, CSS
- **Back-end:** Node.js, Express, Multer (upload) e bcryptjs (hash de senha)
- **Banco de dados:** MySQL
- **Qualidade e versionamento:** ESLint, Git e GitHub

## Camadas
1. **Interface:** React + Vite (páginas, componentes e estilos)
2. **Serviços do front-end:** cliente da API e estado compartilhado
3. **API e regras de negócio:** Node.js + Express (rotas, autenticação, validações e notificações)
4. **Persistência:** MySQL, modelo relacional com 8 tabelas
5. **Arquivos:** armazenamento local dos documentos anexados

## Estrutura do projeto
- `frontend/`: interface
- `backend/`: servidor e acesso ao banco
- `database/`: script de criação das tabelas (`schema.sql`)
- `docs/`: código-fonte dos executáveis (`docs/launcher`)
- `execução/`: scripts `compilar.ps1` e `montar-pacote.ps1` e, depois de compilados, os executáveis `Sistema RMS.exe` e `Encerrar Sistema RMS.exe`

## Como rodar (desenvolvimento)
1. Tenha o MySQL instalado e em execução.
2. Em `backend/`, copie `.env.example` para `.env` e preencha `DB_USER`, `DB_PASSWORD`, `ADMIN_USUARIO` e `ADMIN_SENHA`.
3. Backend: `cd backend`, `npm install`, `npm run db:init` (cria o banco, as tabelas e o administrador) e `npm run dev`.
4. Frontend, em outro terminal: `cd frontend`, `npm install` e `npm run dev` (http://localhost:5173).

## Uso no dia a dia (Windows)
Os executáveis não ficam no repositório. Para criá-los, rode uma vez:

    powershell -ExecutionPolicy Bypass -File execução\compilar.ps1

Depois, use `execução\Sistema RMS.exe` para abrir o sistema em http://localhost:3001 e `execução\Encerrar Sistema RMS.exe` para fechá-lo. Depois de alterar o código-fonte em `docs/launcher`, rode o `compilar.ps1` de novo.

## Pacote para outro computador (em validação)
`powershell -ExecutionPolicy Bypass -File execução\montar-pacote.ps1` gera um `.zip` na Área de Trabalho com Node.js e MySQL embutidos, para rodar sem instalar nada.

## Segurança
- Credenciais ficam no `backend/.env`, que não vai para o repositório.
- O servidor aceita conexões apenas do próprio computador.

## Próximos passos
- Backup e restauração pela própria tela
- Troca de senha do administrador
- Testes automatizados
- Dividir o back-end em rotas, serviços e repositórios
- Integração com o site do ste