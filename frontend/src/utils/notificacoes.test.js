import { describe, expect, it } from "vitest";
import { caminhoDeLeitura, chaveDaNotificacao, destinoDaNotificacao, detalheDaNotificacao, ehDeTarefa, textoDaNotificacao } from "./notificacoes.js";

const protocolo = { id: 3, processoId: 10, numero: "10/2026", titulo: "Ação", prazo: "2026-12-03" };
const tarefa = { id: 3, tipo: "tarefa", tarefaId: 7, titulo: "Recurso", prazo: "2026-12-03" };

describe("notificações", () => {
  it("considera sem 'tipo' como protocolo", () => {
    expect(ehDeTarefa(protocolo)).toBe(false);
    expect(ehDeTarefa({ ...protocolo, tipo: "protocolo" })).toBe(false);
    expect(ehDeTarefa(tarefa)).toBe(true);
  });

  it("diferencia ids iguais de protocolo e tarefa", () => {
    expect(chaveDaNotificacao(protocolo)).not.toBe(chaveDaNotificacao(tarefa));
  });

  it("usa a rota de leitura de cada tipo", () => {
    expect(caminhoDeLeitura(protocolo)).toBe("/api/notificacoes/3/lida");
    expect(caminhoDeLeitura(tarefa)).toBe("/api/notificacoes/tarefas/3/lida");
  });

  it("leva ao protocolo ou ao quadro de tarefas", () => {
    expect(destinoDaNotificacao(protocolo)).toBe("/processos/10");
    expect(destinoDaNotificacao(tarefa)).toBe("/tarefas");
  });

  it("monta o detalhe de cada tipo", () => {
    expect(detalheDaNotificacao(protocolo)).toBe("10/2026 · Ação");
    expect(detalheDaNotificacao(tarefa)).toBe("Tarefa · Recurso");
  });

  it("descreve prazo de hoje e atraso, no singular e no plural", () => {
    expect(textoDaNotificacao(protocolo, "2026-12-03")).toBe("O prazo de entrega é hoje");
    expect(textoDaNotificacao(tarefa, "2026-12-03")).toBe("O prazo da tarefa é hoje");
    expect(textoDaNotificacao(protocolo, "2026-12-04")).toBe("Em atraso há 1 dia (prazo: 03/12/2026)");
    expect(textoDaNotificacao(tarefa, "2026-12-06")).toBe("Tarefa em atraso há 3 dias (prazo: 03/12/2026)");
  });
});
