import { describe, expect, it } from "vitest";
import { agruparPorColuna, camposDaTarefa, colunaVizinha, COLUNAS, filtrarTarefas, moverNaLista, paraEnvioDeTarefa, progressoDasEtapas, reposicionar, responsaveisDasTarefas, situacaoDoPrazo, tarefaVazia, textoDaSituacao, validarFormularioDeTarefa } from "./tarefas.js";

const t = (id, status, posicao, extra = {}) => ({ id, titulo: `T${id}`, status, posicao, prazo: "2026-12-10", responsaveis: [], processoNumero: null, ...extra });
const ids = (lista) => lista.map((x) => x.id);

describe("colunas", () => {
  it("são três, fixas e na ordem do quadro", () => {
    expect(COLUNAS.map((c) => c.titulo)).toEqual(["A fazer", "Em andamento", "Concluído"]);
    expect(Object.isFrozen(COLUNAS)).toBe(true);
  });

  it("agrupa por coluna ordenando pela posição, incluindo colunas vazias", () => {
    const grupos = agruparPorColuna([t(1, "a fazer", 2), t(2, "a fazer", 0), t(3, "concluida", 0)]);
    expect(ids(grupos["a fazer"])).toEqual([2, 1]);
    expect(grupos["em andamento"]).toEqual([]);
    expect(ids(grupos.concluida)).toEqual([3]);
  });

  it("encontra a coluna vizinha e devolve null nas pontas", () => {
    expect(colunaVizinha("a fazer", 1)).toBe("em andamento");
    expect(colunaVizinha("em andamento", -1)).toBe("a fazer");
    expect(colunaVizinha("a fazer", -1)).toBeNull();
    expect(colunaVizinha("concluida", 1)).toBeNull();
  });
});

describe("reposicionar e moverNaLista", () => {
  it("insere no índice, no fim e limita índices fora do intervalo", () => {
    expect(reposicionar([1, 2, 3], 9, 1)).toEqual([1, 9, 2, 3]);
    expect(reposicionar([1, 2], 9)).toEqual([1, 2, 9]);
    expect(reposicionar([1, 2], 9, 99)).toEqual([1, 2, 9]);
    expect(reposicionar([1, 2], 9, -5)).toEqual([9, 1, 2]);
    expect(reposicionar([1, 2, 3, 4], 1, 2)).toEqual([2, 3, 1, 4]);
  });

  it("move para outra coluna na posição pedida e renumera o destino", () => {
    const lista = [t(1, "a fazer", 0), t(2, "a fazer", 1), t(3, "em andamento", 0)];
    const nova = moverNaLista(lista, 1, "em andamento", 0);
    expect(ids(agruparPorColuna(nova)["em andamento"])).toEqual([1, 3]);
    expect(ids(agruparPorColuna(nova)["a fazer"])).toEqual([2]);
  });

  it("reordena dentro da mesma coluna", () => {
    const lista = [t(1, "a fazer", 0), t(2, "a fazer", 1), t(3, "a fazer", 2)];
    expect(ids(agruparPorColuna(moverNaLista(lista, 3, "a fazer", 0))["a fazer"])).toEqual([3, 1, 2]);
  });

  it("sem índice vai para o fim e não altera a lista original", () => {
    const lista = [t(1, "a fazer", 0), t(2, "em andamento", 0)];
    const copia = structuredClone(lista);
    expect(ids(agruparPorColuna(moverNaLista(lista, 1, "em andamento"))["em andamento"])).toEqual([2, 1]);
    expect(lista).toEqual(copia);
  });

  it("ignora tarefa inexistente", () => {
    const lista = [t(1, "a fazer", 0)];
    expect(moverNaLista(lista, 99, "concluida", 0)).toBe(lista);
  });
});

describe("situacaoDoPrazo", () => {
  const hoje = "2026-12-05";
  it("classifica atrasada, hoje e no prazo", () => {
    expect(situacaoDoPrazo({ status: "a fazer", prazo: "2026-12-03" }, hoje)).toEqual({ tipo: "atrasada", dias: 2 });
    expect(situacaoDoPrazo({ status: "em andamento", prazo: hoje }, hoje)).toEqual({ tipo: "hoje" });
    expect(situacaoDoPrazo({ status: "a fazer", prazo: "2026-12-08" }, hoje)).toEqual({ tipo: "no-prazo", dias: 3 });
  });

  it("concluída nunca é atrasada", () => {
    expect(situacaoDoPrazo({ status: "concluida", prazo: "2020-01-01" }, hoje)).toEqual({ tipo: "concluida" });
  });

  it("descreve cada situação com singular e plural", () => {
    expect(textoDaSituacao({ tipo: "atrasada", dias: 1 })).toBe("Atrasada há 1 dia");
    expect(textoDaSituacao({ tipo: "atrasada", dias: 4 })).toBe("Atrasada há 4 dias");
    expect(textoDaSituacao({ tipo: "hoje" })).toBe("Vence hoje");
    expect(textoDaSituacao({ tipo: "no-prazo", dias: 1 })).toBe("Vence em 1 dia");
    expect(textoDaSituacao({ tipo: "concluida" })).toBe("Concluída");
  });
});

