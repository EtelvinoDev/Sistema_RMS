import assert from "node:assert/strict";
import http from "node:http";
import { after, before, describe, it } from "node:test";
import { iniciarAmbiente, numeroUnico } from "./harness.js";

const PORTA = Number(process.env.E2E_PORT_CRM || 4100);
const PORTA_DATAJUD = PORTA + 1;
const CHAVE = "chave-e2e";
const TOKEN = "token-e2e";

const gerarNumero = (sequencial) => {
  const base = String(sequencial).padStart(7, "0");
  const resto = "20184013202";
  return `${base}${String(98n - (BigInt(`${base}${resto}00`) % 97n)).padStart(2, "0")}${resto}`;
};
let sequencia = Date.now() % 9_000_000;
const novoNumero = () => gerarNumero(++sequencia);

const movimento = (nome, dataHora, codigo = 1) => ({ codigo, nome, dataHora });

let ambiente, admin, datajud, processosDoDataJud, chamadasAoDataJud;

before(async () => {
  processosDoDataJud = new Map();
  chamadasAoDataJud = [];
  datajud = http.createServer((req, res) => {
    let corpo = "";
    req.on("data", (parte) => (corpo += parte));
    req.on("end", () => {
      chamadasAoDataJud.push({ url: req.url, autorizacao: req.headers.authorization });
      if (req.headers.authorization !== `APIKey ${CHAVE}`) return res.writeHead(401).end("{}");
      const numero = JSON.parse(corpo).query.match.numeroProcesso;
      const hits = (processosDoDataJud.get(numero) ?? []).map((_source) => ({ _source }));
      res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify({ hits: { hits } }));
    });
  });
  await new Promise((ok) => datajud.listen(PORTA_DATAJUD, "127.0.0.1", ok));
  ambiente = await iniciarAmbiente(PORTA, { DATAJUD_API_KEY: CHAVE, DATAJUD_URL: `http://127.0.0.1:${PORTA_DATAJUD}`, INTEGRACAO_TOKEN: TOKEN });
  admin = ambiente.admin;
});
after(() => {
  ambiente?.encerrar();
  datajud?.close();
});

const integracao = (metodo, caminho, corpo) =>
  fetch(ambiente.base + caminho, { method: metodo, headers: { "x-integracao-token": TOKEN, ...(corpo ? { "content-type": "application/json" } : {}) }, body: corpo ? JSON.stringify(corpo) : undefined }).then(async (r) => ({ status: r.status, dados: await r.json() }));

describe("e2e: clientes e funil", () => {
  it("permite vários clientes sem documento e recusa documento repetido", async () => {
    assert.equal((await admin.post("/api/clientes", { nome: numeroUnico("SEM-DOC-A") })).status, 201);
    assert.equal((await admin.post("/api/clientes", { nome: numeroUnico("SEM-DOC-B") })).status, 201);
    const cpf = "52998224725";
    const primeiro = await admin.post("/api/clientes", { nome: numeroUnico("COM-DOC"), documento: cpf });
    if (primeiro.status === 201) assert.equal((await admin.post("/api/clientes", { nome: "Repetido", documento: cpf })).status, 409);
    else assert.equal(primeiro.status, 409);
  });

  it("percorre o funil e guarda a data de encerramento", async () => {
    const { dados: cliente } = await admin.post("/api/clientes", { nome: numeroUnico("FUNIL") });
    const { dados } = await admin.post("/api/oportunidades", { clienteId: cliente.id, titulo: "Revisão da vida toda", area: "Previdenciário", valorEstimado: "2500.75", responsavel: "Ana" });
    const ler = async () => (await admin.get("/api/oportunidades")).dados.find((o) => o.id === dados.id);
    assert.deepEqual([(await ler()).etapa, (await ler()).valorEstimadoCentavos, (await ler()).fechadaEm], ["novo contato", 250075, null]);
    await admin.post(`/api/oportunidades/${dados.id}/mover`, { etapa: "proposta enviada" });
    await admin.post(`/api/oportunidades/${dados.id}/mover`, { etapa: "contratado" });
    assert.ok((await ler()).fechadaEm);
    await admin.post(`/api/oportunidades/${dados.id}/mover`, { etapa: "em atendimento" });
    assert.equal((await ler()).fechadaEm, null);
    assert.equal((await admin.del(`/api/clientes/${cliente.id}`)).status, 409);
    assert.equal((await admin.del(`/api/oportunidades/${dados.id}`)).status, 200);
    assert.equal((await admin.del(`/api/clientes/${cliente.id}`)).status, 200);
  });
});

