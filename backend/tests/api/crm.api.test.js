import assert from "node:assert/strict";
import bcrypt from "bcryptjs";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, before, describe, it } from "node:test";
import { criarApp } from "../../src/app.js";
import { lerConfiguracao } from "../../src/config/ambiente.js";
import { normalizarMovimento } from "../../src/dominio/movimentacao.js";
import { criarUpload } from "../../src/http/upload.js";
import { ArmazenamentoDeArquivos } from "../../src/infra/armazenamento.js";
import { criarServicos } from "../../src/servicos/index.js";
import { criarBancoEmMemoria } from "../helpers/banco-em-memoria.js";

const NUMERO = "0000832-35.2018.4.01.3202";
const TOKEN = "token-de-teste-123";
const servidores = [];
let pasta, comToken, semToken, filaDoDataJud;

const consulta = (...movimentos) => ({ encontrado: true, classe: "Classe", orgaoJulgador: "Vara", movimentos: movimentos.map(([nome, data]) => normalizarMovimento({ codigo: 1, nome, dataHora: data }, "G1")) });

const subir = async (env) => {
  const config = lerConfiguracao(env);
  const banco = criarBancoEmMemoria({ usuarios: [{ login: "admin", senhaHash: bcrypt.hashSync("segredo", 4) }] });
  const armazenamento = new ArmazenamentoDeArquivos(pasta);
  const datajud = { configurado: true, consultar: async () => filaDoDataJud.shift() };
  const app = criarApp({
    servicos: criarServicos({ banco, armazenamento, config, datajud }),
    upload: criarUpload({ armazenamento, limiteBytes: 1024 }),
    config: { ...config, caminhos: { ...config.caminhos, frontend: path.join(pasta, "sem-front") } },
  });
  const servidor = await new Promise((ok) => {
    const s = app.listen(0, "127.0.0.1", () => ok(s));
  });
  servidores.push(servidor);
  const base = `http://127.0.0.1:${servidor.address().port}`;

  const requisitar = async (metodo, caminho, { corpo, cabecalhos = {} } = {}) => {
    const headers = { ...cabecalhos };
    if (corpo !== undefined) headers["content-type"] = "application/json";
    const r = await fetch(base + caminho, { method: metodo, headers, body: corpo === undefined ? undefined : JSON.stringify(corpo) });
    return { status: r.status, cabecalhos: r.headers, dados: (r.headers.get("content-type") || "").includes("json") ? await r.json() : await r.text() };
  };
  const login = await requisitar("POST", "/api/login", { corpo: { usuario: "admin", senha: "segredo" } });
  const cookie = login.cabecalhos.get("set-cookie").split(";")[0];
  return { requisitar, logado: (metodo, caminho, corpo) => requisitar(metodo, caminho, { corpo, cabecalhos: { cookie } }), comTokenDeIntegracao: (metodo, caminho, corpo, token = TOKEN) => requisitar(metodo, caminho, { corpo, cabecalhos: { "x-integracao-token": token } }) };
};

before(async () => {
  pasta = fs.mkdtempSync(path.join(os.tmpdir(), "rms-crm-"));
  filaDoDataJud = [];
  comToken = await subir({ INTEGRACAO_TOKEN: TOKEN });
  semToken = await subir({});
});

after(() => {
  servidores.forEach((s) => s.close());
  fs.rmSync(pasta, { recursive: true, force: true });
});

describe("API: acesso", () => {
  it("exige sessão nas rotas do CRM", async () => {
    for (const caminho of ["/api/clientes", "/api/oportunidades", "/api/monitoramento"]) {
      assert.equal((await comToken.requisitar("GET", caminho)).status, 401, caminho);
    }
  });
});

