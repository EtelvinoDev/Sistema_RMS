import assert from "node:assert/strict";
import { beforeEach, describe, it } from "node:test";
import bcrypt from "bcryptjs";
import { lerConfiguracao } from "../../src/config/ambiente.js";
import { acessoDoUsuario, IDS_DOS_SEGMENTOS, normalizarEdicaoDeUsuario, normalizarNovoUsuario, SEGMENTOS, temAcesso, validarEdicaoDeUsuario, validarNovoUsuario, validarSenha } from "../../src/dominio/usuario.js";
import { aplicarMigracoes } from "../../src/infra/migracoes.js";
import { criarServicos } from "../../src/servicos/index.js";
import { criarArmazenamentoFalso, criarBancoEmMemoria, criarRelogioControlado } from "../helpers/banco-em-memoria.js";

describe("domínio: usuário e segmentos", () => {
  it("oferece os segmentos do sistema com rótulos legíveis", () => {
    assert.deepEqual(IDS_DOS_SEGMENTOS, ["protocolos", "tarefas", "clientes", "funil", "monitoramento", "publicacoes", "agenda", "whatsapp", "financeiro", "assistente"]);
    assert.ok(SEGMENTOS.every((s) => s.rotulo.length > 3));
  });

  it("normaliza a conta nova: funcionário por padrão, segmentos sem repetição", () => {
    const u = normalizarNovoUsuario({ login: "  ana.silva ", senha: "senha-forte-1", segmentos: ["tarefas", "tarefas", " funil "] });
    assert.deepEqual([u.login, u.papel, u.segmentos, u.ativo], ["ana.silva", "funcionario", ["tarefas", "funil"], true]);
    assert.deepEqual(validarNovoUsuario(u), []);
  });

  it("valida login, senha, papel e segmentos", () => {
    assert.equal(validarNovoUsuario(normalizarNovoUsuario({ login: "ab", senha: "senha-forte-1" })).length, 1);
    assert.equal(validarNovoUsuario(normalizarNovoUsuario({ login: "ana silva", senha: "senha-forte-1" })).length, 1);
    assert.match(validarNovoUsuario(normalizarNovoUsuario({ login: "ana", senha: "curta" }))[0], /pelo menos 8/);
    assert.match(validarSenha("x".repeat(73)), /no máximo 72/);
    assert.equal(validarSenha("12345678"), null);
    assert.deepEqual(validarNovoUsuario(normalizarNovoUsuario({ login: "ana", senha: "senha-forte-1", papel: "chefe", segmentos: ["x"] })), ["Papel inválido.", "Segmento inválido."]);
    assert.deepEqual(validarEdicaoDeUsuario(normalizarEdicaoDeUsuario({ papel: "funcionario", segmentos: ["financeiro"] })), []);
  });

  it("administrador tem todos os segmentos; funcionário só os liberados (ignorando ids desconhecidos)", () => {
    const admin = acessoDoUsuario({ login: "a", papel: "administrador", segmentos: [] });
    assert.deepEqual([admin.administrador, admin.segmentos.length], [true, 10]);
    const func = acessoDoUsuario({ login: "b", papel: "funcionario", segmentos: ["tarefas", "inexistente"] });
    assert.deepEqual([func.administrador, func.segmentos], [false, ["tarefas"]]);
  });

  it("temAcesso: administrador passa sempre; funcionário precisa de ao menos um dos segmentos pedidos", () => {
    const func = acessoDoUsuario({ login: "b", papel: "funcionario", segmentos: ["funil"] });
    assert.ok(temAcesso(func, ["clientes", "funil"]));
    assert.ok(!temAcesso(func, ["clientes"]));
    assert.ok(!temAcesso(null, ["funil"]));
    assert.ok(temAcesso(acessoDoUsuario({ login: "a", papel: "administrador" }), ["financeiro"]));
  });
});

