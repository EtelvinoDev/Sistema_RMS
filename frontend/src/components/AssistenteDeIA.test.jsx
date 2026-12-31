import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { api } from "../services/api.js";
import AssistenteDeIA from "./AssistenteDeIA.jsx";

const proposta = (extra = {}) => ({ id: "p1", tipo: "criar_tarefa", rotulo: "Criar tarefa: Ligar para o cliente", dados: { titulo: "Ligar para o cliente", prazo: "2026-12-20", responsaveis: ["Ana"], descricao: "" }, ...extra });

const montar = (rota = "/tarefas") => render(<MemoryRouter initialEntries={[rota]}><AssistenteDeIA /></MemoryRouter>);
const abrir = async (status = { disponivel: true, modelo: "m", provedor: "anthropic" }) => {
  vi.spyOn(api, "get").mockResolvedValue(status);
  montar();
  await userEvent.click(screen.getByRole("button", { name: "Abrir o assistente de IA" }));
  await screen.findByRole("dialog", { name: "Assistente de IA" });
};
const conversar = (r) => vi.spyOn(api, "post").mockImplementation(async (caminho) => {
  if (caminho === "/api/agente/conversar") return typeof r === "function" ? r() : r;
  return { tipo: "criar_tarefa", id: 55 };
});
const perguntar = async (texto) => {
  await userEvent.type(screen.getByLabelText("Mensagem para o assistente"), `${texto}{Enter}`);
};

afterEach(() => vi.restoreAllMocks());

