import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import { api } from "../services/api.js";
import { Contexto } from "../services/contexto.js";
import Clientes from "./Clientes.jsx";
import Funil from "./Funil.jsx";
import Monitoramento from "./Monitoramento.jsx";

const cliente = (id, extra = {}) => ({ id, nome: `Cliente ${id}`, tipo: "pessoa fisica", documento: null, telefone: null, email: null, observacoes: "", totalDeOportunidades: 0, totalDeProcessos: 0, ...extra });
const oportunidade = (id, etapa, extra = {}) => ({ id, clienteId: 1, clienteNome: "Cliente 1", titulo: `Caso ${id}`, area: "Previdenciário", etapa, origem: null, valorEstimadoCentavos: null, responsavel: null, observacoes: "", ...extra });
const monitorado = (id, extra = {}) => ({ id, numeroCnj: "00008323520184013202", tribunal: "trf1", apelido: null, clienteId: null, clienteNome: null, processoId: null, responsavel: null, ativo: true, classe: null, orgaoJulgador: null, ultimaConsultaEm: "2026-12-06T10:00:00Z", ultimoErro: null, pendentes: 0, ...extra });

const rotas = (tabela) => vi.spyOn(api, "get").mockImplementation(async (caminho) => (caminho in tabela ? tabela[caminho] : []));
const espioes = () => ({ post: vi.spyOn(api, "post").mockResolvedValue({ id: 1, ok: true }), put: vi.spyOn(api, "put").mockResolvedValue({ id: 1 }), del: vi.spyOn(api, "del").mockResolvedValue({ ok: true }) });
const montar = (pagina) => {
  const contexto = { lista: [{ id: 9, numero: "9/2026", titulo: "Ação" }], carregar: vi.fn() };
  render(
    <Contexto.Provider value={contexto}>
      <MemoryRouter>{pagina}</MemoryRouter>
    </Contexto.Provider>
  );
};

