import assert from "node:assert/strict";
import http from "node:http";
import { after, before, describe, it } from "node:test";
import { iniciarAmbiente } from "./harness.js";

const PORTA = Number(process.env.E2E_PORT_DJEN || 4200);
const PORTA_DJEN = PORTA + 1;
const PORTA_ANTHROPIC = PORTA + 2;
const CHAVE_ANTHROPIC = "chave-anthropic-e2e";
const TOKEN = "token-e2e";

const unico = () => `${Date.now()}${Math.floor(Math.random() * 1000)}`;
const numeroOab = String(Math.floor(100000 + Math.random() * 899999));
const marca = unico();
const gerarNumero = (sequencial) => {
  const base = String(sequencial).padStart(7, "0");
  const resto = "20184013202";
  return `${base}${String(98n - (BigInt(`${base}${resto}00`) % 97n)).padStart(2, "0")}${resto}`;
};
const numeroDoProcesso = gerarNumero(Date.now() % 9_000_000);
const formatado = `${numeroDoProcesso.slice(0, 7)}-${numeroDoProcesso.slice(7, 9)}.${numeroDoProcesso.slice(9, 13)}.${numeroDoProcesso[13]}.${numeroDoProcesso.slice(14, 16)}.${numeroDoProcesso.slice(16)}`;
const itensDoDjen = [
  { id: Number(marca.slice(-9)) * 10 + 1, data_disponibilizacao: "2026-12-05", texto: `Intime-se o advogado para manifestação em 15 dias. ${marca}`, numero_processo: numeroDoProcesso, siglaTribunal: "TRF1", nomeOrgao: "1ª Vara Federal", nomeClasse: "Procedimento Comum", tipoComunicacao: "Intimação", link: "https://pje.exemplo/processo/1" },
  { id: Number(marca.slice(-9)) * 10 + 2, data_disponibilizacao: "2026-12-06", texto: `Despacho: cite-se. ${marca}`, numero_processo: formatado, siglaTribunal: "TRF1", tipoComunicacao: "Despacho" },
];

let ambiente, admin, djen, anthropic, consultasAoDjen, pedidosAoClaude;

const responderComoClaude = (corpo) => {
  const ultima = corpo.messages.at(-1);
  const resultado = Array.isArray(ultima.content) ? ultima.content.find((b) => b.type === "tool_result") : null;
  if (resultado) return { content: [{ type: "text", text: `Resultado recebido: ${resultado.content.slice(0, 60)}` }], stop_reason: "end_turn" };
  if (/atrasad/i.test(ultima.content)) return { content: [{ type: "tool_use", id: "tu_1", name: "listar_tarefas", input: { somente_atrasadas: true, busca: marca } }], stop_reason: "tool_use" };
  if (/crie/i.test(ultima.content)) return { content: [{ type: "tool_use", id: "tu_2", name: "propor_criar_tarefa", input: { titulo: `Tarefa do assistente ${marca}`, prazo: "2026-12-20", responsaveis: ["Ana"] } }], stop_reason: "tool_use" };
  return { content: [{ type: "text", text: "Olá! Sou o assistente do Sistema RMS." }], stop_reason: "end_turn" };
};

before(async () => {
  consultasAoDjen = [];
  pedidosAoClaude = [];
  djen = http.createServer((req, res) => {
    const url = new URL(req.url, "http://x");
    consultasAoDjen.push(Object.fromEntries(url.searchParams));
    const certo = url.pathname === "/comunicacao" && url.searchParams.get("numeroOab") === numeroOab && url.searchParams.get("ufOab") === "PB";
    res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify({ count: itensDoDjen.length, items: certo ? itensDoDjen : [] }));
  });
  anthropic = http.createServer((req, res) => {
    let corpo = "";
    req.on("data", (parte) => (corpo += parte));
    req.on("end", () => {
      if (req.headers["x-api-key"] !== CHAVE_ANTHROPIC || req.headers["anthropic-version"] !== "2023-06-01") return res.writeHead(401).end("{}");
      const pedido = JSON.parse(corpo);
      pedidosAoClaude.push(pedido);
      res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify(responderComoClaude(pedido)));
    });
  });
  await Promise.all([new Promise((ok) => djen.listen(PORTA_DJEN, "127.0.0.1", ok)), new Promise((ok) => anthropic.listen(PORTA_ANTHROPIC, "127.0.0.1", ok))]);
  ambiente = await iniciarAmbiente(PORTA, { DJEN_URL: `http://127.0.0.1:${PORTA_DJEN}`, ANTHROPIC_API_KEY: CHAVE_ANTHROPIC, ANTHROPIC_URL: `http://127.0.0.1:${PORTA_ANTHROPIC}`, INTEGRACAO_TOKEN: TOKEN });
  admin = ambiente.admin;
});
after(() => {
  ambiente?.encerrar();
  djen?.close();
  anthropic?.close();
});

