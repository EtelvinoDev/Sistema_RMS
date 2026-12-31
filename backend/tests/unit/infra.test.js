import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import { lerConfiguracao } from "../../src/config/ambiente.js";
import { ErroDeAplicacao, ErroDeConflito, ErroDeValidacao, ErroNaoEncontrado } from "../../src/compartilhado/erros.js";
import { corpoDoErro, traduzirErro } from "../../src/http/middlewares/erros.js";
import { lerCookie, cookieDeSessao } from "../../src/http/middlewares/sessao.js";
import { ArmazenamentoDeArquivos } from "../../src/infra/armazenamento.js";
import { dividirComandos } from "../../src/infra/esquema.js";
import { LimitadorDeTentativas } from "../../src/servicos/limitador-de-tentativas.js";
import { RepositorioDeSessoes } from "../../src/servicos/sessoes.js";
import { criarRelogioControlado } from "../helpers/banco-em-memoria.js";

describe("configuração", () => {
  it("aplica padrões e devolve objeto congelado", () => {
    const c = lerConfiguracao({});
    assert.equal(c.porta, 3001);
    assert.equal(c.banco.nome, "rms_protocolos");
    assert.equal(c.banco.host, "127.0.0.1");
    assert.equal(c.mysqlEmbutido, null);
    assert.ok(Object.isFrozen(c) && Object.isFrozen(c.banco));
  });

  it("lê variáveis e ativa o MySQL embutido quando MYSQL_EXE existe", () => {
    const c = lerConfiguracao({ PORT: "4000", DB_PORT: "3310", DB_NAME: "x", MYSQL_EXE: "mysqld.exe", PARAR_ARQUIVO: "parar.txt" });
    assert.equal(c.porta, 4000);
    assert.equal(c.mysqlEmbutido.porta, 3310);
    assert.equal(c.arquivoParar, "parar.txt");
  });

  it("aponta para as pastas esperadas do projeto", () => {
    const { caminhos } = lerConfiguracao({});
    assert.match(caminhos.esquema, /database[\\/]schema\.sql$/);
    assert.match(caminhos.frontend, /frontend[\\/]dist$/);
    assert.match(caminhos.documentos, /backend[\\/]storage$/);
    assert.ok(fs.existsSync(caminhos.esquema));
  });
});

describe("tradução de erros", () => {
  it("mantém erros de aplicação e converte erros técnicos conhecidos", () => {
    const original = new ErroNaoEncontrado("x");
    assert.equal(traduzirErro(original), original);
    assert.equal(traduzirErro({ code: "ER_DUP_ENTRY" }).status, 409);
    assert.equal(traduzirErro({ code: "LIMIT_FILE_SIZE" }).status, 413);
    assert.equal(traduzirErro({ type: "entity.parse.failed" }).status, 400);
    assert.equal(traduzirErro({ code: "ENOENT" }).status, 404);
  });

  it("devolve null para erros desconhecidos (viram 500)", () => {
    assert.equal(traduzirErro(new Error("boom")), null);
  });

  it("inclui a lista de erros só nos de validação", () => {
    assert.deepEqual(corpoDoErro(new ErroDeValidacao(["a", "b"])), { erro: "a b", erros: ["a", "b"] });
    assert.deepEqual(corpoDoErro(new ErroDeConflito("c")), { erro: "c" });
  });

  it("registra o nome da classe e o status", () => {
    const e = new ErroDeAplicacao("m", 418);
    assert.equal(e.name, "ErroDeAplicacao");
    assert.equal(e.status, 418);
  });
});

describe("cookies", () => {
  it("lê o cookie pelo nome, mesmo com vários e com '=' no valor", () => {
    assert.equal(lerCookie("a=1; rms_sessao=abc=def; b=2", "rms_sessao"), "abc=def");
    assert.equal(lerCookie("a=1", "rms_sessao"), undefined);
    assert.equal(lerCookie(undefined, "x"), undefined);
    assert.equal(lerCookie("xrms_sessao=1", "rms_sessao"), undefined);
  });

  it("monta cookie HttpOnly/SameSite=Strict e expira com duração zero", () => {
    assert.equal(cookieDeSessao("s", "tok", 5000), "s=tok; HttpOnly; SameSite=Strict; Path=/; Max-Age=5");
    assert.match(cookieDeSessao("s", "", 0), /Max-Age=0$/);
  });
});

