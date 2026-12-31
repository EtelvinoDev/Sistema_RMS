import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { descreverPeriodo, formatarData, formatarDataHora, formatarMoeda, formatarPercentual } from "../../src/compartilhado/formatacao.js";
import { CATEGORIAS_DE_DESPESA, centavosParaReais, consolidar, normalizarDespesa, normalizarPeriodo, percentual, reaisParaCentavos, validarDespesa, validarPeriodo } from "../../src/dominio/financeiro.js";
import { agruparMaiores, caminhosDaFatia, fatiasDaRosca } from "../../src/infra/pdf/geometria.js";
import { gerarPdfFinanceiro } from "../../src/infra/pdf/relatorio-financeiro.js";
import { contarPaginas, textoDoPdf } from "../helpers/pdf.js";

describe("dinheiro em centavos", () => {
  it("converte reais válidos sem erro de ponto flutuante", () => {
    assert.equal(reaisParaCentavos(10), 1000);
    assert.equal(reaisParaCentavos(0.07), 7);
    assert.equal(reaisParaCentavos(1.1), 110);
    assert.equal(reaisParaCentavos(19.99), 1999);
    assert.equal(reaisParaCentavos("10.5"), 1050);
    assert.equal(reaisParaCentavos("0.30"), 30);
    assert.equal(reaisParaCentavos(0), 0);
    assert.equal(reaisParaCentavos(999_999_999.99), 99_999_999_999);
  });

  it("recusa negativos, textos fora do padrão, mais de 2 casas e valores enormes", () => {
    for (const ruim of [-1, -0.01, "abc", "", "1,5", "1.234", "1e3", 1.005, 0.001, NaN, Infinity, null, undefined, true, {}, 1_000_000_000]) {
      assert.equal(reaisParaCentavos(ruim), null, String(ruim));
    }
  });

  it("volta de centavos para reais", () => {
    assert.equal(centavosParaReais(1999), 19.99);
    assert.equal(centavosParaReais(0), 0);
  });

  it("calcula percentual com 2 casas e trata total zero", () => {
    assert.equal(percentual(1, 3), 33.33);
    assert.equal(percentual(2, 3), 66.67);
    assert.equal(percentual(50, 100), 50);
    assert.equal(percentual(5, 0), 0);
    assert.equal(percentual(150, 100), 150);
  });
});

describe("despesa", () => {
  const valida = { descricao: "Custas iniciais", categoria: "Custas judiciais", valor: 150.5, data: "2026-12-01" };

  it("normaliza (espaços, centavos) e assume situação pendente", () => {
    const d = normalizarDespesa({ ...valida, descricao: "  Custas  " });
    assert.equal(d.descricao, "Custas");
    assert.equal(d.valorCentavos, 15050);
    assert.equal(d.situacao, "pendente");
  });

  it("aceita despesa válida em todas as categorias e situações", () => {
    for (const categoria of CATEGORIAS_DE_DESPESA) assert.deepEqual(validarDespesa(normalizarDespesa({ ...valida, categoria })), []);
    for (const situacao of ["pendente", "paga"]) assert.deepEqual(validarDespesa(normalizarDespesa({ ...valida, situacao })), []);
  });

  it("devolve todos os erros de uma vez", () => {
    assert.equal(validarDespesa(normalizarDespesa({})).length, 4);
    assert.equal(validarDespesa(normalizarDespesa({ ...valida, valor: 0 })).length, 1);
    assert.equal(validarDespesa(normalizarDespesa({ ...valida, valor: 1.005 })).length, 1);
    assert.equal(validarDespesa(normalizarDespesa({ ...valida, categoria: "Lazer" })).length, 1);
    assert.equal(validarDespesa(normalizarDespesa({ ...valida, data: "2026-02-31" })).length, 1);
    assert.equal(validarDespesa(normalizarDespesa({ ...valida, situacao: "talvez" })).length, 1);
    assert.equal(validarDespesa(normalizarDespesa({ ...valida, descricao: "d".repeat(256) })).length, 1);
  });

  it("é imutável", () => {
    assert.throws(() => {
      "use strict";
      normalizarDespesa(valida).descricao = "x";
    }, TypeError);
  });
});

