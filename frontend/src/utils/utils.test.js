import { describe, expect, it } from "vitest";
import { protocolo } from "../testes/fabricas.js";
import { corDaEtiqueta } from "./cores.js";
import { diasDeAtraso, formatarDiaLocal, somarDias } from "./datas.js";
import { formatarData, formatarDataHora } from "./formatar.js";
import { contarPorStatus, filtrarProtocolos, maisRecentes, paraEnvio, perguntaDeStatus, protocoloVazio, responsaveisDisponiveis, textoDaNotificacao, validarFormulario } from "./protocolos.js";

describe("datas", () => {
  it("formata o dia local com zeros à esquerda", () => {
    expect(formatarDiaLocal(new Date(2026, 0, 5))).toBe("2026-01-05");
  });

  it("soma dias atravessando mês e ano", () => {
    expect(somarDias("2026-12-30", 3)).toBe("2027-01-02");
    expect(somarDias("2026-03-01", -1)).toBe("2026-02-28");
    expect(somarDias("2024-02-28", 1)).toBe("2024-02-29");
  });

  it("calcula dias de atraso (positivo = atrasado)", () => {
    expect(diasDeAtraso("2026-12-01", "2026-12-04")).toBe(3);
    expect(diasDeAtraso("2026-12-04", "2026-12-04")).toBe(0);
    expect(diasDeAtraso("2026-12-06", "2026-12-04")).toBe(-2);
  });
});

describe("formatação", () => {
  it("mostra traço quando não há valor", () => {
    expect(formatarData("")).toBe("—");
    expect(formatarDataHora(null)).toBe("—");
  });

  it("não desloca datas simples pelo fuso horário", () => {
    expect(formatarData("2026-12-04")).toBe("04/12/2026");
  });

  it("formata data e hora ISO", () => {
    expect(formatarDataHora("2026-12-04T15:30:00")).toMatch(/04\/12\/2026.*15:30/);
  });
});

describe("cores", () => {
  it("é estável para o mesmo nome e varia entre nomes", () => {
    expect(corDaEtiqueta("Ana")).toBe(corDaEtiqueta("Ana"));
    expect(corDaEtiqueta("Ana")).not.toBe(corDaEtiqueta("Bruno"));
    expect(corDaEtiqueta("Ana")).toMatch(/^hsl\(\d+ 45% 40%\)$/);
  });
});

describe("protocolos", () => {
  const lista = [
    protocolo({ id: 1, numero: "A-1", titulo: "Usucapião", status: "em aberto", prazo: "2026-12-01", responsaveis: ["Ana"], ultimoAcesso: "2026-12-02T10:00:00Z" }),
    protocolo({ id: 2, numero: "B-2", titulo: "Divórcio", status: "deferido", prazo: "2026-12-06", responsaveis: ["Bruno", "Ana"], ultimoAcesso: "2026-12-03T10:00:00Z" }),
    protocolo({ id: 3, numero: "C-3", titulo: "Inventário", status: "arquivado", prazo: "2027-03-01", responsaveis: [] }),
  ];
  const ids = (itens) => itens.map((p) => p.id);
  const hoje = "2026-12-04";

  it("sem filtros devolve tudo", () => {
    expect(ids(filtrarProtocolos(lista, {}, hoje))).toEqual([1, 2, 3]);
  });

  it("busca em número, título e responsáveis, sem diferenciar maiúsculas", () => {
    expect(ids(filtrarProtocolos(lista, { busca: "usuc" }, hoje))).toEqual([1]);
    expect(ids(filtrarProtocolos(lista, { busca: "b-2" }, hoje))).toEqual([2]);
    expect(ids(filtrarProtocolos(lista, { busca: " BRUNO " }, hoje))).toEqual([2]);
  });

  it("filtra por status e responsável", () => {
    expect(ids(filtrarProtocolos(lista, { status: "deferido" }, hoje))).toEqual([2]);
    expect(ids(filtrarProtocolos(lista, { responsavel: "Ana" }, hoje))).toEqual([1, 2]);
  });

  it("filtra por prazo: vencidos e próximos N dias (inclusive hoje)", () => {
    expect(ids(filtrarProtocolos(lista, { prazo: "vencidos" }, hoje))).toEqual([1]);
    expect(ids(filtrarProtocolos(lista, { prazo: "7" }, hoje))).toEqual([2]);
    expect(ids(filtrarProtocolos(lista, { prazo: "30" }, hoje))).toEqual([2]);
    expect(ids(filtrarProtocolos([protocolo({ prazo: hoje })], { prazo: "7" }, hoje))).toEqual([1]);
  });

  it("combina filtros (todos precisam valer)", () => {
    expect(ids(filtrarProtocolos(lista, { responsavel: "Ana", status: "em aberto" }, hoje))).toEqual([1]);
  });

  it("lista responsáveis sem repetição", () => {
    expect(responsaveisDisponiveis(lista)).toEqual(["Ana", "Bruno"]);
  });

  it("conta por status, incluindo zeros", () => {
    expect(contarPorStatus(lista)).toEqual({ "em aberto": 1, deferido: 1, arquivado: 1 });
    expect(contarPorStatus([])).toEqual({ "em aberto": 0, deferido: 0, arquivado: 0 });
  });

  it("ordena os mais recentes sem alterar a lista original", () => {
    const copia = [...lista];
    expect(ids(maisRecentes(lista))).toEqual([2, 1]);
    expect(ids(maisRecentes(lista, 1))).toEqual([2]);
    expect(lista).toEqual(copia);
  });

  it("valida o formulário: obrigatórios e número duplicado", () => {
    expect(validarFormulario(protocoloVazio(), lista)).toHaveLength(3);
    const ok = { ...protocoloVazio(), numero: "Z", titulo: "T", prazo: "2026-12-30" };
    expect(validarFormulario(ok, lista)).toEqual([]);
    expect(validarFormulario({ ...ok, numero: " A-1 " }, lista)).toEqual(["Já existe um protocolo com este número."]);
    expect(validarFormulario({ ...ok, numero: "A-1" }, lista, 1)).toEqual([]);
  });

  it("prepara o envio removendo espaços das bordas", () => {
    expect(paraEnvio({ ...protocoloVazio(), numero: " 1 ", titulo: " t " })).toMatchObject({ numero: "1", titulo: "t" });
  });

  it("monta as perguntas de confirmação e o texto das notificações", () => {
    expect(perguntaDeStatus("1/2026", "arquivado")).toBe("Arquivar o protocolo 1/2026?");
    expect(perguntaDeStatus("1/2026", "deferido")).toBe("Encerrar o protocolo 1/2026 como deferido?");
    expect(textoDaNotificacao("2026-12-04", "2026-12-04")).toBe("O prazo de entrega é hoje");
    expect(textoDaNotificacao("2026-12-03", "2026-12-04")).toBe("Em atraso há 1 dia (prazo: 03/12/2026)");
    expect(textoDaNotificacao("2026-12-01", "2026-12-04")).toBe("Em atraso há 3 dias (prazo: 01/12/2026)");
  });
});
