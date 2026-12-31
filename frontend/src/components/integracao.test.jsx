import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import { api } from "../services/api.js";
import { useProtocolos } from "../services/contexto.js";
import { ProtocolosProvider } from "../services/protocolos.jsx";
import { haSessao, iniciarSessao } from "../services/sessao.js";
import { formatarDiaLocal, somarDias } from "../utils/datas.js";
import Layout from "./Layout.jsx";
import Notificacoes from "./Notificacoes.jsx";

const ADMINISTRADOR = { login: "admin", papel: "administrador", administrador: true, segmentos: ["protocolos", "tarefas", "clientes", "funil", "monitoramento", "publicacoes", "financeiro", "assistente"] };
const hoje = formatarDiaLocal();
const itens = [
  { id: 1, processoId: 10, numero: "10/2026", titulo: "Atrasado", prazo: somarDias(hoje, -2), lida: false },
  { id: 2, processoId: 11, numero: "11/2026", titulo: "Hoje", prazo: hoje, lida: true },
];

const renderizar = (ui, rota = "/inicio") =>
  render(
    <MemoryRouter initialEntries={[rota]}>
      <Routes>
        <Route path="/inicio" element={ui} />
        <Route path="/processos/:id" element={<p>página do processo</p>} />
        <Route path="/login" element={<p>tela de login</p>} />
      </Routes>
    </MemoryRouter>
  );

describe("Notificacoes (sino)", () => {
  it("mostra o contador e lista as notificações com texto de prazo", async () => {
    vi.spyOn(api, "get").mockResolvedValue({ naoLidas: 1, itens });
    renderizar(<Notificacoes recolhido={false} />);
    const sino = await screen.findByRole("button", { name: "Notificações: 1 não lidas" });
    expect(sino).toHaveTextContent("1");
    await userEvent.click(sino);
    expect(screen.getByText("Em atraso há 2 dias", { exact: false })).toBeInTheDocument();
    expect(screen.getByText("O prazo de entrega é hoje")).toBeInTheDocument();
  });

  it("ao clicar numa notificação marca como lida, fecha o painel e abre o protocolo", async () => {
    vi.spyOn(api, "get").mockResolvedValue({ naoLidas: 1, itens });
    const post = vi.spyOn(api, "post").mockResolvedValue({ ok: true });
    renderizar(<Notificacoes recolhido={false} />);
    await userEvent.click(await screen.findByRole("button", { name: /Notificações: 1/ }));
    await userEvent.click(screen.getByText("10/2026 · Atrasado"));
    expect(post).toHaveBeenCalledWith("/api/notificacoes/1/lida");
    expect(await screen.findByText("página do processo")).toBeInTheDocument();
  });

  it("marca todas como lidas e fecha com Esc ou clique fora", async () => {
    vi.spyOn(api, "get").mockResolvedValue({ naoLidas: 1, itens });
    const post = vi.spyOn(api, "post").mockResolvedValue({ ok: true });
    renderizar(<Notificacoes recolhido />);
    await userEvent.click(await screen.findByRole("button", { name: /Notificações: 1/ }));
    await userEvent.click(screen.getByRole("button", { name: "Marcar todas como lidas" }));
    expect(post).toHaveBeenCalledWith("/api/notificacoes/lidas");
    await waitFor(() => expect(screen.queryByRole("button", { name: "Marcar todas como lidas" })).toBeNull());

    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).toBeNull();

    await userEvent.click(screen.getByRole("button", { name: /Notificações/ }));
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    await userEvent.click(document.body);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("mostra notificações de tarefa, marca pela rota própria e leva ao quadro", async () => {
    const itensMistos = [
      { id: 1, tipo: "protocolo", processoId: 10, numero: "10/2026", titulo: "Atrasado", prazo: somarDias(hoje, -2), lida: false },
      { id: 1, tipo: "tarefa", tarefaId: 4, titulo: "Redigir recurso", prazo: somarDias(hoje, -1), lida: false },
    ];
    vi.spyOn(api, "get").mockResolvedValue({ naoLidas: 2, itens: itensMistos });
    const post = vi.spyOn(api, "post").mockResolvedValue({ ok: true });
    render(
      <MemoryRouter initialEntries={["/inicio"]}>
        <Routes>
          <Route path="/inicio" element={<Notificacoes recolhido={false} />} />
          <Route path="/tarefas" element={<p>quadro de tarefas</p>} />
        </Routes>
      </MemoryRouter>
    );
    await userEvent.click(await screen.findByRole("button", { name: /Notificações: 2/ }));
    expect(screen.getByText("Tarefa em atraso há 1 dia", { exact: false })).toBeInTheDocument();
    await userEvent.click(screen.getByText("Tarefa · Redigir recurso"));
    expect(post).toHaveBeenCalledWith("/api/notificacoes/tarefas/1/lida");
    expect(await screen.findByText("quadro de tarefas")).toBeInTheDocument();
  });

  it("mostra mensagem quando não há notificações e limita o contador a 99+", async () => {
    vi.spyOn(api, "get").mockResolvedValue({ naoLidas: 150, itens: [] });
    renderizar(<Notificacoes recolhido={false} />);
    const sino = await screen.findByRole("button", { name: /150 não lidas/ });
    expect(sino).toHaveTextContent("99+");
    await userEvent.click(sino);
    expect(screen.getByText("Nenhuma notificação.")).toBeInTheDocument();
  });
});

describe("Layout", () => {
  const comProvider = () =>
    renderizar(
      <ProtocolosProvider>
        <Layout />
      </ProtocolosProvider>
    );

  it("redireciona para o login sem sessão", () => {
    comProvider();
    expect(screen.getByText("tela de login")).toBeInTheDocument();
  });

  it("mostra o menu, expande/recolhe e sai encerrando a sessão", async () => {
    iniciarSessao();
    vi.spyOn(api, "get").mockImplementation(async (caminho) => (caminho === "/api/sessao" ? ADMINISTRADOR : { naoLidas: 0, itens: [] }));
    const post = vi.spyOn(api, "post").mockResolvedValue({ ok: true });
    comProvider();
    expect(await screen.findByRole("link", { name: /Página inicial/ })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Novo protocolo/ })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Tarefas/ })).toHaveAttribute("href", "/tarefas");
    expect(screen.getByRole("link", { name: /Financeiro/ })).toHaveAttribute("href", "/financeiro");

    const alternar = screen.getByRole("button", { name: "Expandir menu" });
    await userEvent.click(alternar);
    expect(screen.getByRole("button", { name: "Recolher menu" })).toHaveAttribute("aria-expanded", "true");

    await userEvent.click(screen.getByRole("button", { name: /Sair/ }));
    expect(post).toHaveBeenCalledWith("/api/logout");
    expect(haSessao()).toBe(false);
    expect(await screen.findByText("tela de login")).toBeInTheDocument();
  });
});

