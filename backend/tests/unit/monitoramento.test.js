import assert from "node:assert/strict";
import { beforeEach, describe, it } from "node:test";
import { lerConfiguracao } from "../../src/config/ambiente.js";
import { ErroDeIntegracao } from "../../src/compartilhado/erros.js";
import { normalizarMovimento } from "../../src/dominio/movimentacao.js";
import { criarClienteDataJud } from "../../src/infra/datajud.js";
import { criarServicos } from "../../src/servicos/index.js";
import { criarArmazenamentoFalso, criarBancoEmMemoria, criarRelogioControlado } from "../helpers/banco-em-memoria.js";

const NUMERO = "0000832-35.2018.4.01.3202";
const DIGITOS = "00008323520184013202";

const gerarNumero = (sequencial) => {
  const base = String(sequencial).padStart(7, "0");
  const resto = "20184013202";
  const verificador = String(98n - (BigInt(`${base}${resto}00`) % 97n)).padStart(2, "0");
  return `${base}${verificador}${resto}`;
};

const resposta = (corpo, status = 200) => ({ ok: status >= 200 && status < 300, status, json: async () => corpo });
const fonte = (grau, movimentos, extra = {}) => ({ _source: { grau, classe: { nome: "Procedimento Comum" }, orgaoJulgador: { nome: "1ª Vara" }, movimentos, ...extra } });
const bruto = (nome, dataHora, codigo = 1) => ({ codigo, nome, dataHora });

describe("cliente do DataJud", () => {
  const criar = (buscar, extra = {}) => criarClienteDataJud({ chave: "chave-publica", urlBase: "https://datajud.exemplo", buscar, ...extra });

  it("monta a requisição com a chave e o alias do tribunal", async () => {
    let chamada;
    const cliente = criar(async (url, opcoes) => ((chamada = { url, opcoes }), resposta({ hits: { hits: [] } })));
    await cliente.consultar(NUMERO);
    assert.equal(chamada.url, "https://datajud.exemplo/api_publica_trf1/_search");
    assert.equal(chamada.opcoes.headers.Authorization, "APIKey chave-publica");
    assert.deepEqual(JSON.parse(chamada.opcoes.body).query.match, { numeroProcesso: DIGITOS });
  });

  it("aceita a chave já escrita com o prefixo APIKey", async () => {
    let cabecalho;
    const cliente = criarClienteDataJud({ chave: "APIKey abc", urlBase: "https://x", buscar: async (u, o) => ((cabecalho = o.headers.Authorization), resposta({ hits: { hits: [] } })) });
    await cliente.consultar(NUMERO);
    assert.equal(cabecalho, "APIKey abc");
  });

  it("junta as movimentações dos graus, sem repetir, em ordem cronológica", async () => {
    const cliente = criar(async () =>
      resposta({ hits: { hits: [fonte("G1", [bruto("Sentença", "2026-03-01T10:00:00Z"), bruto("Distribuição", "2026-01-01T10:00:00Z")]), fonte("G2", [bruto("Recebimento", "2026-04-01T10:00:00Z")]), fonte("G1", [bruto("Distribuição", "2026-01-01T10:00:00Z")])] } })
    );
    const r = await cliente.consultar(NUMERO);
    assert.equal(r.encontrado, true);
    assert.deepEqual(r.movimentos.map((m) => m.nome), ["Distribuição", "Sentença", "Recebimento"]);
    assert.deepEqual([r.classe, r.orgaoJulgador], ["Procedimento Comum", "1ª Vara"]);
  });

  it("indica quando o processo não foi localizado", async () => {
    const r = await criar(async () => resposta({ hits: { hits: [] } })).consultar(NUMERO);
    assert.equal(r.encontrado, false);
  });

  it("traduz falhas em mensagens claras", async () => {
    await assert.rejects(criar(async () => resposta({}, 401)).consultar(NUMERO), /recusou a chave/);
    await assert.rejects(criar(async () => resposta({}, 500)).consultar(NUMERO), /erro 500/);
    await assert.rejects(criar(async () => { throw new TypeError("fetch failed"); }).consultar(NUMERO), /conectar/);
    await assert.rejects(criar(async () => { throw Object.assign(new Error("t"), { name: "TimeoutError" }); }).consultar(NUMERO), /demorou/);
    await assert.rejects(criar(async () => ({ ok: true, status: 200, json: async () => { throw new Error("x"); } })).consultar(NUMERO), /inválida/);
  });

  it("exige chave configurada e tribunal coberto", async () => {
    const semChave = criarClienteDataJud({ chave: "", urlBase: "https://x", buscar: async () => resposta({}) });
    assert.equal(semChave.configurado, false);
    await assert.rejects(semChave.consultar(NUMERO), (e) => e.status === 503);
    await assert.rejects(criar(async () => resposta({})).consultar("00008323520181000000"), (e) => e instanceof ErroDeIntegracao && /não é coberto/.test(e.message));
  });
});

