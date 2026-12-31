import assert from "node:assert/strict";
import { beforeEach, describe, it } from "node:test";
import { ErroDeIntegracao } from "../../src/compartilhado/erros.js";
import { lerConfiguracao } from "../../src/config/ambiente.js";
import { normalizarAdvogado, normalizarPublicacao, trechoDoTexto, validarAdvogado } from "../../src/dominio/publicacao.js";
import { criarClienteDjen } from "../../src/infra/djen.js";
import { criarServicos } from "../../src/servicos/index.js";
import { criarArmazenamentoFalso, criarBancoEmMemoria, criarRelogioControlado } from "../helpers/banco-em-memoria.js";

const NUMERO = "00008323520184013202";
const item = (id, extra = {}) => ({ id, data_disponibilizacao: "2026-12-05", texto: `Intime-se o advogado. (${id})`, numero_processo: NUMERO, siglaTribunal: "TRF1", nomeOrgao: "1ª Vara Federal", nomeClasse: "Procedimento Comum", tipoComunicacao: "Intimação", link: "https://pje.exemplo/processo", ...extra });
const resposta = (corpo, status = 200, cabecalhos = {}) => ({ ok: status >= 200 && status < 300, status, json: async () => corpo, headers: { get: (nome) => cabecalhos[nome] ?? null } });

describe("domínio: advogado e publicação", () => {
  it("normaliza a OAB e valida número, UF e nome", () => {
    assert.deepEqual(normalizarAdvogado({ nome: " Ana ", numeroOab: "12.345-a", ufOab: "pb" }), { nome: "Ana", numeroOab: "12345A", ufOab: "PB", ativo: true });
    assert.deepEqual(validarAdvogado(normalizarAdvogado({ nome: "Ana", numeroOab: "12345", ufOab: "PB" })), []);
    assert.equal(validarAdvogado(normalizarAdvogado({ nome: "", numeroOab: "abc", ufOab: "XX" })).length, 3);
  });

  it("converte o item do DJEN e aceita variações de nome dos campos", () => {
    const p = normalizarPublicacao(item(9));
    assert.deepEqual([p.numeroCnj, p.tribunal, p.tipo, p.dataDisponibilizacao, p.orgao], [NUMERO, "trf1", "Intimação", "2026-12-05", "1ª Vara Federal"]);
    const alternativo = normalizarPublicacao({ hash: "abc", dataDisponibilizacao: "2026-12-05", texto: "x", numeroProcesso: "0000832-35.2018.4.01.3202", sigla_tribunal: "TJPB" });
    assert.deepEqual([alternativo.numeroCnj, alternativo.tribunal], [NUMERO, "tjpb"]);
  });

  it("gera assinatura estável e descarta item sem data ou sem conteúdo", () => {
    assert.equal(normalizarPublicacao(item(1)).assinatura, normalizarPublicacao(item(1)).assinatura);
    assert.notEqual(normalizarPublicacao(item(1)).assinatura, normalizarPublicacao(item(2)).assinatura);
    assert.equal(normalizarPublicacao(item(1, { data_disponibilizacao: "ontem" })), null);
    assert.equal(normalizarPublicacao({ id: 1, data_disponibilizacao: "2026-12-05" }), null);
  });

  it("resume o texto em uma linha", () => {
    assert.equal(trechoDoTexto("a\n\n b   c", 50), "a b c");
    assert.equal(trechoDoTexto("x".repeat(20), 10), `${"x".repeat(9)}…`);
  });
});

