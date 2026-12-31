import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { dia, iniciarAmbiente, numeroUnico } from "./harness.js";

const PORTA = Number(process.env.E2E_PORT_FINANCEIRO || 4001);

let ambiente;
let admin;
before(async () => {
  ambiente = await iniciarAmbiente(PORTA);
  admin = ambiente.admin;
});
after(() => ambiente?.encerrar());

const criarProtocolo = async (valorContratado) => {
  const r = await admin.post("/api/processos", { numero: numeroUnico("FIN"), titulo: "Ação financeira", status: "em aberto", prazo: dia(30), responsaveis: [] });
  assert.equal(r.status, 201);
  if (valorContratado !== undefined) assert.equal((await admin.put(`/api/processos/${r.dados.id}/financeiro`, { valorContratado })).status, 200);
  return r.dados.id;
};
const lancar = async (processoId, extra = {}) => {
  const r = await admin.post(`/api/processos/${processoId}/despesas`, { descricao: "Despesa de teste", categoria: "Custas judiciais", valor: 100, data: dia(0), ...extra });
  assert.equal(r.status, 201, JSON.stringify(r.dados));
  return r.dados.id;
};
const resumoDe = async (id, consulta = "") => (await admin.get(`/api/financeiro/resumo${consulta}`)).dados.porProcesso.find((p) => p.processoId === id);

describe("financeiro: valor contratado e despesas", () => {
  it("exige sessão", async () => {
    const anonimo = ambiente.novoCliente();
    for (const caminho of ["/api/financeiro/resumo", "/api/financeiro/relatorio.pdf", "/api/financeiro/categorias", "/api/processos/1/financeiro"]) assert.equal((await anonimo.get(caminho)).status, 401, caminho);
  });

  it("todo protocolo aparece no resumo, mesmo zerado", async () => {
    const id = await criarProtocolo();
    const linha = await resumoDe(id);
    assert.deepEqual([linha.contratado, linha.despesas, linha.saldo, linha.percentualConsumido, linha.participacao], [0, 0, 0, null, 0]);
  });

  it("guarda o valor contratado e atualiza quando muda", async () => {
    const id = await criarProtocolo(15000.5);
    assert.equal((await admin.get(`/api/processos/${id}/financeiro`)).dados.valorContratado, 15000.5);
    await admin.put(`/api/processos/${id}/financeiro`, { valorContratado: 20000 });
    assert.equal((await resumoDe(id)).contratado, 20000);
  });

  it("calcula saldo, consumo, pagas e pendentes", async () => {
    const id = await criarProtocolo(1000);
    await lancar(id, { valor: 300, situacao: "paga" });
    await lancar(id, { valor: 100, categoria: "Perícia" });
    const linha = await resumoDe(id);
    assert.deepEqual([linha.despesas, linha.pagas, linha.pendentes, linha.saldo, linha.percentualConsumido], [400, 300, 100, 600, 40]);
  });

  it("mantém precisão decimal (3 x R$ 0,10 = R$ 0,30; centavos exatos)", async () => {
    const id = await criarProtocolo(0.9);
    for (let i = 0; i < 3; i++) await lancar(id, { valor: 0.1 });
    await lancar(id, { valor: 19.99, descricao: "Centavos" });
    const linha = await resumoDe(id);
    assert.equal(linha.despesas, 20.29);
    assert.equal(linha.saldo, -19.39);
  });

  it("aceita saldo negativo (despesas acima do contratado)", async () => {
    const id = await criarProtocolo(100);
    await lancar(id, { valor: 250 });
    const linha = await resumoDe(id);
    assert.deepEqual([linha.saldo, linha.percentualConsumido], [-150, 250]);
  });

  it("edita e exclui despesas", async () => {
    const id = await criarProtocolo(500);
    const despesaId = await lancar(id, { valor: 50 });
    assert.equal((await admin.put(`/api/despesas/${despesaId}`, { descricao: "Nova", categoria: "Perícia", valor: 75.25, data: dia(-1), situacao: "paga" })).status, 200);
    const [d] = (await admin.get(`/api/processos/${id}/financeiro`)).dados.despesas;
    assert.deepEqual([d.descricao, d.categoria, d.valor, d.data, d.situacao], ["Nova", "Perícia", 75.25, dia(-1), "paga"]);
    assert.equal((await admin.del(`/api/despesas/${despesaId}`)).status, 200);
    assert.equal((await resumoDe(id)).despesas, 0);
    assert.equal((await admin.del(`/api/despesas/${despesaId}`)).status, 404);
  });

  it("recusa dados inválidos", async () => {
    const id = await criarProtocolo();
    for (const ruim of [{ valor: 0 }, { valor: -5 }, { valor: 1.005 }, { categoria: "Lazer" }, { data: "2026-02-31" }, { descricao: " " }, { situacao: "talvez" }]) {
      assert.equal((await admin.post(`/api/processos/${id}/despesas`, { descricao: "d", categoria: "Perícia", valor: 10, data: dia(0), ...ruim })).status, 400, JSON.stringify(ruim));
    }
    assert.equal((await admin.put(`/api/processos/${id}/financeiro`, { valorContratado: -1 })).status, 400);
    assert.equal((await admin.post("/api/processos/99999999/despesas", { descricao: "d", categoria: "Perícia", valor: 10, data: dia(0) })).status, 404);
    assert.equal((await admin.put("/api/despesas/99999999", { descricao: "d", categoria: "Perícia", valor: 10, data: dia(0) })).status, 404);
  });

  it("exclui as despesas e o valor contratado junto com o protocolo (cascata do banco)", async () => {
    const id = await criarProtocolo(700);
    const despesaId = await lancar(id);
    assert.equal((await admin.del(`/api/processos/${id}`)).status, 200);
    assert.equal(await resumoDe(id), undefined);
    assert.equal((await admin.del(`/api/despesas/${despesaId}`)).status, 404);
  });
});