describe("serviços do CRM", () => {
  let servicos;
  beforeEach(() => {
    servicos = criarServicos({ banco: criarBancoEmMemoria(), armazenamento: criarArmazenamentoFalso(), config: lerConfiguracao({}), relogio: criarRelogioControlado("2026-12-07T15:00:00Z") });
  });

  it("cadastra cliente e impede CPF/CNPJ repetido", async () => {
    const id = await servicos.clientes.criar({ nome: "Maria", documento: "529.982.247-25" });
    await assert.rejects(servicos.clientes.criar({ nome: "Outra", documento: "52998224725" }), (e) => e.status === 409);
    await assert.rejects(servicos.clientes.criar({ nome: "" }), (e) => e.status === 400);
    assert.equal((await servicos.clientes.obter(id)).documento, "52998224725");
  });

  it("permite editar o cliente mantendo o próprio documento", async () => {
    const id = await servicos.clientes.criar({ nome: "Maria", documento: "52998224725" });
    await servicos.clientes.editar(id, { nome: "Maria Silva", documento: "52998224725" });
    assert.equal((await servicos.clientes.obter(id)).nome, "Maria Silva");
    await assert.rejects(servicos.clientes.editar(999, { nome: "x" }), (e) => e.status === 404);
  });

  it("não exclui cliente que tem oportunidades", async () => {
    const clienteId = await servicos.clientes.criar({ nome: "Maria" });
    const oportunidadeId = await servicos.oportunidades.criar({ clienteId, titulo: "Aposentadoria", area: "Previdenciário" });
    await assert.rejects(servicos.clientes.excluir(clienteId), (e) => e.status === 409);
    await servicos.oportunidades.excluir(oportunidadeId);
    await servicos.clientes.excluir(clienteId);
    assert.deepEqual(await servicos.clientes.listar(), []);
  });

  it("controla a data de encerramento da oportunidade ao mover pelo funil", async () => {
    const clienteId = await servicos.clientes.criar({ nome: "Maria" });
    const id = await servicos.oportunidades.criar({ clienteId, titulo: "Revisão", area: "Previdenciário", valorEstimado: "2000" });
    const ler = async () => (await servicos.oportunidades.listar()).find((o) => o.id === id);
    assert.equal((await ler()).fechadaEm, null);
    assert.equal((await ler()).valorEstimadoCentavos, 200000);
    await servicos.oportunidades.mover(id, { etapa: "contratado" });
    assert.ok((await ler()).fechadaEm instanceof Date);
    await servicos.oportunidades.mover(id, { etapa: "em atendimento" });
    assert.equal((await ler()).fechadaEm, null);
    await assert.rejects(servicos.oportunidades.mover(id, { etapa: "inexistente" }), (e) => e.status === 400);
    await assert.rejects(servicos.oportunidades.criar({ clienteId: 999, titulo: "x", area: "Cível" }), /Cliente não encontrado/);
  });
});

