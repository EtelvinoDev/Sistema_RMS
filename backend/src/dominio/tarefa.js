import { dataValida } from "../compartilhado/datas.js";
import { LIMITES, nomesLimpos } from "./protocolo.js";

export const STATUS_DA_TAREFA = Object.freeze({
  A_FAZER: "a fazer",
  EM_ANDAMENTO: "em andamento",
  CONCLUIDA: "concluida",
});

export const STATUS_DA_TAREFA_VALIDOS = Object.freeze(Object.values(STATUS_DA_TAREFA));

export const LIMITE_DE_TITULO_DA_TAREFA = 255;
export const LIMITE_DE_ETAPAS = 50;
export const LIMITE_DE_TEXTO_DA_ETAPA = 255;
export const LIMITE_DE_COMENTARIO = 2000;

const texto = (valor) => String(valor ?? "").trim();
const vazio = (valor) => valor === null || valor === undefined || valor === "";

export const normalizarEtapas = (lista) =>
  Object.freeze(
    (Array.isArray(lista) ? lista : [])
      .map((etapa) => Object.freeze({ texto: texto(etapa?.texto), concluida: Boolean(etapa?.concluida) }))
      .filter((etapa) => etapa.texto)
  );

export const normalizarComentarios = (lista) => Object.freeze((Array.isArray(lista) ? lista : []).map(texto).filter(Boolean));

export const validarComentario = (comentario) => {
  const limpo = texto(comentario);
  if (!limpo) return "Escreva o comentário.";
  return limpo.length > LIMITE_DE_COMENTARIO ? `O comentário deve ter no máximo ${LIMITE_DE_COMENTARIO} caracteres.` : null;
};

export const normalizarTarefa = (entrada = {}) =>
  Object.freeze({
    titulo: texto(entrada.titulo),
    descricao: entrada.descricao ? String(entrada.descricao) : "",
    status: vazio(entrada.status) ? STATUS_DA_TAREFA.A_FAZER : entrada.status,
    prazo: entrada.prazo,
    processoId: vazio(entrada.processoId) ? null : Number(entrada.processoId),
    responsaveis: Object.freeze(nomesLimpos(entrada.responsaveis)),
    etapas: normalizarEtapas(entrada.etapas),
    comentarios: normalizarComentarios(entrada.comentarios),
  });

const processoIdValido = (id) => id === null || (Number.isInteger(id) && id > 0);

const REGRAS = Object.freeze([
  (t) => {
    if (!t.titulo) return "Informe o título da tarefa.";
    if (t.titulo.length > LIMITE_DE_TITULO_DA_TAREFA) return `O título deve ter no máximo ${LIMITE_DE_TITULO_DA_TAREFA} caracteres.`;
    return null;
  },
  (t) => (dataValida(t.prazo) ? null : "Informe o prazo da tarefa com uma data válida."),
  (t) => (STATUS_DA_TAREFA_VALIDOS.includes(t.status) ? null : "Status inválido."),
  (t, { processoExiste }) => {
    if (!processoIdValido(t.processoId)) return "Protocolo vinculado inválido.";
    return processoExiste ? null : "O protocolo vinculado não existe.";
  },
  (t) => (t.responsaveis.some((nome) => nome.length > LIMITES.responsavel) ? `Cada responsável deve ter no máximo ${LIMITES.responsavel} caracteres.` : null),
  (t) => (t.etapas.length > LIMITE_DE_ETAPAS ? `A tarefa pode ter no máximo ${LIMITE_DE_ETAPAS} etapas.` : null),
  (t) => (t.etapas.some((etapa) => etapa.texto.length > LIMITE_DE_TEXTO_DA_ETAPA) ? `Cada etapa deve ter no máximo ${LIMITE_DE_TEXTO_DA_ETAPA} caracteres.` : null),
  (t) => t.comentarios.map(validarComentario).find(Boolean) ?? null,
]);

export const validarTarefa = (tarefa, { processoExiste = true } = {}) => REGRAS.map((regra) => regra(tarefa, { processoExiste })).filter(Boolean);

export const reposicionar = (idsDaColuna, id, indice) => {
  const restantes = idsDaColuna.filter((existente) => existente !== id);
  const posicao = Number.isInteger(indice) ? Math.min(Math.max(indice, 0), restantes.length) : restantes.length;
  return [...restantes.slice(0, posicao), id, ...restantes.slice(posicao)];
};

export const estaPendente = (status) => status !== STATUS_DA_TAREFA.CONCLUIDA;
