import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import { protocolo } from "../testes/fabricas.js";
import { api } from "../services/api.js";
import { AcessoContexto } from "../services/acesso.js";
import { Contexto } from "../services/contexto.js";
import { haSessao } from "../services/sessao.js";
import Inicio from "./Inicio.jsx";
import Login from "./Login.jsx";
import Processo from "./Processo.jsx";
import ProtocoloForm from "./ProtocoloForm.jsx";
import Processos from "./Processos.jsx";

const comContexto = (ui, { lista = [], rota = "/", caminho = "/", extra = {} } = {}) => {
  const valor = { lista, carregando: false, erro: "", carregar: vi.fn(), salvar: vi.fn().mockResolvedValue(42), remover: vi.fn().mockResolvedValue(), buscar: (id) => lista.find((p) => p.id === Number(id)), ...extra };
  render(
    <Contexto.Provider value={valor}>
      <MemoryRouter initialEntries={[rota]}>
        <Routes>
          <Route path={caminho} element={ui} />
          <Route path="*" element={<p>outra página</p>} />
        </Routes>
      </MemoryRouter>
    </Contexto.Provider>
  );
  return valor;
};

describe("Login", () => {
  it("entra, guarda a sessão e vai para a página inicial", async () => {
    const post = vi.spyOn(api, "post").mockResolvedValue({ usuario: "admin" });
    comContexto(<Login />, { caminho: "/login", rota: "/login" });
    await userEvent.type(screen.getByLabelText("Usuário"), "admin");
    await userEvent.type(screen.getByLabelText("Senha"), "segredo{Enter}");
    expect(post).toHaveBeenCalledWith("/api/login", { usuario: "admin", senha: "segredo" });
    await screen.findByText("outra página");
    expect(haSessao()).toBe(true);
  });

  it("mostra o erro do servidor e não cria sessão", async () => {
    vi.spyOn(api, "post").mockRejectedValue(new Error("Usuário ou senha inválidos."));
    comContexto(<Login />, { caminho: "/login", rota: "/login" });
    await userEvent.click(screen.getByRole("button", { name: "Entrar" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Usuário ou senha inválidos.");
    expect(haSessao()).toBe(false);
  });

  it("alterna a visibilidade da senha", async () => {
    comContexto(<Login />, { caminho: "/login", rota: "/login" });
    expect(screen.getByLabelText("Senha")).toHaveAttribute("type", "password");
    await userEvent.click(screen.getByRole("button", { name: "Mostrar" }));
    expect(screen.getByLabelText("Senha")).toHaveAttribute("type", "text");
  });
});

describe("Inicio", () => {
  it("mostra os totais por status", () => {
    comContexto(<Inicio />, { lista: [protocolo({ id: 1 }), protocolo({ id: 2, numero: "2", status: "arquivado" })] });
    const resumo = within(document.querySelector(".resumo"));
    expect(resumo.getByText("Total").previousSibling).toHaveTextContent("2");
    expect(resumo.getByText("arquivado").previousSibling).toHaveTextContent("1");
    expect(resumo.getByText("deferido").previousSibling).toHaveTextContent("0");
  });
});

describe("Processos", () => {
  const lista = [protocolo({ id: 1, numero: "A-1", titulo: "Usucapião" }), protocolo({ id: 2, numero: "B-2", titulo: "Divórcio", status: "arquivado" })];

  it("filtra a tabela pela busca e pelo status", async () => {
    comContexto(<Processos />, { lista });
    expect(screen.getAllByRole("row")).toHaveLength(3);
    await userEvent.type(screen.getByRole("searchbox"), "divór");
    expect(screen.queryByText("Usucapião")).toBeNull();
    expect(screen.getByText("Divórcio")).toBeInTheDocument();
    await userEvent.clear(screen.getByRole("searchbox"));
    await userEvent.selectOptions(screen.getByDisplayValue("Todos os status"), "em aberto");
    expect(screen.queryByText("Divórcio")).toBeNull();
  });
});

describe("ProtocoloForm", () => {
  it("mostra erros de validação sem enviar", async () => {
    const ctx = comContexto(<ProtocoloForm />, { caminho: "/processos/novo", rota: "/processos/novo" });
    await userEvent.click(screen.getByRole("button", { name: "Salvar" }));
    expect(screen.getByText("Informe o número do protocolo.")).toBeInTheDocument();
    expect(ctx.salvar).not.toHaveBeenCalled();
  });

  it("salva protocolo válido e navega para ele", async () => {
    const ctx = comContexto(<ProtocoloForm />, { caminho: "/processos/novo", rota: "/processos/novo" });
    await userEvent.type(screen.getByLabelText(/Número do protocolo/), " 7/2026 ");
    await userEvent.type(screen.getByLabelText(/Título/), "Ação");
    await userEvent.type(screen.getByLabelText(/Prazo de entrega/), "2026-12-30");
    await userEvent.click(screen.getByRole("button", { name: "Salvar" }));
    await waitFor(() => expect(ctx.salvar).toHaveBeenCalled());
    expect(ctx.salvar.mock.calls[0][0]).toMatchObject({ numero: "7/2026", titulo: "Ação", prazo: "2026-12-30", status: "em aberto" });
    await screen.findByText("outra página");
  });

  it("mostra erro de servidor retornado ao salvar", async () => {
    comContexto(<ProtocoloForm />, { caminho: "/processos/novo", rota: "/processos/novo", extra: { salvar: vi.fn().mockRejectedValue(new Error("Falha no servidor")) } });
    await userEvent.type(screen.getByLabelText(/Número do protocolo/), "1");
    await userEvent.type(screen.getByLabelText(/Título/), "T");
    await userEvent.type(screen.getByLabelText(/Prazo de entrega/), "2026-12-30");
    await userEvent.click(screen.getByRole("button", { name: "Salvar" }));
    expect(await screen.findByText("Falha no servidor")).toBeInTheDocument();
  });

  it("avisa quando o protocolo a editar não existe", () => {
    comContexto(<ProtocoloForm />, { caminho: "/processos/:id/editar", rota: "/processos/99/editar" });
    expect(screen.getByText("Protocolo não encontrado.")).toBeInTheDocument();
  });

  it("preenche os campos ao editar", () => {
    comContexto(<ProtocoloForm />, { lista: [protocolo({ id: 4, numero: "44/2026" })], caminho: "/processos/:id/editar", rota: "/processos/4/editar" });
    expect(screen.getByLabelText(/Número do protocolo/)).toHaveValue("44/2026");
  });
});

describe("Processo", () => {
  const detalhe = (extra) => ({ ...protocolo({ id: 8, numero: "88/2026" }), documentos: [], historico: [{ acao: "Criação", campos: "Protocolo criado", dataHora: "2026-12-01T10:00:00Z" }], ...extra });

  it("mostra o protocolo com informações, documentos e histórico", async () => {
    vi.spyOn(api, "get").mockResolvedValue(detalhe());
    comContexto(<Processo />, { caminho: "/processos/:id", rota: "/processos/8" });
    expect(await screen.findByRole("heading", { level: 1 })).toHaveTextContent("88/2026 · Ação de teste");
    expect(screen.getByText("Nenhum documento anexado.")).toBeInTheDocument();
    expect(screen.getByText("Protocolo criado", { exact: false })).toBeInTheDocument();
  });

  it("oferece o atalho para o financeiro do protocolo a quem tem o segmento Financeiro", async () => {
    vi.spyOn(api, "get").mockResolvedValue(detalhe());
    const acesso = { login: "ana", administrador: false, segmentos: ["protocolos", "financeiro"] };
    comContexto(<AcessoContexto.Provider value={{ acesso }}><Processo /></AcessoContexto.Provider>, { caminho: "/processos/:id", rota: "/processos/8" });
    expect(await screen.findByRole("link", { name: "Financeiro" })).toHaveAttribute("href", "/financeiro/8");
  });

  it("esconde o atalho do financeiro de quem não tem o segmento Financeiro", async () => {
    vi.spyOn(api, "get").mockResolvedValue(detalhe());
    const acesso = { login: "ana", administrador: false, segmentos: ["protocolos"] };
    comContexto(<AcessoContexto.Provider value={{ acesso }}><Processo /></AcessoContexto.Provider>, { caminho: "/processos/:id", rota: "/processos/8" });
    await screen.findByRole("heading", { level: 1 });
    expect(screen.queryByRole("link", { name: "Financeiro" })).toBeNull();
    expect(screen.getByRole("link", { name: "Editar" })).toBeInTheDocument();
  });

  it("só oferece arquivar/encerrar para protocolos em aberto", async () => {
    vi.spyOn(api, "get").mockResolvedValue(detalhe({ status: "arquivado" }));
    comContexto(<Processo />, { caminho: "/processos/:id", rota: "/processos/8" });
    await screen.findByRole("heading", { level: 1 });
    expect(screen.queryByRole("button", { name: "Arquivar" })).toBeNull();
    expect(screen.queryByRole("button", { name: /Encerrar/ })).toBeNull();
  });

  it("arquiva após confirmação e recarrega sem contar acesso", async () => {
    const get = vi.spyOn(api, "get").mockResolvedValue(detalhe());
    const post = vi.spyOn(api, "post").mockResolvedValue({ ok: true });
    vi.spyOn(window, "confirm").mockReturnValue(true);
    comContexto(<Processo />, { caminho: "/processos/:id", rota: "/processos/8" });
    await userEvent.click(await screen.findByRole("button", { name: "Arquivar" }));
    expect(post).toHaveBeenCalledWith("/api/processos/8/status", { status: "arquivado" });
    await waitFor(() => expect(get).toHaveBeenLastCalledWith("/api/processos/8?acesso=0"));
  });

  it("não faz nada quando a confirmação é negada", async () => {
    vi.spyOn(api, "get").mockResolvedValue(detalhe());
    const post = vi.spyOn(api, "post");
    vi.spyOn(window, "confirm").mockReturnValue(false);
    const ctx = comContexto(<Processo />, { caminho: "/processos/:id", rota: "/processos/8" });
    await userEvent.click(await screen.findByRole("button", { name: "Excluir" }));
    expect(ctx.remover).not.toHaveBeenCalled();
    expect(post).not.toHaveBeenCalled();
  });

  it("exclui após confirmação e volta para a lista", async () => {
    vi.spyOn(api, "get").mockResolvedValue(detalhe());
    vi.spyOn(window, "confirm").mockReturnValue(true);
    const ctx = comContexto(<Processo />, { caminho: "/processos/:id", rota: "/processos/8" });
    await userEvent.click(await screen.findByRole("button", { name: "Excluir" }));
    expect(ctx.remover).toHaveBeenCalledWith(8);
    await screen.findByText("outra página");
  });

  it("mostra o erro do servidor ao falhar uma ação", async () => {
    vi.spyOn(api, "get").mockResolvedValue(detalhe());
    vi.spyOn(api, "post").mockRejectedValue(new Error("Só é possível arquivar ou encerrar protocolos em aberto."));
    vi.spyOn(window, "confirm").mockReturnValue(true);
    comContexto(<Processo />, { caminho: "/processos/:id", rota: "/processos/8" });
    await userEvent.click(await screen.findByRole("button", { name: /Encerrar/ }));
    expect(await screen.findByText(/Só é possível arquivar/)).toBeInTheDocument();
  });

  it("anexa e remove documentos", async () => {
    const doc = { id: 5, nome: "a.pdf", tipo: "application/pdf", incluidoEm: "2026-12-01T10:00:00Z" };
    const get = vi.spyOn(api, "get").mockResolvedValue(detalhe({ documentos: [doc] }));
    const post = vi.spyOn(api, "post").mockResolvedValue({ ok: true });
    const del = vi.spyOn(api, "del").mockResolvedValue({ ok: true });
    vi.spyOn(window, "confirm").mockReturnValue(true);
    const { container } = { container: document };
    comContexto(<Processo />, { caminho: "/processos/:id", rota: "/processos/8" });
    await userEvent.click(await screen.findByRole("button", { name: "Remover" }));
    expect(del).toHaveBeenCalledWith("/api/documentos/5");
    await userEvent.upload(container.querySelector("input[type=file]"), new File(["x"], "b.txt"));
    expect(post).toHaveBeenCalledWith("/api/processos/8/documentos", expect.any(FormData));
    await waitFor(() => expect(get.mock.calls.length).toBeGreaterThan(2));
  });

  it("mostra o erro quando o protocolo não carrega", async () => {
    vi.spyOn(api, "get").mockRejectedValue(new Error("Protocolo não encontrado."));
    comContexto(<Processo />, { caminho: "/processos/:id", rota: "/processos/8" });
    expect(await screen.findByText("Protocolo não encontrado.")).toBeInTheDocument();
  });
});
