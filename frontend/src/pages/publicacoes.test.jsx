import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import { api } from "../services/api.js";
import Publicacoes from "./Publicacoes.jsx";

const advogado = (id, extra = {}) => ({ id, nome: `Advogado ${id}`, numeroOab: "12345", ufOab: "PB", ativo: true, ultimaConsultaEm: "2026-12-06T10:00:00Z", ultimoErro: null, ...extra });
const publicacao = (id, extra = {}) => ({ id, advogadoId: 1, advogadoNome: "Advogado 1", numeroCnj: "00008323520184013202", tribunal: "trf1", orgao: "1ª Vara Federal", classe: null, tipo: "Intimação", dataDisponibilizacao: "2026-12-05", texto: "Intime-se o advogado para manifestação.", link: "https://pje.exemplo/processo", resumo: null, classificacao: null, revisadaEm: null, tarefaId: 1, ...extra });

const rotas = (tabela) => vi.spyOn(api, "get").mockImplementation(async (caminho) => (caminho in tabela ? tabela[caminho] : []));
const espioes = () => ({ post: vi.spyOn(api, "post").mockResolvedValue({ ok: true, id: 1 }), put: vi.spyOn(api, "put").mockResolvedValue({ id: 1 }), del: vi.spyOn(api, "del").mockResolvedValue({ ok: true }) });
const montar = () => render(<MemoryRouter><Publicacoes /></MemoryRouter>);
const ambiente = (advogados, publicacoes, todas = publicacoes) => rotas({ "/api/advogados": advogados, "/api/publicacoes?pendentes=1": publicacoes, "/api/publicacoes": todas });

