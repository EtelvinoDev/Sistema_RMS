import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { lerConfiguracao } from "../../src/config/ambiente.js";
import { criarClienteGemini, paraConteudosDoGemini } from "../../src/infra/gemini.js";
import { IDS_DOS_SEGMENTOS } from "../../src/dominio/usuario.js";
import { criarClienteDeIA } from "../../src/infra/ia.js";
import { criarServicos } from "../../src/servicos/index.js";
import { criarArmazenamentoFalso, criarBancoEmMemoria, criarRelogioControlado } from "../helpers/banco-em-memoria.js";

const resposta = (corpo, status = 200) => ({ ok: status >= 200 && status < 300, status, json: async () => corpo });
const candidato = (...parts) => ({ candidates: [{ content: { role: "model", parts }, finishReason: "STOP" }] });
const ferramenta = { name: "listar_tarefas", description: "Lista tarefas.", input_schema: { type: "object", properties: { busca: { type: "string" } }, required: [] } };
const semParametros = { name: "resumo_financeiro", description: "Resumo.", input_schema: { type: "object", properties: {}, required: [] } };
const comObrigatorio = { name: "propor_criar_tarefa", description: "Propõe.", input_schema: { type: "object", properties: { titulo: { type: "string" }, prazo: { type: "string" } }, required: ["titulo", "prazo"] } };

describe("conversão de mensagens para o Gemini", () => {
  it("converte texto, chamada de ferramenta (com a assinatura) e resultado pelo nome da função", () => {
    const conteudos = paraConteudosDoGemini([
      { role: "user", content: "Quais tarefas?" },
      { role: "assistant", content: [{ type: "text", text: "Vou ver." }, { type: "tool_use", id: "fc_1", name: "listar_tarefas", input: { busca: "x" }, assinatura: "ASSINATURA" }] },
      { role: "user", content: [{ type: "tool_result", tool_use_id: "fc_1", content: '{"total":2,"itens":[]}' }] },
    ]);
    assert.deepEqual(conteudos, [
      { role: "user", parts: [{ text: "Quais tarefas?" }] },
      { role: "model", parts: [{ text: "Vou ver." }, { functionCall: { name: "listar_tarefas", args: { busca: "x" } }, thoughtSignature: "ASSINATURA" }] },
      { role: "user", parts: [{ functionResponse: { name: "listar_tarefas", response: { total: 2, itens: [] } } }] },
    ]);
  });

  it("resultado que não é objeto vira { resultado }, erro vira { erro } e papéis iguais seguidos são unidos", () => {
    const conteudos = paraConteudosDoGemini([
      { role: "assistant", content: [{ type: "tool_use", id: "a", name: "f1", input: {} }, { type: "tool_use", id: "b", name: "f2", input: {} }] },
      { role: "user", content: [{ type: "tool_result", tool_use_id: "a", content: "texto solto" }, { type: "tool_result", tool_use_id: "b", content: "Falhou.", is_error: true }] },
      { role: "user", content: "e agora?" },
    ]);
    assert.equal(conteudos.length, 2);
    assert.deepEqual(conteudos[1].parts.map((p) => p.functionResponse?.response ?? p.text), [{ resultado: "texto solto" }, { erro: "Falhou." }, "e agora?"]);
    assert.equal("thoughtSignature" in conteudos[0].parts[0], false);
  });
});

