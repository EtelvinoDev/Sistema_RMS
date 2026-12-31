import { reaisParaCentavos } from "./financeiro.js";

export const ETAPAS_DO_FUNIL = Object.freeze({
  NOVO_CONTATO: "novo contato",
  EM_ATENDIMENTO: "em atendimento",
  PROPOSTA_ENVIADA: "proposta enviada",
  CONTRATADO: "contratado",
  PERDIDO: "perdido",
});
export const ETAPAS_VALIDAS = Object.freeze(Object.values(ETAPAS_DO_FUNIL));
export const ETAPAS_FINAIS = Object.freeze([ETAPAS_DO_FUNIL.CONTRATADO, ETAPAS_DO_FUNIL.PERDIDO]);

export const AREAS_DE_ATUACAO = Object.freeze(["Previdenciário", "Trabalhista", "Cível", "Família e sucessões", "Criminal", "Empresarial", "Tributário", "Consumidor", "Outra"]);

export const LIMITE_DE_TITULO = 255;
export const LIMITE_DE_ORIGEM = 60;
export const LIMITE_DE_RESPONSAVEL = 100;

const texto = (valor) => String(valor ?? "").trim();
const vazio = (valor) => valor === null || valor === undefined || valor === "";

export const normalizarOportunidade = (entrada = {}) =>
  Object.freeze({
    clienteId: vazio(entrada.clienteId) ? null : Number(entrada.clienteId),
    titulo: texto(entrada.titulo),
    area: texto(entrada.area),
    etapa: vazio(entrada.etapa) ? ETAPAS_DO_FUNIL.NOVO_CONTATO : entrada.etapa,
    origem: texto(entrada.origem) || null,
    valorEstimado: vazio(entrada.valorEstimado) ? null : entrada.valorEstimado,
    responsavel: texto(entrada.responsavel) || null,
    observacoes: entrada.observacoes ? String(entrada.observacoes) : "",
  });

export const centavosDaOportunidade = (oportunidade) => (vazio(oportunidade.valorEstimado) ? null : reaisParaCentavos(oportunidade.valorEstimado));

const REGRAS = Object.freeze([
  (o) => (Number.isInteger(o.clienteId) && o.clienteId > 0 ? null : "Selecione o cliente."),
  (o) => (o.titulo ? null : "Informe o título da oportunidade."),
  (o) => (o.titulo.length > LIMITE_DE_TITULO ? `O título deve ter no máximo ${LIMITE_DE_TITULO} caracteres.` : null),
  (o) => (AREAS_DE_ATUACAO.includes(o.area) ? null : "Selecione a área de atuação."),
  (o) => (ETAPAS_VALIDAS.includes(o.etapa) ? null : "Etapa do funil inválida."),
  (o) => (!o.origem || o.origem.length <= LIMITE_DE_ORIGEM ? null : `A origem deve ter no máximo ${LIMITE_DE_ORIGEM} caracteres.`),
  (o) => (!o.responsavel || o.responsavel.length <= LIMITE_DE_RESPONSAVEL ? null : `O responsável deve ter no máximo ${LIMITE_DE_RESPONSAVEL} caracteres.`),
  (o) => (vazio(o.valorEstimado) || centavosDaOportunidade(o) !== null ? null : "Valor estimado inválido: use um número positivo com até 2 casas."),
]);

export const validarOportunidade = (oportunidade) => REGRAS.map((regra) => regra(oportunidade)).filter(Boolean);