describe("serviço de monitoramento", () => {
  let banco, relogio, servicos, consultas, datajud;

  const montar = ({ configurado = true } = {}) => {
    consultas = [];
    datajud = { configurado, consultar: async () => { const r = consultas.shift(); if (r instanceof Error) throw r; return r; } };
    banco = criarBancoEmMemoria();
    relogio = criarRelogioControlado("2026-12-07T15:00:00Z");
    servicos = criarServicos({ banco, armazenamento: criarArmazenamentoFalso(), config: lerConfiguracao({}), relogio, datajud });
  };
  const consulta = (...movimentos) => ({ encontrado: true, classe: "Procedimento Comum", orgaoJulgador: "1ª Vara", movimentos: movimentos.map(([nome, data]) => normalizarMovimento(bruto(nome, data), "G1")) });
  const tarefasDoQuadro = () => servicos.tarefas.listar();

  beforeEach(() => montar());

  it("cadastra o processo, importa o histórico como linha de base e não cria tarefa", async () => {
    consultas.push(consulta(["Distribuição", "2026-01-01T10:00:00Z"], ["Citação", "2026-02-01T10:00:00Z"]));
    const id = await servicos.monitoramento.cadastrar({ numeroCnj: NUMERO, apelido: "Caso Maria" });
    const m = await servicos.monitoramento.obter(id);
    assert.equal(m.tribunal, "trf1");
    assert.equal(m.movimentacoes.length, 2);
    assert.ok(m.movimentacoes.every((v) => v.revisadaEm));
    assert.equal(m.pendentes, 0);
    assert.equal(m.classe, "Procedimento Comum");
    assert.deepEqual(await tarefasDoQuadro(), []);
  });

  it("abre UMA tarefa de revisão com as movimentações novas e não repete na consulta seguinte", async () => {
    consultas.push(consulta(["Distribuição", "2026-01-01T10:00:00Z"]));
    const processoId = await servicos.protocolos.criar({ numero: "10/2026", titulo: "Ação", status: "em aberto", prazo: "2026-12-30", responsaveis: [] }, "admin");
    const id = await servicos.monitoramento.cadastrar({ numeroCnj: NUMERO, apelido: "Caso Maria", responsavel: "Ana", processoId });

    consultas.push(consulta(["Distribuição", "2026-01-01T10:00:00Z"], ["Sentença", "2026-12-05T10:00:00Z"], ["Intimação", "2026-12-06T10:00:00Z"]));
    const r = await servicos.monitoramento.verificar(id);
    assert.deepEqual([r.novas, r.erro], [2, null]);
    const [tarefa] = await tarefasDoQuadro();
    assert.equal(tarefa.titulo, "Revisar movimentação: Caso Maria");
    assert.deepEqual([tarefa.responsaveis, tarefa.processoId, tarefa.prazo, tarefa.status], [["Ana"], processoId, "2026-12-07", "a fazer"]);
    assert.match(tarefa.descricao, /Sentença/);
    assert.match(tarefa.descricao, /Intimação/);
    assert.equal((await servicos.monitoramento.obter(id)).pendentes, 2);

    consultas.push(consulta(["Distribuição", "2026-01-01T10:00:00Z"], ["Sentença", "2026-12-05T10:00:00Z"], ["Intimação", "2026-12-06T10:00:00Z"]));
    const repetida = await servicos.monitoramento.verificar(id);
    assert.equal(repetida.novas, 0);
    assert.equal((await tarefasDoQuadro()).length, 1);
  });

  it("uma falha de consulta não vira linha de base: o histórico só é importado no primeiro sucesso", async () => {
    consultas.push(new ErroDeIntegracao("O DataJud demorou demais para responder."));
    const id = await servicos.monitoramento.cadastrar({ numeroCnj: NUMERO });
    assert.equal((await servicos.monitoramento.obter(id)).ultimoErro, "O DataJud demorou demais para responder.");
    assert.equal((await servicos.monitoramento.obter(id)).ultimaConsultaEm, null);

    consultas.push(consulta(["Distribuição", "2026-01-01T10:00:00Z"], ["Citação", "2026-02-01T10:00:00Z"]));
    const r = await servicos.monitoramento.verificar(id);
    assert.deepEqual([r.novas, r.importadas, r.tarefaId], [0, 2, null]);
    assert.equal((await servicos.monitoramento.obter(id)).ultimoErro, null);
    assert.deepEqual(await tarefasDoQuadro(), []);
  });

  it("avisa quando o processo não é localizado e mantém o cadastro", async () => {
    consultas.push({ encontrado: false, classe: null, orgaoJulgador: null, movimentos: [] });
    const id = await servicos.monitoramento.cadastrar({ numeroCnj: NUMERO });
    assert.match((await servicos.monitoramento.obter(id)).ultimoErro, /não localizado/);
  });

  it("cadastra sem consultar quando não há chave do DataJud", async () => {
    montar({ configurado: false });
    const id = await servicos.monitoramento.cadastrar({ numeroCnj: NUMERO });
    assert.equal((await servicos.monitoramento.obter(id)).ultimaConsultaEm, null);
    await assert.rejects(servicos.monitoramento.verificarTodos(), (e) => e.status === 503 && /DATAJUD_API_KEY/.test(e.message));
  });

  it("recusa número inválido, repetido e vínculos inexistentes", async () => {
    await assert.rejects(servicos.monitoramento.cadastrar({ numeroCnj: "123" }), (e) => e.status === 400);
    consultas.push(consulta());
    await servicos.monitoramento.cadastrar({ numeroCnj: NUMERO });
    await assert.rejects(servicos.monitoramento.cadastrar({ numeroCnj: DIGITOS }), /já está sendo monitorado/);
    await assert.rejects(servicos.monitoramento.cadastrar({ numeroCnj: gerarNumero(1), clienteId: 99 }), /Cliente não encontrado|inválido/);
  });

  it("verifica todos os ativos e totaliza novidades e falhas sem parar na primeira falha", async () => {
    consultas.push(consulta(["A", "2026-01-01T10:00:00Z"]), consulta(["B", "2026-01-01T10:00:00Z"]));
    const a = await servicos.monitoramento.cadastrar({ numeroCnj: NUMERO });
    const b = await servicos.monitoramento.cadastrar({ numeroCnj: gerarNumero(1) });
    await servicos.monitoramento.editar(b, { numeroCnj: "ignorado", ativo: true });
    consultas.push(consulta(["A", "2026-01-01T10:00:00Z"], ["Nova", "2026-12-06T10:00:00Z"]), new ErroDeIntegracao("falha"));
    const resumo = await servicos.monitoramento.verificarTodos();
    assert.deepEqual([resumo.verificados, resumo.comNovidades, resumo.novas, resumo.falhas], [2, 1, 1, 1]);
    assert.equal((await servicos.monitoramento.obter(a)).pendentes, 1);
  });

  it("não verifica processo desativado", async () => {
    consultas.push(consulta());
    const id = await servicos.monitoramento.cadastrar({ numeroCnj: NUMERO });
    await servicos.monitoramento.editar(id, { ativo: false });
    const resumo = await servicos.monitoramento.verificarTodos();
    assert.equal(resumo.verificados, 0);
  });

  it("recusa duas verificações ao mesmo tempo", async () => {
    consultas.push(consulta());
    const id = await servicos.monitoramento.cadastrar({ numeroCnj: NUMERO });
    let liberar;
    datajud.consultar = () => new Promise((ok) => (liberar = () => ok(consulta())));
    const primeira = servicos.monitoramento.verificar(id);
    await new Promise((ok) => setImmediate(ok));
    await assert.rejects(servicos.monitoramento.verificarTodos(), (e) => e.status === 409);
    liberar();
    await primeira;
    datajud.consultar = async () => consulta();
    await servicos.monitoramento.verificarTodos();
  });

  it("recupera a tarefa de revisão quando a criação falhou na verificação anterior", async () => {
    consultas.push(consulta(["A", "2026-01-01T10:00:00Z"]));
    const id = await servicos.monitoramento.cadastrar({ numeroCnj: NUMERO });
    consultas.push(consulta(["A", "2026-01-01T10:00:00Z"], ["Nova", "2026-12-06T10:00:00Z"]));
    const original = banco.repos.monitoramento.vincularTarefa;
    banco.repos.monitoramento.vincularTarefa = async () => { throw new Error("falha de disco"); };
    await assert.rejects(servicos.monitoramento.verificar(id), /falha de disco/);
    banco.repos.monitoramento.vincularTarefa = original;
    banco.estado.tarefas.length = 0;

    consultas.push(consulta(["A", "2026-01-01T10:00:00Z"], ["Nova", "2026-12-06T10:00:00Z"]));
    const r = await servicos.monitoramento.verificar(id);
    assert.equal(r.novas, 0);
    assert.ok(r.tarefaId);
    assert.equal((await tarefasDoQuadro()).length, 1);
  });

  it("marca movimentações como revisadas, uma a uma ou todas", async () => {
    consultas.push(consulta(["A", "2026-01-01T10:00:00Z"]));
    const id = await servicos.monitoramento.cadastrar({ numeroCnj: NUMERO });
    consultas.push(consulta(["A", "2026-01-01T10:00:00Z"], ["B", "2026-12-05T10:00:00Z"], ["C", "2026-12-06T10:00:00Z"]));
    await servicos.monitoramento.verificar(id);
    const { movimentacoes } = await servicos.monitoramento.obter(id);
    const pendente = movimentacoes.find((v) => !v.revisadaEm);
    await servicos.monitoramento.revisarMovimentacao(pendente.id);
    assert.equal((await servicos.monitoramento.obter(id)).pendentes, 1);
    await servicos.monitoramento.revisarTodas(id);
    assert.equal((await servicos.monitoramento.obter(id)).pendentes, 0);
    await assert.rejects(servicos.monitoramento.revisarMovimentacao(999), (e) => e.status === 404);
  });

  it("entrega ao n8n só as movimentações novas sem resumo e grava o resumo da IA", async () => {
    consultas.push(consulta(["A", "2026-01-01T10:00:00Z"]));
    const id = await servicos.monitoramento.cadastrar({ numeroCnj: NUMERO });
    consultas.push(consulta(["A", "2026-01-01T10:00:00Z"], ["Sentença", "2026-12-05T10:00:00Z"]));
    await servicos.monitoramento.verificar(id);

    const pendentes = await servicos.monitoramento.pendentesDeResumo(10);
    assert.deepEqual(pendentes.map((p) => p.nome), ["Sentença"]);
    await servicos.monitoramento.registrarResumo(pendentes[0].id, { resumo: "  Processo julgado procedente.  ", classificacao: "SENTENCA" });
    assert.deepEqual(await servicos.monitoramento.pendentesDeResumo(10), []);
    const v = (await servicos.monitoramento.obter(id)).movimentacoes.find((m) => m.nome === "Sentença");
    assert.deepEqual([v.resumo, v.classificacao], ["Processo julgado procedente.", "sentenca"]);

    await assert.rejects(servicos.monitoramento.registrarResumo(v.id, { resumo: "" }), (e) => e.status === 400);
    await assert.rejects(servicos.monitoramento.registrarResumo(999, { resumo: "x" }), (e) => e.status === 404);
  });

  it("exclui o processo monitorado com suas movimentações", async () => {
    consultas.push(consulta(["A", "2026-01-01T10:00:00Z"]));
    const id = await servicos.monitoramento.cadastrar({ numeroCnj: NUMERO });
    await servicos.monitoramento.excluir(id);
    assert.deepEqual(await servicos.monitoramento.listar(), []);
    assert.equal(banco.estado.movimentacoes.length, 0);
    await assert.rejects(servicos.monitoramento.obter(id), (e) => e.status === 404);
  });
});