describe("ProtocolosProvider", () => {
  const Consumidor = () => {
    const { lista, carregando, erro, carregar, salvar, remover, buscar } = useProtocolos();
    return (
      <div>
        <span data-testid="estado">{carregando ? "carregando" : `${lista.length} itens`}</span>
        <span data-testid="erro">{erro}</span>
        <span data-testid="achado">{buscar("2")?.numero ?? "nenhum"}</span>
        <button onClick={carregar}>carregar</button>
        <button onClick={async () => salvar({ numero: "novo" })}>criar</button>
        <button onClick={async () => salvar({ numero: "edit" }, 2)}>editar</button>
        <button onClick={async () => remover(2)}>remover</button>
      </div>
    );
  };

  it("carrega a lista, cria, edita, remove e recarrega a cada mudança", async () => {
    const get = vi.spyOn(api, "get").mockResolvedValue([{ id: 2, numero: "2/2026", responsaveis: [] }]);
    const post = vi.spyOn(api, "post").mockResolvedValue({ id: 5 });
    const put = vi.spyOn(api, "put").mockResolvedValue({ id: 2 });
    const del = vi.spyOn(api, "del").mockResolvedValue({ ok: true });
    render(<ProtocolosProvider><Consumidor /></ProtocolosProvider>);
    expect(screen.getByTestId("estado")).toHaveTextContent("carregando");

    await userEvent.click(screen.getByText("carregar"));
    expect(await screen.findByText("1 itens")).toBeInTheDocument();
    expect(screen.getByTestId("achado")).toHaveTextContent("2/2026");

    await userEvent.click(screen.getByText("criar"));
    await userEvent.click(screen.getByText("editar"));
    await userEvent.click(screen.getByText("remover"));
    expect(post).toHaveBeenCalledWith("/api/processos", { numero: "novo" });
    expect(put).toHaveBeenCalledWith("/api/processos/2", { numero: "edit" });
    expect(del).toHaveBeenCalledWith("/api/processos/2");
    await waitFor(() => expect(get).toHaveBeenCalledTimes(4));
  });

  it("não mostra erro quando a conta não tem o segmento Protocolos (403): a lista só fica vazia", async () => {
    vi.spyOn(api, "get").mockRejectedValue(Object.assign(new Error("Você não tem acesso a esta área."), { status: 403 }));
    render(<ProtocolosProvider><Consumidor /></ProtocolosProvider>);
    await userEvent.click(screen.getByText("carregar"));
    expect(await screen.findByText("0 itens")).toBeInTheDocument();
    expect(screen.getByTestId("erro")).toHaveTextContent("");
  });

  it("expõe o erro de carregamento", async () => {
    vi.spyOn(api, "get").mockRejectedValue(new Error("Não foi possível conectar ao servidor."));
    render(<ProtocolosProvider><Consumidor /></ProtocolosProvider>);
    await userEvent.click(screen.getByText("carregar"));
    expect(await screen.findByText("Não foi possível conectar ao servidor.")).toBeInTheDocument();
    expect(screen.getByTestId("estado")).toHaveTextContent("0 itens");
  });
});
