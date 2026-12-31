import assert from "node:assert/strict";
import http from "node:http";
import { after, before, describe, it } from "node:test";
import { iniciarAmbiente } from "./harness.js";

const PORTA = Number(process.env.E2E_PORT_GEMINI || 4300);
const PORTA_GEMINI = PORTA + 1;
const CHAVE = "chave-gemini-e2e";
const MODELO = "gemini-e2e";
const marca = `${Date.now()}${Math.floor(Math.random() * 1000)}`;

let ambiente, admin, gemini, pedidos, assinaturasDevolvidas;

const candidato = (...parts) => ({ candidates: [{ content: { role: "model", parts }, finishReason: "STOP" }] });

const responderComoGemini = (corpo) => {
  const ultima = corpo.contents.at(-1);
  const resultado = ultima.parts.find((p) => p.functionResponse);
  if (resultado) {
    const anterior = corpo.contents.at(-2).parts.find((p) => p.functionCall);
    if (anterior?.thoughtSignature) assinaturasDevolvidas.push(anterior.thoughtSignature);
    return candidato({ text: `Resultado de ${resultado.functionResponse.name}: ${JSON.stringify(resultado.functionResponse.response).slice(0, 40)}` });
  }
  const texto = ultima.parts.map((p) => p.text ?? "").join(" ");
  if (/atrasad/i.test(texto)) return candidato({ functionCall: { name: "listar_tarefas", args: { somente_atrasadas: true, busca: marca } }, thoughtSignature: "ASSINATURA-E2E" });
  if (/crie/i.test(texto)) return candidato({ functionCall: { name: "propor_criar_tarefa", args: { titulo: `Tarefa do Gemini ${marca}`, prazo: "2026-12-20", responsaveis: ["Ana"] } } });
  return candidato({ text: "Olá! Sou o assistente do Sistema RMS (Gemini)." });
};

before(async () => {
  pedidos = [];
  assinaturasDevolvidas = [];
  gemini = http.createServer((req, res) => {
    let corpo = "";
    req.on("data", (parte) => (corpo += parte));
    req.on("end", () => {
      const certo = req.method === "POST" && req.url === `/v1beta/models/${MODELO}:generateContent`;
      if (req.headers["x-goog-api-key"] !== CHAVE) return res.writeHead(403, { "content-type": "application/json" }).end(JSON.stringify({ error: { message: "API key not valid" } }));
      if (!certo) return res.writeHead(404, { "content-type": "application/json" }).end(JSON.stringify({ error: { message: "model not found" } }));
      const pedido = JSON.parse(corpo);
      pedidos.push(pedido);
      res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify(responderComoGemini(pedido)));
    });
  });
  await new Promise((ok) => gemini.listen(PORTA_GEMINI, "127.0.0.1", ok));
  ambiente = await iniciarAmbiente(PORTA, { IA_PROVEDOR: "gemini", GEMINI_API_KEY: CHAVE, GEMINI_MODEL: MODELO, GEMINI_URL: `http://127.0.0.1:${PORTA_GEMINI}`, ANTHROPIC_API_KEY: "" });
  admin = ambiente.admin;
});
after(() => {
  ambiente?.encerrar();
  gemini?.close();
});

describe("e2e: assistente com o Gemini", () => {
  it("informa o provedor e responde", async () => {
    assert.deepEqual((await admin.get("/api/agente/status")).dados, { disponivel: true, modelo: MODELO, provedor: "gemini" });
    const r = await admin.post("/api/agente/conversar", { mensagens: [{ papel: "usuario", texto: "Oi" }], pagina: "/funil" });
    assert.equal(r.status, 200, JSON.stringify(r.dados));
    assert.equal(r.dados.resposta, "Olá! Sou o assistente do Sistema RMS (Gemini).");
    assert.match(pedidos.at(-1).systemInstruction.parts[0].text, /Funil de atendimento/);
    assert.ok(pedidos.at(-1).tools[0].functionDeclarations.length >= 10);
  });

  it("consulta o banco real por uma ferramenta e devolve a assinatura do raciocínio", async () => {
    await admin.post("/api/tarefas", { titulo: `Tarefa atrasada ${marca}`, prazo: "2020-01-01" });
    const r = await admin.post("/api/agente/conversar", { mensagens: [{ papel: "usuario", texto: "Quais tarefas estão atrasadas?" }] });
    assert.equal(r.status, 200, JSON.stringify(r.dados));
    assert.deepEqual(r.dados.ferramentasUsadas, ["listar_tarefas"]);
    assert.match(r.dados.resposta, /Resultado de listar_tarefas: \{"total":1,/);
    assert.deepEqual(assinaturasDevolvidas, ["ASSINATURA-E2E"]);
  });

  it("propõe e só cria a tarefa depois da confirmação", async () => {
    const r = await admin.post("/api/agente/conversar", { mensagens: [{ papel: "usuario", texto: "Crie uma tarefa" }] });
    assert.equal(r.status, 200, JSON.stringify(r.dados));
    const proposta = r.dados.propostas[0];
    assert.ok(!(await admin.get("/api/tarefas")).dados.some((t) => t.titulo === proposta.dados.titulo));
    const confirmada = await admin.post("/api/agente/confirmar", { tipo: proposta.tipo, dados: proposta.dados });
    assert.equal(confirmada.status, 201, JSON.stringify(confirmada.dados));
    const criada = (await admin.get("/api/tarefas")).dados.find((t) => t.id === confirmada.dados.id);
    assert.deepEqual([criada.titulo, criada.prazo, criada.comentarios[0].texto], [proposta.dados.titulo, "2026-12-20", "Criada com o assistente de IA."]);
  });
});
