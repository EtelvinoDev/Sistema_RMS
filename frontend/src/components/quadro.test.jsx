import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import CartaoDeTarefa from "./CartaoDeTarefa.jsx";
import FormularioDeTarefa from "./FormularioDeTarefa.jsx";
import QuadroDeTarefas from "./QuadroDeTarefas.jsx";

const HOJE = "2026-12-05";
const t = (id, status, posicao, extra = {}) => ({ id, titulo: `Tarefa ${id}`, descricao: "", status, posicao, prazo: "2026-12-20", processoId: null, processoNumero: null, responsaveis: [], ...extra });
const naTela = (ui) => render(<MemoryRouter>{ui}</MemoryRouter>);
const dataTransfer = () => ({ setData: vi.fn(), getData: vi.fn() });

describe("CartaoDeTarefa", () => {
  const propsBase = { hoje: HOJE, arrastando: false, aoAbrir: vi.fn(), aoMover: vi.fn(), aoComecarArrasto: vi.fn(), aoTerminarArrasto: vi.fn(), aoSoltarSobre: vi.fn() };

  it("mostra título, situação do prazo, etiquetas e link do protocolo", () => {
    naTela(<CartaoDeTarefa {...propsBase} tarefa={t(1, "a fazer", 0, { prazo: "2026-12-03", responsaveis: ["Ana"], processoId: 9, processoNumero: "9/2026" })} />);
    expect(screen.getByText("Tarefa 1")).toBeInTheDocument();
    expect(screen.getByText(/Atrasada há 2 dias · 03\/12\/2026/)).toHaveClass("atrasada");
    expect(screen.getByText("Ana")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Protocolo 9/2026" })).toHaveAttribute("href", "/processos/9");
  });

  it("tarefa concluída não aparece como atrasada", () => {
    naTela(<CartaoDeTarefa {...propsBase} tarefa={t(1, "concluida", 0, { prazo: "2020-01-01" })} />);
    expect(screen.getByText(/Concluída/)).toHaveClass("concluida");
    expect(screen.queryByText(/Atrasada/)).toBeNull();
  });

  it("desabilita a seta que não tem coluna e move para a vizinha", async () => {
    const aoMover = vi.fn();
    naTela(<CartaoDeTarefa {...propsBase} aoMover={aoMover} tarefa={t(1, "a fazer", 0)} />);
    expect(screen.getByRole("button", { name: /coluna anterior/ })).toBeDisabled();
    await userEvent.click(screen.getByRole("button", { name: /próxima coluna/ }));
    expect(aoMover).toHaveBeenCalledWith("em andamento");
  });

  it("abre ao clicar no título", async () => {
    const aoAbrir = vi.fn();
    naTela(<CartaoDeTarefa {...propsBase} aoAbrir={aoAbrir} tarefa={t(1, "a fazer", 0)} />);
    await userEvent.click(screen.getByText("Tarefa 1"));
    expect(aoAbrir).toHaveBeenCalled();
  });
});

describe("QuadroDeTarefas", () => {
  const tarefas = [t(1, "a fazer", 0), t(2, "a fazer", 1), t(3, "em andamento", 0), t(4, "concluida", 0)];
  const montar = (extra = {}) => {
    const props = { tarefas, hoje: HOJE, aoAbrir: vi.fn(), aoAdicionar: vi.fn(), aoMover: vi.fn(), ...extra };
    naTela(<QuadroDeTarefas {...props} />);
    return props;
  };
  const coluna = (nome) => screen.getByRole("region", { name: nome });

  it("mostra as três colunas fixas com a contagem de cada uma", () => {
    montar();
    expect(screen.getAllByRole("region").map((c) => c.getAttribute("aria-label"))).toEqual(["A fazer", "Em andamento", "Concluído"]);
    expect(within(coluna("A fazer")).getByLabelText("2 tarefas")).toBeInTheDocument();
    expect(within(coluna("Concluído")).getByText("Tarefa 4")).toBeInTheDocument();
  });

  it("arrastar e soltar no espaço da coluna move para o fim dela", () => {
    const { aoMover } = montar();
    fireEvent.dragStart(screen.getByText("Tarefa 1").closest("li"), { dataTransfer: dataTransfer() });
    fireEvent.drop(coluna("Em andamento"));
    expect(aoMover).toHaveBeenCalledWith(1, "em andamento", undefined);
  });

  it("soltar sobre um cartão usa a posição dele (e não dispara o drop da coluna)", () => {
    const { aoMover } = montar();
    fireEvent.dragStart(screen.getByText("Tarefa 4").closest("li"), { dataTransfer: dataTransfer() });
    fireEvent.drop(screen.getByText("Tarefa 2").closest("li"));
    expect(aoMover).toHaveBeenCalledTimes(1);
    expect(aoMover).toHaveBeenCalledWith(4, "a fazer", 1);
  });

  it("soltar sem arrasto em andamento não faz nada, e o fim do arrasto limpa o estado", () => {
    const { aoMover } = montar();
    fireEvent.drop(coluna("A fazer"));
    fireEvent.dragStart(screen.getByText("Tarefa 1").closest("li"), { dataTransfer: dataTransfer() });
    fireEvent.dragEnd(screen.getByText("Tarefa 1").closest("li"));
    fireEvent.drop(coluna("Concluído"));
    expect(aoMover).not.toHaveBeenCalled();
  });

  it("marca o cartão arrastado visualmente", () => {
    montar();
    const cartao = screen.getByText("Tarefa 1").closest("li");
    fireEvent.dragStart(cartao, { dataTransfer: dataTransfer() });
    expect(cartao).toHaveClass("arrastando");
  });

  it("move pelas setas e adiciona na coluna escolhida", async () => {
    const { aoMover, aoAdicionar } = montar();
    await userEvent.click(within(coluna("Em andamento")).getByRole("button", { name: /próxima coluna/ }));
    expect(aoMover).toHaveBeenCalledWith(3, "concluida");
    await userEvent.click(within(coluna("Em andamento")).getByRole("button", { name: "+ Adicionar tarefa" }));
    expect(aoAdicionar).toHaveBeenCalledWith("em andamento");
  });
});

describe("FormularioDeTarefa", () => {
  const protocolos = [{ id: 9, numero: "9/2026", titulo: "Ação" }];
  const montar = (extra = {}) => {
    const props = { tarefa: undefined, statusInicial: "em andamento", protocolos, sugestoes: ["Ana"], aoSalvar: vi.fn().mockResolvedValue(true), aoExcluir: vi.fn(), aoFechar: vi.fn(), ...extra };
    render(<FormularioDeTarefa {...props} />);
    return props;
  };

  it("valida título e prazo sem enviar", async () => {
    const props = montar();
    await userEvent.click(screen.getByRole("button", { name: "Salvar" }));
    expect(screen.getByText("Informe o título da tarefa.")).toBeInTheDocument();
    expect(screen.getByText("Informe o prazo da tarefa.")).toBeInTheDocument();
    expect(props.aoSalvar).not.toHaveBeenCalled();
  });

  it("cria na coluna escolhida, com protocolo e responsáveis, e fecha ao salvar", async () => {
    const props = montar();
    await userEvent.type(screen.getByLabelText(/Título/), "  Redigir recurso ");
    await userEvent.type(screen.getByLabelText(/Prazo/), "2026-12-20");
    await userEvent.selectOptions(screen.getByLabelText(/Protocolo vinculado/), "9");
    await userEvent.click(screen.getByRole("button", { name: "+ Adicionar" }));
    await userEvent.type(screen.getByPlaceholderText("Nome"), "Ana{Enter}");
    await userEvent.click(screen.getByRole("button", { name: "Salvar" }));
    expect(props.aoSalvar).toHaveBeenCalledWith({ titulo: "Redigir recurso", descricao: "", prazo: "2026-12-20", status: "em andamento", processoId: 9, responsaveis: ["Ana"], etapas: [], comentarios: [] });
    expect(props.aoFechar).toHaveBeenCalled();
  });

  it("não fecha quando o salvamento falha", async () => {
    const props = montar({ aoSalvar: vi.fn().mockResolvedValue(false) });
    await userEvent.type(screen.getByLabelText(/Título/), "T");
    await userEvent.type(screen.getByLabelText(/Prazo/), "2026-12-20");
    await userEvent.click(screen.getByRole("button", { name: "Salvar" }));
    expect(props.aoFechar).not.toHaveBeenCalled();
  });

  it("ao editar, preenche os campos e oferece excluir", async () => {
    const tarefa = t(5, "a fazer", 0, { descricao: "detalhe", processoId: 9, responsaveis: ["Ana"], etapas: [], comentarios: [] });
    const props = montar({ tarefa });
    expect(screen.getByRole("dialog", { name: "Editar tarefa" })).toBeInTheDocument();
    expect(screen.getByLabelText(/Título/)).toHaveValue("Tarefa 5");
    expect(screen.getByLabelText(/Protocolo vinculado/)).toHaveValue("9");
    await userEvent.click(screen.getByRole("button", { name: "Excluir" }));
    expect(props.aoExcluir).toHaveBeenCalledWith(tarefa);
  });

  it("não oferece excluir em tarefa nova", () => {
    montar();
    expect(screen.queryByRole("button", { name: "Excluir" })).toBeNull();
  });

  it("fecha com Esc, com Cancelar e ao clicar fora, mas não ao clicar dentro", async () => {
    const props = montar();
    await userEvent.keyboard("{Escape}");
    await userEvent.click(screen.getByRole("button", { name: "Cancelar" }));
    fireEvent.mouseDown(screen.getByRole("dialog"));
    expect(props.aoFechar).toHaveBeenCalledTimes(2);
    fireEvent.mouseDown(screen.getByRole("dialog").parentElement);
    expect(props.aoFechar).toHaveBeenCalledTimes(3);
  });
});
