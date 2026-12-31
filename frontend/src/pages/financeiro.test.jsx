import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import { api } from "../services/api.js";
import { detalheFinanceiro, linhaFinanceira, resumoFinanceiro } from "../testes/financeiro.js";
import * as arquivos from "../utils/arquivos.js";
import Financeiro from "./Financeiro.jsx";
import FinanceiroDoProcesso from "./FinanceiroDoProcesso.jsx";

const montar = (ui, rota, caminho) =>
  render(
    <MemoryRouter initialEntries={[rota]}>
      <Routes>
        <Route path={caminho} element={ui} />
        <Route path="*" element={<p>outra página</p>} />
      </Routes>
    </MemoryRouter>
  );

describe("página Financeiro", () => {
  const abrir = () => montar(<Financeiro />, "/financeiro", "/financeiro");
  const chamadasDeResumo = (get) => get.mock.calls.map(([caminho]) => caminho).filter((c) => c.startsWith("/api/financeiro/resumo"));

  it("mostra indicadores, os quatro gráficos e a tabela com todos os protocolos", async () => {
    vi.spyOn(api, "get").mockResolvedValue(resumoFinanceiro());
    abrir();
    expect(screen.getByText("Carregando...")).toBeInTheDocument();
    expect(await screen.findByText("Valor contratado")).toBeInTheDocument();
    expect(screen.getAllByText("R$ 1.000,00").length).toBeGreaterThan(0);
    expect(screen.getByText("Consumo do valor contratado").nextSibling).toHaveTextContent("40%");
    for (const titulo of ["Verba contratada: despesas x saldo", "Despesas por categoria", "Participação de cada protocolo nas despesas", "Despesas x valor contratado, por protocolo"]) {
      expect(screen.getByRole("region", { name: titulo })).toBeInTheDocument();
    }
    expect(screen.getByRole("heading", { name: "Todos os protocolos" })).toBeInTheDocument();
    expect(screen.getAllByRole("link", { name: "200/2026" }).length).toBeGreaterThan(0);
  });

  it("destaca saldo negativo e avisa quando as despesas passam do contratado", async () => {
    vi.spyOn(api, "get").mockResolvedValue(resumoFinanceiro({ totais: { contratado: 100, despesas: 250, saldo: -150, percentualConsumido: 250 }, porProcesso: [linhaFinanceira({ contratado: 100, despesas: 250, saldo: -150, percentualConsumido: 250 })] }));
    abrir();
    expect(await screen.findByText("Despesas acima do contratado em R$ 150,00")).toBeInTheDocument();
    expect(screen.getAllByText("-R$ 150,00")[0]).toHaveClass("negativo");
  });

  it("filtra por período: consulta de novo com as datas", async () => {
    const get = vi.spyOn(api, "get").mockResolvedValue(resumoFinanceiro());
    abrir();
    await screen.findByText("Valor contratado");
    await userEvent.type(screen.getByLabelText("De"), "2026-11-01");
    await userEvent.type(screen.getByLabelText("Até"), "2026-11-30");
    await waitFor(() => expect(chamadasDeResumo(get)).toContain("/api/financeiro/resumo?de=2026-11-01&ate=2026-11-30"));
  });

  it("não consulta com datas inválidas, avisa e desabilita o PDF", async () => {
    const get = vi.spyOn(api, "get").mockResolvedValue(resumoFinanceiro());
    abrir();
    await screen.findByText("Valor contratado");
    const antes = chamadasDeResumo(get).length;
    await userEvent.type(screen.getByLabelText("De"), "2026-12-31");
    await userEvent.type(screen.getByLabelText("Até"), "2026-12-01");
    expect(screen.getByText("A data inicial não pode ser depois da data final.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Baixar relatório em PDF" })).toBeDisabled();
    expect(chamadasDeResumo(get).slice(antes).filter((c) => c.includes("ate=2026-12-01"))).toEqual([]);
  });

  it("baixa o relatório em PDF respeitando o período aplicado", async () => {
    vi.spyOn(api, "get").mockResolvedValue(resumoFinanceiro());
    const blob = new Blob(["%PDF"]);
    const baixar = vi.spyOn(api, "baixar").mockResolvedValue({ blob, nome: "relatorio-financeiro-2026-12-05.pdf" });
    const salvar = vi.spyOn(arquivos, "salvarArquivo").mockImplementation(() => {});
    abrir();
    await screen.findByText("Valor contratado");
    await userEvent.click(screen.getByRole("button", { name: "Este ano" }));
    await waitFor(() => expect(screen.getByLabelText("De").value).toMatch(/-01-01$/));
    await userEvent.click(screen.getByRole("button", { name: "Baixar relatório em PDF" }));
    await waitFor(() => expect(salvar).toHaveBeenCalledWith(blob, "relatorio-financeiro-2026-12-05.pdf"));
    expect(baixar.mock.calls[0][0]).toMatch(/^\/api\/financeiro\/relatorio\.pdf\?de=\d{4}-01-01&ate=\d{4}-12-31$/);
  });

  it("mostra o erro quando o PDF falha e volta a habilitar o botão", async () => {
    vi.spyOn(api, "get").mockResolvedValue(resumoFinanceiro());
    vi.spyOn(api, "baixar").mockRejectedValue(new Error("Não foi possível conectar ao servidor."));
    abrir();
    await screen.findByText("Valor contratado");
    await userEvent.click(screen.getByRole("button", { name: "Baixar relatório em PDF" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Não foi possível conectar ao servidor.");
    expect(screen.getByRole("button", { name: "Baixar relatório em PDF" })).toBeEnabled();
  });

  it("mostra o erro de carregamento do resumo", async () => {
    vi.spyOn(api, "get").mockRejectedValue(new Error("Não foi possível conectar ao servidor."));
    abrir();
    expect(await screen.findByText("Não foi possível conectar ao servidor.")).toBeInTheDocument();
  });
});

describe("página Financeiro do protocolo", () => {
  const simular = (detalhe = detalheFinanceiro()) => {
    vi.spyOn(api, "get").mockImplementation(async (caminho) => (caminho === "/api/financeiro/categorias" ? ["Perícia", "Custas judiciais", "Outras"] : detalhe));
    return { put: vi.spyOn(api, "put").mockResolvedValue({ ok: true }), post: vi.spyOn(api, "post").mockResolvedValue({ id: 1 }), del: vi.spyOn(api, "del").mockResolvedValue({ ok: true }) };
  };
  const abrir = () => montar(<FinanceiroDoProcesso />, "/financeiro/1", "/financeiro/:id");

  it("mostra o protocolo, os indicadores, os gráficos e as despesas", async () => {
    simular();
    abrir();
    expect(await screen.findByRole("heading", { level: 1 })).toHaveTextContent("100/2026 · Ação de despejo");
    expect(screen.getByText("Saldo (contratado − despesas)").nextSibling).toHaveTextContent("R$ 600,00");
    expect(screen.getByRole("region", { name: "Despesas por categoria" })).toBeInTheDocument();
    expect(screen.getByText("Perícia técnica")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Voltar ao financeiro" })).toHaveAttribute("href", "/financeiro");
    expect(screen.getByLabelText("Valor contratado (R$)")).toHaveValue("1000,00");
  });

  it("só habilita 'Salvar valor' com valor válido e diferente do atual", async () => {
    const { put } = simular();
    abrir();
    const campo = await screen.findByLabelText("Valor contratado (R$)");
    const salvar = screen.getByRole("button", { name: "Salvar valor" });
    expect(salvar).toBeDisabled();
    await userEvent.clear(campo);
    await userEvent.type(campo, "abc");
    expect(salvar).toBeDisabled();
    expect(screen.getByText(/Informe um valor válido/)).toBeInTheDocument();
    await userEvent.clear(campo);
    await userEvent.type(campo, "2.500,50");
    await userEvent.click(salvar);
    expect(put).toHaveBeenCalledWith("/api/processos/1/financeiro", { valorContratado: 2500.5 });
  });

  it("lança uma nova despesa", async () => {
    const { post } = simular();
    abrir();
    await userEvent.click(await screen.findByRole("button", { name: "Nova despesa" }));
    const janela = within(screen.getByRole("dialog"));
    await userEvent.type(janela.getByLabelText(/Descrição/), "Cartório");
    await userEvent.selectOptions(janela.getByLabelText(/Categoria/), "Outras");
    await userEvent.type(janela.getByLabelText(/Valor/), "45,90");
    await userEvent.click(janela.getByRole("button", { name: "Salvar" }));
    await waitFor(() => expect(post).toHaveBeenCalledWith("/api/processos/1/despesas", expect.objectContaining({ descricao: "Cartório", categoria: "Outras", valor: 45.9, situacao: "pendente" })));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("edita uma despesa existente", async () => {
    const { put } = simular();
    abrir();
    const linha = (await screen.findByText("Custas iniciais")).closest("tr");
    await userEvent.click(within(linha).getByRole("button", { name: "Editar" }));
    const janela = within(screen.getByRole("dialog"));
    expect(janela.getByLabelText(/Valor/)).toHaveValue("100,00");
    await userEvent.clear(janela.getByLabelText(/Valor/));
    await userEvent.type(janela.getByLabelText(/Valor/), "120");
    await userEvent.click(janela.getByRole("button", { name: "Salvar" }));
    await waitFor(() => expect(put).toHaveBeenCalledWith("/api/despesas/12", expect.objectContaining({ valor: 120, descricao: "Custas iniciais" })));
  });

  it("alterna a situação entre paga e pendente com um clique", async () => {
    const { put } = simular();
    abrir();
    const linha = (await screen.findByText("Custas iniciais")).closest("tr");
    await userEvent.click(within(linha).getByRole("button", { name: "Pendente" }));
    expect(put).toHaveBeenCalledWith("/api/despesas/12", { descricao: "Custas iniciais", categoria: "Custas judiciais", valor: 100, data: "2026-12-02", situacao: "paga" });
    const paga = within((await screen.findByText("Perícia técnica")).closest("tr")).getByRole("button", { name: "Paga" });
    await userEvent.click(paga);
    expect(put).toHaveBeenLastCalledWith("/api/despesas/11", expect.objectContaining({ situacao: "pendente" }));
  });

  it("exclui a despesa só após a confirmação", async () => {
    const { del } = simular();
    const confirmar = vi.spyOn(window, "confirm").mockReturnValueOnce(false).mockReturnValueOnce(true);
    abrir();
    const linha = (await screen.findByText("Custas iniciais")).closest("tr");
    await userEvent.click(within(linha).getByRole("button", { name: "Excluir" }));
    expect(del).not.toHaveBeenCalled();
    await userEvent.click(within(linha).getByRole("button", { name: "Excluir" }));
    await waitFor(() => expect(del).toHaveBeenCalledWith("/api/despesas/12"));
    expect(confirmar).toHaveBeenCalledTimes(2);
  });

  it("mostra o erro do servidor e mantém a janela aberta quando o lançamento falha", async () => {
    const { post } = simular();
    post.mockRejectedValue(new Error("Categoria inválida."));
    abrir();
    await userEvent.click(await screen.findByRole("button", { name: "Nova despesa" }));
    const janela = within(screen.getByRole("dialog"));
    await userEvent.type(janela.getByLabelText(/Descrição/), "X");
    await userEvent.selectOptions(janela.getByLabelText(/Categoria/), "Outras");
    await userEvent.type(janela.getByLabelText(/Valor/), "10");
    await userEvent.click(janela.getByRole("button", { name: "Salvar" }));
    expect((await screen.findAllByText("Categoria inválida."))[0]).toBeInTheDocument();
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("mostra estados vazios e saldo negativo", async () => {
    simular(detalheFinanceiro({ despesas: [], porCategoria: [], resumo: linhaFinanceira({ despesas: 0, pagas: 0, pendentes: 0, saldo: -50, percentualConsumido: null }), valorContratado: 0 }));
    abrir();
    expect((await screen.findAllByText("Nenhuma despesa lançada.")).length).toBe(2);
    expect(screen.getByText("Nenhum valor contratado informado.")).toBeInTheDocument();
    expect(screen.getByText("Despesas acima do contratado em R$ 50,00")).toBeInTheDocument();
  });

  it("mostra o erro quando o protocolo não carrega", async () => {
    vi.spyOn(api, "get").mockRejectedValue(new Error("Protocolo não encontrado."));
    abrir();
    expect(await screen.findByText("Protocolo não encontrado.")).toBeInTheDocument();
  });
});
