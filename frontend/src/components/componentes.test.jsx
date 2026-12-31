import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import { protocolo } from "../testes/fabricas.js";
import CampoResponsaveis from "./CampoResponsaveis.jsx";
import Etiqueta from "./Etiqueta.jsx";
import HistoricoDoProcesso from "./HistoricoDoProcesso.jsx";
import InformacoesDoProcesso from "./InformacoesDoProcesso.jsx";
import SecaoDeDocumentos from "./SecaoDeDocumentos.jsx";
import Status from "./Status.jsx";
import TabelaProtocolos from "./TabelaProtocolos.jsx";

describe("Etiqueta", () => {
  it("mostra o nome e só exibe o botão remover quando há callback", async () => {
    const onRemover = vi.fn();
    const { rerender } = render(<Etiqueta nome="Ana" />);
    expect(screen.queryByRole("button")).toBeNull();
    rerender(<Etiqueta nome="Ana" onRemover={onRemover} />);
    await userEvent.click(screen.getByRole("button", { name: "Remover Ana" }));
    expect(onRemover).toHaveBeenCalledWith("Ana");
  });
});

describe("Status", () => {
  it("usa o status como texto e como classe (sem espaço)", () => {
    render(<Status valor="em aberto" />);
    expect(screen.getByText("em aberto")).toHaveClass("status", "em-aberto");
  });
});

describe("CampoResponsaveis", () => {
  it("adiciona com Enter, ignora duplicados e vazios e remove etiquetas", async () => {
    const onChange = vi.fn();
    render(<CampoResponsaveis valor={["Ana"]} onChange={onChange} sugestoes={["Ana", "Bia"]} />);
    await userEvent.click(screen.getByRole("button", { name: "+ Adicionar" }));
    await userEvent.type(screen.getByPlaceholderText("Nome"), "  Bia {Enter}");
    expect(onChange).toHaveBeenLastCalledWith(["Ana", "Bia"]);

    await userEvent.click(screen.getByRole("button", { name: "+ Adicionar" }));
    await userEvent.type(screen.getByPlaceholderText("Nome"), "Ana{Enter}");
    expect(onChange).toHaveBeenCalledTimes(1);

    await userEvent.click(screen.getByRole("button", { name: "Remover Ana" }));
    expect(onChange).toHaveBeenLastCalledWith([]);
  });

  it("sugere apenas responsáveis ainda não escolhidos", async () => {
    const { container } = render(<CampoResponsaveis valor={["Ana"]} onChange={() => {}} sugestoes={["Ana", "Bia"]} />);
    await userEvent.click(screen.getByRole("button", { name: "+ Adicionar" }));
    expect([...container.querySelectorAll("option")].map((o) => o.value)).toEqual(["Bia"]);
  });
});

describe("TabelaProtocolos", () => {
  it("mostra mensagem quando não há itens", () => {
    render(<TabelaProtocolos itens={[]} />);
    expect(screen.getByText("Nenhum protocolo encontrado.")).toBeInTheDocument();
  });

  it("lista protocolos com link para o processo e formatos em pt-BR", () => {
    render(
      <MemoryRouter>
        <TabelaProtocolos itens={[protocolo({ id: 5, numero: "55/2026", responsaveis: ["Ana"], prazo: "2026-12-20" })]} />
      </MemoryRouter>
    );
    expect(screen.getByRole("link", { name: "55/2026" })).toHaveAttribute("href", "/processos/5");
    expect(screen.getByText("20/12/2026")).toBeInTheDocument();
    expect(screen.getByText("Ana")).toBeInTheDocument();
  });
});

describe("InformacoesDoProcesso", () => {
  it("usa traço para campos vazios", () => {
    render(<InformacoesDoProcesso protocolo={protocolo()} />);
    expect(screen.getByText("Partes envolvidas").nextSibling).toHaveTextContent("—");
    expect(screen.getByText("Editado por").nextSibling).toHaveTextContent("admin");
  });
});

describe("SecaoDeDocumentos", () => {
  it("mostra estado vazio e dispara o anexo do arquivo escolhido", async () => {
    const onAnexar = vi.fn();
    const { container } = render(<SecaoDeDocumentos documentos={[]} onAnexar={onAnexar} onRemover={() => {}} />);
    expect(screen.getByText("Nenhum documento anexado.")).toBeInTheDocument();
    const arquivo = new File(["x"], "a.txt", { type: "text/plain" });
    await userEvent.upload(container.querySelector("input[type=file]"), arquivo);
    expect(onAnexar).toHaveBeenCalledWith(arquivo);
  });

  it("lista documentos com link de abertura e botão de remoção", async () => {
    const onRemover = vi.fn();
    const doc = { id: 3, nome: "petição.pdf", tipo: "application/pdf", incluidoEm: "2026-12-01T10:00:00Z" };
    render(<SecaoDeDocumentos documentos={[doc]} onAnexar={() => {}} onRemover={onRemover} />);
    expect(screen.getByRole("link", { name: "Abrir" })).toHaveAttribute("href", "/api/documentos/3/arquivo");
    await userEvent.click(screen.getByRole("button", { name: "Remover" }));
    expect(onRemover).toHaveBeenCalledWith(doc);
  });
});

describe("HistoricoDoProcesso", () => {
  it("lista as ações em ordem", () => {
    render(<HistoricoDoProcesso itens={[{ acao: "Criação", campos: "Protocolo criado", dataHora: "2026-12-01T10:00:00Z" }, { acao: "Edição", campos: "Título", dataHora: "2026-12-02T10:00:00Z" }]} />);
    expect(screen.getAllByRole("listitem").map((li) => li.querySelector("strong").textContent)).toEqual(["Criação", "Edição"]);
  });
});