describe("assistente de IA", () => {
  it("fica fechado por padrão e abre com o aviso de privacidade e as sugestões", async () => {
    await abrir();
    expect(screen.getByText(/os dados consultados são enviados à Anthropic/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "O que está atrasado?" })).toBeInTheDocument();
    expect(api.get).toHaveBeenCalledWith("/api/agente/status");
    await userEvent.click(screen.getByRole("button", { name: "Fechar o assistente" }));
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("mostra para qual provedor os dados vão, conforme o servidor está configurado", async () => {
    await abrir({ disponivel: true, modelo: "gemini-3.5-flash", provedor: "gemini" });
    expect(screen.getByText(/os dados consultados são enviados ao Google \(Gemini\)/)).toBeInTheDocument();
    expect(screen.queryByText(/Anthropic/)).toBeNull();
  });

  it("antes de saber o provedor, usa um aviso genérico", async () => {
    vi.spyOn(api, "get").mockReturnValue(new Promise(() => {}));
    montar();
    await userEvent.click(screen.getByRole("button", { name: "Abrir o assistente de IA" }));
    expect(await screen.findByText(/enviados ao provedor de IA configurado/)).toBeInTheDocument();
  });

  it("envia a pergunta com Enter, informa a tela atual e mostra a resposta", async () => {
    await abrir();
    const post = conversar({ resposta: "Você tem 2 tarefas atrasadas.", propostas: [], ferramentasUsadas: [] });
    await perguntar("O que está atrasado?");
    expect(await screen.findByText("Você tem 2 tarefas atrasadas.")).toBeInTheDocument();
    expect(post).toHaveBeenCalledWith("/api/agente/conversar", { mensagens: [{ papel: "usuario", texto: "O que está atrasado?" }], pagina: "/tarefas" });
    expect(screen.getByLabelText("Mensagem para o assistente")).toHaveValue("");
  });

  it("Shift+Enter quebra a linha em vez de enviar", async () => {
    await abrir();
    const post = conversar({ resposta: "ok", propostas: [] });
    await userEvent.type(screen.getByLabelText("Mensagem para o assistente"), "linha 1{Shift>}{Enter}{/Shift}linha 2");
    expect(post).not.toHaveBeenCalled();
    expect(screen.getByLabelText("Mensagem para o assistente")).toHaveValue("linha 1\nlinha 2");
  });

  it("uma sugestão envia a pergunta na hora", async () => {
    await abrir();
    const post = conversar({ resposta: "Resumo do funil.", propostas: [] });
    await userEvent.click(screen.getByRole("button", { name: "Resuma o funil de atendimento" }));
    expect(await screen.findByText("Resumo do funil.")).toBeInTheDocument();
    expect(post.mock.calls[0][1].mensagens[0].texto).toBe("Resuma o funil de atendimento");
  });

  it("reenvia o histórico da conversa nas perguntas seguintes e mostra 'Pensando...'", async () => {
    await abrir();
    let liberar;
    const post = conversar(() => new Promise((ok) => (liberar = () => ok({ resposta: "Primeira resposta.", propostas: [] }))));
    await perguntar("Primeira");
    expect(await screen.findByText("Pensando...")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Enviar" })).toBeDisabled();
    liberar();
    await screen.findByText("Primeira resposta.");
    post.mockResolvedValue({ resposta: "Segunda resposta.", propostas: [] });
    await perguntar("Segunda");
    await screen.findByText("Segunda resposta.");
    expect(post.mock.calls[1][1].mensagens).toEqual([{ papel: "usuario", texto: "Primeira" }, { papel: "assistente", texto: "Primeira resposta." }, { papel: "usuario", texto: "Segunda" }]);
  });

  it("mostra a proposta com os detalhes e só cria depois de confirmar", async () => {
    await abrir();
    const post = conversar({ resposta: "Preparei a tarefa; confirme abaixo.", propostas: [proposta()] });
    await perguntar("Crie uma tarefa");
    const cartao = (await screen.findByText("Criar tarefa: Ligar para o cliente")).closest(".proposta");
    expect(within(cartao).getByText("20/12/2026")).toBeInTheDocument();
    expect(within(cartao).getByText("Ana")).toBeInTheDocument();
    expect(post).not.toHaveBeenCalledWith("/api/agente/confirmar", expect.anything());

    await userEvent.click(within(cartao).getByRole("button", { name: "Confirmar e criar" }));
    expect(post).toHaveBeenCalledWith("/api/agente/confirmar", { tipo: "criar_tarefa", dados: proposta().dados });
    expect(await within(cartao).findByText(/Criada\./)).toBeInTheDocument();
    expect(within(cartao).getByRole("link", { name: "Abrir" })).toHaveAttribute("href", "/tarefas");
    expect(within(cartao).queryByRole("button", { name: "Confirmar e criar" })).toBeNull();
  });

  it("avisa o resto da tela (sino) quando algo é criado", async () => {
    await abrir();
    conversar({ resposta: "ok", propostas: [proposta()] });
    const ouvinte = vi.fn();
    window.addEventListener("rms:atualizar", ouvinte);
    await perguntar("Crie");
    await userEvent.click(await screen.findByRole("button", { name: "Confirmar e criar" }));
    await waitFor(() => expect(ouvinte).toHaveBeenCalled());
    window.removeEventListener("rms:atualizar", ouvinte);
  });

  it("descarta a proposta sem criar nada", async () => {
    await abrir();
    const post = conversar({ resposta: "Proposta pronta.", propostas: [proposta()] });
    await perguntar("Crie");
    await userEvent.click(await screen.findByRole("button", { name: "Descartar" }));
    expect(screen.getByText("Descartada.")).toBeInTheDocument();
    expect(post).not.toHaveBeenCalledWith("/api/agente/confirmar", expect.anything());
  });

  it("mostra o erro de uma confirmação recusada e permite tentar de novo", async () => {
    await abrir();
    const post = conversar({ resposta: "Proposta.", propostas: [proposta()] });
    await perguntar("Crie");
    post.mockImplementation(async (caminho) => {
      if (caminho === "/api/agente/confirmar") throw new Error("Informe o prazo da tarefa com uma data válida.");
      return {};
    });
    await userEvent.click(await screen.findByRole("button", { name: "Confirmar e criar" }));
    expect(await screen.findByText("Informe o prazo da tarefa com uma data válida.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Confirmar e criar" })).toBeEnabled();
  });

  it("propõe oportunidade e leva ao funil", async () => {
    await abrir();
    conversar({ resposta: "Proposta.", propostas: [{ id: "p2", tipo: "criar_oportunidade", rotulo: "Criar oportunidade: Aposentadoria (Maria)", dados: { clienteId: 1, titulo: "Aposentadoria", area: "Previdenciário", etapa: "novo contato", valorEstimado: "3000" } }] });
    await perguntar("Abra uma oportunidade");
    const cartao = (await screen.findByText(/Criar oportunidade: Aposentadoria/)).closest(".proposta");
    expect(within(cartao).getByText("Previdenciário")).toBeInTheDocument();
    expect(within(cartao).getByText("R$ 3000")).toBeInTheDocument();
    await userEvent.click(within(cartao).getByRole("button", { name: "Confirmar e criar" }));
    expect(await within(cartao).findByRole("link", { name: "Abrir" })).toHaveAttribute("href", "/funil");
  });

  it("mostra o erro da conversa e devolve a pergunta à caixa de texto para tentar de novo", async () => {
    await abrir();
    const post = conversar(() => { throw new Error("A Anthropic recusou a chave (ANTHROPIC_API_KEY)."); });
    await perguntar("Oi");
    expect(await screen.findByRole("alert")).toHaveTextContent("A Anthropic recusou a chave");
    expect(screen.getByLabelText("Mensagem para o assistente")).toHaveValue("Oi");
    expect(within(screen.getByRole("log")).queryByText("Oi")).toBeNull();
    post.mockResolvedValue({ resposta: "Agora deu certo.", propostas: [] });
    await userEvent.click(screen.getByRole("button", { name: "Enviar" }));
    expect(await screen.findByText("Agora deu certo.")).toBeInTheDocument();
    expect(post.mock.calls.at(-1)[1].mensagens).toEqual([{ papel: "usuario", texto: "Oi" }]);
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("fica indisponível quando o sistema não tem a chave configurada", async () => {
    await abrir({ disponivel: false, modelo: null, provedor: null });
    expect(await screen.findByText(/O assistente está desligado.*ANTHROPIC_API_KEY ou a GEMINI_API_KEY/)).toBeInTheDocument();
    expect(screen.getByLabelText("Mensagem para o assistente")).toBeDisabled();
    expect(screen.queryByRole("button", { name: "O que está atrasado?" })).toBeNull();
  });

  it("nova conversa limpa as mensagens", async () => {
    await abrir();
    conversar({ resposta: "Resposta.", propostas: [] });
    await perguntar("Oi");
    await screen.findByText("Resposta.");
    await userEvent.click(screen.getByRole("button", { name: "Nova conversa" }));
    expect(screen.queryByText("Resposta.")).toBeNull();
    expect(screen.getByRole("button", { name: "O que está atrasado?" })).toBeInTheDocument();
  });
});