describe("página de clientes", () => {
  it("lista os clientes formatando documento e contato, e filtra pela busca", async () => {
    rotas({ "/api/clientes": [cliente(1, { nome: "Maria Silva", documento: "52998224725", telefone: "83999991234", email: "m@x.com", totalDeOportunidades: 2 }), cliente(2, { nome: "João" })] });
    montar(<Clientes />);
    expect(await screen.findByText("Maria Silva")).toBeInTheDocument();
    expect(screen.getByText("529.982.247-25")).toBeInTheDocument();
    expect(screen.getByText("(83) 99999-1234 · m@x.com")).toBeInTheDocument();
    await userEvent.type(screen.getByRole("searchbox"), "joão");
    expect(screen.queryByText("Maria Silva")).toBeNull();
    expect(screen.getByText("João")).toBeInTheDocument();
  });

  it("explica quando não há clientes", async () => {
    rotas({ "/api/clientes": [] });
    montar(<Clientes />);
    expect(await screen.findByText("Nenhum cliente cadastrado ainda.")).toBeInTheDocument();
  });

  it("cadastra um cliente e recarrega a lista", async () => {
    rotas({ "/api/clientes": [] });
    const { post } = espioes();
    montar(<Clientes />);
    await userEvent.click(await screen.findByRole("button", { name: "Novo cliente" }));
    await userEvent.type(screen.getByLabelText("Nome *"), "Ana Paula");
    await userEvent.type(screen.getByLabelText("CPF"), "529.982.247-25");
    await userEvent.click(screen.getByRole("button", { name: "Salvar" }));
    await waitFor(() => expect(post).toHaveBeenCalledWith("/api/clientes", expect.objectContaining({ nome: "Ana Paula", documento: "529.982.247-25", tipo: "pessoa fisica" })));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("não envia sem nome e troca o rótulo do documento para pessoa jurídica", async () => {
    rotas({ "/api/clientes": [] });
    const { post } = espioes();
    montar(<Clientes />);
    await userEvent.click(await screen.findByRole("button", { name: "Novo cliente" }));
    await userEvent.selectOptions(screen.getByLabelText("Tipo"), "pessoa juridica");
    expect(screen.getByLabelText("CNPJ")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Salvar" }));
    expect(screen.getByText("Informe o nome do cliente.")).toBeInTheDocument();
    expect(post).not.toHaveBeenCalled();
  });

  it("mostra dentro da janela o erro recusado pelo servidor e mantém a janela aberta", async () => {
    rotas({ "/api/clientes": [] });
    const { post } = espioes();
    post.mockRejectedValue(new Error("Já existe um cliente com este CPF/CNPJ."));
    montar(<Clientes />);
    await userEvent.click(await screen.findByRole("button", { name: "Novo cliente" }));
    await userEvent.type(screen.getByLabelText("Nome *"), "Ana");
    await userEvent.click(screen.getByRole("button", { name: "Salvar" }));
    expect(await within(screen.getByRole("dialog")).findByRole("alert")).toHaveTextContent("Já existe um cliente com este CPF/CNPJ.");
    expect(screen.getAllByText("Já existe um cliente com este CPF/CNPJ.")).toHaveLength(1);
  });

  it("edita e exclui com confirmação", async () => {
    rotas({ "/api/clientes": [cliente(5, { nome: "Carlos" })] });
    const { put, del } = espioes();
    vi.spyOn(window, "confirm").mockReturnValue(true);
    montar(<Clientes />);
    await userEvent.click(await screen.findByRole("button", { name: "Editar" }));
    const nome = screen.getByLabelText("Nome *");
    await userEvent.clear(nome);
    await userEvent.type(nome, "Carlos Eduardo");
    await userEvent.click(screen.getByRole("button", { name: "Salvar" }));
    await waitFor(() => expect(put).toHaveBeenCalledWith("/api/clientes/5", expect.objectContaining({ nome: "Carlos Eduardo" })));
    await userEvent.click(await screen.findByRole("button", { name: "Editar" }));
    await userEvent.click(screen.getByRole("button", { name: "Excluir" }));
    await waitFor(() => expect(del).toHaveBeenCalledWith("/api/clientes/5"));
  });
});

describe("página do funil", () => {
  const ambiente = (oportunidades) => rotas({ "/api/oportunidades": oportunidades, "/api/oportunidades/opcoes": { etapas: [], areas: ["Previdenciário", "Cível"] }, "/api/clientes": [cliente(1)] });
  const coluna = (nome) => screen.getByRole("region", { name: nome });

  it("mostra as cinco etapas com as oportunidades e o total estimado", async () => {
    ambiente([oportunidade(1, "novo contato", { valorEstimadoCentavos: 150000 }), oportunidade(2, "contratado")]);
    montar(<Funil />);
    expect(await within(await screen.findByRole("region", { name: "Novo contato" })).findByText("Caso 1")).toBeInTheDocument();
    expect(within(coluna("Novo contato")).getAllByText("R$ 1.500,00").length).toBeGreaterThan(0);
    expect(within(coluna("Contratado")).getByText("Caso 2")).toBeInTheDocument();
    for (const nome of ["Em atendimento", "Proposta enviada", "Perdido"]) expect(coluna(nome)).toBeInTheDocument();
  });

  it("move a oportunidade para a próxima etapa", async () => {
    ambiente([oportunidade(1, "novo contato")]);
    const { post } = espioes();
    montar(<Funil />);
    await userEvent.click(await screen.findByRole("button", { name: 'Mover "Caso 1" para a próxima etapa' }));
    await waitFor(() => expect(post).toHaveBeenCalledWith("/api/oportunidades/1/mover", { etapa: "em atendimento" }));
    expect(screen.getByRole("button", { name: 'Mover "Caso 1" para a etapa anterior' })).toBeDisabled();
  });

  it("cria uma oportunidade já na etapa da coluna onde foi clicado em adicionar", async () => {
    ambiente([]);
    const { post } = espioes();
    montar(<Funil />);
    await screen.findByRole("region", { name: "Proposta enviada" });
    await userEvent.click(within(coluna("Proposta enviada")).getByRole("button", { name: "+ Adicionar oportunidade" }));
    await userEvent.selectOptions(screen.getByLabelText("Cliente *"), "1");
    await userEvent.type(screen.getByLabelText("Título *"), "Revisão");
    await userEvent.selectOptions(screen.getByLabelText("Área de atuação *"), "Previdenciário");
    await userEvent.type(screen.getByLabelText("Valor estimado (R$)"), "2.000,50");
    await userEvent.click(screen.getByRole("button", { name: "Salvar" }));
    await waitFor(() => expect(post).toHaveBeenCalledWith("/api/oportunidades", expect.objectContaining({ clienteId: 1, titulo: "Revisão", area: "Previdenciário", etapa: "proposta enviada", valorEstimado: "2000.50" })));
  });

  it("valida os campos obrigatórios e filtra por área", async () => {
    ambiente([oportunidade(1, "novo contato", { area: "Cível" }), oportunidade(2, "novo contato", { area: "Previdenciário" })]);
    const { post } = espioes();
    montar(<Funil />);
    await screen.findByText("Caso 1");
    await userEvent.selectOptions(screen.getByLabelText("Filtrar por área"), "Previdenciário");
    expect(screen.queryByText("Caso 1")).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Nova oportunidade" }));
    await userEvent.click(screen.getByRole("button", { name: "Salvar" }));
    expect(screen.getByText("Selecione o cliente.")).toBeInTheDocument();
    expect(post).not.toHaveBeenCalled();
  });
});

describe("página de processos monitorados", () => {
  const ambiente = (monitorados, extra = {}) => rotas({ "/api/monitoramento": monitorados, "/api/clientes": [cliente(1)], ...extra });

  it("lista os processos com a situação de cada um", async () => {
    ambiente([monitorado(1, { apelido: "Caso Maria", pendentes: 2, clienteNome: "Maria" }), monitorado(2, { numeroCnj: "00000015220184013202", ultimoErro: "O DataJud demorou demais para responder." }), monitorado(3, { ativo: false })]);
    montar(<Monitoramento />);
    expect(await screen.findByText("Caso Maria")).toBeInTheDocument();
    expect(screen.getByText("2 movimentações novas")).toBeInTheDocument();
    expect(screen.getByText("Falha na consulta")).toHaveAttribute("title", "O DataJud demorou demais para responder.");
    expect(screen.getByText("Pausado")).toBeInTheDocument();
    expect(screen.getAllByText("TRF1").length).toBe(3);
  });

  it("verifica todos e mostra o resultado", async () => {
    ambiente([monitorado(1)]);
    const { post } = espioes();
    post.mockResolvedValue({ verificados: 1, comNovidades: 1, novas: 2, falhas: 0, resultados: [{}] });
    montar(<Monitoramento />);
    await userEvent.click(await screen.findByRole("button", { name: "Verificar agora" }));
    expect(post).toHaveBeenCalledWith("/api/monitoramento/verificar");
    expect(await screen.findByRole("status")).toHaveTextContent("1 processo(s) verificado(s), 2 movimentação(ões) nova(s).");
  });

  it("mostra o erro da verificação (ex.: chave do DataJud ausente) na página", async () => {
    ambiente([monitorado(1)]);
    const { post } = espioes();
    post.mockRejectedValue(new Error("Configure DATAJUD_API_KEY no arquivo .env para consultar o DataJud."));
    montar(<Monitoramento />);
    await userEvent.click(await screen.findByRole("button", { name: "Verificar agora" }));
    expect(await screen.findByText(/DATAJUD_API_KEY/)).toBeInTheDocument();
  });

  it("cadastra um processo monitorado com cliente e responsável", async () => {
    ambiente([]);
    const { post } = espioes();
    montar(<Monitoramento />);
    await userEvent.click(await screen.findByRole("button", { name: "Monitorar processo" }));
    await userEvent.type(screen.getByLabelText("Número do processo (CNJ) *"), "0000832-35.2018.4.01.3202");
    await userEvent.selectOptions(screen.getByLabelText("Cliente"), "1");
    await userEvent.type(screen.getByLabelText(/Advogado responsável/), "Ana");
    await userEvent.click(screen.getByRole("button", { name: "Salvar" }));
    await waitFor(() => expect(post).toHaveBeenCalledWith("/api/monitoramento", expect.objectContaining({ numeroCnj: "0000832-35.2018.4.01.3202", clienteId: 1, responsavel: "Ana", processoId: null, ativo: true })));
  });

  it("mostra dentro da janela o erro de número inválido", async () => {
    ambiente([]);
    const { post } = espioes();
    post.mockRejectedValue(new Error("Número do processo inválido."));
    montar(<Monitoramento />);
    await userEvent.click(await screen.findByRole("button", { name: "Monitorar processo" }));
    await userEvent.type(screen.getByLabelText("Número do processo (CNJ) *"), "123");
    await userEvent.click(screen.getByRole("button", { name: "Salvar" }));
    expect(await within(screen.getByRole("dialog")).findByRole("alert")).toHaveTextContent("Número do processo inválido.");
  });

  it("abre as movimentações, mostra o resumo da IA e marca como revisada", async () => {
    const detalhe = {
      ...monitorado(1, { classe: "Procedimento Comum", pendentes: 1 }),
      movimentacoes: [
        { id: 10, nome: "Sentença", dataHora: "2026-12-05T13:00:00Z", grau: "G1", complementos: "", resumo: "Pedido julgado procedente.", classificacao: "sentenca", revisadaEm: null },
        { id: 11, nome: "Distribuição", dataHora: "2026-01-01T10:00:00Z", grau: "G1", complementos: "", resumo: null, classificacao: null, revisadaEm: "2026-12-01T10:00:00Z" },
      ],
    };
    ambiente([monitorado(1, { apelido: "Caso Maria", pendentes: 1 })], { "/api/monitoramento/1": detalhe });
    const { post } = espioes();
    montar(<Monitoramento />);
    await userEvent.click(await screen.findByRole("button", { name: "Movimentações" }));
    const janela = await screen.findByRole("dialog");
    expect(await within(janela).findByText("Pedido julgado procedente.")).toBeInTheDocument();
    expect(within(janela).getByText("Sentença", { selector: "span" })).toBeInTheDocument();
    expect(within(janela).getByText("Nova")).toBeInTheDocument();
    await userEvent.click(within(janela).getByRole("button", { name: "Marcar como revisada" }));
    await waitFor(() => expect(post).toHaveBeenCalledWith("/api/movimentacoes/10/revisar"));
  });

  it("exclui o processo monitorado com confirmação", async () => {
    ambiente([monitorado(4)]);
    const { del } = espioes();
    vi.spyOn(window, "confirm").mockReturnValue(true);
    montar(<Monitoramento />);
    await userEvent.click(await screen.findByRole("button", { name: "Editar" }));
    expect(screen.getByLabelText("Número do processo (CNJ) *")).toBeDisabled();
    await userEvent.click(screen.getByRole("button", { name: "Excluir" }));
    await waitFor(() => expect(del).toHaveBeenCalledWith("/api/monitoramento/4"));
  });
});
