import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { api } from "../services/api.js";
import { AcessoContexto } from "../services/acesso.js";
import Usuarios from "./Usuarios.jsx";

const SEGMENTOS = [
  { id: "protocolos", rotulo: "Protocolos" },
  { id: "tarefas", rotulo: "Tarefas" },
  { id: "financeiro", rotulo: "Financeiro" },
];
const usuario = (id, login, extra = {}) => ({ id, login, papel: "funcionario", ativo: true, segmentos: [], criadoEm: "2026-12-01T10:00:00Z", ...extra });
const EU = { login: "admin", administrador: true, papel: "administrador", segmentos: ["protocolos", "tarefas", "financeiro"] };

afterEach(() => vi.restoreAllMocks());

const montar = (lista) => {
  vi.spyOn(api, "get").mockImplementation(async (caminho) => {
    if (caminho === "/api/usuarios/opcoes") return { segmentos: SEGMENTOS, papeis: ["administrador", "funcionario"] };
    if (caminho === "/api/usuarios") return lista;
    return [];
  });
  const post = vi.spyOn(api, "post").mockResolvedValue({ id: 99, ok: true });
  const put = vi.spyOn(api, "put").mockResolvedValue({ id: 1 });
  const del = vi.spyOn(api, "del").mockResolvedValue({ ok: true });
  render(<AcessoContexto.Provider value={{ acesso: EU }}><MemoryRouter><Usuarios /></MemoryRouter></AcessoContexto.Provider>);
  return { post, put, del };
};

const BASE = [usuario(1, "admin", { papel: "administrador" }), usuario(2, "ana", { segmentos: ["tarefas", "financeiro"] }), usuario(3, "bia", { ativo: false })];

