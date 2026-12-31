import { describe, expect, it } from "vitest";
import {
  agruparPorEtapa,
  camposDaOportunidade,
  camposDoCliente,
  camposDoMonitorado,
  etapaVizinha,
  filtrarClientes,
  filtrarOportunidades,
  formatarDocumento,
  formatarNumeroCnj,
  formatarTelefone,
  paraEnvioDeMonitorado,
  paraEnvioDeOportunidade,
  resumoDaVerificacao,
  rotuloDoTotal,
  situacaoDoMonitorado,
  totalEstimado,
  validarFormularioDeCliente,
  validarFormularioDeMonitorado,
  validarFormularioDeOportunidade,
  valorParaEnvio,
} from "./crm.js";

describe("formatação", () => {
  it("formata CPF, CNPJ e telefone e deixa o resto como está", () => {
    expect(formatarDocumento("52998224725")).toBe("529.982.247-25");
    expect(formatarDocumento("11222333000181")).toBe("11.222.333/0001-81");
    expect(formatarDocumento("123")).toBe("123");
    expect(formatarDocumento(null)).toBe("");
    expect(formatarTelefone("83999991234")).toBe("(83) 99999-1234");
    expect(formatarTelefone("8333334444")).toBe("(83) 3333-4444");
    expect(formatarTelefone("123")).toBe("123");
  });

  it("formata o número CNJ com 20 dígitos ou já formatado", () => {
    expect(formatarNumeroCnj("00008323520184013202")).toBe("0000832-35.2018.4.01.3202");
    expect(formatarNumeroCnj("0000832-35.2018.4.01.3202")).toBe("0000832-35.2018.4.01.3202");
    expect(formatarNumeroCnj("abc")).toBe("abc");
  });
});

describe("clientes", () => {
  const clientes = [
    { id: 1, nome: "José Antônio", documento: "52998224725", telefone: "83999991234", email: "jose@exemplo.com" },
    { id: 2, nome: "Maria", documento: null, telefone: null, email: null },
  ];

  it("busca por nome sem acento, e-mail, documento e telefone", () => {
    expect(filtrarClientes(clientes, "jose")).toEqual([clientes[0]]);
    expect(filtrarClientes(clientes, "EXEMPLO.com")).toEqual([clientes[0]]);
    expect(filtrarClientes(clientes, "529.982")).toEqual([clientes[0]]);
    expect(filtrarClientes(clientes, "(83) 99999")).toEqual([clientes[0]]);
    expect(filtrarClientes(clientes, "")).toEqual(clientes);
    expect(filtrarClientes(clientes, "zzz")).toEqual([]);
  });

  it("preenche o formulário com máscara e valida o nome", () => {
    expect(camposDoCliente({ ...clientes[0], tipo: "pessoa fisica", observacoes: null })).toMatchObject({ documento: "529.982.247-25", telefone: "(83) 99999-1234", observacoes: "" });
    expect(validarFormularioDeCliente({ nome: "  " })).toHaveLength(1);
    expect(validarFormularioDeCliente({ nome: "Ana" })).toEqual([]);
  });
});