describe("API: clientes", () => {
  it("cria, lista, edita e exclui", async () => {
    const criado = await comToken.logado("POST", "/api/clientes", { nome: "Maria Silva", documento: "529.982.247-25", telefone: "(83) 99999-1234" });
    assert.equal(criado.status, 201);
    const id = criado.dados.id;
    const lista = await comToken.logado("GET", "/api/clientes");
    assert.deepEqual(lista.dados.map((c) => [c.nome, c.documento, c.telefone]), [["Maria Silva", "52998224725", "83999991234"]]);
    assert.equal((await comToken.logado("PUT", `/api/clientes/${id}`, { nome: "Maria S.", documento: "52998224725" })).status, 200);
    assert.equal((await comToken.logado("GET", `/api/clientes/${id}`)).dados.nome, "Maria S.");
    assert.equal((await comToken.logado("DELETE", `/api/clientes/${id}`)).status, 200);
    assert.equal((await comToken.logado("GET", `/api/clientes/${id}`)).status, 404);
  });

  it("responde 400 com a lista de erros, 409 para documento repetido e 400 para id inválido", async () => {
    const invalido = await comToken.logado("POST", "/api/clientes", { nome: "", documento: "123" });
    assert.equal(invalido.status, 400);
    assert.ok(invalido.dados.erros.length >= 2);
    await comToken.logado("POST", "/api/clientes", { nome: "A", documento: "52998224725" });
    assert.equal((await comToken.logado("POST", "/api/clientes", { nome: "B", documento: "52998224725" })).status, 409);
    assert.equal((await comToken.logado("GET", "/api/clientes/abc")).status, 400);
  });
});

describe("API: funil de oportunidades", () => {
  it("informa as opções e move a oportunidade entre as etapas", async () => {
    const opcoes = await comToken.logado("GET", "/api/oportunidades/opcoes");
    assert.deepEqual(opcoes.dados.etapas, ["novo contato", "em atendimento", "proposta enviada", "contratado", "perdido"]);
    assert.ok(opcoes.dados.areas.includes("Previdenciário"));

    const { dados: cliente } = await comToken.logado("POST", "/api/clientes", { nome: "Cliente do funil" });
    const criada = await comToken.logado("POST", "/api/oportunidades", { clienteId: cliente.id, titulo: "Aposentadoria", area: "Previdenciário", valorEstimado: "3000" });
    assert.equal(criada.status, 201);
    assert.equal((await comToken.logado("POST", `/api/oportunidades/${criada.dados.id}/mover`, { etapa: "contratado" })).status, 200);
    assert.equal((await comToken.logado("POST", `/api/oportunidades/${criada.dados.id}/mover`, { etapa: "xyz" })).status, 400);
    const [item] = (await comToken.logado("GET", "/api/oportunidades")).dados.filter((o) => o.id === criada.dados.id);
    assert.deepEqual([item.etapa, item.clienteNome, item.valorEstimadoCentavos], ["contratado", "Cliente do funil", 300000]);
    assert.equal((await comToken.logado("DELETE", `/api/clientes/${cliente.id}`)).status, 409);
  });
});

describe("API: monitoramento de processos", () => {
  it("cadastra, verifica pela tela e revisa as movimentações", async () => {
    filaDoDataJud.push(consulta(["Distribuição", "2026-01-01T10:00:00Z"]));
    const criado = await comToken.logado("POST", "/api/monitoramento", { numeroCnj: NUMERO, apelido: "Caso da Maria" });
    assert.equal(criado.status, 201);
    assert.equal((await comToken.logado("POST", "/api/monitoramento", { numeroCnj: NUMERO })).status, 400);

    filaDoDataJud.push(consulta(["Distribuição", "2026-01-01T10:00:00Z"], ["Sentença", "2026-12-05T10:00:00Z"]));
    const verificacao = await comToken.logado("POST", `/api/monitoramento/${criado.dados.id}/verificar`);
    assert.deepEqual([verificacao.status, verificacao.dados.novas], [200, 1]);

    const detalhe = (await comToken.logado("GET", `/api/monitoramento/${criado.dados.id}`)).dados;
    assert.deepEqual([detalhe.tribunal, detalhe.pendentes, detalhe.movimentacoes.length], ["trf1", 1, 2]);
    const pendente = detalhe.movimentacoes.find((v) => !v.revisadaEm);
    assert.equal((await comToken.logado("POST", `/api/movimentacoes/${pendente.id}/revisar`)).status, 200);
    assert.equal((await comToken.logado("GET", "/api/monitoramento")).dados[0].pendentes, 0);
    assert.equal((await comToken.logado("DELETE", `/api/monitoramento/${criado.dados.id}`)).status, 200);
  });
});