describe("período", () => {
  it("normaliza ausentes para null e valida datas e ordem", () => {
    assert.deepEqual({ ...normalizarPeriodo({}) }, { de: null, ate: null });
    assert.deepEqual({ ...normalizarPeriodo({ de: "", ate: undefined }) }, { de: null, ate: null });
    assert.deepEqual(validarPeriodo({ de: null, ate: null }), []);
    assert.deepEqual(validarPeriodo({ de: "2026-01-01", ate: "2026-01-01" }), []);
    assert.deepEqual(validarPeriodo({ de: "2026-02-01", ate: null }), []);
    assert.deepEqual(validarPeriodo({ de: "2026-02-31", ate: "x" }), ["Data inicial inválida.", "Data final inválida."]);
    assert.deepEqual(validarPeriodo({ de: "2026-03-01", ate: "2026-02-01" }), ["A data inicial não pode ser depois da data final."]);
  });
});

describe("consolidar", () => {
  const processos = [
    { id: 1, numero: "A-1", titulo: "Ação A", status: "em aberto" },
    { id: 2, numero: "B-2", titulo: "Ação B", status: "em aberto" },
    { id: 3, numero: "C-3", titulo: "Ação C", status: "arquivado" },
  ];
  const contratados = new Map([[1, 100_000], [2, 50_000]]);
  const d = (id, processoId, categoria, valorCentavos, situacao = "paga") => ({ id, processoId, categoria, valorCentavos, situacao });
  const despesas = [d(1, 1, "Perícia", 30_000), d(2, 1, "Custas judiciais", 10_000, "pendente"), d(3, 2, "Perícia", 60_000)];
  const resultado = consolidar({ processos, contratados, despesas });
  const linha = (id) => resultado.porProcesso.find((p) => p.processoId === id);

  it("totaliza em reais: contratado, despesas, pagas, pendentes e saldo", () => {
    assert.deepEqual(resultado.totais, { contratado: 1500, despesas: 1000, pagas: 900, pendentes: 100, saldo: 500, percentualConsumido: 66.67, quantidadeDeDespesas: 3, quantidadeDeProtocolos: 3 });
  });

  it("lista todos os protocolos, inclusive sem contrato e sem despesas", () => {
    assert.equal(resultado.porProcesso.length, 3);
    assert.deepEqual([linha(3).contratado, linha(3).despesas, linha(3).saldo], [0, 0, 0]);
    assert.equal(linha(3).percentualConsumido, null);
    assert.equal(linha(3).participacao, 0);
  });

  it("calcula saldo, consumo e participação de cada protocolo", () => {
    assert.deepEqual([linha(1).despesas, linha(1).pagas, linha(1).pendentes, linha(1).saldo, linha(1).percentualConsumido, linha(1).participacao], [400, 300, 100, 600, 40, 40]);
    assert.deepEqual([linha(2).saldo, linha(2).percentualConsumido, linha(2).participacao], [-100, 120, 60]);
  });

  it("agrupa por categoria em ordem decrescente com percentual do total", () => {
    assert.deepEqual(resultado.porCategoria, [
      { categoria: "Perícia", valor: 900, quantidade: 2, percentual: 90 },
      { categoria: "Custas judiciais", valor: 100, quantidade: 1, percentual: 10 },
    ]);
  });

  it("não divide por zero sem despesas nem contratos", () => {
    const vazio = consolidar({ processos, contratados: new Map(), despesas: [] });
    assert.equal(vazio.totais.percentualConsumido, null);
    assert.deepEqual(vazio.porCategoria, []);
    assert.ok(vazio.porProcesso.every((p) => p.participacao === 0));
    assert.deepEqual(consolidar({ processos: [], contratados: new Map(), despesas: [] }).porProcesso, []);
  });

  it("soma sem erro de ponto flutuante (3 x R$ 0,10 = R$ 0,30)", () => {
    const r = consolidar({ processos: [processos[0]], contratados: new Map(), despesas: [d(1, 1, "Outras", 10), d(2, 1, "Outras", 10), d(3, 1, "Outras", 10)] });
    assert.equal(r.totais.despesas, 0.3);
  });

  it("não altera os dados de entrada", () => {
    const copia = structuredClone(despesas);
    consolidar({ processos, contratados, despesas });
    assert.deepEqual(despesas, copia);
  });
});

