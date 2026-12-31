import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { ordenarNotificacoes } from "../../src/dominio/notificacao.js";
import { estaPendente, LIMITE_DE_COMENTARIO, LIMITE_DE_ETAPAS, normalizarTarefa, reposicionar, STATUS_DA_TAREFA, validarComentario, validarTarefa } from "../../src/dominio/tarefa.js";

const valida = { titulo: "Protocolar petição", prazo: "2026-12-20" };

describe("normalizarTarefa", () => {
  it("aplica padrões: status 'a fazer', sem vínculo, sem responsáveis", () => {
    const t = normalizarTarefa(valida);
    assert.equal(t.status, STATUS_DA_TAREFA.A_FAZER);
    assert.equal(t.processoId, null);
    assert.deepEqual([...t.responsaveis], []);
    assert.equal(t.descricao, "");
  });

  it("limpa espaços, duplicados e converte o vínculo para número", () => {
    const t = normalizarTarefa({ titulo: "  T ", prazo: "2026-01-01", processoId: "7", responsaveis: [" Ana ", "Ana", ""], descricao: "d" });
    assert.equal(t.titulo, "T");
    assert.equal(t.processoId, 7);
    assert.deepEqual([...t.responsaveis], ["Ana"]);
  });

  it("é imutável", () => {
    assert.throws(() => {
      "use strict";
      normalizarTarefa(valida).titulo = "x";
    }, TypeError);
  });
});

describe("validarTarefa", () => {
  it("aceita tarefa válida, inclusive com prazo no passado", () => {
    assert.deepEqual(validarTarefa(normalizarTarefa(valida)), []);
    assert.deepEqual(validarTarefa(normalizarTarefa({ ...valida, prazo: "1999-01-01" })), []);
  });

  it("exige título e prazo real", () => {
    assert.equal(validarTarefa(normalizarTarefa({})).length, 2);
    assert.equal(validarTarefa(normalizarTarefa({ ...valida, prazo: "2026-02-31" })).length, 1);
  });

  it("limita o tamanho do título e dos responsáveis", () => {
    assert.equal(validarTarefa(normalizarTarefa({ ...valida, titulo: "t".repeat(256) })).length, 1);
    assert.equal(validarTarefa(normalizarTarefa({ ...valida, responsaveis: ["r".repeat(101)] })).length, 1);
  });

  it("recusa status inexistente", () => {
    assert.deepEqual(validarTarefa(normalizarTarefa({ ...valida, status: "feito" })), ["Status inválido."]);
  });

  it("valida o vínculo: formato e existência", () => {
    for (const ruim of ["abc", 0, -3, 1.5]) assert.deepEqual(validarTarefa(normalizarTarefa({ ...valida, processoId: ruim })), ["Protocolo vinculado inválido."]);
    assert.deepEqual(validarTarefa(normalizarTarefa({ ...valida, processoId: 9 }), { processoExiste: false }), ["O protocolo vinculado não existe."]);
    assert.deepEqual(validarTarefa(normalizarTarefa({ ...valida, processoId: 9 }), { processoExiste: true }), []);
  });
});

describe("reposicionar", () => {
  it("insere no índice informado", () => {
    assert.deepEqual(reposicionar([1, 2, 3], 9, 1), [1, 9, 2, 3]);
    assert.deepEqual(reposicionar([1, 2, 3], 9, 0), [9, 1, 2, 3]);
  });

  it("vai para o fim quando não há índice ou ele passa do tamanho", () => {
    assert.deepEqual(reposicionar([1, 2], 9), [1, 2, 9]);
    assert.deepEqual(reposicionar([1, 2], 9, null), [1, 2, 9]);
    assert.deepEqual(reposicionar([1, 2], 9, 50), [1, 2, 9]);
    assert.deepEqual(reposicionar([1, 2], 9, -4), [9, 1, 2]);
  });

  it("move dentro da mesma coluna sem duplicar o item", () => {
    assert.deepEqual(reposicionar([1, 2, 3, 4], 1, 2), [2, 3, 1, 4]);
    assert.deepEqual(reposicionar([1, 2, 3, 4], 4, 0), [4, 1, 2, 3]);
    assert.deepEqual(reposicionar([5], 5, 0), [5]);
  });

  it("não altera a lista original", () => {
    const original = [1, 2, 3];
    reposicionar(original, 2, 0);
    assert.deepEqual(original, [1, 2, 3]);
  });
});

describe("estaPendente", () => {
  it("só tarefas concluídas deixam de ser pendentes", () => {
    assert.equal(estaPendente("a fazer"), true);
    assert.equal(estaPendente("em andamento"), true);
    assert.equal(estaPendente("concluida"), false);
  });
});

describe("ordenarNotificacoes", () => {
  const n = (id, prazo, lida = false, tipo = "protocolo") => ({ id, prazo, lida, tipo });

  it("põe as não lidas primeiro, depois prazo mais recente, depois id maior", () => {
    const ordenado = ordenarNotificacoes([n(1, "2026-12-01", true), n(2, "2026-12-01"), n(3, "2026-12-03"), n(4, "2026-12-03", false, "tarefa")]);
    assert.deepEqual(ordenado.map((x) => x.id), [4, 3, 2, 1]);
  });

  it("limita a quantidade e não altera a entrada", () => {
    const entrada = Array.from({ length: 70 }, (_, i) => n(i + 1, "2026-12-01"));
    assert.equal(ordenarNotificacoes(entrada).length, 50);
    assert.equal(ordenarNotificacoes(entrada, 3).length, 3);
    assert.equal(entrada[0].id, 1);
  });
});

describe("etapas e comentários da tarefa", () => {
  it("normaliza etapas: remove vazias, limpa espaços e converte 'concluida' em booleano", () => {
    const t = normalizarTarefa({ ...valida, etapas: [{ texto: "  Reunir provas ", concluida: 1 }, { texto: "   " }, { texto: "Protocolar" }, null] });
    assert.deepEqual(t.etapas.map((e) => ({ ...e })), [{ texto: "Reunir provas", concluida: true }, { texto: "Protocolar", concluida: false }]);
  });

  it("sem etapas nem comentários, ambos são listas vazias", () => {
    const t = normalizarTarefa(valida);
    assert.deepEqual([...t.etapas], []);
    assert.deepEqual([...t.comentarios], []);
  });

  it("recusa etapas demais ou longas demais", () => {
    const muitas = Array.from({ length: LIMITE_DE_ETAPAS + 1 }, (_, i) => ({ texto: `Etapa ${i}` }));
    assert.equal(validarTarefa(normalizarTarefa({ ...valida, etapas: muitas })).length, 1);
    assert.equal(validarTarefa(normalizarTarefa({ ...valida, etapas: [{ texto: "x".repeat(256) }] })).length, 1);
  });

  it("valida o texto do comentário", () => {
    assert.equal(validarComentario("Ok"), null);
    assert.match(validarComentario("   "), /Escreva/);
    assert.match(validarComentario("x".repeat(LIMITE_DE_COMENTARIO + 1)), /no máximo/);
  });
});
