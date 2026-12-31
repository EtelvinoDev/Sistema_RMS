import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { api } from "../services/api.js";
import { notificarAtualizacao } from "../services/eventos.js";
import { useNotificacoes } from "./useNotificacoes.js";
import { useProtocolo } from "./useProtocolo.js";

const notificacao = (extra = {}) => ({ id: 1, processoId: 9, numero: "1", titulo: "T", prazo: "2026-12-01", lida: false, ...extra });

describe("useNotificacoes", () => {
  beforeEach(() => vi.useFakeTimers({ shouldAdvanceTime: true }));
  afterEach(() => vi.useRealTimers());

  it("carrega, atualiza por intervalo e por evento", async () => {
    const get = vi.spyOn(api, "get").mockResolvedValue({ naoLidas: 1, itens: [notificacao()] });
    const { result } = renderHook(() => useNotificacoes("/inicio"));
    await waitFor(() => expect(result.current.naoLidas).toBe(1));
    expect(get).toHaveBeenCalledTimes(1);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(60_000);
    });
    expect(get).toHaveBeenCalledTimes(2);

    await act(async () => notificarAtualizacao());
    expect(get).toHaveBeenCalledTimes(3);
  });

  it("marca como lida de forma otimista e avisa o servidor", async () => {
    vi.spyOn(api, "get").mockResolvedValue({ naoLidas: 1, itens: [notificacao()] });
    const post = vi.spyOn(api, "post").mockResolvedValue({ ok: true });
    const { result } = renderHook(() => useNotificacoes("/"));
    await waitFor(() => expect(result.current.naoLidas).toBe(1));

    act(() => result.current.marcarComoLida(result.current.itens[0]));
    expect(result.current.naoLidas).toBe(0);
    expect(result.current.itens[0].lida).toBe(true);
    expect(post).toHaveBeenCalledWith("/api/notificacoes/1/lida");

    act(() => result.current.marcarComoLida(result.current.itens[0]));
    expect(post).toHaveBeenCalledTimes(1);
  });

  it("marca todas como lidas e tolera falha de rede", async () => {
    vi.spyOn(api, "get").mockResolvedValue({ naoLidas: 2, itens: [notificacao(), notificacao({ id: 2 })] });
    vi.spyOn(api, "post").mockRejectedValue(new Error("offline"));
    const { result } = renderHook(() => useNotificacoes("/"));
    await waitFor(() => expect(result.current.naoLidas).toBe(2));
    await act(async () => result.current.marcarTodasComoLidas());
    expect(result.current.naoLidas).toBe(0);
  });

  it("ignora falha ao buscar (mantém o estado vazio)", async () => {
    vi.spyOn(api, "get").mockRejectedValue(new Error("offline"));
    const { result } = renderHook(() => useNotificacoes("/"));
    await act(async () => {});
    expect(result.current.itens).toEqual([]);
  });
});

describe("useProtocolo", () => {
  it("carrega o protocolo registrando o acesso e recarrega sem registrar", async () => {
    const get = vi.spyOn(api, "get").mockResolvedValue({ id: 3, numero: "3" });
    const { result } = renderHook(() => useProtocolo("3"));
    await waitFor(() => expect(result.current.protocolo).toEqual({ id: 3, numero: "3" }));
    expect(get).toHaveBeenLastCalledWith("/api/processos/3");
    await act(async () => result.current.recarregar());
    expect(get).toHaveBeenLastCalledWith("/api/processos/3?acesso=0");
  });

  it("expõe o erro de carregamento", async () => {
    vi.spyOn(api, "get").mockRejectedValue(new Error("Protocolo não encontrado."));
    const { result } = renderHook(() => useProtocolo("9"));
    await waitFor(() => expect(result.current.erro).toBe("Protocolo não encontrado."));
    expect(result.current.protocolo).toBeNull();
  });

  it("tentar mostra o erro da ação e limpa quando ela dá certo", async () => {
    vi.spyOn(api, "get").mockResolvedValue({ id: 1 });
    const { result } = renderHook(() => useProtocolo("1"));
    await waitFor(() => expect(result.current.protocolo).not.toBeNull());
    await act(async () => result.current.tentar(async () => Promise.reject(new Error("falhou"))));
    expect(result.current.erro).toBe("falhou");
    await act(async () => result.current.tentar(async () => {}));
    expect(result.current.erro).toBe("");
  });
});