describe("página de publicações do DJEN", () => {
  it("lista os advogados monitorados e as publicações pendentes", async () => {
    ambiente([advogado(1), advogado(2, { ativo: false }), advogado(3, { ultimoErro: "O DJEN limitou as requisições." })], [publicacao(1, { classificacao: "intimacao", resumo: "Manifestar em 15 dias." })]);
    montar();
    expect(await screen.findByText("Advogado 1", { selector: "strong" })).toBeInTheDocument();
    expect(screen.getAllByText("OAB 12345/PB")).toHaveLength(3);
    expect(screen.getByText("Pausado")).toBeInTheDocument();
    expect(screen.getByText("Falha na consulta")).toHaveAttribute("title", "O DJEN limitou as requisições.");
    expect(await screen.findByText("Processo 0000832-35.2018.4.01.3202")).toBeInTheDocument();
    expect(screen.getByText("1ª Vara Federal")).toBeInTheDocument();
    expect(screen.getByText("05/12/2026")).toBeInTheDocument();
    expect(screen.getByText("Nova")).toBeInTheDocument();
    expect(screen.getByText("Manifestar em 15 dias.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Abrir no tribunal" })).toHaveAttribute("href", "https://pje.exemplo/processo");
    expect(screen.getByRole("link", { name: "Abrir no tribunal" })).toHaveAttribute("rel", expect.stringContaining("noopener"));
    expect(screen.getByText(/O prazo não é calculado aqui/)).toBeInTheDocument();
  });

  it("não cria link quando o endereço vem com esquema perigoso", async () => {
    ambiente([advogado(1)], [publicacao(1, { link: "javascript:alert(1)" })]);
    montar();
    await screen.findByText("Processo 0000832-35.2018.4.01.3202");
    expect(screen.queryByRole("link", { name: "Abrir no tribunal" })).toBeNull();
  });

  it("mostra o texto completo, as partes e os advogados como no DJEN", async () => {
    const longo = `${"Texto da intimação. ".repeat(40)}FIM`;
    ambiente([advogado(1)], [publicacao(1, { texto: longo, meio: "Diário de Justiça Eletrônico Nacional", partes: ["MARIA SILVA"], advogados: ["JOÃO - OAB 1/PB"] })]);
    montar();
    expect(await screen.findByText(/FIM$/)).toBeInTheDocument();
    expect(screen.getByText("Diário de Justiça Eletrônico Nacional")).toBeInTheDocument();
    expect(screen.getByText("MARIA SILVA")).toBeInTheDocument();
    expect(screen.getByText("JOÃO - OAB 1/PB")).toBeInTheDocument();
  });

  it("verifica todos e mostra o resultado", async () => {
    ambiente([advogado(1)], []);
    const { post } = espioes();
    post.mockResolvedValue({ verificados: 1, novas: 2, falhas: 0, ignoradas: 0, tarefasAbertas: 1, resultados: [{}] });
    montar();
    await userEvent.click(await screen.findByRole("button", { name: "Verificar agora" }));
    expect(post).toHaveBeenCalledWith("/api/publicacoes/verificar");
    expect(await screen.findByRole("status")).toHaveTextContent("1 advogado(s) consultado(s), 2 publicação(ões) nova(s).");
  });

  it("consulta um advogado específico", async () => {
    ambiente([advogado(7)], []);
    const { post } = espioes();
    post.mockResolvedValue({ id: 7, novas: 0, ignoradas: 0, tarefasAbertas: 0, erro: null });
    montar();
    await userEvent.click(await screen.findByRole("button", { name: "Consultar" }));
    expect(post).toHaveBeenCalledWith("/api/advogados/7/verificar");
    expect(await screen.findByRole("status")).toHaveTextContent("nenhuma publicação nova.");
  });

  it("mostra o erro da verificação na página", async () => {
    ambiente([advogado(1)], []);
    const { post } = espioes();
    post.mockRejectedValue(new Error("Já existe uma verificação de publicações em andamento. Aguarde terminar."));
    montar();
    await userEvent.click(await screen.findByRole("button", { name: "Verificar agora" }));
    expect(await screen.findByText(/verificação de publicações em andamento/)).toBeInTheDocument();
  });

  it("cadastra a OAB de um advogado", async () => {
    ambiente([], []);
    const { post } = espioes();
    montar();
    await userEvent.click(await screen.findByRole("button", { name: "Monitorar OAB" }));
    await userEvent.type(screen.getByLabelText("Nome do advogado *"), "Ana Souza");
    await userEvent.type(screen.getByLabelText("Número da OAB *"), "12345");
    await userEvent.selectOptions(screen.getByLabelText("UF da OAB *"), "PB");
    await userEvent.click(screen.getByRole("button", { name: "Salvar" }));
    await waitFor(() => expect(post).toHaveBeenCalledWith("/api/advogados", { nome: "Ana Souza", numeroOab: "12345", ufOab: "PB", ativo: true }));
  });

  it("valida o formulário e mostra dentro da janela o erro do servidor", async () => {
    ambiente([], []);
    const { post } = espioes();
    post.mockRejectedValue(new Error("Esta OAB já está sendo monitorada."));
    montar();
    await userEvent.click(await screen.findByRole("button", { name: "Monitorar OAB" }));
    await userEvent.click(screen.getByRole("button", { name: "Salvar" }));
    expect(screen.getByText("Informe o nome do advogado.")).toBeInTheDocument();
    expect(post).not.toHaveBeenCalled();
    await userEvent.type(screen.getByLabelText("Nome do advogado *"), "Ana");
    await userEvent.type(screen.getByLabelText("Número da OAB *"), "1");
    await userEvent.selectOptions(screen.getByLabelText("UF da OAB *"), "PB");
    await userEvent.click(screen.getByRole("button", { name: "Salvar" }));
    expect(await within(screen.getByRole("dialog")).findByRole("alert")).toHaveTextContent("Esta OAB já está sendo monitorada.");
  });

  it("edita e exclui o advogado com confirmação", async () => {
    ambiente([advogado(4)], []);
    const { put, del } = espioes();
    vi.spyOn(window, "confirm").mockReturnValue(true);
    montar();
    await userEvent.click(await screen.findByRole("button", { name: "Editar" }));
    await userEvent.click(screen.getByLabelText("Monitoramento ativo"));
    await userEvent.click(screen.getByRole("button", { name: "Salvar" }));
    await waitFor(() => expect(put).toHaveBeenCalledWith("/api/advogados/4", { nome: "Advogado 4", numeroOab: "12345", ufOab: "PB", ativo: false }));
    await userEvent.click(await screen.findByRole("button", { name: "Editar" }));
    await userEvent.click(screen.getByRole("button", { name: "Excluir" }));
    await waitFor(() => expect(del).toHaveBeenCalledWith("/api/advogados/4"));
  });

  it("marca como revisada, revisa todas e troca o filtro para todas", async () => {
    const lerGet = ambiente([advogado(1)], [publicacao(1), publicacao(2)], [publicacao(1), publicacao(2), publicacao(3, { revisadaEm: "2026-12-06T10:00:00Z" })]);
    const { post } = espioes();
    montar();
    const [primeira] = await screen.findAllByRole("button", { name: "Marcar como revisada" });
    await userEvent.click(primeira);
    await waitFor(() => expect(post).toHaveBeenCalledWith("/api/publicacoes/1/revisar"));
    await userEvent.click(screen.getByRole("button", { name: "Marcar todas como revisadas" }));
    await waitFor(() => expect(post).toHaveBeenCalledWith("/api/publicacoes/revisar-todas"));
    await userEvent.selectOptions(screen.getByLabelText("Filtro das publicações"), "todas");
    await waitFor(() => expect(lerGet).toHaveBeenCalledWith("/api/publicacoes"));
  });

  it("explica quando não há OAB nem publicação", async () => {
    ambiente([], []);
    montar();
    expect(await screen.findByText("Nenhuma OAB monitorada ainda.")).toBeInTheDocument();
    expect(screen.getByText("Nenhuma publicação pendente.")).toBeInTheDocument();
  });
});
