import { beforeEach, describe, expect, it, vi } from "vitest";
import { api } from "./api.js";
import { haSessao, iniciarSessao } from "./sessao.js";

const resposta = (status, corpo) => ({ status, ok: status >= 200 && status < 300, json: async () => corpo });

describe("api", () => {
  let fetchFalso;
  beforeEach(() => {
    fetchFalso = vi.fn();
    vi.stubGlobal("fetch", fetchFalso);
  });

  it("envia JSON com o cabeçalho correto e devolve o corpo", async () => {
    fetchFalso.mockResolvedValue(resposta(201, { id: 7 }));
    await expect(api.post("/api/processos", { a: 1 })).resolves.toEqual({ id: 7 });
    expect(fetchFalso).toHaveBeenCalledWith("/api/processos", { method: "POST", headers: { "Content-Type": "application/json" }, body: '{"a":1}' });
  });

  it("não define Content-Type ao enviar FormData (o navegador define o boundary)", async () => {
    fetchFalso.mockResolvedValue(resposta(200, {}));
    const dados = new FormData();
    await api.post("/api/x", dados);
    expect(fetchFalso.mock.calls[0][1]).toEqual({ method: "POST", body: dados });
  });

  it("usa a mensagem de erro enviada pelo servidor", async () => {
    fetchFalso.mockResolvedValue(resposta(400, { erro: "Informe o título." }));
    await expect(api.put("/api/processos/1", {})).rejects.toThrow("Informe o título.");
  });

  it("usa mensagem padrão quando o corpo do erro não é JSON", async () => {
    fetchFalso.mockResolvedValue({ status: 500, ok: false, json: async () => Promise.reject(new Error("x")) });
    await expect(api.get("/api/x")).rejects.toThrow("Erro inesperado.");
  });

  it("traduz falha de rede", async () => {
    fetchFalso.mockRejectedValue(new TypeError("Failed to fetch"));
    await expect(api.get("/api/x")).rejects.toThrow("Não foi possível conectar ao servidor.");
  });

  it("encerra a sessão e vai para o login ao receber 401", async () => {
    const assign = vi.fn();
    vi.stubGlobal("location", { assign });
    iniciarSessao();
    fetchFalso.mockResolvedValue(resposta(401, { erro: "Sessão expirada." }));
    await expect(api.get("/api/processos")).rejects.toThrow("Sessão expirada.");
    expect(haSessao()).toBe(false);
    expect(assign).toHaveBeenCalledWith("/login");
  });

  it("não redireciona quando o 401 vem do próprio login", async () => {
    const assign = vi.fn();
    vi.stubGlobal("location", { assign });
    fetchFalso.mockResolvedValue(resposta(401, { erro: "Usuário ou senha inválidos." }));
    await expect(api.post("/api/login", {})).rejects.toThrow("Usuário ou senha inválidos.");
    expect(assign).not.toHaveBeenCalled();
  });

  it("suporta GET e DELETE sem corpo", async () => {
    fetchFalso.mockResolvedValue(resposta(200, { ok: true }));
    await api.get("/api/a");
    await api.del("/api/b");
    expect(fetchFalso.mock.calls.map((c) => c[1])).toEqual([{ method: "GET" }, { method: "DELETE" }]);
  });
});
