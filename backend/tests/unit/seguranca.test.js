import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { avaliarConfiguracao } from "../../src/config/seguranca.js";
import { cabecalhosDeSeguranca } from "../../src/http/middlewares/erros.js";
import { criarLimitador, ehRotaCara } from "../../src/http/middlewares/limite-de-requisicoes.js";
import { cookieDeSessao } from "../../src/http/middlewares/sessao.js";
import { migrarIndices } from "../../src/infra/migracoes.js";
import { campos, validar } from "../../src/http/validacao.js";

const resposta = () => {
  const r = { cabecalhos: {}, status: 200, corpo: null };
  r.setHeader = (k, v) => void (r.cabecalhos[k] = v);
  r.status = (s) => ((r.codigo = s), r);
  r.json = (c) => ((r.corpo = c), r);
  return r;
};

describe("limite de requisições", () => {
  it("bloqueia depois do máximo, informa quando tentar de novo e libera na janela seguinte", () => {
    let agora = 1_000;
    const limitar = criarLimitador({ janelaMs: 10_000, maximo: 2, agora: () => agora, chave: (req) => req.ip });
    const chamar = (ip) => {
      const res = resposta();
      let passou = false;
      limitar({ ip }, res, () => (passou = true));
      return { res, passou };
    };
    assert.equal(chamar("a").passou, true);
    assert.equal(chamar("a").passou, true);
    const bloqueada = chamar("a");
    assert.deepEqual([bloqueada.passou, bloqueada.res.codigo, bloqueada.res.cabecalhos["Retry-After"]], [false, 429, "10"]);
    assert.equal(chamar("b").passou, true);
    agora += 10_001;
    assert.equal(chamar("a").passou, true);
    limitar.encerrar();
  });

  it("reconhece as rotas caras", () => {
    for (const caminho of ["/ia/minuta", "/agente/conversar", "/documentos-gerados", "/clientes/7/processos", "/alertas/executar", "/publicacoes/verificar"]) assert.equal(ehRotaCara(caminho), true, caminho);
    for (const caminho of ["/tarefas", "/clientes", "/processos/3", "/notificacoes"]) assert.equal(ehRotaCara(caminho), false, caminho);
  });
});

describe("validação do servidor", () => {
  const regras = { titulo: campos.texto("o título", { max: 5, obrigatorio: true }), idade: campos.inteiro("a idade"), tipo: campos.opcao("o tipo", ["a", "b"]), data: campos.dia("a data"), itens: campos.lista("Os itens", campos.texto("o item", { max: 3 }), { max: 2 }) };

  it("aceita, apara e converte", () => {
    assert.deepEqual(validar({ titulo: "  ola ", idade: "7", tipo: "a", data: "2026-12-01", itens: ["x"], intruso: "ignorado" }, regras), { titulo: "ola", idade: 7, tipo: "a", data: "2026-12-01", itens: ["x"] });
  });

  it("junta todos os erros e recusa tipos errados", () => {
    assert.throws(() => validar({ titulo: { x: 1 }, idade: -3, tipo: "z", data: "31/12/2026", itens: ["abcd", "b", "c"] }, regras), (erro) => erro.status === 400 && erro.erros.length === 5);
    assert.throws(() => validar([], regras), /objeto JSON/);
    assert.throws(() => validar({}, regras), /Informe o título/);
  });

  it("o número CNJ exige 20 dígitos e o mapa de texto descarta chaves não permitidas", () => {
    assert.equal(validar({ n: "0808868-94.2022.8.15.0251" }, { n: campos.numeroCnj("o processo") }).n, "08088689420228150251");
    assert.throws(() => validar({ n: "123" }, { n: campos.numeroCnj("o processo") }), /20 dígitos/);
    assert.deepEqual(validar({ c: { cidade: " Patos ", hack: "x" } }, { c: campos.mapaDeTexto("Os campos", { chavesPermitidas: ["cidade"] }) }).c, { cidade: "Patos" });
  });
});

describe("configuração segura", () => {
  const base = { seguranca: { endereco: "127.0.0.1", https: false, confiarNoProxy: false }, banco: { host: "127.0.0.1", usuario: "root", senha: "" }, integracao: { token: "" } };

  it("localhost só avisa", () => {
    const { erros, avisos } = avaliarConfiguracao(base, { ADMIN_SENHA: "admin" });
    assert.equal(erros.length, 0);
    assert.ok(avisos.length >= 2);
  });

  it("hospedado exige HTTPS, senha de banco e usuário sem root", () => {
    const hospedado = { ...base, seguranca: { endereco: "0.0.0.0", https: false, confiarNoProxy: false }, banco: { host: "10.0.0.5", usuario: "root", senha: "" } };
    const { erros } = avaliarConfiguracao(hospedado, { ADMIN_SENHA: "curta" });
    assert.equal(erros.length, 4);
    assert.equal(avaliarConfiguracao({ ...hospedado, seguranca: { endereco: "0.0.0.0", https: true, confiarNoProxy: true }, banco: { host: "10.0.0.5", usuario: "rms_app", senha: "s3nh4-longa-e-unica" } }, { ADMIN_SENHA: "uma-senha-bem-longa" }).erros.length, 0);
  });
});

describe("cabeçalhos e cookie", () => {
  it("define a política de conteúdo e só envia HSTS com HTTPS", () => {
    const res = resposta();
    cabecalhosDeSeguranca({ https: false })({}, res, () => {});
    assert.match(res.cabecalhos["Content-Security-Policy"], /default-src 'self'.*frame-ancestors 'none'/);
    assert.equal(res.cabecalhos["Strict-Transport-Security"], undefined);
    const https = resposta();
    cabecalhosDeSeguranca({ https: true })({}, https, () => {});
    assert.match(https.cabecalhos["Strict-Transport-Security"], /max-age=31536000/);
  });

  it("o cookie de sessão é Secure só com HTTPS", () => {
    assert.doesNotMatch(cookieDeSessao("s", "t", 1000), /Secure/);
    assert.match(cookieDeSessao("s", "t", 1000, { seguro: true }), /HttpOnly; SameSite=Strict; Path=\/; Max-Age=1; Secure/);
  });
});

describe("índices do banco", () => {
  it("cria só os que faltam", async () => {
    const sqls = [];
    const executar = async (sql) => {
      sqls.push(sql);
      if (sql.includes("information_schema.COLUMNS")) return [[{ nome: "id" }]];
      if (sql.includes("information_schema.STATISTICS")) return [[{ nome: "idx_publicacoes_processo" }]];
      return [[]];
    };
    await migrarIndices(executar);
    const criados = sqls.filter((s) => s.startsWith("CREATE INDEX"));
    assert.equal(criados.length, 2);
    assert.ok(criados.every((s) => !s.includes("idx_publicacoes_processo")));
  });
});
