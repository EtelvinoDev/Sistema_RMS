import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import { linhaFinanceira, resumoFinanceiro } from "../testes/financeiro.js";
import BarrasDeConsumo from "./BarrasDeConsumo.jsx";
import CartaoDeIndicador from "./CartaoDeIndicador.jsx";
import FiltroDePeriodo from "./FiltroDePeriodo.jsx";
import FormularioDeDespesa from "./FormularioDeDespesa.jsx";
import GraficoDeRosca from "./GraficoDeRosca.jsx";
import TabelaFinanceira from "./TabelaFinanceira.jsx";

const naTela = (ui) => render(<MemoryRouter>{ui}</MemoryRouter>);

describe("GraficoDeRosca", () => {
  it("desenha uma fatia por item e mostra valor e percentual na legenda", () => {
    const { container } = render(<GraficoDeRosca titulo="Despesas por categoria" itens={[{ rotulo: "Perícia", valor: 300 }, { rotulo: "Custas", valor: 100 }, { rotulo: "Zerada", valor: 0 }]} centro="75%" />);
    expect(container.querySelectorAll("path")).toHaveLength(2);
    expect(screen.getByText("R$ 300,00", { exact: false })).toBeInTheDocument();
    expect(screen.getByText("(75%)")).toBeInTheDocument();
    expect(screen.getByText("(25%)")).toBeInTheDocument();
    expect(screen.queryByText("Zerada")).toBeNull();
    expect(screen.getByRole("img")).toHaveAccessibleName(/Perícia 75%, Custas 25%/);
    expect(container.querySelector("text")).toHaveTextContent("75%");
  });

  it("um único item (100%) usa duas metades", () => {
    const { container } = render(<GraficoDeRosca titulo="T" itens={[{ rotulo: "A", valor: 10 }]} />);
    expect(container.querySelectorAll("path")).toHaveLength(2);
    expect(screen.getByText("(100%)")).toBeInTheDocument();
  });

  it("mostra mensagem quando não há dados e permite avisos", () => {
    const { rerender } = render(<GraficoDeRosca titulo="T" itens={[]} mensagemSemDados="Nenhum valor contratado informado." />);
    expect(screen.getByText("Nenhum valor contratado informado.")).toBeInTheDocument();
    rerender(<GraficoDeRosca titulo="T" itens={[{ rotulo: "A", valor: 1 }]} aviso="Despesas acima do contratado" />);
    expect(screen.getByText("Despesas acima do contratado")).toBeInTheDocument();
  });

  it("usa cinza para 'Outros' e a cor explícita quando informada", () => {
    const { container } = render(<GraficoDeRosca titulo="T" itens={[{ rotulo: "A", valor: 5, cor: "#123456" }, { rotulo: "Outros", valor: 5 }]} />);
    const cores = [...container.querySelectorAll("path")].map((p) => p.getAttribute("fill"));
    expect(cores).toEqual(["#123456", "#9aa3b2"]);
  });
});

describe("BarrasDeConsumo", () => {
  it("mostra valores, percentual e limita a barra a 100% (vermelha quando estoura)", () => {
    naTela(<BarrasDeConsumo titulo="Consumo" linhas={[linhaFinanceira({ numero: "A-1" }), linhaFinanceira({ processoId: 3, numero: "B-2", contratado: 100, despesas: 250, saldo: -150, percentualConsumido: 250 })]} />);
    expect(screen.getByRole("link", { name: "A-1" })).toHaveAttribute("href", "/financeiro/1");
    expect(screen.getByText("R$ 400,00 de R$ 1.000,00 (40%)")).toBeInTheDocument();
    const [barraA, barraB] = screen.getAllByRole("progressbar");
    expect(barraA).toHaveAttribute("aria-valuenow", "40");
    expect(barraB).toHaveAttribute("aria-valuenow", "100");
    expect(barraB.firstChild).toHaveClass("acima");
    expect(barraA.firstChild).not.toHaveClass("acima");
  });

  it("trata protocolo sem contrato e lista vazia", () => {
    const { rerender } = naTela(<BarrasDeConsumo titulo="C" linhas={[linhaFinanceira({ contratado: 0, despesas: 50, saldo: -50, percentualConsumido: null })]} />);
    expect(screen.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "100");
    rerender(<MemoryRouter><BarrasDeConsumo titulo="C" linhas={[]} /></MemoryRouter>);
    expect(screen.getByText("Sem dados no período.")).toBeInTheDocument();
  });
});

