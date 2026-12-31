import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { dia, iniciarAmbiente, numeroUnico } from "./harness.js";

const PORTA = Number(process.env.E2E_PORT_TAREFAS || 4000);

let ambiente;
let admin;
before(async () => {
  ambiente = await iniciarAmbiente(PORTA);
  admin = ambiente.admin;
});
after(() => ambiente?.encerrar());

const rotulo = () => numeroUnico("TAREFA");

const criarTarefa = async (extra = {}) => {
  const r = await admin.post("/api/tarefas", { titulo: rotulo(), prazo: dia(7), responsaveis: ["Ana"], ...extra });
  assert.equal(r.status, 201, JSON.stringify(r.dados));
  return r.dados.id;
};

const buscar = async (id) => (await admin.get("/api/tarefas")).dados.find((t) => t.id === id);
const colunaDe = async (status, titulos) => (await admin.get("/api/tarefas")).dados.filter((t) => t.status === status && titulos.includes(t.titulo)).map((t) => t.titulo);

describe("tarefas: acesso e criação", () => {
  it("exige sessão em todas as rotas de tarefas", async () => {
    const anonimo = ambiente.novoCliente();
    for (const [metodo, caminho] of [["get", "/api/tarefas"], ["get", "/api/responsaveis"], ["post", "/api/tarefas"], ["post", "/api/tarefas/1/mover"], ["del", "/api/tarefas/1"], ["post", "/api/notificacoes/tarefas/1/lida"]]) {
      assert.equal((await anonimo[metodo](caminho)).status, 401, `${metodo} ${caminho}`);
    }
  });

  it("cria tarefa na coluna 'a fazer' com responsáveis e sem vínculo", async () => {
    const id = await criarTarefa({ responsaveis: [" Ana ", "Bruno", "Ana", ""], descricao: "detalhe" });
    const t = await buscar(id);
    assert.equal(t.status, "a fazer");
    assert.deepEqual(t.responsaveis, ["Ana", "Bruno"]);
    assert.equal(t.processoId, null);
    assert.equal(t.descricao, "detalhe");
    assert.equal(t.concluidaEm, null);
  });

  it("devolve todos os erros de validação de uma vez", async () => {
    const r = await admin.post("/api/tarefas", { titulo: " ", prazo: "2026-02-31", status: "feito", processoId: "abc" });
    assert.equal(r.status, 400);
    assert.equal(r.dados.erros.length, 4);
  });

  it("recusa vínculo com protocolo inexistente", async () => {
    const r = await admin.post("/api/tarefas", { titulo: rotulo(), prazo: dia(1), processoId: 99999999 });
    assert.equal(r.status, 400);
    assert.match(r.dados.erro, /protocolo vinculado não existe/);
  });

  it("vincula a um protocolo e mantém a tarefa quando o protocolo é excluído", async () => {
    const numero = numeroUnico("PROC");
    const protocolo = await admin.post("/api/processos", { numero, titulo: "P", status: "em aberto", prazo: dia(5), responsaveis: [] });
    const id = await criarTarefa({ processoId: protocolo.dados.id });
    assert.equal((await buscar(id)).processoNumero, numero);
    assert.equal((await admin.del(`/api/processos/${protocolo.dados.id}`)).status, 200);
    const depois = await buscar(id);
    assert.equal(depois.processoId, null);
    assert.equal(depois.processoNumero, null);
  });

  it("aceita criar já em outra coluna", async () => {
    const id = await criarTarefa({ status: "concluida" });
    const t = await buscar(id);
    assert.equal(t.status, "concluida");
    assert.ok(t.concluidaEm);
  });

  it("lista nomes de funcionários usados em tarefas", async () => {
    const nome = numeroUnico("Func");
    await criarTarefa({ responsaveis: [nome] });
    assert.ok((await admin.get("/api/responsaveis")).dados.includes(nome));
  });
});

describe("tarefas: edição e exclusão", () => {
  it("edita o conteúdo sem mudar coluna e permite remover o vínculo e os responsáveis", async () => {
    const id = await criarTarefa({ responsaveis: ["Ana", "Bia"] });
    const r = await admin.put(`/api/tarefas/${id}`, { titulo: "Novo título", prazo: dia(3), responsaveis: ["Carla"], processoId: null, status: "concluida" });
    assert.equal(r.status, 200);
    const t = await buscar(id);
    assert.equal(t.titulo, "Novo título");
    assert.equal(t.status, "a fazer");
    assert.deepEqual(t.responsaveis, ["Carla"]);
    await admin.put(`/api/tarefas/${id}`, { titulo: "Novo título", prazo: dia(3), responsaveis: [] });
    assert.deepEqual((await buscar(id)).responsaveis, []);
  });

  it("responde 404 para tarefa inexistente e 400 para id inválido", async () => {
    assert.equal((await admin.put("/api/tarefas/99999999", { titulo: "x", prazo: dia(1) })).status, 404);
    assert.equal((await admin.del("/api/tarefas/99999999")).status, 404);
    assert.equal((await admin.post("/api/tarefas/99999999/mover", { status: "a fazer" })).status, 404);
    assert.equal((await admin.del("/api/tarefas/abc")).status, 400);
  });

  it("exclui a tarefa", async () => {
    const id = await criarTarefa();
    assert.equal((await admin.del(`/api/tarefas/${id}`)).status, 200);
    assert.equal(await buscar(id), undefined);
  });
});