describe("tela de Usuários", () => {
  it("lista as contas com papel, segmentos liberados e situação, marcando a sua", async () => {
    montar(BASE);
    const linhaAna = (await screen.findByText("ana")).closest("tr");
    expect(within(linhaAna).getByText("Funcionário")).toBeInTheDocument();
    expect(within(linhaAna).getByText("Tarefas")).toBeInTheDocument();
    expect(within(linhaAna).getByText("Financeiro")).toBeInTheDocument();
    expect(within(linhaAna).getByText("Ativa")).toBeInTheDocument();
    const linhaAdmin = screen.getByText("admin").closest("tr");
    expect(within(linhaAdmin).getByText("Todos os segmentos")).toBeInTheDocument();
    expect(within(linhaAdmin).getByText("você")).toBeInTheDocument();
    const linhaBia = screen.getByText("bia").closest("tr");
    expect(within(linhaBia).getByText("Desativada")).toBeInTheDocument();
    expect(within(linhaBia).getByText("Nenhum")).toBeInTheDocument();
  });

  it("cria uma conta escolhendo os segmentos que a pessoa acessa", async () => {
    const { post } = montar(BASE);
    await userEvent.click(await screen.findByRole("button", { name: "Nova conta" }));
    await userEvent.type(screen.getByLabelText(/^Usuário/), "carla");
    await userEvent.type(screen.getByLabelText(/^Senha/), "senha-forte-1");
    await userEvent.click(screen.getByLabelText("Tarefas"));
    await userEvent.click(screen.getByLabelText("Protocolos"));
    await userEvent.click(screen.getByRole("button", { name: "Salvar" }));
    await waitFor(() => expect(post).toHaveBeenCalledWith("/api/usuarios", { login: "carla", senha: "senha-forte-1", papel: "funcionario", segmentos: ["tarefas", "protocolos"], ativo: true }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("não envia sem usuário e sem senha de pelo menos 8 caracteres", async () => {
    const { post } = montar(BASE);
    await userEvent.click(await screen.findByRole("button", { name: "Nova conta" }));
    await userEvent.type(screen.getByLabelText(/^Senha/), "curta");
    await userEvent.click(screen.getByRole("button", { name: "Salvar" }));
    expect(screen.getByText("Informe o nome de usuário.")).toBeInTheDocument();
    expect(screen.getByText("A senha deve ter pelo menos 8 caracteres.")).toBeInTheDocument();
    expect(post).not.toHaveBeenCalled();
  });

  it("mostra dentro da janela o erro recusado pelo servidor", async () => {
    const { post } = montar(BASE);
    post.mockRejectedValue(new Error("Já existe um usuário com este nome."));
    await userEvent.click(await screen.findByRole("button", { name: "Nova conta" }));
    await userEvent.type(screen.getByLabelText(/^Usuário/), "ana");
    await userEvent.type(screen.getByLabelText(/^Senha/), "senha-forte-1");
    await userEvent.click(screen.getByRole("button", { name: "Salvar" }));
    expect(await within(screen.getByRole("dialog")).findByRole("alert")).toHaveTextContent("Já existe um usuário com este nome.");
  });

  it("edita os segmentos de uma conta já existente, a qualquer momento", async () => {
    const { put } = montar(BASE);
    const linha = (await screen.findByText("ana")).closest("tr");
    await userEvent.click(within(linha).getByRole("button", { name: "Editar" }));
    expect(screen.getByLabelText(/^Usuário/)).toBeDisabled();
    expect(screen.getByLabelText("Tarefas")).toBeChecked();
    expect(screen.getByLabelText("Protocolos")).not.toBeChecked();
    await userEvent.click(screen.getByLabelText("Tarefas"));
    await userEvent.click(screen.getByLabelText("Protocolos"));
    await userEvent.click(screen.getByRole("button", { name: "Salvar" }));
    await waitFor(() => expect(put).toHaveBeenCalledWith("/api/usuarios/2", { papel: "funcionario", segmentos: ["financeiro", "protocolos"], ativo: true }));
  });

  it("promover a administrador marca e trava todos os segmentos e envia a lista vazia", async () => {
    const { put } = montar(BASE);
    const linha = (await screen.findByText("ana")).closest("tr");
    await userEvent.click(within(linha).getByRole("button", { name: "Editar" }));
    await userEvent.selectOptions(screen.getByLabelText("Papel"), "administrador");
    for (const rotulo of ["Protocolos", "Tarefas", "Financeiro"]) {
      expect(screen.getByLabelText(rotulo)).toBeChecked();
      expect(screen.getByLabelText(rotulo)).toBeDisabled();
    }
    expect(screen.getByText(/Administradores acessam todos os segmentos/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Salvar" }));
    await waitFor(() => expect(put).toHaveBeenCalledWith("/api/usuarios/2", { papel: "administrador", segmentos: [], ativo: true }));
  });

  it("desativa uma conta", async () => {
    const { put } = montar(BASE);
    const linha = (await screen.findByText("ana")).closest("tr");
    await userEvent.click(within(linha).getByRole("button", { name: "Editar" }));
    await userEvent.click(screen.getByLabelText(/Conta ativa/));
    await userEvent.click(screen.getByRole("button", { name: "Salvar" }));
    await waitFor(() => expect(put).toHaveBeenCalledWith("/api/usuarios/2", expect.objectContaining({ ativo: false })));
  });

  it("na própria conta não dá para mudar o papel, desativar nem excluir", async () => {
    montar(BASE);
    const linha = (await screen.findByText("admin")).closest("tr");
    await userEvent.click(within(linha).getByRole("button", { name: "Editar" }));
    expect(screen.getByLabelText("Papel")).toBeDisabled();
    expect(screen.getByLabelText(/Conta ativa/)).toBeDisabled();
    expect(screen.queryByRole("button", { name: "Excluir" })).toBeNull();
    expect(screen.getByText(/Você não pode alterar o próprio papel/)).toBeInTheDocument();
  });

  it("redefine a senha de uma conta, com a validação do tamanho", async () => {
    const { post } = montar(BASE);
    const linha = (await screen.findByText("ana")).closest("tr");
    await userEvent.click(within(linha).getByRole("button", { name: "Senha" }));
    expect(screen.getByRole("dialog", { name: "Redefinir a senha de ana" })).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText(/^Nova senha/), "curta");
    await userEvent.click(screen.getByRole("button", { name: "Salvar nova senha" }));
    expect(screen.getByText("A senha deve ter pelo menos 8 caracteres.")).toBeInTheDocument();
    expect(post).not.toHaveBeenCalled();
    await userEvent.clear(screen.getByLabelText(/^Nova senha/));
    await userEvent.type(screen.getByLabelText(/^Nova senha/), "outra-senha-77");
    await userEvent.click(screen.getByRole("button", { name: "Salvar nova senha" }));
    await waitFor(() => expect(post).toHaveBeenCalledWith("/api/usuarios/2/senha", { senha: "outra-senha-77" }));
  });

  it("abre a redefinição de senha a partir da janela de edição", async () => {
    montar(BASE);
    const linha = (await screen.findByText("ana")).closest("tr");
    await userEvent.click(within(linha).getByRole("button", { name: "Editar" }));
    await userEvent.click(screen.getByRole("button", { name: "Redefinir senha" }));
    expect(await screen.findByRole("dialog", { name: "Redefinir a senha de ana" })).toBeInTheDocument();
  });

  it("exclui uma conta depois de confirmar", async () => {
    const { del } = montar(BASE);
    vi.spyOn(window, "confirm").mockReturnValue(true);
    const linha = (await screen.findByText("bia")).closest("tr");
    await userEvent.click(within(linha).getByRole("button", { name: "Editar" }));
    await userEvent.click(screen.getByRole("button", { name: "Excluir" }));
    expect(window.confirm).toHaveBeenCalledWith(expect.stringContaining("bia"));
    await waitFor(() => expect(del).toHaveBeenCalledWith("/api/usuarios/3"));
  });

  it("não exclui quando a confirmação é negada", async () => {
    const { del } = montar(BASE);
    vi.spyOn(window, "confirm").mockReturnValue(false);
    const linha = (await screen.findByText("bia")).closest("tr");
    await userEvent.click(within(linha).getByRole("button", { name: "Editar" }));
    await userEvent.click(screen.getByRole("button", { name: "Excluir" }));
    expect(del).not.toHaveBeenCalled();
  });
});