describe("CartaoDeIndicador", () => {
  it("mostra rótulo e valor com o tom pedido", () => {
    render(<CartaoDeIndicador rotulo="Saldo" valor="R$ 10,00" tom="negativo" />);
    expect(screen.getByText("R$ 10,00")).toHaveClass("negativo");
  });
});

describe("FiltroDePeriodo", () => {
  it("altera as datas e aplica os atalhos", async () => {
    const aoMudar = vi.fn();
    render(<FiltroDePeriodo periodo={{ de: "", ate: "" }} aoMudar={aoMudar} />);
    await userEvent.type(screen.getByLabelText("De"), "2026-11-01");
    expect(aoMudar).toHaveBeenLastCalledWith({ de: "2026-11-01", ate: "" });
    await userEvent.click(screen.getByRole("button", { name: "Este ano" }));
    expect(aoMudar).toHaveBeenLastCalledWith(expect.objectContaining({ de: expect.stringMatching(/^\d{4}-01-01$/), ate: expect.stringMatching(/^\d{4}-12-31$/) }));
    await userEvent.click(screen.getByRole("button", { name: "Todo o período" }));
    expect(aoMudar).toHaveBeenLastCalledWith({ de: "", ate: "" });
    await userEvent.click(screen.getByRole("button", { name: "Este mês" }));
    expect(aoMudar).toHaveBeenCalledTimes(4);
  });

  it("avisa quando as datas são inválidas", () => {
    render(<FiltroDePeriodo periodo={{ de: "2026-03-01", ate: "2026-02-01" }} aoMudar={() => {}} />);
    expect(screen.getByRole("alert")).toHaveTextContent("A data inicial não pode ser depois da data final.");
  });
});

describe("TabelaFinanceira", () => {
  const { porProcesso, totais } = resumoFinanceiro({
    porProcesso: [linhaFinanceira({ numero: "A-1", despesas: 50 }), linhaFinanceira({ processoId: 2, numero: "B-2", despesas: 900, saldo: -200, percentualConsumido: 120, participacao: 90 }), linhaFinanceira({ processoId: 3, numero: "C-3", despesas: 10, percentualConsumido: null })],
  });
  const ordemDosNumeros = () => within(screen.getAllByRole("rowgroup")[1]).getAllByRole("row").map((l) => within(l).getAllByRole("link")[0].textContent);

  it("lista todos os protocolos com links e totais, ordenando por despesas (maior primeiro)", () => {
    naTela(<TabelaFinanceira linhas={porProcesso} totais={totais} />);
    expect(ordemDosNumeros()).toEqual(["B-2", "A-1", "C-3"]);
    expect(screen.getByRole("link", { name: "B-2" })).toHaveAttribute("href", "/financeiro/2");
    expect(screen.getByText("-R$ 200,00")).toHaveClass("negativo");
    expect(screen.getByText("Total (3)")).toBeInTheDocument();
    expect(screen.getAllByText("—").length).toBeGreaterThan(0);
  });

  it("reordena ao clicar no cabeçalho, alternando a direção, e informa aria-sort", async () => {
    naTela(<TabelaFinanceira linhas={porProcesso} totais={totais} />);
    await userEvent.click(screen.getByRole("button", { name: /Protocolo/ }));
    expect(ordemDosNumeros()).toEqual(["C-3", "B-2", "A-1"]);
    await userEvent.click(screen.getByRole("button", { name: /Protocolo/ }));
    expect(ordemDosNumeros()).toEqual(["A-1", "B-2", "C-3"]);
    expect(screen.getByRole("columnheader", { name: /Protocolo/ })).toHaveAttribute("aria-sort", "ascending");
    expect(screen.getByRole("columnheader", { name: /Despesas/ })).toHaveAttribute("aria-sort", "none");
  });

  it("mostra mensagem sem protocolos", () => {
    naTela(<TabelaFinanceira linhas={[]} totais={totais} />);
    expect(screen.getByText("Nenhum protocolo cadastrado.")).toBeInTheDocument();
  });
});