describe("e2e: monitoramento pelo DataJud", () => {
  it("importa a linha de base, detecta a novidade, cria uma tarefa e entrega ao n8n", async () => {
    const numero = novoNumero();
    const apelido = numeroUnico("E2E-DataJud");
    const nomeDoCliente = numeroUnico("MONITORADO");
    const { dados: cliente } = await admin.post("/api/clientes", { nome: nomeDoCliente });
    processosDoDataJud.set(numero, [{ grau: "G1", classe: { nome: "Procedimento Comum" }, orgaoJulgador: { nome: "1ª Vara Federal" }, movimentos: [movimento("Distribuição", "2026-01-01T10:00:00.000Z")] }]);

    const criado = await admin.post("/api/monitoramento", { numeroCnj: numero, apelido, clienteId: cliente.id, responsavel: "Bia" });
    assert.equal(criado.status, 201, JSON.stringify(criado.dados));
    const id = criado.dados.id;
    const inicial = (await admin.get(`/api/monitoramento/${id}`)).dados;
    assert.deepEqual([inicial.tribunal, inicial.classe, inicial.pendentes, inicial.movimentacoes.length, inicial.clienteNome], ["trf1", "Procedimento Comum", 0, 1, nomeDoCliente]);
    assert.ok(chamadasAoDataJud.some((c) => c.url === "/api_publica_trf1/_search" && c.autorizacao === `APIKey ${CHAVE}`));

    processosDoDataJud.get(numero)[0].movimentos.push(movimento("Sentença", "2026-12-05T13:00:00.000Z", 22), movimento("Intimação", "2026-12-06T13:00:00.000Z", 12));
    const verificacao = await integracao("POST", "/api/integracoes/datajud/verificar");
    assert.equal(verificacao.status, 200, JSON.stringify(verificacao.dados));
    const doProcesso = verificacao.dados.resultados.find((r) => r.id === id);
    assert.deepEqual([doProcesso.novas, doProcesso.erro], [2, null]);

    const tarefa = (await admin.get("/api/tarefas")).dados.find((t) => t.id === doProcesso.tarefaId);
    assert.equal(tarefa.titulo, `Revisar movimentação: ${apelido}`);
    assert.deepEqual(tarefa.responsaveis, ["Bia"]);
    assert.match(tarefa.descricao, /Sentença/);

    const repetida = await integracao("POST", "/api/integracoes/datajud/verificar");
    assert.equal(repetida.dados.resultados.find((r) => r.id === id).novas, 0);
    assert.equal((await admin.get("/api/tarefas")).dados.filter((t) => t.titulo === `Revisar movimentação: ${apelido}`).length, 1);

    const pendentes = (await integracao("GET", "/api/integracoes/movimentacoes/sem-resumo?limite=50")).dados.filter((p) => p.numeroCnj === numero);
    assert.deepEqual(pendentes.map((p) => p.nome).sort(), ["Intimação", "Sentença"]);
    for (const p of pendentes) assert.equal((await integracao("PUT", `/api/integracoes/movimentacoes/${p.id}/resumo`, { resumo: `Resumo de ${p.nome}`, classificacao: p.nome === "Sentença" ? "sentenca" : "intimacao" })).status, 200);
    assert.equal((await integracao("GET", "/api/integracoes/movimentacoes/sem-resumo?limite=50")).dados.filter((p) => p.numeroCnj === numero).length, 0);

    const final = (await admin.get(`/api/monitoramento/${id}`)).dados;
    assert.equal(final.pendentes, 2);
    assert.equal(final.movimentacoes.find((m) => m.nome === "Sentença").classificacao, "sentenca");
    assert.equal((await admin.post(`/api/monitoramento/${id}/revisar-todas`)).status, 200);
    assert.equal((await admin.get(`/api/monitoramento/${id}`)).dados.pendentes, 0);
    assert.equal((await admin.del(`/api/monitoramento/${id}`)).status, 200);
  });

  it("registra o aviso quando o DataJud não conhece o processo e não recusa o cadastro", async () => {
    const criado = await admin.post("/api/monitoramento", { numeroCnj: novoNumero() });
    assert.equal(criado.status, 201);
    assert.match((await admin.get(`/api/monitoramento/${criado.dados.id}`)).dados.ultimoErro, /não localizado/);
    await admin.del(`/api/monitoramento/${criado.dados.id}`);
  });

  it("protege as rotas de integração com o token", async () => {
    const r = await fetch(`${ambiente.base}/api/integracoes/datajud/verificar`, { method: "POST", headers: { "x-integracao-token": "errado" } });
    assert.equal(r.status, 401);
  });
});
