import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import { api } from "../services/api.js";
import { Contexto } from "../services/contexto.js";
import { formatarDiaLocal, somarDias } from "../utils/datas.js";
import Tarefas from "./Tarefas.jsx";

const hoje = formatarDiaLocal();
const t = (id, status, posicao, extra = {}) => ({ id, titulo: `Tarefa ${id}`, descricao: "", status, posicao, prazo: somarDias(hoje, 5), processoId: null, processoNumero: null, responsaveis: [], ...extra });

const simularApi = (tarefas) => {
  const get = vi.spyOn(api, "get").mockImplementation(async (caminho) => (caminho === "/api/responsaveis" ? ["Ana", "Bia"] : tarefas));
  return { get, post: vi.spyOn(api, "post").mockResolvedValue({ id: 1, ok: true }), put: vi.spyOn(api, "put").mockResolvedValue({ id: 1 }), del: vi.spyOn(api, "del").mockResolvedValue({ ok: true }) };
};

const montar = () => {
  const contexto = { lista: [{ id: 9, numero: "9/2026", titulo: "Ação", responsaveis: [] }], carregar: vi.fn() };
  render(
    <Contexto.Provider value={contexto}>
      <MemoryRouter>
        <Tarefas />
      </MemoryRouter>
    </Contexto.Provider>
  );
  return contexto;
};
const coluna = (nome) => screen.getByRole("region", { name: nome });

describe("página de tarefas", () => {
  it("carrega o quadro, mostra as colunas e carrega os protocolos para o vínculo", async () => {
    simularApi([t(1, "a fazer", 0), t(2, "em andamento", 0), t(3, "concluida", 0)]);
    const contexto = montar();
    expect(screen.getByText("Carregando...")).toBeInTheDocument();
    expect(await within(await screen.findByRole("region", { name: "A fazer" })).findByText("Tarefa 1")).toBeInTheDocument();
    expect(within(coluna("Em andamento")).getByText("Tarefa 2")).toBeInTheDocument();
    expect(within(coluna("Concluído")).getByText("Tarefa 3")).toBeInTheDocument();
    expect(contexto.carregar).toHaveBeenCalled();
  });

  it("destaca tarefa atrasada", async () => {
    simularApi([t(1, "a fazer", 0, { prazo: somarDias(hoje, -2) })]);
    montar();
    expect(await screen.findByText(/Atrasada há 2 dias/)).toBeInTheDocument();
  });

  it("filtra por responsável e por busca", async () => {
    simularApi([t(1, "a fazer", 0, { responsaveis: ["Ana"] }), t(2, "a fazer", 1, { responsaveis: ["Bia"], titulo: "Petição inicial" })]);
    montar();
    await screen.findByText("Tarefa 1");
    await userEvent.selectOptions(screen.getByLabelText("Filtrar por responsável"), "Bia");
    expect(screen.queryByText("Tarefa 1")).toBeNull();
    expect(screen.getByText("Petição inicial")).toBeInTheDocument();
    await userEvent.selectOptions(screen.getByLabelText("Filtrar por responsável"), "");
    await userEvent.type(screen.getByRole("searchbox"), "tarefa 1");
    expect(screen.queryByText("Petição inicial")).toBeNull();
  });

  it("cria uma tarefa a partir da coluna escolhida e recarrega o quadro", async () => {
    const { post, get } = simularApi([]);
    montar();
    await userEvent.click(await within(await screen.findByRole("region", { name: "Em andamento" })).findByRole("button", { name: "+ Adicionar tarefa" }));
    await userEvent.type(screen.getByLabelText(/Título/), "Nova");
    await userEvent.type(screen.getByLabelText(/Prazo/), "2026-12-30");
    await userEvent.selectOptions(screen.getByLabelText(/Protocolo vinculado/), "9");
    await userEvent.click(screen.getByRole("button", { name: "Salvar" }));
    await waitFor(() => expect(post).toHaveBeenCalledWith("/api/tarefas", expect.objectContaining({ titulo: "Nova", status: "em andamento", processoId: 9 })));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(get.mock.calls.filter(([caminho]) => caminho === "/api/tarefas").length).toBeGreaterThanOrEqual(2);
  });

  it("o botão 'Nova tarefa' cria na primeira coluna", async () => {
    const { post } = simularApi([]);
    montar();
    await userEvent.click(await screen.findByRole("button", { name: "Nova tarefa" }));
    await userEvent.type(screen.getByLabelText(/Título/), "X");
    await userEvent.type(screen.getByLabelText(/Prazo/), "2026-12-30");
    await userEvent.click(screen.getByRole("button", { name: "Salvar" }));
    await waitFor(() => expect(post).toHaveBeenCalledWith("/api/tarefas", expect.objectContaining({ status: "a fazer" })));
  });

  it("edita uma tarefa ao clicar no cartão", async () => {
    const { put } = simularApi([t(7, "a fazer", 0)]);
    montar();
    await userEvent.click(await screen.findByText("Tarefa 7"));
    await userEvent.clear(screen.getByLabelText(/Título/));
    await userEvent.type(screen.getByLabelText(/Título/), "Editada");
    await userEvent.click(screen.getByRole("button", { name: "Salvar" }));
    await waitFor(() => expect(put).toHaveBeenCalledWith("/api/tarefas/7", expect.objectContaining({ titulo: "Editada" })));
  });

  it("mostra o erro do servidor e mantém a janela aberta quando salvar falha", async () => {
    const { post } = simularApi([]);
    post.mockRejectedValue(new Error("O protocolo vinculado não existe."));
    montar();
    await userEvent.click(await screen.findByRole("button", { name: "Nova tarefa" }));
    await userEvent.type(screen.getByLabelText(/Título/), "X");
    await userEvent.type(screen.getByLabelText(/Prazo/), "2026-12-30");
    await userEvent.click(screen.getByRole("button", { name: "Salvar" }));
    expect(await screen.findByText("O protocolo vinculado não existe.")).toBeInTheDocument();
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("exclui só depois da confirmação", async () => {
    const { del } = simularApi([t(7, "a fazer", 0)]);
    const confirmar = vi.spyOn(window, "confirm").mockReturnValueOnce(false).mockReturnValueOnce(true);
    montar();
    await userEvent.click(await screen.findByText("Tarefa 7"));
    await userEvent.click(screen.getByRole("button", { name: "Excluir" }));
    expect(del).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: "Excluir" }));
    await waitFor(() => expect(del).toHaveBeenCalledWith("/api/tarefas/7"));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(confirmar).toHaveBeenCalledTimes(2);
  });

  it("move pelas setas chamando a API com a coluna de destino", async () => {
    const { post } = simularApi([t(1, "a fazer", 0)]);
    montar();
    await userEvent.click(await screen.findByRole("button", { name: /próxima coluna/ }));
    expect(post).toHaveBeenCalledWith("/api/tarefas/1/mover", { status: "em andamento", posicao: undefined });
    expect(await within(coluna("Em andamento")).findByText("Tarefa 1")).toBeInTheDocument();
  });

  it("mostra erro de carregamento", async () => {
    vi.spyOn(api, "get").mockRejectedValue(new Error("Não foi possível conectar ao servidor."));
    montar();
    expect(await screen.findByText("Não foi possível conectar ao servidor.")).toBeInTheDocument();
  });
});