describe("migração do banco existente", () => {
  const executorFalso = (colunas) => {
    const sqls = [];
    return { sqls, executar: async (sql) => (sqls.push(sql), sql.includes("information_schema") ? [colunas.map((nome) => ({ nome }))] : [[]]) };
  };

  it("em banco antigo, adiciona as colunas e transforma quem já existia em administrador", async () => {
    const { sqls, executar } = executorFalso(["id", "login", "senha_hash"]);
    await aplicarMigracoes(executar);
    const comandos = sqls.filter((s) => !s.includes("information_schema"));
    assert.equal(comandos.length, 4);
    assert.match(comandos[0], /ADD COLUMN papel/);
    assert.match(comandos[1], /UPDATE usuarios SET papel = 'administrador'/);
    assert.match(comandos[2], /ADD COLUMN ativo/);
    assert.match(comandos[3], /ADD COLUMN criado_em/);
  });

  it("em banco já atualizado (ou sem a tabela), não faz nada", async () => {
    const atualizado = executorFalso(["id", "login", "senha_hash", "papel", "ativo", "criado_em"]);
    await aplicarMigracoes(atualizado.executar);
    assert.equal(atualizado.sqls.filter((s) => !s.includes("information_schema")).length, 0);
    const vazio = executorFalso([]);
    await aplicarMigracoes(vazio.executar);
    assert.equal(vazio.sqls.length, 1);
  });
});

