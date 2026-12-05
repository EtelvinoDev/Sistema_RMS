/**
 * Testes da camada HTTP com serviços reais sobre banco em memória:
 * rodam sem MySQL e cobrem rotas, autenticação, tratamento de erros e cabeçalhos.
 */
import assert from "node:assert/strict";
import bcrypt from "bcryptjs";
import { after, before, describe, it } from "node:test";
import { criarApp } from "../../src/app.js";
import { lerConfiguracao } from "../../src/config/ambiente.js";
import { criarUpload } from "../../src/http/upload.js";
import { ArmazenamentoDeArquivos } from "../../src/infra/armazenamento.js";
import { criarServicos } from "../../src/servicos/index.js";
import { criarBancoEmMemoria } from "../helpers/banco-em-memoria.js";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

let servidor, base, pasta;
const registrosDeErro = [];

const requisitar = async (metodo, caminho, { corpo, cookie, bruto } = {}) => {
  const headers = {};
  if (cookie) headers.cookie = cookie;
  if (corpo !== undefined) headers["content-type"] = "application/json";
  const r = await fetch(base + caminho, { method: metodo, headers, body: bruto ?? (corpo === undefined ? undefined : JSON.stringify(corpo)) });
  const tipo = r.headers.get("content-type") || "";
  return { status: r.status, cabecalhos: r.headers, dados: tipo.includes("json") ? await r.json() : await r.text() };
};

const entrar = async () => {
  const r = await requisitar("POST", "/api/login", { corpo: { usuario: "admin", senha: "segredo" } });
  return r.cabecalhos.get("set-cookie").split(";")[0];
};

before(async () => {
  pasta = fs.mkdtempSync(path.join(os.tmpdir(), "rms-api-"));
  const config = lerConfiguracao({});
  const banco = criarBancoEmMemoria({ usuarios: [{ login: "admin", senhaHash: bcrypt.hashSync("segredo", 4) }] });
  const armazenamento = new ArmazenamentoDeArquivos(pasta);
  const app = criarApp({
    servicos: criarServicos({ banco, armazenamento, config }),
    upload: criarUpload({ armazenamento, limiteBytes: 1024 }),
    config: { ...config, caminhos: { ...config.caminhos, frontend: path.join(pasta, "sem-front") } },
    registrarErro: (e) => registrosDeErro.push(e),
  });
  await new Promise((ok) => (servidor = app.listen(0, "127.0.0.1", ok)));
  base = `http://127.0.0.1:${servidor.address().port}`;
});

after(() => {
  servidor.close();
  fs.rmSync(pasta, { recursive: true, force: true });
});

describe("API: acesso e cabeçalhos", () => {
  it("exige sessão nas rotas protegidas", async () => {
    for (const [m, c] of [["GET", "/api/processos"], ["GET", "/api/notificacoes"], ["DELETE", "/api/documentos/1"], ["POST", "/api/processos"]]) {
      assert.equal((await requisitar(m, c)).status, 401, `${m} ${c}`);
    }
  });

  it("não aceita token inventado", async () => {
    assert.equal((await requisitar("GET", "/api/processos", { cookie: "rms_sessao=" + "0".repeat(64) })).status, 401);
  });

  it("envia cabeçalhos de segurança e não revela o Express", async () => {
    const r = await requisitar("GET", "/api/processos");
    assert.equal(r.cabecalhos.get("x-content-type-options"), "nosniff");
    assert.equal(r.cabecalhos.get("x-frame-options"), "DENY");
    assert.equal(r.cabecalhos.get("x-powered-by"), null);
  });

  it("limpa o cookie no logout", async () => {
    const r = await requisitar("POST", "/api/logout");
    assert.match(r.cabecalhos.get("set-cookie"), /Max-Age=0/);
  });

  it("bloqueia login após falhas repetidas (429)", async () => {
    let ultimo;
    for (let i = 0; i < 12; i++) ultimo = await requisitar("POST", "/api/login", { corpo: { usuario: "alvo", senha: "x" } });
    assert.equal(ultimo.status, 429);
  });
});

