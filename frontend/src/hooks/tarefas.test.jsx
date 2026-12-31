import { act, renderHook, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { api } from "../services/api.js";
import { aoAtualizar } from "../services/eventos.js";
import { useResponsaveis } from "./useResponsaveis.js";
import { useTarefas } from "./useTarefas.js";

const tarefa = (id, status, posicao) => ({ id, titulo: `T${id}`, status, posicao, prazo: "2026-12-10", responsaveis: [] });

describe("useTarefas", () => {
  it("carrega o quadro e termina o carregamento", async () => {
    vi.spyOn(api, "get").mockResolvedValue([tarefa(1, "a fazer", 0)]);
    const { result } = renderHook(() => useTarefas());
    expect(result.current.carregando).toBe(true);
    await waitFor(() => expect(result.current.carregando).toBe(false));
    expect(result.current.tarefas).toHaveLength(1);
  });

  it("expõe o erro de carregamento", async () => {
    vi.spyOn(api, "get").mockRejectedValue(new Error("offline"));
    const { result } = renderHook(() => useTarefas());
    await waitFor(() => expect(result.current.erro).toBe("offline"));
    expect(result.current.carregando).toBe(false);
  });

  it("cria, edita e exclui recarregando o quadro e avisando o sino", async () => {
    const get = vi.spyOn(api, "get").mockResolvedValue([]);
    const post = vi.spyOn(api, "post").mockResolvedValue({ id: 5 });
    const put = vi.spyOn(api, "put").mockResolvedValue({ id: 5 });
    const del = vi.spyOn(api, "del").mockResolvedValue({ ok: true });
    const avisos = vi.fn();
    const cancelar = aoAtualizar(avisos);
    const { result } = renderHook(() => useTarefas());
    await waitFor(() => expect(result.current.carregando).toBe(false));

    let ok;
    await act(async () => (ok = await result.current.criar({ titulo: "N" })));
    await act(async () => result.current.editar(5, { titulo: "E" }));
    await act(async () => result.current.excluir(5));
    expect(ok).toBe(true);
    expect(post).toHaveBeenCalledWith("/api/tarefas", { titulo: "N" });
    expect(put).toHaveBeenCalledWith("/api/tarefas/5", { titulo: "E" });
    expect(del).toHaveBeenCalledWith("/api/tarefas/5");
    expect(get).toHaveBeenCalledTimes(4);
    expect(avisos).toHaveBeenCalledTimes(3);
    cancelar();
  });

  it("devolve false e mostra o erro quando a ação falha", async () => {
    vi.spyOn(api, "get").mockResolvedValue([]);
    vi.spyOn(api, "post").mockRejectedValue(new Error("Informe o título da tarefa."));
    const { result } = renderHook(() => useTarefas());
    await waitFor(() => expect(result.current.carregando).toBe(false));
    let ok;
    await act(async () => (ok = await result.current.criar({})));
    expect(ok).toBe(false);
    expect(result.current.erro).toBe("Informe o título da tarefa.");
  });

  it("move na tela antes da resposta e envia a posição ao servidor", async () => {
    vi.spyOn(api, "get").mockResolvedValue([tarefa(1, "a fazer", 0), tarefa(2, "a fazer", 1)]);
    let liberar;
    const post = vi.spyOn(api, "post").mockReturnValue(new Promise((ok) => (liberar = ok)));
    const { result } = renderHook(() => useTarefas());
    await waitFor(() => expect(result.current.tarefas).toHaveLength(2));

    let promessa;
    act(() => {
      promessa = result.current.mover(1, "em andamento", 0);
    });
    expect(result.current.tarefas.find((t) => t.id === 1).status).toBe("em andamento");
    expect(post).toHaveBeenCalledWith("/api/tarefas/1/mover", { status: "em andamento", posicao: 0 });
    await act(async () => {
      liberar({ ok: true });
      await promessa;
    });
  });

  it("desfaz a movimentação (recarrega) quando o servidor recusa", async () => {
    const get = vi.spyOn(api, "get").mockResolvedValue([tarefa(1, "a fazer", 0)]);
    vi.spyOn(api, "post").mockRejectedValue(new Error("Tarefa não encontrada."));
    const { result } = renderHook(() => useTarefas());
    await waitFor(() => expect(result.current.tarefas).toHaveLength(1));
    await act(async () => result.current.mover(1, "concluida", 0));
    expect(result.current.erro).toBe("Tarefa não encontrada.");
    expect(result.current.tarefas[0].status).toBe("a fazer");
    expect(get).toHaveBeenCalledTimes(2);
  });
});

describe("useResponsaveis", () => {
  it("carrega os nomes e recarrega quando a chave muda", async () => {
    const get = vi.spyOn(api, "get").mockResolvedValue(["Ana", "Bia"]);
    const { result, rerender } = renderHook(({ chave }) => useResponsaveis(chave), { initialProps: { chave: false } });
    await waitFor(() => expect(result.current).toEqual(["Ana", "Bia"]));
    rerender({ chave: true });
    await waitFor(() => expect(get).toHaveBeenCalledTimes(2));
  });

  it("ignora falha de rede (lista vazia)", async () => {
    vi.spyOn(api, "get").mockRejectedValue(new Error("offline"));
    const { result } = renderHook(() => useResponsaveis(1));
    await act(async () => {});
    expect(result.current).toEqual([]);
  });
});