describe("funil", () => {
  const o = (id, etapa, extra = {}) => ({ id, etapa, titulo: `Caso ${id}`, clienteNome: "Maria", area: "Cível", responsavel: null, valorEstimadoCentavos: null, ...extra });

  it("agrupa por etapa e acha a etapa vizinha", () => {
    const grupos = agruparPorEtapa([o(1, "novo contato"), o(2, "contratado"), o(3, "novo contato")]);
    expect(grupos["novo contato"].map((x) => x.id)).toEqual([1, 3]);
    expect(grupos.perdido).toEqual([]);
    expect(etapaVizinha("novo contato", -1)).toBeNull();
    expect(etapaVizinha("novo contato", 1)).toBe("em atendimento");
    expect(etapaVizinha("perdido", 1)).toBeNull();
  });

  it("soma os valores estimados e só mostra o total quando algum tem valor", () => {
    const lista = [o(1, "novo contato", { valorEstimadoCentavos: 150050 }), o(2, "novo contato"), o(3, "novo contato", { valorEstimadoCentavos: 50 })];
    expect(totalEstimado(lista)).toBe(1501);
    expect(rotuloDoTotal(lista)).toBe("R$ 1.501,00");
    expect(rotuloDoTotal([o(4, "novo contato")])).toBe("");
  });

  it("filtra por área e por texto", () => {
    const lista = [o(1, "novo contato", { area: "Previdenciário", titulo: "Aposentadoria" }), o(2, "novo contato", { responsavel: "Ana" })];
    expect(filtrarOportunidades(lista, { area: "Previdenciário" }).map((x) => x.id)).toEqual([1]);
    expect(filtrarOportunidades(lista, { busca: "ana" }).map((x) => x.id)).toEqual([2]);
    expect(filtrarOportunidades(lista, { busca: "aposentadoria" }).map((x) => x.id)).toEqual([1]);
    expect(filtrarOportunidades(lista).length).toBe(2);
  });

  it("converte o valor digitado para o formato do servidor", () => {
    expect(valorParaEnvio("1.500,50")).toBe("1500.50");
    expect(valorParaEnvio("R$ 300")).toBe("300");
    expect(valorParaEnvio("")).toBe("");
    expect(valorParaEnvio("abc")).toBeNull();
    expect(valorParaEnvio("1,234")).toBeNull();
  });

  it("valida o formulário, preenche a edição e monta o envio", () => {
    expect(validarFormularioDeOportunidade({ clienteId: "", titulo: "", area: "", valorEstimado: "x" })).toHaveLength(4);
    expect(validarFormularioDeOportunidade({ clienteId: "1", titulo: "T", area: "Cível", valorEstimado: "" })).toEqual([]);
    expect(camposDaOportunidade({ clienteId: 3, titulo: "T", area: "Cível", etapa: "contratado", origem: null, valorEstimadoCentavos: 150050, responsavel: null, observacoes: "" })).toMatchObject({ clienteId: "3", valorEstimado: "1500,50", origem: "" });
    expect(paraEnvioDeOportunidade({ clienteId: "3", titulo: "T", valorEstimado: "1.500,50" })).toMatchObject({ clienteId: 3, valorEstimado: "1500.50" });
  });
});

describe("monitoramento", () => {
  const base = { ativo: true, ultimoErro: null, pendentes: 0, ultimaConsultaEm: "2026-12-01T10:00:00Z" };

  it("resume a situação do processo monitorado", () => {
    expect(situacaoDoMonitorado({ ...base, ativo: false }).tipo).toBe("pausado");
    expect(situacaoDoMonitorado({ ...base, ultimoErro: "x", pendentes: 3 }).tipo).toBe("erro");
    expect(situacaoDoMonitorado({ ...base, pendentes: 1 })).toEqual({ tipo: "novidade", rotulo: "1 movimentação nova" });
    expect(situacaoDoMonitorado({ ...base, pendentes: 2 }).rotulo).toBe("2 movimentações novas");
    expect(situacaoDoMonitorado({ ...base, ultimaConsultaEm: null }).tipo).toBe("aguardando");
    expect(situacaoDoMonitorado(base).tipo).toBe("emdia");
  });

  it("monta o texto do resultado da verificação (todos ou um só)", () => {
    expect(resumoDaVerificacao(null)).toBe("");
    expect(resumoDaVerificacao({ resultados: [], verificados: 0 })).toBe("Nenhum processo ativo para verificar.");
    expect(resumoDaVerificacao({ resultados: [{}], verificados: 3, novas: 2, falhas: 1 })).toBe("3 processo(s) verificado(s), 2 movimentação(ões) nova(s), 1 com falha.");
    expect(resumoDaVerificacao({ resultados: [{}], verificados: 3, novas: 0, falhas: 0 })).toBe("3 processo(s) verificado(s), nenhuma novidade.");
    expect(resumoDaVerificacao({ novas: 1 })).toBe("1 movimentação(ões) nova(s).");
    expect(resumoDaVerificacao({ novas: 0, importadas: 12 })).toBe("Histórico importado: 12 movimentação(ões).");
    expect(resumoDaVerificacao({ novas: 0 })).toBe("Nenhuma novidade.");
    expect(resumoDaVerificacao({ erro: "Falha no DataJud." })).toBe("Falha no DataJud.");
  });

  it("valida e converte o formulário", () => {
    expect(validarFormularioDeMonitorado({ numeroCnj: " " })).toHaveLength(1);
    expect(validarFormularioDeMonitorado({ numeroCnj: "x" })).toEqual([]);
    expect(camposDoMonitorado({ numeroCnj: "00008323520184013202", apelido: null, clienteId: 4, processoId: null, responsavel: null, ativo: true })).toMatchObject({ numeroCnj: "0000832-35.2018.4.01.3202", clienteId: "4", processoId: "" });
    expect(paraEnvioDeMonitorado({ numeroCnj: "x", clienteId: "4", processoId: "" })).toMatchObject({ clienteId: 4, processoId: null });
  });
});