describe("filtros", () => {
  const lista = [t(1, "a fazer", 0, { titulo: "Recurso", responsaveis: ["Ana"], processoNumero: "10/2026" }), t(2, "a fazer", 1, { titulo: "Petição", responsaveis: ["Bia", "Ana"] })];

  it("sem filtros devolve tudo", () => {
    expect(ids(filtrarTarefas(lista))).toEqual([1, 2]);
    expect(ids(filtrarTarefas(lista, { responsavel: "", busca: "" }))).toEqual([1, 2]);
  });

  it("filtra por responsável e por texto (título ou número do protocolo), combinando os critérios", () => {
    expect(ids(filtrarTarefas(lista, { responsavel: "Bia" }))).toEqual([2]);
    expect(ids(filtrarTarefas(lista, { busca: " RECURSO " }))).toEqual([1]);
    expect(ids(filtrarTarefas(lista, { busca: "10/2026" }))).toEqual([1]);
    expect(ids(filtrarTarefas(lista, { responsavel: "Ana", busca: "peti" }))).toEqual([2]);
  });

  it("lista responsáveis sem repetição, em ordem alfabética", () => {
    expect(responsaveisDasTarefas(lista)).toEqual(["Ana", "Bia"]);
  });
});

describe("formulário", () => {
  it("começa vazio, na coluna pedida (ou a primeira)", () => {
    expect(tarefaVazia().status).toBe("a fazer");
    expect(tarefaVazia("em andamento").status).toBe("em andamento");
  });

  it("valida título e prazo", () => {
    expect(validarFormularioDeTarefa(tarefaVazia())).toHaveLength(2);
    expect(validarFormularioDeTarefa({ ...tarefaVazia(), titulo: "  " })).toHaveLength(2);
    expect(validarFormularioDeTarefa({ ...tarefaVazia(), titulo: "T", prazo: "2026-12-10" })).toEqual([]);
  });

  it("prepara o envio: remove espaços e converte o vínculo", () => {
    expect(paraEnvioDeTarefa({ ...tarefaVazia(), titulo: " T ", prazo: "2026-12-10", processoId: "7" })).toMatchObject({ titulo: "T", processoId: 7 });
    expect(paraEnvioDeTarefa({ ...tarefaVazia(), titulo: "T", prazo: "2026-12-10" }).processoId).toBeNull();
  });

  it("carrega os campos de uma tarefa existente (vínculo ausente vira vazio)", () => {
    const campos = camposDaTarefa({ titulo: "T", descricao: "d", prazo: "2026-12-10", processoId: null, status: "a fazer", responsaveis: ["Ana"] });
    expect(campos.processoId).toBe("");
    expect(campos.responsaveis).toEqual(["Ana"]);
  });
});

describe("etapas (pontos a marcar)", () => {
  it("conta pontos feitos e total, inclusive sem etapas", () => {
    expect(progressoDasEtapas([{ texto: "A", concluida: true }, { texto: "B", concluida: false }])).toEqual({ feitas: 1, total: 2 });
    expect(progressoDasEtapas([])).toEqual({ feitas: 0, total: 0 });
    expect(progressoDasEtapas(undefined)).toEqual({ feitas: 0, total: 0 });
  });

  it("o formulário novo começa sem etapas nem comentários", () => {
    expect(tarefaVazia()).toMatchObject({ etapas: [], comentarios: [] });
  });

  it("carrega as etapas da tarefa (só texto e marcação) e aceita tarefa sem o campo", () => {
    const base = { titulo: "T", descricao: "", prazo: "2026-12-10", processoId: null, status: "a fazer", responsaveis: [] };
    expect(camposDaTarefa({ ...base, etapas: [{ id: 3, texto: "A", concluida: true }] }).etapas).toEqual([{ texto: "A", concluida: true }]);
    expect(camposDaTarefa(base).etapas).toEqual([]);
  });

  it("no envio, apara as etapas e descarta as vazias", () => {
    const envio = paraEnvioDeTarefa({ ...tarefaVazia(), titulo: "T", prazo: "2026-12-10", etapas: [{ texto: "  A ", concluida: true }, { texto: "   ", concluida: false }], comentarios: ["Nota"] });
    expect(envio.etapas).toEqual([{ texto: "A", concluida: true }]);
    expect(envio.comentarios).toEqual(["Nota"]);
  });
});
