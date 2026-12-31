import assert from "node:assert/strict";
import bcrypt from "bcryptjs";
import mysql from "mysql2/promise";
import { after, before, describe, it } from "node:test";
import { lerConfiguracao } from "../../src/config/ambiente.js";
import { aplicarEsquema } from "../../src/infra/esquema.js";
import { aplicarMigracoes } from "../../src/infra/migracoes.js";
import { criarCliente, iniciarAmbiente } from "./harness.js";

const PORTA = Number(process.env.E2E_PORT_USUARIOS || 4400);
const sufixo = `${Date.now()}`.slice(-8);
let ambiente, admin;

before(async () => {
  ambiente = await iniciarAmbiente(PORTA);
  admin = ambiente.admin;
});
after(() => ambiente?.encerrar());

const entrar = async (usuario, senha) => {
  const cliente = criarCliente(ambiente.base);
  const r = await cliente.post("/api/login", { usuario, senha });
  assert.equal(r.status, 200, `login de ${usuario}: ${JSON.stringify(r.dados)}`);
  return cliente;
};

describe("e2e: contas de funcionários e permissões", () => {
  it("o administrador cria a conta, o funcionário só acessa o que foi liberado e tudo é editável a qualquer momento", async () => {
    const login = `func_${sufixo}`;
    const criada = await admin.post("/api/usuarios", { login, senha: "senha-forte-1", papel: "funcionario", segmentos: ["tarefas", "clientes"] });
    assert.equal(criada.status, 201, JSON.stringify(criada.dados));
    assert.equal((await admin.post("/api/usuarios", { login: login.toUpperCase(), senha: "senha-forte-1" })).status, 409);

    const funcionario = await entrar(login, "senha-forte-1");
    assert.deepEqual((await funcionario.get("/api/sessao")).dados, { login, papel: "funcionario", administrador: false, segmentos: ["clientes", "tarefas"] });
    assert.equal((await funcionario.get("/api/tarefas")).status, 200);
    assert.equal((await funcionario.get("/api/clientes")).status, 200);
    assert.equal((await funcionario.get("/api/financeiro/resumo")).status, 403);
    assert.equal((await funcionario.get("/api/processos")).status, 403);
    assert.equal((await funcionario.get("/api/usuarios")).status, 403);

    await admin.put(`/api/usuarios/${criada.dados.id}`, { papel: "funcionario", segmentos: ["financeiro"], ativo: true });
    assert.equal((await funcionario.get("/api/financeiro/resumo?de=2999-01-01&ate=2999-01-31")).status, 200);
    assert.equal((await funcionario.get("/api/tarefas")).status, 403);

    const lista = (await admin.get("/api/usuarios")).dados;
    const registrada = lista.find((u) => u.id === criada.dados.id);
    assert.deepEqual([registrada.login, registrada.papel, registrada.ativo, registrada.segmentos], [login, "funcionario", true, ["financeiro"]]);
    assert.ok(lista.every((u) => !("senhaHash" in u)));
  });

  it("desativar derruba a sessão, redefinir a senha troca o acesso, e excluir remove a conta e seus segmentos", async () => {
    const login = `func2_${sufixo}`;
    const { dados } = await admin.post("/api/usuarios", { login, senha: "senha-forte-1", segmentos: ["tarefas", "funil"] });
    const funcionario = await entrar(login, "senha-forte-1");

    await admin.put(`/api/usuarios/${dados.id}`, { papel: "funcionario", segmentos: ["tarefas"], ativo: false });
    assert.equal((await funcionario.get("/api/tarefas")).status, 401);
    assert.equal((await criarCliente(ambiente.base).post("/api/login", { usuario: login, senha: "senha-forte-1" })).status, 401);
    await admin.put(`/api/usuarios/${dados.id}`, { papel: "funcionario", segmentos: ["tarefas"], ativo: true });

    const reativado = await entrar(login, "senha-forte-1");
    assert.equal((await admin.post(`/api/usuarios/${dados.id}/senha`, { senha: "nova-senha-123" })).status, 200);
    assert.equal((await reativado.get("/api/tarefas")).status, 401);
    const novaSessao = await entrar(login, "nova-senha-123");
    assert.equal((await novaSessao.get("/api/tarefas")).status, 200);

    assert.equal((await admin.del(`/api/usuarios/${dados.id}`)).status, 200);
    assert.equal((await novaSessao.get("/api/tarefas")).status, 401);
    assert.ok(!(await admin.get("/api/usuarios")).dados.some((u) => u.id === dados.id));
  });

  it("protege o administrador contra si mesmo e a promoção a administrador funciona", async () => {
    const lista = (await admin.get("/api/usuarios")).dados;
    const eu = lista.find((u) => u.login === process.env.ADMIN_USUARIO);
    assert.equal((await admin.put(`/api/usuarios/${eu.id}`, { papel: "funcionario", segmentos: [], ativo: true })).status, 409);
    assert.equal((await admin.put(`/api/usuarios/${eu.id}`, { papel: "administrador", segmentos: [], ativo: false })).status, 409);
    assert.equal((await admin.del(`/api/usuarios/${eu.id}`)).status, 409);

    const login = `chefe_${sufixo}`;
    const { dados } = await admin.post("/api/usuarios", { login, senha: "senha-forte-1", segmentos: [] });
    await admin.put(`/api/usuarios/${dados.id}`, { papel: "administrador", segmentos: [], ativo: true });
    const chefe = await entrar(login, "senha-forte-1");
    assert.equal((await chefe.get("/api/usuarios")).status, 200);
    assert.equal((await chefe.get("/api/financeiro/resumo?de=2999-01-01&ate=2999-01-31")).status, 200);
    assert.equal((await admin.del(`/api/usuarios/${dados.id}`)).status, 200);
  });
});

