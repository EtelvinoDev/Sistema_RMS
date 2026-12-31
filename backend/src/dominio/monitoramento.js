import { aliasDoTribunal, normalizarNumeroCnj, numeroCnjValido } from "./processo-judicial.js";

export const LIMITE_DO_APELIDO = 150;
export const LIMITE_DO_RESPONSAVEL_DO_PROCESSO = 100;

const texto = (valor) => String(valor ?? "").trim();
const vazio = (valor) => valor === null || valor === undefined || valor === "";
const idOpcional = (valor) => (vazio(valor) ? null : Number(valor));

export const normalizarMonitorado = (entrada = {}) =>
  Object.freeze({
    numeroCnj: normalizarNumeroCnj(entrada.numeroCnj) ?? texto(entrada.numeroCnj),
    apelido: texto(entrada.apelido) || null,
    clienteId: idOpcional(entrada.clienteId),
    processoId: idOpcional(entrada.processoId),
    responsavel: texto(entrada.responsavel) || null,
    ativo: entrada.ativo === undefined ? true : Boolean(entrada.ativo),
  });

const idValido = (id) => id === null || (Number.isInteger(id) && id > 0);

const REGRAS = Object.freeze([
  (m) => (numeroCnjValido(m.numeroCnj) ? null : "Número do processo inválido. Use o formato NNNNNNN-DD.AAAA.J.TR.OOOO."),
  (m) => (!numeroCnjValido(m.numeroCnj) || aliasDoTribunal(m.numeroCnj) ? null : "Este tribunal não é coberto pela API pública do DataJud."),
  (m, ctx) => (ctx.numeroJaExiste ? "Este processo já está sendo monitorado." : null),
  (m) => (!m.apelido || m.apelido.length <= LIMITE_DO_APELIDO ? null : `O apelido deve ter no máximo ${LIMITE_DO_APELIDO} caracteres.`),
  (m) => (!m.responsavel || m.responsavel.length <= LIMITE_DO_RESPONSAVEL_DO_PROCESSO ? null : `O responsável deve ter no máximo ${LIMITE_DO_RESPONSAVEL_DO_PROCESSO} caracteres.`),
  (m) => (idValido(m.clienteId) ? null : "Cliente inválido."),
  (m) => (idValido(m.processoId) ? null : "Protocolo inválido."),
  (m, ctx) => (m.clienteId && ctx.clienteExiste === false ? "Cliente não encontrado." : null),
  (m, ctx) => (m.processoId && ctx.processoExiste === false ? "Protocolo não encontrado." : null),
]);

export const validarMonitorado = (monitorado, contexto = {}) => REGRAS.map((regra) => regra(monitorado, contexto)).filter(Boolean);
