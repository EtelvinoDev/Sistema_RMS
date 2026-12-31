import { act, renderHook, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { api } from "../services/api.js";
import { detalheFinanceiro, resumoFinanceiro } from "../testes/financeiro.js";
import { useCategoriasDeDespesa } from "./useCategoriasDeDespesa.js";
import { useFinanceiroDoProcesso } from "./useFinanceiroDoProcesso.js";
import { useResumoFinanceiro } from "./useResumoFinanceiro.js";

describe("useResumoFinanceiro", () => {
  it("carrega o resumo e deriva 'carregando' da consulta", async () => {
    const get = vi.spyOn(api, "get").mockResolvedValue(resumoFinanceiro());
    const { result } = renderHook(() => useResumoFinanceiro({ de: "", ate: "" }));
    expect(result.current.carregando).toBe(true);
    await waitFor(() => expect(result.current.carregando).toBe(false));
    expect(get).toHaveBeenCalledWith("/api/financeiro/resumo");
    expect(result.current.resumo.totais.despesas).toBe(400);
    expect(result.current.consulta).toBe("");
  });

  it("consulta de novo ao mudar o período, mantendo o resultado anterior enquanto carrega", async () => {
    const get = vi.spyOn(api, "get").mockResolvedValue(resumoFinanceiro());
    const { result, rerender } = renderHook(({ periodo }) => useResumoFinanceiro(periodo), { initialProps: { periodo: { de: "", ate: "" } } });
    await waitFor(() => expect(result.current.carregando).toBe(false));
    rerender({ periodo: { de: "2026-11-01", ate: "2026-11-30" } });
    expect(result.current.carregando).toBe(true);
    expect(result.current.resumo).not.toBeNull();
    await waitFor(() => expect(result.current.carregando).toBe(false));
    expect(get).toHaveBeenLastCalledWith("/api/financeiro/resumo?de=2026-11-01&ate=2026-11-30");
    expect(result.current.consulta).toBe("?de=2026-11-01&ate=2026-11-30");
  });

  it("expõe o erro e permite recarregar", async () => {
    const get = vi.spyOn(api, "get").mockRejectedValueOnce(new Error("offline")).mockResolvedValue(resumoFinanceiro());
    const { result } = renderHook(() => useResumoFinanceiro({ de: "", ate: "" }));
    await waitFor(() => expect(result.current.erro).toBe("offline"));
    expect(result.current.resumo).toBeNull();
    act(() => result.current.recarregar());
    await waitFor(() => expect(result.current.resumo).not.toBeNull());
    expect(get).toHaveBeenCalledTimes(2);
    expect(result.current.erro).toBe("");
  });
});

describe("useFinanceiroDoProcesso", () => {
  it("carrega o detalhe do protocolo", async () => {
    const get = vi.spyOn(api, "get").mockResolvedValue(detalheFinanceiro());
    const { result } = renderHook(() => useFinanceiroDoProcesso("1"));
    await waitFor(() => expect(result.current.detalhe).not.toBeNull());
    expect(get).toHaveBeenCalledWith("/api/processos/1/financeiro");
  });

  it("expõe o erro de carregamento", async () => {
    vi.spyOn(api, "get").mockRejectedValue(new Error("Protocolo não encontrado."));
    const { result } = renderHook(() => useFinanceiroDoProcesso("9"));
    await waitFor(() => expect(result.current.erro).toBe("Protocolo não encontrado."));
    expect(result.current.detalhe).toBeNull();
  });

  it("define o valor, cria, edita e exclui despesas, recarregando o detalhe a cada ação", async () => {
    const get = vi.spyOn(api, "get").mockResolvedValue(detalheFinanceiro());
    const put = vi.spyOn(api, "put").mockResolvedValue({ ok: true });
    const post = vi.spyOn(api, "post").mockResolvedValue({ id: 1 });
    const del = vi.spyOn(api, "del").mockResolvedValue({ ok: true });
    const { result } = renderHook(() => useFinanceiroDoProcesso("1"));
    await waitFor(() => expect(result.current.detalhe).not.toBeNull());

    let ok;
    await act(async () => (ok = await result.current.definirValorContratado(2500.5)));
    await act(async () => result.current.criarDespesa({ descricao: "N" }));
    await act(async () => result.current.editarDespesa(11, { descricao: "E" }));
    await act(async () => result.current.excluirDespesa(11));
    expect(ok).toBe(true);
    expect(put).toHaveBeenCalledWith("/api/processos/1/financeiro", { valorContratado: 2500.5 });
    expect(post).toHaveBeenCalledWith("/api/processos/1/despesas", { descricao: "N" });
    expect(put).toHaveBeenCalledWith("/api/despesas/11", { descricao: "E" });
    expect(del).toHaveBeenCalledWith("/api/despesas/11");
    expect(get).toHaveBeenCalledTimes(5);
  });

  it("devolve false e mostra o erro quando a ação falha; limpa o erro no sucesso seguinte", async () => {
    vi.spyOn(api, "get").mockResolvedValue(detalheFinanceiro());
    const post = vi.spyOn(api, "post").mockRejectedValueOnce(new Error("Informe a descrição da despesa.")).mockResolvedValue({ id: 2 });
    const { result } = renderHook(() => useFinanceiroDoProcesso("1"));
    await waitFor(() => expect(result.current.detalhe).not.toBeNull());
    let ok;
    await act(async () => (ok = await result.current.criarDespesa({})));
    expect(ok).toBe(false);
    expect(result.current.erro).toBe("Informe a descrição da despesa.");
    await act(async () => result.current.criarDespesa({ descricao: "ok" }));
    expect(result.current.erro).toBe("");
    expect(post).toHaveBeenCalledTimes(2);
  });
});

describe("useCategoriasDeDespesa", () => {
  it("carrega as categorias e ignora falha de rede", async () => {
    vi.spyOn(api, "get").mockResolvedValueOnce(["Perícia", "Outras"]);
    const { result } = renderHook(() => useCategoriasDeDespesa());
    await waitFor(() => expect(result.current).toEqual(["Perícia", "Outras"]));
    vi.spyOn(api, "get").mockRejectedValue(new Error("offline"));
    const falha = renderHook(() => useCategoriasDeDespesa());
    await act(async () => {});
    expect(falha.result.current).toEqual([]);
  });
});
