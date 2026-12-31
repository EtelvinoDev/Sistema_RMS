import { describe, expect, it } from "vitest";
import { advogadoVazio, camposDoAdvogado, formatarDia, formatarOab, linkSeguro, resumoDaBuscaDePublicacoes, situacaoDoAdvogado, trechoDaPublicacao, validarFormularioDeAdvogado } from "./publicacoes.js";
import { destinoDaProposta, detalhesDaProposta, montarHistorico } from "./assistente.js";

describe("publicações", () => {
  it("formata datas e OAB", () => {
    expect(formatarDia("2026-12-05")).toBe("05/12/2026");
    expect(formatarDia("2026-12-05T10:00:00Z")).toBe("05/12/2026");
    expect(formatarDia("")).toBe("");
    expect(formatarOab({ numeroOab: "12345A", ufOab: "PB" })).toBe("OAB 12345A/PB");
  });

  it("valida o formulário e preenche a edição", () => {
    expect(validarFormularioDeAdvogado(advogadoVazio())).toHaveLength(3);
    expect(validarFormularioDeAdvogado({ nome: "Ana", numeroOab: "1", ufOab: "PB" })).toEqual([]);
    expect(camposDoAdvogado({ id: 1, nome: "Ana", numeroOab: "1", ufOab: "PB", ativo: false, ultimoErro: null })).toEqual({ nome: "Ana", numeroOab: "1", ufOab: "PB", ativo: false });
  });

  it("resume a situação do advogado", () => {
    const base = { ativo: true, ultimoErro: null, ultimaConsultaEm: "2026-12-01T10:00:00Z" };
    expect(situacaoDoAdvogado({ ...base, ativo: false }).tipo).toBe("pausado");
    expect(situacaoDoAdvogado({ ...base, ultimoErro: "x" }).tipo).toBe("erro");
    expect(situacaoDoAdvogado({ ...base, ultimaConsultaEm: null }).tipo).toBe("aguardando");
    expect(situacaoDoAdvogado(base).tipo).toBe("emdia");
  });

  it("só aceita link http(s)", () => {
    expect(linkSeguro("https://pje.exemplo/x")).toBe("https://pje.exemplo/x");
    expect(linkSeguro("http://x.br")).toBe("http://x.br");
    expect(linkSeguro("javascript:alert(1)")).toBeNull();
    expect(linkSeguro("data:text/html,<b>")).toBeNull();
    expect(linkSeguro(null)).toBeNull();
  });

  it("corta o texto longo em uma linha", () => {
    expect(trechoDaPublicacao("a\n\n b", 50)).toEqual({ texto: "a b", cortado: false });
    expect(trechoDaPublicacao("x".repeat(20), 10)).toEqual({ texto: `${"x".repeat(9)}…`, cortado: true });
  });

  it("monta a frase da verificação", () => {
    expect(resumoDaBuscaDePublicacoes(null)).toBe("");
    expect(resumoDaBuscaDePublicacoes({ resultados: [], verificados: 0 })).toBe("Nenhum advogado ativo para consultar.");
    expect(resumoDaBuscaDePublicacoes({ resultados: [{}], verificados: 2, novas: 3, falhas: 1, ignoradas: 2 })).toBe("2 advogado(s) consultado(s), 3 publicação(ões) nova(s), 1 com falha, 2 item(ns) fora do formato esperado foram ignorados.");
    expect(resumoDaBuscaDePublicacoes({ novas: 0 })).toBe("nenhuma publicação nova.");
    expect(resumoDaBuscaDePublicacoes({ novas: 0, erro: "O DJEN demorou demais para responder." })).toBe("nenhuma publicação nova, O DJEN demorou demais para responder..");
  });
});

describe("assistente", () => {
  it("envia só papel e texto, as últimas mensagens, começando pela pessoa", () => {
    expect(montarHistorico([{ id: "1", papel: "usuario", texto: "oi", propostas: [] }])).toEqual([{ papel: "usuario", texto: "oi" }]);
    expect(montarHistorico([{ papel: "assistente", texto: "olá" }, { papel: "usuario", texto: "oi" }])).toEqual([{ papel: "usuario", texto: "oi" }]);
    expect(montarHistorico([{ papel: "assistente", texto: "olá" }])).toEqual([]);
    const muitas = Array.from({ length: 30 }, (_, i) => ({ papel: i % 2 ? "assistente" : "usuario", texto: String(i) }));
    const enviadas = montarHistorico(muitas);
    expect(enviadas.length).toBeLessThanOrEqual(20);
    expect(enviadas[0].papel).toBe("usuario");
  });

  it("descreve o que será criado e para onde levar depois", () => {
    const tarefa = { tipo: "criar_tarefa", dados: { prazo: "2026-12-20", responsaveis: ["Ana", "Bia"], descricao: "Ligar" } };
    expect(detalhesDaProposta(tarefa)).toEqual([["Prazo", "20/12/2026"], ["Responsáveis", "Ana, Bia"], ["Descrição", "Ligar"]]);
    const oportunidade = { tipo: "criar_oportunidade", dados: { area: "Cível", etapa: "novo contato", valorEstimado: "1500.50", responsavel: "Ana", origem: "WhatsApp" } };
    expect(detalhesDaProposta(oportunidade)).toEqual([["Área", "Cível"], ["Etapa", "Novo contato"], ["Valor estimado", "R$ 1500.50"], ["Responsável", "Ana"], ["Origem", "WhatsApp"]]);
    expect(destinoDaProposta(tarefa)).toBe("/tarefas");
    expect(destinoDaProposta(oportunidade)).toBe("/funil");
  });
});