describe("serviço de usuários e autenticação com permissões", () => {
  let servicos, banco;
  const entrar = (usuario, senha) => servicos.autenticacao.entrar({ usuario, senha, origem: "teste" });
  const criarFuncionario = (extra = {}) => servicos.usuarios.criar({ login: "ana", senha: "senha-forte-1", segmentos: ["tarefas", "clientes"], ...extra });

  beforeEach(() => {
    banco = criarBancoEmMemoria({ usuarios: [{ login: "admin", senhaHash: bcrypt.hashSync("senha-do-admin", 4) }] });
    servicos = criarServicos({ banco, armazenamento: criarArmazenamentoFalso(), config: lerConfiguracao({}), relogio: criarRelogioControlado("2026-12-09T15:00:00Z") });
  });

  it("administrador cria a conta do funcionário com a senha e os segmentos escolhidos, e a senha fica em hash", async () => {
    const id = await criarFuncionario();
    const lista = await servicos.usuarios.listar();
    const ana = lista.find((u) => u.id === id);
    assert.deepEqual([ana.login, ana.papel, ana.ativo, ana.segmentos], ["ana", "funcionario", true, ["clientes", "tarefas"]]);
    assert.equal("senhaHash" in ana, false);
    assert.ok((await banco.repos.usuarios.buscarPorId(id)).senhaHash.startsWith("$2"));
    const sessao = await entrar("ana", "senha-forte-1");
    assert.deepEqual([sessao.papel, sessao.segmentos], ["funcionario", ["clientes", "tarefas"]]);
  });

  it("recusa conta repetida (sem diferenciar maiúsculas), senha fraca e dados inválidos", async () => {
    await criarFuncionario();
    await assert.rejects(criarFuncionario({ login: "ANA" }), (e) => e.status === 409);
    await assert.rejects(criarFuncionario({ login: "bia", senha: "123" }), (e) => e.status === 400);
    await assert.rejects(criarFuncionario({ login: "bia", segmentos: ["xyz"] }), (e) => e.status === 400);
  });

  it("alterar os segmentos vale na próxima requisição, sem a pessoa sair e entrar", async () => {
    const id = await criarFuncionario();
    const { token } = await entrar("ana", "senha-forte-1");
    assert.deepEqual((await servicos.autenticacao.acessoDaSessao(token)).segmentos, ["clientes", "tarefas"]);
    await servicos.usuarios.editar(id, { papel: "funcionario", segmentos: ["financeiro"], ativo: true }, "admin");
    assert.deepEqual((await servicos.autenticacao.acessoDaSessao(token)).segmentos, ["financeiro"]);
    await servicos.usuarios.editar(id, { papel: "funcionario", segmentos: [], ativo: true }, "admin");
    assert.deepEqual((await servicos.autenticacao.acessoDaSessao(token)).segmentos, []);
  });

  it("desativar a conta derruba a sessão na hora e impede novo login, sem revelar o motivo", async () => {
    const id = await criarFuncionario();
    const { token } = await entrar("ana", "senha-forte-1");
    await servicos.usuarios.editar(id, { papel: "funcionario", segmentos: ["tarefas"], ativo: false }, "admin");
    assert.equal(await servicos.autenticacao.acessoDaSessao(token), null);
    await assert.rejects(entrar("ana", "senha-forte-1"), (e) => e.status === 401 && e.message === "Usuário ou senha inválidos.");
    await servicos.usuarios.editar(id, { papel: "funcionario", segmentos: ["tarefas"], ativo: true }, "admin");
    assert.ok((await entrar("ana", "senha-forte-1")).token);
  });

  it("promover a administrador libera todos os segmentos e rebaixar tira", async () => {
    const id = await criarFuncionario();
    const { token } = await entrar("ana", "senha-forte-1");
    await servicos.usuarios.editar(id, { papel: "administrador", segmentos: [], ativo: true }, "admin");
    const acesso = await servicos.autenticacao.acessoDaSessao(token);
    assert.deepEqual([acesso.administrador, acesso.segmentos.length], [true, 10]);
    await servicos.usuarios.editar(id, { papel: "funcionario", segmentos: ["funil"], ativo: true }, "admin");
    assert.deepEqual((await servicos.autenticacao.acessoDaSessao(token)).segmentos, ["funil"]);
  });

  it("redefinir a senha troca o acesso e desconecta quem estava logado com a antiga", async () => {
    const id = await criarFuncionario();
    const { token } = await entrar("ana", "senha-forte-1");
    await assert.rejects(servicos.usuarios.redefinirSenha(id, "curta"), (e) => e.status === 400);
    await servicos.usuarios.redefinirSenha(id, "outra-senha-9");
    assert.equal(servicos.autenticacao.usuarioDaSessao(token), null);
    await assert.rejects(entrar("ana", "senha-forte-1"), (e) => e.status === 401);
    assert.ok((await entrar("ana", "outra-senha-9")).token);
    await assert.rejects(servicos.usuarios.redefinirSenha(999, "outra-senha-9"), (e) => e.status === 404);
  });

  it("ninguém altera o próprio papel, desativa ou exclui a própria conta, mas pode mudar os próprios segmentos", async () => {
    const [admin] = await servicos.usuarios.listar();
    await assert.rejects(servicos.usuarios.editar(admin.id, { papel: "funcionario", segmentos: [], ativo: true }, "admin"), (e) => e.status === 409 && /próprio papel/.test(e.message));
    await assert.rejects(servicos.usuarios.editar(admin.id, { papel: "administrador", segmentos: [], ativo: false }, "admin"), (e) => e.status === 409);
    await assert.rejects(servicos.usuarios.excluir(admin.id, "admin"), (e) => e.status === 409 && /própria conta/.test(e.message));
    await servicos.usuarios.editar(admin.id, { papel: "administrador", segmentos: ["tarefas"], ativo: true }, "admin");
  });

  it("sempre sobra um administrador ativo (mesmo se duas contas se alterarem uma à outra)", async () => {
    const segundo = await criarFuncionario({ login: "chefe", papel: "administrador", segmentos: [] });
    const [admin] = (await servicos.usuarios.listar()).filter((u) => u.login === "admin");
    await servicos.usuarios.editar(segundo, { papel: "funcionario", segmentos: [], ativo: true }, "admin");
    await assert.rejects(servicos.usuarios.editar(admin.id, { papel: "funcionario", segmentos: [], ativo: true }, "chefe"), (e) => e.status === 409 && /pelo menos um administrador/.test(e.message));
    await assert.rejects(servicos.usuarios.excluir(admin.id, "chefe"), (e) => e.status === 409);
  });

  it("exclui a conta e encerra a sessão dela", async () => {
    const id = await criarFuncionario();
    const { token } = await entrar("ana", "senha-forte-1");
    await servicos.usuarios.excluir(id, "admin");
    assert.equal(await servicos.autenticacao.acessoDaSessao(token), null);
    assert.equal((await servicos.usuarios.listar()).length, 1);
    await assert.rejects(servicos.usuarios.excluir(id, "admin"), (e) => e.status === 404);
  });

  it("contas antigas, sem papel registrado, continuam administradoras", async () => {
    const sessao = await entrar("admin", "senha-do-admin");
    assert.deepEqual([sessao.papel, sessao.segmentos.length], ["administrador", 10]);
  });

  it("opcoes() informa os segmentos e os papéis para a tela", () => {
    const o = servicos.usuarios.opcoes();
    assert.equal(o.segmentos.length, 10);
    assert.deepEqual(o.papeis, ["administrador", "funcionario"]);
  });
});
