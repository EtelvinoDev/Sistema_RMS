import { describe, expect, it } from "vitest";
import { formatarMoeda, formatarPercentual, interpretarValor, valorParaCampo } from "./dinheiro.js";
import { camposDaDespesa, despesaVazia, itensDeConsumo, itensPorCategoria, itensPorProtocolo, maioresConsumos, montarConsulta, ordenarLinhas, periodoRapido, SEM_PERIODO, validarPeriodo } from "./financeiro.js";
import { agruparMaiores, caminhosDaFatia, COR_DE_OUTROS, corDoItem, fatiasDaRosca, PALETA } from "./graficos.js";

describe("dinheiro", () => {
  it("formata moeda brasileira (milhares, centavos, negativos)", () => {
    expect(formatarMoeda(0)).toBe("R$ 0,00");
    expect(formatarMoeda(1234.5)).toBe("R$ 1.234,50");
    expect(formatarMoeda(1234567.89)).toBe("R$ 1.234.567,89");
    expect(formatarMoeda(-2400)).toBe("-R$ 2.400,00");
    expect(formatarMoeda(0.07)).toBe("R$ 0,07");
    expect(formatarMoeda(-0)).toBe("R$ 0,00");
  });

  it("formata percentuais", () => {
    expect(formatarPercentual(50)).toBe("50%");
    expect(formatarPercentual(33.33)).toBe("33,3%");
    expect(formatarPercentual(null)).toBe("—");
    expect(formatarPercentual(undefined)).toBe("—");
  });

  it("interpreta valores digitados no formato brasileiro", () => {
    expect(interpretarValor("150")).toBe(150);
    expect(interpretarValor("150,5")).toBe(150.5);
    expect(interpretarValor("1.234,56")).toBe(1234.56);
    expect(interpretarValor("R$ 1.234,56")).toBe(1234.56);
    expect(interpretarValor("1234.56")).toBe(1234.56);
    expect(interpretarValor("0,07")).toBe(0.07);
    expect(interpretarValor(" 10 ")).toBe(10);
  });

  it("recusa valores inválidos", () => {
    for (const ruim of ["", "abc", "1,234,56", "-5", "1.234", "1,005", "12,3,4", null, undefined, "R$"]) expect(interpretarValor(ruim)).toBeNull();
  });

  it("prepara o valor para o campo de edição", () => {
    expect(valorParaCampo(1234.5)).toBe("1234,50");
    expect(valorParaCampo(0)).toBe("0,00");
  });
});

describe("período", () => {
  it("valida datas reais e a ordem; campos vazios valem como sem limite", () => {
    expect(validarPeriodo(SEM_PERIODO)).toBeNull();
    expect(validarPeriodo({ de: "2026-01-01", ate: "" })).toBeNull();
    expect(validarPeriodo({ de: "", ate: "2026-01-31" })).toBeNull();
    expect(validarPeriodo({ de: "2026-01-31", ate: "2026-01-31" })).toBeNull();
    expect(validarPeriodo({ de: "2026-02-31", ate: "" })).toBe("Data inicial inválida.");
    expect(validarPeriodo({ de: "", ate: "x" })).toBe("Data final inválida.");
    expect(validarPeriodo({ de: "2026-03-01", ate: "2026-02-01" })).toBe("A data inicial não pode ser depois da data final.");
  });

  it("calcula os atalhos (mês atual, ano atual e todo o período)", () => {
    const hoje = new Date(2026, 1, 10);
    expect(periodoRapido("mes", hoje)).toEqual({ de: "2026-02-01", ate: "2026-02-28" });
    expect(periodoRapido("mes", new Date(2024, 1, 10))).toEqual({ de: "2024-02-01", ate: "2024-02-29" });
    expect(periodoRapido("ano", hoje)).toEqual({ de: "2026-01-01", ate: "2026-12-31" });
    expect(periodoRapido("tudo", hoje)).toEqual(SEM_PERIODO);
  });

  it("monta a consulta só com os campos preenchidos", () => {
    expect(montarConsulta(SEM_PERIODO)).toBe("");
    expect(montarConsulta({ de: "2026-01-01", ate: "" })).toBe("?de=2026-01-01");
    expect(montarConsulta({ de: "", ate: "2026-01-31" })).toBe("?ate=2026-01-31");
    expect(montarConsulta({ de: "2026-01-01", ate: "2026-01-31" })).toBe("?de=2026-01-01&ate=2026-01-31");
  });
});

