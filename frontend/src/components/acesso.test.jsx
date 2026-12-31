import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Link, MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { api } from "../services/api.js";
import { AcessoContexto } from "../services/acesso.js";
import { ProtocolosProvider } from "../services/protocolos.jsx";
import { iniciarSessao } from "../services/sessao.js";
import Layout from "./Layout.jsx";
import RotaDeSegmento from "./RotaDeSegmento.jsx";

const ADMIN = { login: "admin", papel: "administrador", administrador: true, segmentos: ["protocolos", "tarefas", "clientes", "funil", "monitoramento", "publicacoes", "financeiro", "assistente"] };
const funcionario = (...segmentos) => ({ login: "ana", papel: "funcionario", administrador: false, segmentos });

afterEach(() => vi.restoreAllMocks());

const montarLayout = (sessao, rota = "/tarefas") => {
  iniciarSessao();
  const get = vi.spyOn(api, "get").mockImplementation(async (caminho) => {
    if (caminho === "/api/sessao") return typeof sessao === "function" ? sessao() : sessao;
    return { naoLidas: 0, itens: [] };
  });
  render(
    <MemoryRouter initialEntries={[rota]}>
      <ProtocolosProvider>
        <Routes>
          <Route element={<Layout />}>
            <Route path="/tarefas" element={<div>conteúdo de tarefas</div>} />
            <Route path="/funil" element={<div>conteúdo do funil</div>} />
            <Route path="/sem-acesso" element={<div>página sem acesso</div>} />
          </Route>
        </Routes>
      </ProtocolosProvider>
    </MemoryRouter>
  );
  return get;
};

describe("Layout: menu conforme os segmentos liberados", () => {
  it("funcionário vê só os itens dos seus segmentos, sem Usuários e sem assistente", async () => {
    montarLayout(funcionario("tarefas", "clientes"));
    expect(await screen.findByText("conteúdo de tarefas")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Tarefas/ })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Clientes/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Notificações/ })).toBeInTheDocument();
    for (const nome of [/Financeiro/, /Funil/, /Página inicial/, /Novo protocolo/, /Monitoramento/, /Publicações/, /Usuários/]) expect(screen.queryByRole("link", { name: nome })).toBeNull();
    expect(screen.queryByRole("button", { name: "Abrir o assistente de IA" })).toBeNull();
  });

  it("administrador vê todos os itens, inclusive Usuários, e o assistente", async () => {
    montarLayout(ADMIN);
    expect(await screen.findByRole("link", { name: /Usuários/ })).toHaveAttribute("href", "/usuarios");
    for (const nome of [/Página inicial/, /Tarefas/, /Clientes/, /Funil/, /Monitoramento/, /Publicações/, /Financeiro/]) expect(screen.getByRole("link", { name: nome })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Abrir o assistente de IA" })).toBeInTheDocument();
  });

  it("o assistente só aparece com o segmento Assistente de IA, e o sino só com Tarefas", async () => {
    montarLayout(funcionario("funil", "assistente"), "/funil");
    expect(await screen.findByText("conteúdo do funil")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Abrir o assistente de IA" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Notificações/ })).toBeNull();
  });

  it("mostra 'Carregando' até o acesso chegar, sem exibir a tela antes da hora", async () => {
    let liberar;
    montarLayout(() => new Promise((ok) => (liberar = () => ok(funcionario("tarefas")))));
    expect(screen.getByText("Carregando...")).toBeInTheDocument();
    expect(screen.queryByText("conteúdo de tarefas")).toBeNull();
    liberar();
    expect(await screen.findByText("conteúdo de tarefas")).toBeInTheDocument();
  });

  it("avisa quando não consegue carregar o acesso", async () => {
    montarLayout(() => Promise.reject(new Error("Não foi possível conectar ao servidor.")));
    expect(await screen.findByRole("alert")).toHaveTextContent("Não foi possível carregar o seu acesso: Não foi possível conectar ao servidor.");
    expect(screen.queryByText("conteúdo de tarefas")).toBeNull();
  });

  it("lê o acesso de novo a cada mudança de tela: o que o administrador alterar vale na navegação seguinte", async () => {
    iniciarSessao();
    let atual = funcionario("tarefas", "funil");
    const get = vi.spyOn(api, "get").mockImplementation(async (c) => (c === "/api/sessao" ? atual : { naoLidas: 0, itens: [] }));
    render(
      <MemoryRouter initialEntries={["/tarefas"]}>
        <ProtocolosProvider>
          <Routes>
            <Route element={<Layout />}>
              <Route path="/tarefas" element={<Link to="/funil">ir para o funil</Link>} />
              <Route path="/funil" element={<div>no funil</div>} />
            </Route>
          </Routes>
        </ProtocolosProvider>
      </MemoryRouter>
    );
    expect(await screen.findByRole("link", { name: /Funil/ })).toBeInTheDocument();
    atual = funcionario("tarefas");
    await userEvent.click(screen.getByText("ir para o funil"));
    await waitFor(() => expect(screen.queryByRole("link", { name: /^Funil de atendimento$/ })).toBeNull());
    expect(get.mock.calls.filter(([c]) => c === "/api/sessao").length).toBeGreaterThanOrEqual(2);
  });
});

describe("RotaDeSegmento", () => {
  const montar = (acesso, props) =>
    render(
      <AcessoContexto.Provider value={{ acesso }}>
        <MemoryRouter initialEntries={["/alvo"]}>
          <Routes>
            <Route path="/alvo" element={<RotaDeSegmento {...props}><p>tela protegida</p></RotaDeSegmento>} />
            <Route path="/tarefas" element={<p>foi para tarefas</p>} />
            <Route path="/inicio" element={<p>foi para o início</p>} />
            <Route path="/sem-acesso" element={<p>foi para sem acesso</p>} />
          </Routes>
        </MemoryRouter>
      </AcessoContexto.Provider>
    );

  it("mostra a tela a quem tem o segmento", () => {
    montar(funcionario("funil"), { segmento: "funil" });
    expect(screen.getByText("tela protegida")).toBeInTheDocument();
  });

  it("sem o segmento, leva à primeira tela que a pessoa pode abrir", () => {
    montar(funcionario("tarefas"), { segmento: "financeiro" });
    expect(screen.getByText("foi para tarefas")).toBeInTheDocument();
    expect(screen.queryByText("tela protegida")).toBeNull();
  });

  it("sem nenhum segmento, leva à página de sem acesso", () => {
    montar(funcionario(), { segmento: "tarefas" });
    expect(screen.getByText("foi para sem acesso")).toBeInTheDocument();
  });

  it("área só de administrador: o administrador entra, o funcionário é redirecionado", () => {
    montar(ADMIN, { administrador: true });
    expect(screen.getByText("tela protegida")).toBeInTheDocument();
  });

  it("funcionário numa área de administrador vai para a própria tela inicial", () => {
    montar(funcionario("protocolos"), { administrador: true });
    expect(screen.getByText("foi para o início")).toBeInTheDocument();
  });
});
