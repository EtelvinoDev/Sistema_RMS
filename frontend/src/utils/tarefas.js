import { diasDeAtraso } from "./datas.js";

export const STATUS_CONCLUIDA = "concluida";

export const LIMITE_DE_TEXTO_DA_ETAPA = 255;
export const LIMITE_DE_COMENTARIO = 2000;
export const AUTOR_DO_RASCUNHO = "Você";

export const COLUNAS = Object.freeze([
  { valor: "a fazer", titulo: "A fazer" },
  { valor: "em andamento", titulo: "Em andamento" },
  { valor: STATUS_CONCLUIDA, titulo: "Concluído" },
]);

const porPosicao = (a, b) => a.posicao - b.posicao || a.id - b.id;

export const agruparPorColuna = (tarefas) => Object.fromEntries(COLUNAS.map(({ valor }) => [valor, tarefas.filter((t) => t.status === valor).sort(porPosicao)]));

export const reposicionar = (ids, id, indice) => {
  const restantes = ids.filter((existente) => existente !== id);
  const posicao = Number.isInteger(indice) ? Math.min(Math.max(indice, 0), restantes.length) : restantes.length;
  return [...restantes.slice(0, posicao), id, ...restantes.slice(posicao)];
};

export const moverNaLista = (tarefas, id, status, indice) => {
  if (!tarefas.some((t) => t.id === id)) return tarefas;
  const idsDoDestino = agruparPorColuna(tarefas)[status].map((t) => t.id);
  const posicoes = new Map(reposicionar(idsDoDestino, id, indice).map((tarefaId, posicao) => [tarefaId, posicao]));
  return tarefas.map((t) => (posicoes.has(t.id) ? { ...t, status: t.id === id ? status : t.status, posicao: posicoes.get(t.id) } : t));
};

export const colunaVizinha = (status, direcao) => COLUNAS[COLUNAS.findIndex((c) => c.valor === status) + direcao]?.valor ?? null;

export const situacaoDoPrazo = (tarefa, hoje) => {
  if (tarefa.status === STATUS_CONCLUIDA) return { tipo: "concluida" };
  const dias = diasDeAtraso(tarefa.prazo, hoje);
  if (dias > 0) return { tipo: "atrasada", dias };
  if (dias === 0) return { tipo: "hoje" };
  return { tipo: "no-prazo", dias: -dias };
};

const plural = (quantidade) => `${quantidade} ${quantidade === 1 ? "dia" : "dias"}`;

export const textoDaSituacao = (situacao) =>
  ({
    atrasada: `Atrasada há ${plural(situacao.dias ?? 0)}`,
    hoje: "Vence hoje",
    "no-prazo": `Vence em ${plural(situacao.dias ?? 0)}`,
    concluida: "Concluída",
  })[situacao.tipo];

export const responsaveisDasTarefas = (tarefas) => [...new Set(tarefas.flatMap((t) => t.responsaveis))].sort();

export const filtrarTarefas = (tarefas, { responsavel, busca } = {}) => {
  const termo = busca?.trim().toLowerCase();
  const criterios = [
    responsavel && ((t) => t.responsaveis.includes(responsavel)),
    termo && ((t) => [t.titulo, t.processoNumero ?? ""].some((valor) => valor.toLowerCase().includes(termo))),
  ].filter(Boolean);
  return tarefas.filter((t) => criterios.every((criterio) => criterio(t)));
};

export const progressoDasEtapas = (etapas = []) => ({ feitas: etapas.filter((e) => e.concluida).length, total: etapas.length });

export const tarefaVazia = (status = COLUNAS[0].valor) => ({ titulo: "", descricao: "", prazo: "", processoId: "", status, responsaveis: [], etapas: [], comentarios: [] });

export const camposDaTarefa = (tarefa) => ({
  titulo: tarefa.titulo,
  descricao: tarefa.descricao,
  prazo: tarefa.prazo,
  processoId: tarefa.processoId ?? "",
  status: tarefa.status,
  responsaveis: tarefa.responsaveis,
  etapas: (tarefa.etapas ?? []).map(({ texto, concluida }) => ({ texto, concluida })),
  comentarios: [],
});

export const validarFormularioDeTarefa = (campos) => {
  const erros = [];
  if (!campos.titulo.trim()) erros.push("Informe o título da tarefa.");
  if (!campos.prazo) erros.push("Informe o prazo da tarefa.");
  return erros;
};

export const paraEnvioDeTarefa = (campos) => ({
  titulo: campos.titulo.trim(),
  descricao: campos.descricao,
  prazo: campos.prazo,
  status: campos.status,
  processoId: campos.processoId ? Number(campos.processoId) : null,
  responsaveis: campos.responsaveis,
  etapas: campos.etapas.map(({ texto, concluida }) => ({ texto: texto.trim(), concluida })).filter((e) => e.texto),
  comentarios: campos.comentarios,
});