describe("cliente do Gemini", () => {
  const criar = (buscar, extra = {}) => criarClienteGemini({ chave: "chave-gemini", modelo: "gemini-teste", urlBase: "https://google.exemplo", buscar, ...extra });

  it("monta o pedido: modelo na URL, chave no cabeçalho, instruções, ferramentas e limite de tokens", async () => {
    let chamada;
    const cliente = criar(async (url, opcoes) => ((chamada = { url, opcoes, corpo: JSON.parse(opcoes.body) }), resposta(candidato({ text: "Olá" }))));
    const r = await cliente.responder({ sistema: "regras", mensagens: [{ role: "user", content: "oi" }], ferramentas: [ferramenta, semParametros, comObrigatorio] });
    assert.equal(chamada.url, "https://google.exemplo/v1beta/models/gemini-teste:generateContent");
    assert.equal(chamada.opcoes.headers["x-goog-api-key"], "chave-gemini");
    assert.equal(chamada.url.includes("chave-gemini"), false);
    assert.deepEqual(chamada.corpo.systemInstruction, { parts: [{ text: "regras" }] });
    assert.deepEqual(chamada.corpo.contents, [{ role: "user", parts: [{ text: "oi" }] }]);
    assert.equal(chamada.corpo.generationConfig.maxOutputTokens, 4096);
    const [declaracoes] = chamada.corpo.tools.map((t) => t.functionDeclarations);
    assert.deepEqual(declaracoes[0].parameters, { type: "object", properties: { busca: { type: "string" } } });
    assert.equal("parameters" in declaracoes[1], false);
    assert.deepEqual(declaracoes[2].parameters.required, ["titulo", "prazo"]);
    assert.deepEqual(r, { conteudo: [{ type: "text", text: "Olá" }], motivoDeParada: "STOP" });
  });

  it("não envia tools quando não há ferramentas", async () => {
    let corpo;
    await criar(async (u, o) => ((corpo = JSON.parse(o.body)), resposta(candidato({ text: "x" })))).responder({ sistema: "s", mensagens: [] });
    assert.equal("tools" in corpo, false);
  });

  it("devolve chamadas de função como tool_use com id e assinatura, e ignora o resumo de raciocínio", async () => {
    const cliente = criar(async () => resposta(candidato({ text: "pensando...", thought: true }, { text: "Vou consultar." }, { functionCall: { name: "listar_tarefas", args: { busca: "recurso" } }, thoughtSignature: "SIG" })));
    const r = await cliente.responder({ sistema: "s", mensagens: [], ferramentas: [ferramenta] });
    assert.equal(r.motivoDeParada, "tool_use");
    assert.equal(r.conteudo.length, 2);
    assert.deepEqual(r.conteudo[0], { type: "text", text: "Vou consultar." });
    assert.deepEqual([r.conteudo[1].type, r.conteudo[1].name, r.conteudo[1].input, r.conteudo[1].assinatura], ["tool_use", "listar_tarefas", { busca: "recurso" }, "SIG"]);
    assert.match(r.conteudo[1].id, /^fc_/);
  });

  it("resposta bloqueada ou vazia devolve conteúdo vazio com o motivo", async () => {
    const r = await criar(async () => resposta({ candidates: [], promptFeedback: { blockReason: "SAFETY" } })).responder({ sistema: "s", mensagens: [] });
    assert.deepEqual([r.conteudo, r.motivoDeParada], [[], "SAFETY"]);
  });

  it("traduz as falhas em mensagens claras, sem expor a chave", async () => {
    const tentar = (buscar) => criar(buscar).responder({ sistema: "s", mensagens: [] });
    await assert.rejects(tentar(async () => resposta({ error: { message: "API key not valid. Please pass a valid API key." } }, 400)), /recusou a chave/);
    await assert.rejects(tentar(async () => resposta({ error: { message: "x" } }, 403)), /recusou a chave/);
    await assert.rejects(tentar(async () => resposta({ error: { message: "model not found" } }, 404)), /modelo "gemini-teste" não está disponível.*GEMINI_MODEL/);
    await assert.rejects(tentar(async () => resposta({}, 429)), /limite de uso do Gemini/);
    await assert.rejects(tentar(async () => resposta({ error: { message: "Invalid JSON payload" } }, 400)), /erro 400\. Invalid JSON payload/);
    await assert.rejects(tentar(async () => resposta({}, 500)), /erro 500/);
    await assert.rejects(tentar(async () => { throw new TypeError("fetch failed"); }), /conectar ao Google/);
    await assert.rejects(tentar(async () => { throw Object.assign(new Error("t"), { name: "TimeoutError" }); }), /demorou/);
    await assert.rejects(tentar(async () => ({ ok: true, status: 200, json: async () => { throw new Error("x"); } })), /inválida/);
    await assert.rejects(tentar(async () => resposta({}, 403)), (e) => !String(e.message).includes("chave-gemini"));
  });

  it("fica desligado sem a chave", async () => {
    const cliente = criarClienteGemini({ chave: "", modelo: "m", urlBase: "https://x", buscar: async () => resposta({}) });
    assert.equal(cliente.configurado, false);
    await assert.rejects(cliente.responder({ sistema: "s", mensagens: [] }), (e) => e.status === 503 && /GEMINI_API_KEY/.test(e.message));
  });
});