describe("formatação", () => {
  it("formata moeda brasileira, inclusive negativos e milhares", () => {
    assert.equal(formatarMoeda(0), "R$ 0,00");
    assert.equal(formatarMoeda(5), "R$ 5,00");
    assert.equal(formatarMoeda(1234.5), "R$ 1.234,50");
    assert.equal(formatarMoeda(1234567.89), "R$ 1.234.567,89");
    assert.equal(formatarMoeda(-2400), "-R$ 2.400,00");
    assert.equal(formatarMoeda(0.07), "R$ 0,07");
    assert.equal(formatarMoeda(-0), "R$ 0,00");
  });

  it("formata percentuais, datas e períodos", () => {
    assert.equal(formatarPercentual(50), "50%");
    assert.equal(formatarPercentual(33.33), "33,3%");
    assert.equal(formatarPercentual(null), "—");
    assert.equal(formatarData("2026-12-05"), "05/12/2026");
    assert.equal(formatarData(null), "—");
    assert.equal(formatarDataHora(new Date(2026, 0, 5, 9, 7)), "05/01/2026 09:07");
    assert.equal(descreverPeriodo({ de: null, ate: null }), "Todo o período");
    assert.equal(descreverPeriodo({ de: "2026-01-01", ate: "2026-01-31" }), "01/01/2026 a 31/01/2026");
    assert.equal(descreverPeriodo({ de: "2026-01-01", ate: null }), "A partir de 01/01/2026");
    assert.equal(descreverPeriodo({ de: null, ate: "2026-01-31" }), "Até 31/01/2026");
  });
});

describe("geometria dos gráficos", () => {
  it("fatias somam uma volta e ignoram valores zerados ou negativos", () => {
    const fatias = fatiasDaRosca([50, 0, 25, -3, 25]);
    assert.deepEqual(fatias.map((f) => f.indice), [0, 2, 4]);
    assert.deepEqual(fatias.map((f) => f.fracao), [0.5, 0.25, 0.25]);
    assert.ok(Math.abs(fatias.at(-1).fim - fatias[0].inicio - Math.PI * 2) < 1e-9);
    assert.deepEqual(fatiasDaRosca([0, 0]), []);
    assert.deepEqual(fatiasDaRosca([]), []);
  });

  it("gera um caminho por fatia e dois para a volta completa", () => {
    const base = { cx: 50, cy: 50, raioExterno: 40, raioInterno: 20 };
    const [fatia] = fatiasDaRosca([1, 3]);
    const caminhos = caminhosDaFatia({ ...base, inicio: fatia.inicio, fim: fatia.fim });
    assert.equal(caminhos.length, 1);
    assert.match(caminhos[0], /^M .* A 40 40 0 0 1 .* L .* A 20 20 0 0 0 .* Z$/);
    const [unica] = fatiasDaRosca([7]);
    assert.equal(caminhosDaFatia({ ...base, inicio: unica.inicio, fim: unica.fim }).length, 2);
  });

  it("usa o arco grande para fatias acima de meia volta", () => {
    const [grande] = fatiasDaRosca([3, 1]);
    assert.match(caminhosDaFatia({ cx: 0, cy: 0, raioExterno: 10, raioInterno: 5, inicio: grande.inicio, fim: grande.fim })[0], /A 10 10 0 1 1/);
  });

  it("mantém os maiores itens e soma o resto em 'Outros'", () => {
    const itens = [{ rotulo: "a", valor: 1 }, { rotulo: "b", valor: 5 }, { rotulo: "c", valor: 3 }, { rotulo: "d", valor: 2 }];
    assert.deepEqual(agruparMaiores(itens, 2), [{ rotulo: "b", valor: 5 }, { rotulo: "c", valor: 3 }, { rotulo: "Outros", valor: 3 }]);
    assert.equal(agruparMaiores(itens, 4).length, 4);
    assert.equal(itens[0].rotulo, "a");
  });
});