describe("cliente do DJEN", () => {
  const criar = (buscar, extra = {}) => criarClienteDjen({ urlBase: "https://djen.exemplo/api/v1", buscar, dormir: async () => {}, ...extra });

  it("monta a consulta por OAB e período", async () => {
    let url;
    await criar(async (u) => ((url = new URL(u)), resposta({ items: [] }))).consultarPorOab({ numeroOab: "12345", ufOab: "PB", inicio: "2026-12-01", fim: "2026-12-08" });
    assert.equal(url.origin + url.pathname, "https://djen.exemplo/api/v1/comunicacao");
    assert.deepEqual(Object.fromEntries(url.searchParams), { numeroOab: "12345", ufOab: "PB", dataDisponibilizacaoInicio: "2026-12-01", dataDisponibilizacaoFim: "2026-12-08", pagina: "1", itensPorPagina: "100" });
  });

  it("percorre as páginas até a última e conta os itens ignorados", async () => {
    const cheia = Array.from({ length: 100 }, (_, i) => item(i + 1));
    const paginas = [cheia, [item(101), { id: 5, data_disponibilizacao: "inválida" }]];
    const chamadas = [];
    const r = await criar(async (u) => (chamadas.push(new URL(u).searchParams.get("pagina")), resposta({ items: paginas.shift() }))).consultarPorOab({ numeroOab: "1", ufOab: "PB", inicio: "2026-12-01", fim: "2026-12-08" });
    assert.deepEqual(chamadas, ["1", "2"]);
    assert.deepEqual([r.publicacoes.length, r.ignoradas], [101, 1]);
  });

  it("para ao primeiro aviso de limite de requisições", async () => {
    const cheia = Array.from({ length: 100 }, (_, i) => item(i + 1));
    await assert.rejects(criar(async () => resposta({ items: cheia }, 200, { "x-ratelimit-remaining": "0" })).consultarPorOab({ numeroOab: "1", ufOab: "PB", inicio: "a", fim: "b" }), /limitou as requisições/);
    await assert.rejects(criar(async () => resposta({}, 429)).consultarPorOab({ numeroOab: "1", ufOab: "PB", inicio: "a", fim: "b" }), /limitou as requisições/);
  });

  it("traduz as demais falhas em mensagens claras", async () => {
    const consulta = (buscar) => criar(buscar).consultarPorOab({ numeroOab: "1", ufOab: "PB", inicio: "a", fim: "b" });
    await assert.rejects(consulta(async () => resposta({}, 500)), /erro 500/);
    await assert.rejects(consulta(async () => { throw new TypeError("fetch failed"); }), (e) => e instanceof ErroDeIntegracao && /conectar/.test(e.message));
    await assert.rejects(consulta(async () => { throw Object.assign(new Error("t"), { name: "TimeoutError" }); }), /demorou/);
    await assert.rejects(consulta(async () => ({ ok: true, status: 200, json: async () => { throw new Error("x"); } })), /inválida/);
  });
});