describe("escolha do provedor de IA", () => {
  it("usa a Anthropic quando tem chave, o Gemini quando só ele tem, e fica desligado sem chave", () => {
    assert.equal(criarClienteDeIA(lerConfiguracao({ ANTHROPIC_API_KEY: "a" })).provedor, "anthropic");
    assert.equal(criarClienteDeIA(lerConfiguracao({ GEMINI_API_KEY: "g" })).provedor, "gemini");
    assert.equal(criarClienteDeIA(lerConfiguracao({ ANTHROPIC_API_KEY: "a", GEMINI_API_KEY: "g" })).provedor, "anthropic");
    const desligado = criarClienteDeIA(lerConfiguracao({}));
    assert.deepEqual([desligado.provedor, desligado.configurado], [null, false]);
  });

  it("IA_PROVEDOR manda; sem a chave do provedor escolhido, fica desligado", () => {
    assert.equal(criarClienteDeIA(lerConfiguracao({ IA_PROVEDOR: "gemini", ANTHROPIC_API_KEY: "a", GEMINI_API_KEY: "g" })).provedor, "gemini");
    assert.equal(criarClienteDeIA(lerConfiguracao({ IA_PROVEDOR: " Anthropic ", ANTHROPIC_API_KEY: "a", GEMINI_API_KEY: "g" })).provedor, "anthropic");
    assert.equal(criarClienteDeIA(lerConfiguracao({ IA_PROVEDOR: "gemini", ANTHROPIC_API_KEY: "a" })).configurado, false);
  });

  it("o modelo do Gemini é configurável e tem um padrão", () => {
    assert.equal(criarClienteDeIA(lerConfiguracao({ GEMINI_API_KEY: "g" })).modelo, "gemini-3.5-flash");
    assert.equal(criarClienteDeIA(lerConfiguracao({ GEMINI_API_KEY: "g", GEMINI_MODEL: "gemini-x" })).modelo, "gemini-x");
    assert.equal(criarClienteDeIA(lerConfiguracao({ GEMINI_API_KEY: "g", GEMINI_MODEL: "" })).modelo, "gemini-3.5-flash");
  });
});

describe("assistente com o Gemini (ida e volta completa)", () => {
  it("consulta uma ferramenta, devolve a assinatura e o resultado ao Gemini e propõe uma tarefa sem gravar", async () => {
    const pedidos = [];
    const roteiro = [
      candidato({ functionCall: { name: "listar_tarefas", args: { somente_atrasadas: true } }, thoughtSignature: "SIG-1" }),
      candidato({ functionCall: { name: "propor_criar_tarefa", args: { titulo: "Acompanhar recurso", prazo: "2026-12-20" } } }),
      candidato({ text: "Preparei a tarefa; confirme na tela." }),
    ];
    const gemini = criarClienteGemini({ chave: "g", modelo: "gemini-teste", urlBase: "https://google.exemplo", buscar: async (url, opcoes) => (pedidos.push(JSON.parse(opcoes.body)), resposta(roteiro.shift())) });
    const servicos = criarServicos({ banco: criarBancoEmMemoria(), armazenamento: criarArmazenamentoFalso(), config: lerConfiguracao({}), relogio: criarRelogioControlado("2026-12-08T15:00:00Z"), claude: gemini });
    await servicos.tarefas.criar({ titulo: "Protocolar recurso", prazo: "2026-12-01" }, "admin");

    const r = await servicos.agente.conversar({ mensagens: [{ papel: "usuario", texto: "O que está atrasado? Crie um acompanhamento." }] }, { login: "julio", papel: "administrador", administrador: true, segmentos: IDS_DOS_SEGMENTOS });
    assert.equal(r.resposta, "Preparei a tarefa; confirme na tela.");
    assert.deepEqual(r.ferramentasUsadas, ["listar_tarefas", "propor_criar_tarefa"]);
    assert.equal(r.propostas.length, 1);
    assert.equal((await servicos.tarefas.listar()).length, 1);

    const segundo = pedidos[1].contents;
    assert.deepEqual(segundo.map((c) => c.role), ["user", "model", "user"]);
    assert.equal(segundo[1].parts[0].thoughtSignature, "SIG-1");
    const resultado = segundo[2].parts[0].functionResponse;
    assert.equal(resultado.name, "listar_tarefas");
    assert.deepEqual([resultado.response.total, resultado.response.itens[0].titulo], [1, "Protocolar recurso"]);
    assert.ok(pedidos[0].tools[0].functionDeclarations.length >= 10);
    assert.equal(pedidos[0].tools[0].functionDeclarations.find((f) => f.name === "resumo_financeiro").parameters, undefined);
  });
});