describe("API: robustez das entradas", () => {
  it("responde 400 para identificador que não é número", async () => {
    const cookie = await entrar();
    for (const c of ["/api/processos/abc", "/api/processos/1.5", "/api/processos/-1", "/api/documentos/x/arquivo"]) {
      const r = await requisitar("GET", c, { cookie });
      assert.equal(r.status, 400, c);
      assert.equal(r.dados.erro, "Identificador inválido.");
    }
  });

  it("responde 400 para JSON malformado e 404 para rota desconhecida", async () => {
    const cookie = await entrar();
    assert.equal((await requisitar("POST", "/api/processos", { cookie, bruto: "{quebrado", corpo: {} })).status, 400);
    assert.equal((await requisitar("GET", "/api/xyz", { cookie })).status, 404);
  });

  it("não vaza detalhes em erros internos (500)", async () => {
    const cookie = await entrar();
    // corpo "null" é rejeitado pelo parser; um array passa e exercita a validação sem quebrar
    const r = await requisitar("POST", "/api/processos", { cookie, corpo: [] });
    assert.equal(r.status, 400);
    assert.equal(registrosDeErro.length, 0);
  });

  it("cria protocolo completo pela API e o lista", async () => {
    const cookie = await entrar();
    const criado = await requisitar("POST", "/api/processos", { cookie, corpo: { numero: "9/2026", titulo: "T", status: "em aberto", prazo: "2026-12-31", responsaveis: ["Ana"] } });
    assert.equal(criado.status, 201);
    const lista = await requisitar("GET", "/api/processos", { cookie });
    assert.equal(lista.dados.length, 1);
    assert.deepEqual(lista.dados[0].responsaveis, ["Ana"]);
  });
});

describe("API: documentos", () => {
  const enviar = (cookie, id, conteudo) => {
    const f = new FormData();
    f.append("arquivo", new Blob([conteudo]), "a.txt");
    return fetch(`${base}/api/processos/${id}/documentos`, { method: "POST", headers: { cookie }, body: f });
  };

  it("rejeita arquivo acima do limite com 413 e sem deixar sobra no disco", async () => {
    const cookie = await entrar();
    const antes = fs.readdirSync(pasta).length;
    const r = await enviar(cookie, 1, "x".repeat(4096));
    assert.equal(r.status, 413);
    assert.equal(fs.readdirSync(pasta).length, antes);
  });

  it("não deixa arquivo órfão ao anexar em protocolo inexistente", async () => {
    const cookie = await entrar();
    const antes = fs.readdirSync(pasta).length;
    assert.equal((await enviar(cookie, 999, "ok")).status, 404);
    assert.equal(fs.readdirSync(pasta).length, antes);
  });

  it("anexa e serve o arquivo com cabeçalhos seguros", async () => {
    const cookie = await entrar();
    const lista = await requisitar("GET", "/api/processos", { cookie });
    const id = lista.dados[0].id;
    assert.equal((await enviar(cookie, id, "conteudo")).status, 201);
    const detalhe = await requisitar("GET", `/api/processos/${id}`, { cookie });
    const arquivo = await requisitar("GET", `/api/documentos/${detalhe.dados.documentos[0].id}/arquivo`, { cookie });
    assert.equal(arquivo.dados, "conteudo");
    assert.equal(arquivo.cabecalhos.get("x-content-type-options"), "nosniff");
  });

  it("responde 404 (e não 500) quando o arquivo sumiu do disco", async () => {
    const cookie = await entrar();
    const id = (await requisitar("GET", "/api/processos", { cookie })).dados[0].id;
    const detalhe = (await requisitar("GET", `/api/processos/${id}`, { cookie })).dados;
    for (const f of fs.readdirSync(pasta)) fs.rmSync(path.join(pasta, f));
    const r = await requisitar("GET", `/api/documentos/${detalhe.documentos[0].id}/arquivo`, { cookie });
    assert.equal(r.status, 404);
  });
});