describe("API: integrações (n8n) com token", () => {
  it("recusa chamadas sem token, com token errado ou com a sessão do usuário", async () => {
    assert.equal((await comToken.requisitar("POST", "/api/integracoes/datajud/verificar")).status, 401);
    assert.equal((await comToken.comTokenDeIntegracao("POST", "/api/integracoes/datajud/verificar", undefined, "errado")).status, 401);
    assert.equal((await comToken.comTokenDeIntegracao("POST", "/api/integracoes/datajud/verificar", undefined, TOKEN + "x")).status, 401);
    const sessao = await comToken.logado("POST", "/api/integracoes/datajud/verificar");
    assert.equal(sessao.status, 401);
  });

  it("fica desligada quando INTEGRACAO_TOKEN não está configurado", async () => {
    const r = await semToken.comTokenDeIntegracao("POST", "/api/integracoes/datajud/verificar", undefined, "qualquer");
    assert.equal(r.status, 503);
    assert.match(r.dados.erro, /INTEGRACAO_TOKEN/);
  });

  it("dispara a verificação e devolve os resumos da IA ao CRM", async () => {
    filaDoDataJud.push(consulta(["Distribuição", "2026-01-01T10:00:00Z"]));
    const { dados } = await comToken.logado("POST", "/api/monitoramento", { numeroCnj: NUMERO, apelido: "Caso n8n" });
    assert.ok(dados.id);

    filaDoDataJud.push(consulta(["Distribuição", "2026-01-01T10:00:00Z"], ["Despacho", "2026-12-06T10:00:00Z"]));
    const verificacao = await comToken.comTokenDeIntegracao("POST", "/api/integracoes/datajud/verificar");
    assert.deepEqual([verificacao.status, verificacao.dados.verificados, verificacao.dados.novas, verificacao.dados.falhas], [200, 1, 1, 0]);

    const pendentes = await comToken.comTokenDeIntegracao("GET", "/api/integracoes/movimentacoes/sem-resumo?limite=5");
    assert.deepEqual(pendentes.dados.map((p) => [p.nome, p.numeroCnj]), [["Despacho", "00008323520184013202"]]);

    const gravado = await comToken.comTokenDeIntegracao("PUT", `/api/integracoes/movimentacoes/${pendentes.dados[0].id}/resumo`, { resumo: "O juiz determinou a juntada de documentos.", classificacao: "despacho" });
    assert.equal(gravado.status, 200);
    assert.equal((await comToken.comTokenDeIntegracao("PUT", `/api/integracoes/movimentacoes/${pendentes.dados[0].id}/resumo`, { resumo: "" })).status, 400);
    assert.equal((await comToken.comTokenDeIntegracao("PUT", "/api/integracoes/movimentacoes/9999/resumo", { resumo: "x" })).status, 404);
    assert.deepEqual((await comToken.comTokenDeIntegracao("GET", "/api/integracoes/movimentacoes/sem-resumo")).dados, []);

    const detalhe = (await comToken.logado("GET", `/api/monitoramento/${dados.id}`)).dados;
    assert.equal(detalhe.movimentacoes.find((v) => v.nome === "Despacho").resumo, "O juiz determinou a juntada de documentos.");
  });
});