describe("tarefas: movimentação no quadro", () => {
  it("move entre colunas, respeitando a posição de destino", async () => {
    const titulos = [rotulo(), rotulo(), rotulo()];
    for (const titulo of titulos) await criarTarefa({ titulo });
    const ids = (await admin.get("/api/tarefas")).dados.filter((t) => titulos.includes(t.titulo)).map((t) => t.id);
    const [idA, idB, idC] = ids;
    assert.deepEqual(await colunaDe("a fazer", titulos), titulos);

    await admin.post(`/api/tarefas/${idC}/mover`, { status: "a fazer", posicao: 0 });
    assert.deepEqual(await colunaDe("a fazer", titulos), [titulos[2], titulos[0], titulos[1]]);

    await admin.post(`/api/tarefas/${idB}/mover`, { status: "em andamento", posicao: 0 });
    await admin.post(`/api/tarefas/${idA}/mover`, { status: "em andamento", posicao: 0 });
    assert.deepEqual(await colunaDe("em andamento", titulos), [titulos[0], titulos[1]]);
    assert.deepEqual(await colunaDe("a fazer", titulos), [titulos[2]]);
  });

  it("registra a data de conclusão ao concluir e limpa ao reabrir", async () => {
    const id = await criarTarefa();
    await admin.post(`/api/tarefas/${id}/mover`, { status: "concluida" });
    assert.ok((await buscar(id)).concluidaEm);
    await admin.post(`/api/tarefas/${id}/mover`, { status: "a fazer" });
    assert.equal((await buscar(id)).concluidaEm, null);
  });

  it("recusa status e posição inválidos", async () => {
    const id = await criarTarefa();
    assert.equal((await admin.post(`/api/tarefas/${id}/mover`, { status: "feito" })).status, 400);
    assert.equal((await admin.post(`/api/tarefas/${id}/mover`, { status: "a fazer", posicao: -1 })).status, 400);
    assert.equal((await admin.post(`/api/tarefas/${id}/mover`, {})).status, 400);
  });
});

describe("tarefas: notificações de prazo", () => {
  const daTarefa = async (id) => (await admin.get("/api/notificacoes")).dados.itens.find((i) => i.tipo === "tarefa" && i.tarefaId === id);

  it("notifica tarefa pendente vencida ou que vence hoje", async () => {
    const atrasada = await criarTarefa({ prazo: dia(-3) });
    const hoje = await criarTarefa({ prazo: dia(0) });
    assert.ok(await daTarefa(atrasada));
    assert.ok(await daTarefa(hoje));
  });

  it("não notifica prazo futuro nem tarefa concluída", async () => {
    const futura = await criarTarefa({ prazo: dia(5) });
    const concluida = await criarTarefa({ prazo: dia(-3), status: "concluida" });
    assert.equal(await daTarefa(futura), undefined);
    assert.equal(await daTarefa(concluida), undefined);
  });

  it("remove a notificação ao concluir e ela volta ao reabrir", async () => {
    const id = await criarTarefa({ prazo: dia(-1) });
    assert.ok(await daTarefa(id));
    await admin.post(`/api/tarefas/${id}/mover`, { status: "concluida" });
    assert.equal(await daTarefa(id), undefined);
    await admin.post(`/api/tarefas/${id}/mover`, { status: "em andamento" });
    assert.ok(await daTarefa(id));
  });

  it("marca como lida sem afetar notificações de protocolos", async () => {
    const protocolo = await admin.post("/api/processos", { numero: numeroUnico("P"), titulo: "P", status: "em aberto", prazo: dia(-2), responsaveis: [] });
    const id = await criarTarefa({ prazo: dia(-1) });
    const antes = (await admin.get("/api/notificacoes")).dados;
    const nTarefa = antes.itens.find((i) => i.tipo === "tarefa" && i.tarefaId === id);
    assert.equal(nTarefa.lida, false);
    assert.equal((await admin.post(`/api/notificacoes/tarefas/${nTarefa.id}/lida`)).status, 200);
    const depois = (await admin.get("/api/notificacoes")).dados;
    assert.equal(depois.itens.find((i) => i.tipo === "tarefa" && i.tarefaId === id).lida, true);
    assert.equal(depois.itens.find((i) => i.tipo === "protocolo" && i.processoId === protocolo.dados.id).lida, false);
    assert.equal(depois.naoLidas, antes.naoLidas - 1);
  });

  it("'marcar todas como lidas' também zera as de tarefas", async () => {
    await criarTarefa({ prazo: dia(-2) });
    await admin.post("/api/notificacoes/lidas");
    assert.equal((await admin.get("/api/notificacoes")).dados.naoLidas, 0);
  });

  it("gera nova notificação quando o prazo muda para outra data vencida", async () => {
    const id = await criarTarefa({ prazo: dia(-5) });
    const primeira = await daTarefa(id);
    await admin.post(`/api/notificacoes/tarefas/${primeira.id}/lida`);
    await admin.put(`/api/tarefas/${id}`, { titulo: "T", prazo: dia(-2) });
    const segunda = await daTarefa(id);
    assert.equal(segunda.lida, false);
    assert.equal(segunda.prazo, dia(-2));
  });

  it("exclui as notificações junto com a tarefa", async () => {
    const id = await criarTarefa({ prazo: dia(-1) });
    assert.ok(await daTarefa(id));
    await admin.del(`/api/tarefas/${id}`);
    assert.equal(await daTarefa(id), undefined);
  });
});