describe("sessões", () => {
  it("cria, obtém, expira e remove", () => {
    const relogio = criarRelogioControlado();
    const sessoes = new RepositorioDeSessoes({ duracaoMs: 1000, relogio });
    const token = sessoes.criar("admin");
    assert.equal(sessoes.obter(token).usuario, "admin");
    relogio.avancar(1001);
    assert.equal(sessoes.obter(token), null);
    const outro = sessoes.criar("admin");
    sessoes.remover(outro);
    assert.equal(sessoes.obter(outro), null);
    assert.equal(sessoes.obter("inexistente"), null);
  });

  it("gera tokens únicos e imprevisíveis e descarta vencidas ao criar", () => {
    const relogio = criarRelogioControlado();
    const sessoes = new RepositorioDeSessoes({ duracaoMs: 1000, relogio });
    const tokens = new Set(Array.from({ length: 50 }, () => sessoes.criar("u")));
    assert.equal(tokens.size, 50);
    assert.ok([...tokens].every((t) => /^[0-9a-f]{64}$/.test(t)));
    relogio.avancar(2000);
    sessoes.criar("u");
    assert.equal(sessoes.quantidade, 1);
  });
});

describe("limitador de tentativas", () => {
  const criar = () => {
    const relogio = criarRelogioControlado();
    return { relogio, limitador: new LimitadorDeTentativas({ maximo: 3, janelaMs: 1000, relogio }) };
  };

  it("bloqueia ao atingir o máximo e libera após a janela", () => {
    const { relogio, limitador } = criar();
    for (let i = 0; i < 3; i++) limitador.registrarFalha("k");
    assert.throws(() => limitador.exigirLivre("k"), { status: 429 });
    relogio.avancar(1000);
    assert.doesNotThrow(() => limitador.exigirLivre("k"));
  });

  it("isola chaves e zera após sucesso", () => {
    const { limitador } = criar();
    for (let i = 0; i < 3; i++) limitador.registrarFalha("a");
    assert.doesNotThrow(() => limitador.exigirLivre("b"));
    limitador.zerar("a");
    assert.doesNotThrow(() => limitador.exigirLivre("a"));
  });
});

describe("esquema", () => {
  it("divide o script em comandos, ignorando vazios", () => {
    assert.deepEqual(dividirComandos("CREATE A;\n\n CREATE B ;  "), ["CREATE A", "CREATE B"]);
  });

  it("o schema.sql real gera 26 comandos CREATE TABLE", () => {
    const { caminhos } = lerConfiguracao({});
    const comandos = dividirComandos(fs.readFileSync(caminhos.esquema, "utf8"));
    assert.equal(comandos.length, 26);
    assert.ok(comandos.every((c) => c.startsWith("CREATE TABLE IF NOT EXISTS")));
  });
});

describe("armazenamento de arquivos", () => {
  it("gera nomes únicos, impede path traversal e apaga sem falhar se não existir", async () => {
    const pasta = fs.mkdtempSync(path.join(os.tmpdir(), "rms-"));
    const arm = new ArmazenamentoDeArquivos(path.join(pasta, "docs"));
    assert.notEqual(arm.gerarNome("a.pdf"), arm.gerarNome("a.pdf"));
    assert.match(arm.gerarNome("a.pdf"), /\.pdf$/);
    assert.equal(arm.caminhoDe("../../etc/passwd"), path.join(arm.pasta, "passwd"));
    fs.writeFileSync(arm.caminhoDe("x.txt"), "1");
    await arm.apagar("x.txt");
    assert.equal(fs.existsSync(arm.caminhoDe("x.txt")), false);
    await assert.doesNotReject(arm.apagar("nao-existe"));
    fs.rmSync(pasta, { recursive: true });
  });
});