describe("pontos e comentários da tarefa", () => {
  const abrirNova = async () => {
    await userEvent.click(await screen.findByRole("button", { name: "Nova tarefa" }));
    await userEvent.type(screen.getByLabelText(/Título/), "Com pontos");
    await userEvent.type(screen.getByLabelText(/Prazo/), "2026-12-30");
  };

  it("adiciona, marca e remove pontos, e envia a lista ao salvar", async () => {
    const { post } = simularApi([]);
    montar();
    await abrirNova();
    const novo = screen.getByLabelText("Novo ponto");
    await userEvent.type(novo, "Reunir provas{Enter}");
    await userEvent.type(novo, "Protocolar petição{Enter}");
    await userEvent.type(novo, "Descartar");
    await userEvent.click(screen.getByRole("button", { name: "Adicionar" }));
    expect(screen.getByRole("dialog")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("checkbox", { name: "Reunir provas" }));
    expect(screen.getByText("1/3 concluídos")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: 'Remover ponto "Descartar"' }));
    expect(screen.getByText("1/2 concluídos")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Salvar" }));
    await waitFor(() =>
      expect(post).toHaveBeenCalledWith("/api/tarefas", expect.objectContaining({ etapas: [{ texto: "Reunir provas", concluida: true }, { texto: "Protocolar petição", concluida: false }] }))
    );
  });

  it("comentários de uma tarefa nova ficam na janela e seguem junto com o salvar", async () => {
    const { post } = simularApi([]);
    montar();
    await abrirNova();
    expect(screen.getByRole("complementary", { name: "Comentários" })).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText("Novo comentário"), "Cliente avisado");
    await userEvent.click(screen.getByRole("button", { name: "Comentar" }));
    expect(screen.getByText("Cliente avisado")).toBeInTheDocument();
    expect(post).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: "Salvar" }));
    await waitFor(() => expect(post).toHaveBeenCalledWith("/api/tarefas", expect.objectContaining({ comentarios: ["Cliente avisado"] })));
  });

  it("em tarefa existente mostra os comentários, comenta e exclui na hora pela API", async () => {
    const existente = t(7, "a fazer", 0, { etapas: [{ id: 1, texto: "Reunir provas", concluida: true }], comentarios: [{ id: 5, autor: "admin", texto: "Primeira nota", criadoEm: "2026-12-05T10:00:00.000Z" }] });
    const { post, del, put } = simularApi([existente]);
    post.mockResolvedValue({ id: 6, autor: "admin", texto: "Segunda nota", criadoEm: "2026-12-06T10:00:00.000Z" });
    vi.spyOn(window, "confirm").mockReturnValue(true);
    montar();
    expect(await screen.findByText("1/1 pontos")).toBeInTheDocument();
    expect(screen.getByText("1 comentário")).toBeInTheDocument();

    await userEvent.click(screen.getByText("Tarefa 7"));
    expect(screen.getByRole("checkbox", { name: "Reunir provas" })).toBeChecked();
    expect(screen.getByText("Primeira nota")).toBeInTheDocument();

    await userEvent.type(screen.getByLabelText("Novo comentário"), "Segunda nota");
    await userEvent.click(screen.getByRole("button", { name: "Comentar" }));
    await waitFor(() => expect(post).toHaveBeenCalledWith("/api/tarefas/7/comentarios", { texto: "Segunda nota" }));
    expect(await screen.findByText("Segunda nota")).toBeInTheDocument();
    expect(screen.getByLabelText("Novo comentário")).toHaveValue("");

    await userEvent.click(screen.getAllByRole("button", { name: "Excluir comentário de admin" })[0]);
    await waitFor(() => expect(del).toHaveBeenCalledWith("/api/tarefas/7/comentarios/5"));
    await waitFor(() => expect(screen.queryByText("Primeira nota")).toBeNull());
    expect(put).not.toHaveBeenCalled();
  });

  it("não limpa o campo nem mostra o comentário quando o servidor recusa", async () => {
    const { post } = simularApi([t(7, "a fazer", 0)]);
    post.mockRejectedValue(new Error("Escreva o comentário."));
    montar();
    await userEvent.click(await screen.findByText("Tarefa 7"));
    await userEvent.type(screen.getByLabelText("Novo comentário"), "Texto");
    await userEvent.click(screen.getByRole("button", { name: "Comentar" }));
    expect(await screen.findByText("Escreva o comentário.")).toBeInTheDocument();
    expect(screen.getByLabelText("Novo comentário")).toHaveValue("Texto");
  });

  it("mostra o erro do servidor dentro da janela (e não atrás dela) ao comentar", async () => {
    const { post } = simularApi([t(7, "a fazer", 0)]);
    post.mockRejectedValue(new Error("Rota não encontrada."));
    montar();
    await userEvent.click(await screen.findByText("Tarefa 7"));
    await userEvent.type(screen.getByLabelText("Novo comentário"), "Texto");
    await userEvent.click(screen.getByRole("button", { name: "Comentar" }));
    expect(await within(screen.getByRole("dialog")).findByRole("alert")).toHaveTextContent("Rota não encontrada.");
    expect(screen.getAllByText("Rota não encontrada.")).toHaveLength(1);
  });

  it("mostra o erro dentro da janela quando o servidor recusa salvar uma tarefa publicada", async () => {
    const { put } = simularApi([t(7, "a fazer", 0)]);
    put.mockRejectedValue(new Error("Erro inesperado."));
    montar();
    await userEvent.click(await screen.findByText("Tarefa 7"));
    await userEvent.type(screen.getByLabelText("Novo ponto"), "Reunir provas{Enter}");
    await userEvent.click(screen.getByRole("button", { name: "Salvar" }));
    expect(await within(screen.getByRole("dialog")).findByRole("alert")).toHaveTextContent("Erro inesperado.");
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("não mostra, ao abrir a janela, um erro antigo de outra ação", async () => {
    const { post } = simularApi([t(7, "a fazer", 0), t(8, "em andamento", 0)]);
    post.mockRejectedValueOnce(new Error("Falha ao mover."));
    montar();
    await screen.findByText("Tarefa 7");
    await userEvent.click(screen.getByRole("button", { name: 'Mover "Tarefa 7" para a próxima coluna' }));
    expect(await screen.findByText("Falha ao mover.")).toBeInTheDocument();
    await userEvent.click(screen.getByText("Tarefa 8"));
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.queryByText("Falha ao mover.")).toBeNull();
  });
});