describe("FormularioDeDespesa", () => {
  const categorias = ["Perícia", "Custas judiciais"];
  const montar = (extra = {}) => {
    const props = { despesa: undefined, categorias, aoSalvar: vi.fn().mockResolvedValue(true), aoFechar: vi.fn(), ...extra };
    render(<FormularioDeDespesa {...props} />);
    return props;
  };

  it("valida os campos obrigatórios sem enviar", async () => {
    const props = montar();
    await userEvent.click(screen.getByRole("button", { name: "Salvar" }));
    expect(screen.getByText("Informe a descrição da despesa.")).toBeInTheDocument();
    expect(screen.getByText("Escolha a categoria.")).toBeInTheDocument();
    expect(screen.getByText(/Informe um valor maior que zero/)).toBeInTheDocument();
    expect(props.aoSalvar).not.toHaveBeenCalled();
  });

  it("recusa valor zero ou em formato inválido", async () => {
    montar();
    await userEvent.type(screen.getByLabelText(/Descrição/), "x");
    await userEvent.selectOptions(screen.getByLabelText(/Categoria/), "Perícia");
    for (const ruim of ["0", "abc"]) {
      await userEvent.clear(screen.getByLabelText(/Valor/));
      await userEvent.type(screen.getByLabelText(/Valor/), ruim);
      await userEvent.click(screen.getByRole("button", { name: "Salvar" }));
      expect(screen.getByText(/Informe um valor maior que zero/)).toBeInTheDocument();
    }
  });

  it("envia o valor como número (aceitando formato brasileiro) e fecha ao salvar", async () => {
    const props = montar();
    await userEvent.type(screen.getByLabelText(/Descrição/), "  Perícia técnica ");
    await userEvent.selectOptions(screen.getByLabelText(/Categoria/), "Perícia");
    await userEvent.type(screen.getByLabelText(/Valor/), "1.234,56");
    await userEvent.selectOptions(screen.getByLabelText(/Situação/), "paga");
    await userEvent.click(screen.getByRole("button", { name: "Salvar" }));
    expect(props.aoSalvar).toHaveBeenCalledWith({ descricao: "Perícia técnica", categoria: "Perícia", valor: 1234.56, data: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/), situacao: "paga" });
    expect(props.aoFechar).toHaveBeenCalled();
  });

  it("não fecha quando o salvamento falha", async () => {
    const props = montar({ aoSalvar: vi.fn().mockResolvedValue(false) });
    await userEvent.type(screen.getByLabelText(/Descrição/), "x");
    await userEvent.selectOptions(screen.getByLabelText(/Categoria/), "Perícia");
    await userEvent.type(screen.getByLabelText(/Valor/), "10");
    await userEvent.click(screen.getByRole("button", { name: "Salvar" }));
    expect(props.aoFechar).not.toHaveBeenCalled();
  });

  it("ao editar, preenche os campos (valor em formato brasileiro) e fecha com Esc ou Cancelar", async () => {
    const props = montar({ despesa: { id: 5, descricao: "Antiga", categoria: "Custas judiciais", valor: 99.9, data: "2026-12-01", situacao: "paga" } });
    expect(screen.getByRole("dialog", { name: "Editar despesa" })).toBeInTheDocument();
    expect(screen.getByLabelText(/Valor/)).toHaveValue("99,90");
    expect(screen.getByLabelText(/Categoria/)).toHaveValue("Custas judiciais");
    await userEvent.keyboard("{Escape}");
    await userEvent.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(props.aoFechar).toHaveBeenCalledTimes(2);
  });
});