describe("dados dos gráficos", () => {
  const linha = (id, numero, contratado, despesas, extra = {}) => ({ processoId: id, numero, contratado, despesas, saldo: contratado - despesas, ...extra });

  it("consumo: despesas x saldo, vermelho se estourou, vazio sem contrato", () => {
    expect(itensDeConsumo({ contratado: 1000, despesas: 400, saldo: 600 }).map((i) => [i.rotulo, i.valor])).toEqual([["Despesas", 400], ["Saldo disponível", 600]]);
    const estourado = itensDeConsumo({ contratado: 100, despesas: 250, saldo: -150 });
    expect(estourado[0].cor).toBe("#b32222");
    expect(estourado[1].valor).toBe(0);
    expect(itensDeConsumo({ contratado: 0, despesas: 50, saldo: -50 })).toEqual([]);
  });

  it("categorias e protocolos (top 5 + Outros)", () => {
    expect(itensPorCategoria([{ categoria: "Perícia", valor: 10 }])).toEqual([{ rotulo: "Perícia", valor: 10 }]);
    const linhas = Array.from({ length: 7 }, (_, i) => linha(i, `P${i}`, 0, 10 * (i + 1)));
    const itens = itensPorProtocolo(linhas);
    expect(itens).toHaveLength(6);
    expect(itens.at(-1)).toEqual({ rotulo: "Outros", valor: 30 });
  });

  it("maiores consumos: só protocolos com movimento, do maior para o menor", () => {
    const linhas = [linha(1, "A", 0, 0), linha(2, "B", 100, 0), linha(3, "C", 100, 50), ...Array.from({ length: 10 }, (_, i) => linha(10 + i, `X${i}`, 1, i + 100))];
    const topo = maioresConsumos(linhas);
    expect(topo).toHaveLength(8);
    expect(topo[0].numero).toBe("X9");
    expect(maioresConsumos(linhas, 20).map((p) => p.numero)).not.toContain("A");
    expect(maioresConsumos([linha(1, "A", 0, 0)])).toEqual([]);
  });
});

describe("ordenação da tabela", () => {
  const linhas = [
    { numero: "10/2026", despesas: 50, percentualConsumido: null },
    { numero: "9/2026", despesas: 200, percentualConsumido: 40 },
    { numero: "100/2025", despesas: 10, percentualConsumido: 120 },
  ];
  const numeros = (lista) => lista.map((l) => l.numero);

  it("ordena por número de forma natural e por valores, nas duas direções", () => {
    expect(numeros(ordenarLinhas(linhas, "numero", "asc"))).toEqual(["9/2026", "10/2026", "100/2025"]);
    expect(numeros(ordenarLinhas(linhas, "despesas", "desc"))).toEqual(["9/2026", "10/2026", "100/2025"]);
    expect(numeros(ordenarLinhas(linhas, "despesas", "asc"))).toEqual(["100/2025", "10/2026", "9/2026"]);
  });

  it("trata consumo ausente como o menor valor e não altera a lista original", () => {
    expect(numeros(ordenarLinhas(linhas, "percentualConsumido", "asc"))[0]).toBe("10/2026");
    expect(numeros(ordenarLinhas(linhas, "percentualConsumido", "desc"))[0]).toBe("100/2025");
    expect(numeros(linhas)).toEqual(["10/2026", "9/2026", "100/2025"]);
  });
});

describe("formulário de despesa", () => {
  it("começa com a data de hoje e situação pendente", () => {
    expect(despesaVazia("2026-12-05")).toEqual({ descricao: "", categoria: "", valor: "", data: "2026-12-05", situacao: "pendente" });
  });

  it("carrega a despesa existente com o valor no formato brasileiro", () => {
    expect(camposDaDespesa({ descricao: "d", categoria: "Perícia", valor: 1234.5, data: "2026-12-01", situacao: "paga" }).valor).toBe("1234,50");
  });
});

describe("geometria dos gráficos", () => {
  it("fatias somam uma volta e ignoram zerados", () => {
    const fatias = fatiasDaRosca([50, 0, 25, 25]);
    expect(fatias.map((f) => f.fracao)).toEqual([0.5, 0.25, 0.25]);
    expect(fatiasDaRosca([0, -1])).toEqual([]);
    expect(fatias.at(-1).fim - fatias[0].inicio).toBeCloseTo(Math.PI * 2, 9);
  });

  it("uma fatia vira um caminho; a volta completa vira dois", () => {
    const base = { cx: 60, cy: 60, raioExterno: 52, raioInterno: 32 };
    const [meia, resto] = fatiasDaRosca([1, 3]);
    expect(caminhosDaFatia({ ...base, inicio: meia.inicio, fim: meia.fim })).toHaveLength(1);
    expect(caminhosDaFatia({ ...base, inicio: resto.inicio, fim: resto.fim })[0]).toMatch(/A 52 52 0 1 1/);
    const [inteira] = fatiasDaRosca([9]);
    expect(caminhosDaFatia({ ...base, inicio: inteira.inicio, fim: inteira.fim })).toHaveLength(2);
  });

  it("agrupa os menores em Outros e escolhe cores", () => {
    expect(agruparMaiores([{ rotulo: "a", valor: 1 }, { rotulo: "b", valor: 5 }, { rotulo: "c", valor: 3 }], 2)).toEqual([{ rotulo: "b", valor: 5 }, { rotulo: "c", valor: 3 }, { rotulo: "Outros", valor: 1 }]);
    expect(corDoItem({ rotulo: "x" }, 1)).toBe(PALETA[1]);
    expect(corDoItem({ rotulo: "x" }, PALETA.length)).toBe(PALETA[0]);
    expect(corDoItem({ rotulo: "Outros" }, 0)).toBe(COR_DE_OUTROS);
    expect(corDoItem({ rotulo: "x", cor: "#fff" }, 0)).toBe("#fff");
  });
});