describe("e2e: migração de um banco criado antes das permissões", () => {
  it("adiciona as colunas, mantém quem já existia como administrador e não repete a migração", async () => {
    const config = lerConfiguracao(process.env);
    const nome = `rms_migracao_${sufixo}`;
    const conexao = await mysql.createConnection({ host: config.banco.host, port: config.banco.porta, user: config.banco.usuario, password: config.banco.senha });
    try {
      await conexao.query(`CREATE DATABASE \`${nome}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
      await conexao.query(`USE \`${nome}\``);
      await conexao.query("CREATE TABLE usuarios (id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY, login VARCHAR(60) NOT NULL UNIQUE, senha_hash VARCHAR(100) NOT NULL) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
      await conexao.query("INSERT INTO usuarios (login, senha_hash) VALUES (?, ?)", ["advogado_antigo", await bcrypt.hash("senha-antiga-1", 4)]);
      const executar = (sql) => conexao.query(sql);

      await aplicarEsquema(executar, config.caminhos.esquema);
      await aplicarMigracoes(executar);
      await aplicarMigracoes(executar);

      const [[usuario]] = await conexao.query("SELECT login, papel, ativo, criado_em FROM usuarios");
      assert.deepEqual([usuario.login, usuario.papel, usuario.ativo], ["advogado_antigo", "administrador", 1]);
      const [tabelas] = await conexao.query("SHOW TABLES LIKE 'usuario_segmentos'");
      assert.equal(tabelas.length, 1);
      await conexao.query("INSERT INTO usuario_segmentos (usuario_id, segmento) SELECT id, 'tarefas' FROM usuarios");
      await conexao.query("DELETE FROM usuarios");
      const [[{ total }]] = await conexao.query("SELECT COUNT(*) AS total FROM usuario_segmentos");
      assert.equal(total, 0, "excluir a conta apaga os segmentos (ON DELETE CASCADE)");
    } finally {
      await conexao.query(`DROP DATABASE IF EXISTS \`${nome}\``);
      await conexao.end();
    }
  });
});
