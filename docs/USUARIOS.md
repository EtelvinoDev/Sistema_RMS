# Contas e permissões por segmento (v1.6)

O administrador cria as contas dos funcionários e escolhe, conta a conta, **quais segmentos** cada pessoa acessa. Pode mudar tudo a qualquer momento.

## Como usar (administrador)

1. Entre com uma conta de administrador e abra **Usuários** no menu (ícone de escudo).
2. **Nova conta**: informe o usuário (3 a 60 caracteres: letras, números, ponto, hífen ou sublinhado), uma senha (mínimo de 8 caracteres), o papel e marque os segmentos liberados.
3. Combine a senha com a pessoa por um canal seguro. Não há troca obrigatória no primeiro acesso: você define e redefine a senha quando precisar.
4. Para mudar o acesso depois: **Editar** (segmentos, papel, conta ativa) ou **Senha** (redefinir). Excluir fica dentro de Editar.

## Segmentos

| Segmento | O que libera |
|---|---|
| Protocolos | Página inicial, lista, criação e edição de protocolos, documentos anexados |
| Tarefas | Quadro de tarefas, comentários, pontos e o sino de notificações |
| Clientes | Cadastro de clientes (ver e alterar) |
| Funil de atendimento | Oportunidades. Também permite **ler** a lista de clientes, para escolher o cliente |
| Processos monitorados (DataJud) | Monitoramento de processos. Também permite **ler** a lista de clientes |
| Publicações (DJEN) | OABs monitoradas e publicações |
| Financeiro | Resumo financeiro, valor contratado, despesas e relatório em PDF, inclusive o atalho dentro do protocolo |
| Assistente de IA | O painel do assistente. Ele só consulta e cria o que a pessoa já tem permissão de acessar |

Quem só tem Tarefas, Monitoramento ou Publicações usa a lista de nomes de responsáveis e, quando há vínculo com protocolo, vê o número do protocolo na própria tarefa. A **lista completa de protocolos** só aparece para quem tem Protocolos.

A gestão de usuários não é um segmento: **só administradores** têm acesso. Um administrador acessa todos os segmentos.

## Regras de proteção

- Você **não** pode alterar o próprio papel, desativar ou excluir a própria conta (outro administrador pode).
- O sistema sempre mantém **pelo menos um administrador ativo**.
- **Desativar, trocar segmentos, excluir ou redefinir a senha vale na hora**: o acesso é conferido no servidor a cada ação, então a pessoa não precisa sair e entrar. Desativar, excluir e redefinir a senha também encerram a sessão dela.
- Conta desativada recebe a mesma mensagem de senha errada ("Usuário ou senha inválidos"), sem revelar que o usuário existe.
- As senhas são guardadas com hash (bcrypt). Ninguém, nem o administrador, consegue ver uma senha: só redefinir.
- O assistente de IA **só enxerga os dados dos segmentos** da pessoa. Quem não tem Financeiro não obtém números financeiros perguntando a ele.
- Rotas novas do sistema ficam **fechadas para funcionários** até serem cadastradas nas regras de acesso (`backend/src/http/regras-de-acesso.js`); um teste automático garante que toda rota tenha regra.
- As rotas do n8n continuam protegidas só pelo token (`INTEGRACAO_TOKEN`) e não dependem das contas.

## Ao atualizar um sistema que já existia

Antes desta versão não havia permissões: todo mundo que entrava via tudo. Na primeira inicialização depois da atualização, o banco é ajustado sozinho e **as contas que já existiam viram administradoras** (para ninguém perder acesso). Depois, o administrador cria as contas dos funcionários e, se quiser, rebaixa as antigas para "Funcionário".

Faça uma cópia da pasta `dados` (banco) antes de atualizar, como em qualquer atualização.

## Limites desta versão

- Não há troca de senha pelo próprio funcionário: quem redefine é o administrador.
- Não há registro de auditoria (quem alterou o quê). O que a pessoa cria continua assinado pelo nome de usuário nos comentários e nas tarefas criadas por ela.
- As sessões ficam na memória do servidor: reiniciar o sistema desconecta todo mundo.
- O controle é por **segmento inteiro** (liberado = vê e altera). Não há "somente leitura" nem controle por protocolo ou por cliente.