describe("e2e: publicações do DJEN", () => {
  it("consulta pela OAB, grava as publicações sem criar tarefas e não duplica", async () => {
    const criado = await admin.post("/api/advogados", { nome: `Advogada ${marca}`, numeroOab, ufOab: "PB" });
    assert.equal(criado.status, 201, JSON.stringify(criado.dados));
    assert.equal((await admin.post("/api/advogados", { nome: "Repetida", numeroOab, ufOab: "PB" })).status, 400);

    const verificacao = await admin.post("/api/publicacoes/verificar");
    assert.equal(verificacao.status, 200, JSON.stringify(verificacao.dados));
    const doAdvogado = verificacao.dados.resultados.find((r) => r.id === criado.dados.id);
    assert.deepEqual([doAdvogado.novas, doAdvogado.erro], [2, null]);
    const consulta = consultasAoDjen.find((c) => c.numeroOab === numeroOab);
    assert.deepEqual([consulta.ufOab, consulta.itensPorPagina, consulta.pagina], ["PB", "100", "1"]);

    const publicacoes = (await admin.get("/api/publicacoes")).dados.filter((p) => p.texto.includes(marca));
    assert.equal(publicacoes.length, 2);
    const intimacao = publicacoes.find((p) => p.tipo === "Intimação");
    assert.deepEqual([intimacao.dataDisponibilizacao, intimacao.numeroCnj, intimacao.tribunal, intimacao.orgao], ["2026-12-05", numeroDoProcesso, "trf1", "1ª Vara Federal"]);

    assert.equal(intimacao.tarefaId, null);

    const repetida = await admin.post("/api/publicacoes/verificar");
    assert.equal(repetida.dados.resultados.find((r) => r.id === criado.dados.id).novas, 0);
    assert.equal((await admin.get("/api/publicacoes")).dados.filter((p) => p.texto.includes(marca)).length, 2);
  });

  it("entrega ao n8n as publicações sem resumo e grava o resumo da IA", async () => {
    const naoAutorizado = await fetch(`${ambiente.base}/api/integracoes/publicacoes/sem-resumo`);
    assert.equal(naoAutorizado.status, 401);
    const lista = await fetch(`${ambiente.base}/api/integracoes/publicacoes/sem-resumo?limite=50`, { headers: { "x-integracao-token": TOKEN } });
    const pendentes = (await lista.json()).filter((p) => p.texto.includes(marca));
    assert.equal(pendentes.length, 2);
    const gravado = await fetch(`${ambiente.base}/api/integracoes/publicacoes/${pendentes[0].id}/resumo`, { method: "PUT", headers: { "x-integracao-token": TOKEN, "content-type": "application/json" }, body: JSON.stringify({ resumo: "Intimação para manifestar em 15 dias.", classificacao: "intimacao" }) });
    assert.equal(gravado.status, 200);
    assert.equal((await admin.get("/api/publicacoes")).dados.find((p) => p.id === pendentes[0].id).resumo, "Intimação para manifestação em 15 dias.".replace("manifestação", "manifestar"));
  });

  it("revisa as publicações", async () => {
    const [primeira] = (await admin.get("/api/publicacoes?pendentes=1")).dados.filter((p) => p.texto.includes(marca));
    assert.equal((await admin.post(`/api/publicacoes/${primeira.id}/revisar`)).status, 200);
    assert.ok((await admin.get("/api/publicacoes")).dados.find((p) => p.id === primeira.id).revisadaEm);
  });
});

describe("e2e: assistente de IA", () => {
  it("responde com a chave certa e informa o status", async () => {
    assert.deepEqual((await admin.get("/api/agente/status")).dados.disponivel, true);
    const r = await admin.post("/api/agente/conversar", { mensagens: [{ papel: "usuario", texto: "Oi" }], pagina: "/tarefas" });
    assert.equal(r.status, 200, JSON.stringify(r.dados));
    assert.equal(r.dados.resposta, "Olá! Sou o assistente do Sistema RMS.");
    const pedido = pedidosAoClaude.at(-1);
    assert.match(pedido.system, /Roseno, Morais & Sexto/);
    assert.equal(pedido.tools.length, 10);
  });

  it("consulta o banco real por uma ferramenta", async () => {
    await admin.post("/api/tarefas", { titulo: `Tarefa atrasada ${marca}`, prazo: "2020-01-01" });
    const r = await admin.post("/api/agente/conversar", { mensagens: [{ papel: "usuario", texto: "Quais tarefas estão atrasadas?" }] });
    assert.equal(r.status, 200, JSON.stringify(r.dados));
    assert.deepEqual(r.dados.ferramentasUsadas, ["listar_tarefas"]);
    assert.match(r.dados.resposta, /Resultado recebido: \{"total":1,/);
    const retorno = pedidosAoClaude.at(-1).messages.at(-1).content[0];
    assert.notEqual(retorno.is_error, true, retorno.content);
    assert.equal(JSON.parse(retorno.content).itens[0].atrasada, true);
  });

  it("propõe, e só cria a tarefa depois da confirmação", async () => {
    const r = await admin.post("/api/agente/conversar", { mensagens: [{ papel: "usuario", texto: "Crie uma tarefa" }] });
    assert.equal(r.status, 200, JSON.stringify(r.dados));
    assert.equal(r.dados.propostas.length, 1);
    const titulo = r.dados.propostas[0].dados.titulo;
    assert.ok(!(await admin.get("/api/tarefas")).dados.some((t) => t.titulo === titulo));

    const confirmada = await admin.post("/api/agente/confirmar", { tipo: r.dados.propostas[0].tipo, dados: r.dados.propostas[0].dados });
    assert.equal(confirmada.status, 201, JSON.stringify(confirmada.dados));
    const criada = (await admin.get("/api/tarefas")).dados.find((t) => t.id === confirmada.dados.id);
    assert.deepEqual([criada.titulo, criada.prazo, criada.responsaveis, criada.comentarios[0].texto], [titulo, "2026-12-20", ["Ana"], "Criada com o assistente de IA."]);
  });

  it("exige sessão e valida a conversa", async () => {
    const anonimo = await fetch(`${ambiente.base}/api/agente/conversar`, { method: "POST", headers: { "content-type": "application/json" }, body: "{}" });
    assert.equal(anonimo.status, 401);
    assert.equal((await admin.post("/api/agente/conversar", { mensagens: [] })).status, 400);
  });
});