describe("serviço de publicações", () => {
  let banco, relogio, servicos, respostasDoDjen, consultas;

  beforeEach(() => {
    respostasDoDjen = [];
    consultas = [];
    const djen = { consultarPorOab: async (parametros) => { consultas.push(parametros); const r = respostasDoDjen.shift(); if (r instanceof Error) throw r; return r; } };
    banco = criarBancoEmMemoria();
    relogio = criarRelogioControlado("2026-12-08T15:00:00Z");
    servicos = criarServicos({ banco, armazenamento: criarArmazenamentoFalso(), config: lerConfiguracao({}), relogio, djen });
  });

  const resultado = (...itens) => ({ publicacoes: itens.map((i) => normalizarPublicacao(i)), ignoradas: 0 });
  const cadastrar = (extra = {}) => servicos.publicacoes.cadastrarAdvogado({ nome: "Ana Souza", numeroOab: "12345", ufOab: "PB", ...extra });

  it("cadastra advogado, recusa OAB repetida e permite editar", async () => {
    const id = await cadastrar();
    await assert.rejects(cadastrar({ numeroOab: "12.345" }), /já está sendo monitorada/);
    await assert.rejects(cadastrar({ ufOab: "XX" }), (e) => e.status === 400);
    await servicos.publicacoes.editarAdvogado(id, { nome: "Ana S.", numeroOab: "12345", ufOab: "PB", ativo: false });
    assert.deepEqual((await servicos.publicacoes.listarAdvogados()).map((a) => [a.nome, a.ativo]), [["Ana S.", false]]);
    await assert.rejects(servicos.publicacoes.editarAdvogado(999, {}), (e) => e.status === 404);
  });

  it("na primeira consulta busca os últimos 7 dias, deixa tudo pendente e não cria tarefas", async () => {
    await cadastrar();
    respostasDoDjen.push(resultado(item(1), item(2), item(3, { numero_processo: "00000015220184013202" })));
    const r = await servicos.publicacoes.verificarTodos();
    assert.deepEqual([consultas[0].inicio, consultas[0].fim], ["2026-12-01", "2026-12-08"]);
    assert.deepEqual([r.verificados, r.novas, r.falhas], [1, 3, 0]);
    assert.equal((await servicos.tarefas.listar()).length, 0);
    assert.equal((await servicos.publicacoes.listar({ apenasPendentes: true })).length, 3);
  });

  it("nas consultas seguintes recua 2 dias e ignora as repetidas", async () => {
    const id = await cadastrar();
    respostasDoDjen.push(resultado(item(1)));
    await servicos.publicacoes.verificarTodos();
    relogio.avancar?.(24 * 3600 * 1000);
    respostasDoDjen.push(resultado(item(1), item(2, { data_disponibilizacao: "2026-12-08" })));
    const r = await servicos.publicacoes.verificarAdvogado(id);
    assert.equal(consultas[1].inicio, "2026-12-06");
    assert.equal(r.novas, 1);
    respostasDoDjen.push(resultado(item(1), item(2, { data_disponibilizacao: "2026-12-08" })));
    assert.equal((await servicos.publicacoes.verificarTodos()).novas, 0);
  });

  it("registra a falha, não perde o que já veio de outro advogado e não abre tarefa à toa", async () => {
    await cadastrar();
    await cadastrar({ nome: "Bruno", numeroOab: "999" });
    respostasDoDjen.push(new ErroDeIntegracao("O DJEN limitou as requisições. Tente novamente mais tarde."), resultado(item(7)));
    const r = await servicos.publicacoes.verificarTodos();
    assert.deepEqual([r.falhas, r.novas], [1, 1]);
    const advogados = await servicos.publicacoes.listarAdvogados();
    assert.match(advogados.find((a) => a.nome === "Ana Souza").ultimoErro, /limitou/);
    assert.equal(advogados.find((a) => a.nome === "Ana Souza").ultimaConsultaEm, null);
  });

  it("não consulta advogado desativado e recusa duas verificações simultâneas", async () => {
    const id = await cadastrar({ ativo: false });
    assert.equal((await servicos.publicacoes.verificarTodos()).verificados, 0);
    await servicos.publicacoes.editarAdvogado(id, { nome: "Ana Souza", numeroOab: "12345", ufOab: "PB", ativo: true });
    let liberar;
    banco.repos.publicacoes.listarAdvogadosAtivos = () => new Promise((ok) => (liberar = () => ok([])));
    const primeira = servicos.publicacoes.verificarTodos();
    await new Promise((ok) => setImmediate(ok));
    await assert.rejects(servicos.publicacoes.verificarTodos(), (e) => e.status === 409);
    liberar();
    await primeira;
  });

  it("marca como revisada (uma ou todas) e controla o resumo da IA", async () => {
    await cadastrar();
    respostasDoDjen.push(resultado(item(1), item(2, { numero_processo: "00000015220184013202" })));
    await servicos.publicacoes.verificarTodos();
    const [primeira, segunda] = await servicos.publicacoes.listar({});
    const pendentes = await servicos.publicacoes.pendentesDeResumo(10);
    assert.equal(pendentes.length, 2);
    await servicos.publicacoes.registrarResumo(primeira.id, { resumo: "  Intimação para manifestação.  ", classificacao: "INTIMACAO" });
    assert.equal((await servicos.publicacoes.pendentesDeResumo(10)).length, 1);
    assert.deepEqual((await servicos.publicacoes.listar({})).filter((p) => p.id === primeira.id).map((p) => [p.resumo, p.classificacao]), [["Intimação para manifestação.", "intimacao"]]);
    await assert.rejects(servicos.publicacoes.registrarResumo(primeira.id, { resumo: " " }), (e) => e.status === 400);
    await assert.rejects(servicos.publicacoes.registrarResumo(999, { resumo: "x" }), (e) => e.status === 404);

    await servicos.publicacoes.revisar(segunda.id);
    assert.equal((await servicos.publicacoes.listar({ apenasPendentes: true })).length, 1);
    await servicos.publicacoes.revisarTodas();
    assert.equal((await servicos.publicacoes.listar({ apenasPendentes: true })).length, 0);
    await assert.rejects(servicos.publicacoes.revisar(999), (e) => e.status === 404);
  });

  it("excluir o advogado mantém as publicações já recebidas", async () => {
    const id = await cadastrar();
    respostasDoDjen.push(resultado(item(1)));
    await servicos.publicacoes.verificarTodos();
    await servicos.publicacoes.excluirAdvogado(id);
    const [publicacao] = await servicos.publicacoes.listar({});
    assert.equal(publicacao.advogadoId, null);
  });
});
