import { dataValida } from "../compartilhado/datas.js";
import { STATUS_VALIDOS } from "./status.js";

export const LIMITES = Object.freeze({ numero: 50, titulo: 255, responsavel: 100 });

const texto = (valor) => String(valor ?? "").trim();

export const nomesLimpos = (lista) => [...new Set((Array.isArray(lista) ? lista : []).map(texto).filter(Boolean))];

export const normalizarProtocolo = (entrada = {}) =>
  Object.freeze({
    numero: texto(entrada.numero),
    titulo: texto(entrada.titulo),
    partes: entrada.partes ? String(entrada.partes) : "",
    descricao: entrada.descricao ? String(entrada.descricao) : "",
    status: entrada.status,
    dataMovimentacao: entrada.dataMovimentacao || "",
    prazo: entrada.prazo,
    responsaveis: Object.freeze(nomesLimpos(entrada.responsaveis)),
  });

const REGRAS = Object.freeze([
  (p, { numeroJaExiste }) => {
    if (!p.numero) return "Informe o número do protocolo.";
    if (numeroJaExiste) return "Já existe um protocolo com este número.";
    if (p.numero.length > LIMITES.numero) return `O número do protocolo deve ter no máximo ${LIMITES.numero} caracteres.`;
    return null;
  },
  (p) => {
    if (!p.titulo) return "Informe o título.";
    if (p.titulo.length > LIMITES.titulo) return `O título deve ter no máximo ${LIMITES.titulo} caracteres.`;
    return null;
  },
  (p) => (STATUS_VALIDOS.includes(p.status) ? null : "Status inválido."),
  (p) => (dataValida(p.prazo) ? null : "Informe o prazo de entrega com uma data válida."),
  (p) => (!p.dataMovimentacao || dataValida(p.dataMovimentacao) ? null : "Data de movimentação inválida."),
  (p) =>
    p.responsaveis.some((nome) => nome.length > LIMITES.responsavel)
      ? `Cada responsável deve ter no máximo ${LIMITES.responsavel} caracteres.`
      : null,
]);

export const validarProtocolo = (protocolo, { numeroJaExiste = false } = {}) =>
  REGRAS.map((regra) => regra(protocolo, { numeroJaExiste })).filter(Boolean);

const CAMPOS_AUDITADOS = Object.freeze([
  ["numero", "Número"],
  ["titulo", "Título"],
  ["partes", "Partes"],
  ["descricao", "Descrição"],
  ["status", "Status"],
  ["dataMovimentacao", "Data de movimentação"],
  ["prazo", "Prazo de entrega"],
  ["responsaveis", "Responsáveis"],
]);

const comparavel = (valor) => (Array.isArray(valor) ? [...valor].sort().join(",") : String(valor ?? ""));

export const camposAlterados = (antes, depois) =>
  CAMPOS_AUDITADOS.filter(([campo]) => comparavel(antes[campo]) !== comparavel(depois[campo])).map(([, rotulo]) => rotulo);