describe("financeiro: período e totais", () => {
  it("filtra pelas datas de forma inclusiva e mantém o valor contratado", async () => {
    const id = await criarProtocolo(1000);
    await lancar(id, { valor: 10, data: "2026-03-31" });
    await lancar(id, { valor: 20, data: "2026-04-01" });
    await lancar(id, { valor: 30, data: "2026-04-30" });
    await lancar(id, { valor: 40, data: "2026-05-01" });
    const abril = await resumoDe(id, "?de=2026-04-01&ate=2026-04-30");
    assert.deepEqual([abril.despesas, abril.contratado, abril.saldo], [50, 1000, 950]);
    assert.equal((await resumoDe(id, "?de=2026-04-30")).despesas, 70);
    assert.equal((await resumoDe(id, "?ate=2026-03-31")).despesas, 10);
    assert.equal((await resumoDe(id)).despesas, 100);
  });

  it("totais gerais batem com a soma dos protocolos e as categorias somam 100%", async () => {
    const ano = 3000 + Math.floor(Math.random() * 6000);
    const a = await criarProtocolo(500);
    const b = await criarProtocolo(300);
    await lancar(a, { valor: 125.5, categoria: "Perícia", data: `${ano}-01-10` });
    await lancar(b, { valor: 74.5, categoria: "Deslocamento", data: `${ano}-01-11` });
    const { dados } = await admin.get(`/api/financeiro/resumo?de=${ano}-01-01&ate=${ano}-01-31`);
    const soma = (campo) => Math.round(dados.porProcesso.reduce((t, p) => t + p[campo], 0) * 100) / 100;
    assert.equal(dados.totais.despesas, soma("despesas"));
    assert.equal(dados.totais.contratado, soma("contratado"));
    assert.equal(dados.totais.despesas, 200);
    assert.deepEqual(dados.porCategoria.map((c) => c.categoria), ["Perícia", "Deslocamento"]);
    assert.equal(Math.round(dados.porCategoria.reduce((t, c) => t + c.percentual, 0)), 100);
    assert.equal(dados.porProcesso.find((p) => p.processoId === a).participacao, 62.75);
  });

  it("recusa período inválido", async () => {
    assert.equal((await admin.get("/api/financeiro/resumo?de=2026-05-01&ate=2026-04-01")).status, 400);
    assert.equal((await admin.get("/api/financeiro/resumo?de=2026-02-31")).status, 400);
  });
});

describe("financeiro: relatório em PDF", () => {
  it("baixa um PDF válido com todos os protocolos e respeita o período", async () => {
    const id = await criarProtocolo(5000);
    await lancar(id, { valor: 321.09, descricao: "Despesa do relatório" });
    const completo = await admin.get("/api/financeiro/relatorio.pdf");
    assert.equal(completo.status, 200);
    assert.equal(completo.cabecalhos.get("content-type"), "application/pdf");
    assert.match(completo.cabecalhos.get("content-disposition"), /^attachment; filename="relatorio-financeiro-/);
    assert.ok(completo.dados.startsWith("%PDF-"));
    const filtrado = await admin.get("/api/financeiro/relatorio.pdf?de=2020-01-01&ate=2020-01-31");
    assert.equal(filtrado.status, 200);
    assert.ok(filtrado.dados.startsWith("%PDF-"));
  });

  it("recusa período inválido no download", async () => {
    assert.equal((await admin.get("/api/financeiro/relatorio.pdf?de=2026-06-01&ate=2026-01-01")).status, 400);
  });
});