describe("PDF do relatório financeiro", () => {
  const totaisVazios = { contratado: 0, despesas: 0, pagas: 0, pendentes: 0, saldo: 0, percentualConsumido: null, quantidadeDeDespesas: 0, quantidadeDeProtocolos: 0 };
  const geradoEm = new Date(2026, 11, 5, 14, 30);
  const montar = ({ processos, contratados = new Map(), despesas = [], periodo = { de: null, ate: null } }) => {
    const base = consolidar({ processos, contratados, despesas });
    const detalhes = processos.map((p) => ({ processo: p, despesas: despesas.filter((x) => x.processoId === p.id).map((x) => ({ ...x, valor: x.valorCentavos / 100 })) }));
    return { periodo, geradoEm, ...base, detalhes };
  };
  const protocolo = (id) => ({ id, numero: `${id}/2026`, titulo: `Ação número ${id}`, status: "em aberto" });
  const despesa = (id, processoId, extra = {}) => ({ id, processoId, descricao: `Despesa ${id}`, categoria: "Perícia", valorCentavos: 123_456, data: "2026-11-10", situacao: "paga", ...extra });

  it("gera um PDF A4 válido, com título do documento", async () => {
    const pdf = await gerarPdfFinanceiro(montar({ processos: [protocolo(1)], contratados: new Map([[1, 500_000]]), despesas: [despesa(1, 1)] }));
    assert.equal(pdf.subarray(0, 5).toString(), "%PDF-");
    assert.match(pdf.subarray(-8).toString(), /%%EOF/);
    assert.match(pdf.toString("latin1"), /595\.28 841\.89/);
    assert.ok(pdf.length > 3000);
  });

  it("inclui período, indicadores, protocolos, despesas e rodapé com numeração", async () => {
    const dados = montar({ processos: [protocolo(1), protocolo(2)], contratados: new Map([[1, 500_000]]), despesas: [despesa(1, 1), despesa(2, 1, { situacao: "pendente", categoria: "Custas judiciais" })], periodo: { de: "2026-11-01", ate: "2026-11-30" } });
    const texto = textoDoPdf(await gerarPdfFinanceiro(dados, { comprimir: false }));
    for (const esperado of ["RELATÓRIO FINANCEIRO", "Período: 01/11/2026 a 30/11/2026", "Gerado em 05/12/2026 14:30", "Valor contratado", "R$ 5.000,00", "R$ 2.469,12", "Saldo (contratado - despesas)", "Despesas por categoria", "Participação de cada protocolo nas despesas", "Resumo por protocolo", "1/2026", "2/2026", "Detalhamento das despesas", "Despesa 1", "Despesa 2", "Pendente", "Paga", "Nenhuma despesa no período.", "TOTAL", "Página 1 de"]) {
      assert.ok(texto.includes(esperado), `faltou "${esperado}"`);
    }
  });

  it("não quebra sem protocolos e sem despesas (mostra mensagens de 'sem dados')", async () => {
    const texto = textoDoPdf(await gerarPdfFinanceiro(montar({ processos: [] }), { comprimir: false }));
    assert.ok(texto.includes("Todo o período"));
    assert.ok(texto.includes("Sem dados no período."));
    assert.ok(texto.includes("Nenhum valor contratado informado."));
  });

  it("avisa quando as despesas ultrapassam o contratado", async () => {
    const texto = textoDoPdf(await gerarPdfFinanceiro(montar({ processos: [protocolo(1)], contratados: new Map([[1, 100_000]]), despesas: [despesa(1, 1, { valorCentavos: 250_000 })] }), { comprimir: false }));
    assert.ok(texto.includes("Despesas acima do contratado em R$ 1.500,00"));
  });

  it("quebra em várias páginas com muitos lançamentos, repetindo cabeçalho e numerando", async () => {
    const processos = [protocolo(1), protocolo(2)];
    const despesas = Array.from({ length: 120 }, (_, i) => despesa(i + 1, (i % 2) + 1, { descricao: `Lançamento ${i + 1} ${"muito longo ".repeat(12)}` }));
    const pdf = await gerarPdfFinanceiro(montar({ processos, contratados: new Map([[1, 9_000_000]]), despesas }), { comprimir: false });
    const paginas = contarPaginas(pdf);
    assert.ok(paginas >= 5, `páginas: ${paginas}`);
    const texto = textoDoPdf(pdf);
    assert.ok(texto.includes(`Página ${paginas} de ${paginas}`));
    assert.ok((texto.match(/Descrição/g) ?? []).length > 3);
  });

  it("comprime por padrão (arquivo menor que o sem compressão)", async () => {
    const dados = montar({ processos: [protocolo(1)], contratados: new Map([[1, 500_000]]), despesas: [despesa(1, 1)] });
    assert.ok((await gerarPdfFinanceiro(dados)).length < (await gerarPdfFinanceiro(dados, { comprimir: false })).length);
  });

  it("rejeita a promessa quando os dados estão incompletos", async () => {
    await assert.rejects(gerarPdfFinanceiro({ periodo: {}, geradoEm: geradoEm, totais: totaisVazios }));
  });
});
