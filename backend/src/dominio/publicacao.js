import { createHash } from "node:crypto";
import { dataValida } from "../compartilhado/datas.js";
import { normalizarNumeroCnj } from "./processo-judicial.js";

export const UFS = Object.freeze(["AC", "AL", "AP", "AM", "BA", "CE", "DF", "ES", "GO", "MA", "MT", "MS", "MG", "PA", "PB", "PR", "PE", "PI", "RJ", "RN", "RS", "RO", "RR", "SC", "SE", "SP", "TO"]);
export const LIMITE_DO_NOME_DO_ADVOGADO = 150;
export const LIMITE_DO_TEXTO_DA_PUBLICACAO = 200_000;

const texto = (valor) => String(valor ?? "").trim();

const primeiro = (objeto, nomes) => nomes.map((nome) => objeto?.[nome]).find((valor) => valor !== undefined && valor !== null && valor !== "");

export const normalizarAdvogado = (entrada = {}) =>
  Object.freeze({
    nome: texto(entrada.nome),
    numeroOab: texto(entrada.numeroOab).replace(/[^0-9a-zA-Z]/g, "").toUpperCase(),
    ufOab: texto(entrada.ufOab).toUpperCase(),
    ativo: entrada.ativo === undefined ? true : Boolean(entrada.ativo),
  });

const REGRAS_DO_ADVOGADO = Object.freeze([
  (a) => (a.nome ? null : "Informe o nome do advogado."),
  (a) => (a.nome.length > LIMITE_DO_NOME_DO_ADVOGADO ? `O nome deve ter no máximo ${LIMITE_DO_NOME_DO_ADVOGADO} caracteres.` : null),
  (a) => (/^\d{1,7}[A-Z]?$/.test(a.numeroOab) ? null : "Número da OAB inválido: informe os dígitos, com a letra de inscrição suplementar se houver (ex.: 12345 ou 12345A)."),
  (a) => (UFS.includes(a.ufOab) ? null : "Selecione a UF da OAB."),
]);

export const validarAdvogado = (advogado) => REGRAS_DO_ADVOGADO.map((regra) => regra(advogado)).filter(Boolean);

export const assinaturaDaPublicacao = ({ identificador, numeroCnj, dataDisponibilizacao, tipo, texto: corpo }) =>
  createHash("sha256").update([identificador ?? "", numeroCnj ?? "", dataDisponibilizacao, tipo ?? "", corpo ?? ""].join("|")).digest("hex");

export const normalizarPublicacao = (bruto) => {
  const data = texto(primeiro(bruto, ["data_disponibilizacao", "dataDisponibilizacao", "datadisponibilizacao"])).slice(0, 10);
  const corpo = texto(primeiro(bruto, ["texto"]));
  const numeroCnj = normalizarNumeroCnj(primeiro(bruto, ["numero_processo", "numeroProcesso", "numeroprocessocommascara"]));
  const identificador = primeiro(bruto, ["id", "hash"]);
  if (!dataValida(data) || (!corpo && !numeroCnj)) return null;
  const publicacao = {
    identificador: identificador === undefined ? null : String(identificador),
    numeroCnj,
    tribunal: texto(primeiro(bruto, ["siglaTribunal", "sigla_tribunal"])).toLowerCase().slice(0, 20) || null,
    orgao: texto(primeiro(bruto, ["nomeOrgao", "nome_orgao"])).slice(0, 255) || null,
    classe: texto(primeiro(bruto, ["nomeClasse", "nome_classe"])).slice(0, 255) || null,
    tipo: texto(primeiro(bruto, ["tipoComunicacao", "tipo_comunicacao", "tipoDocumento"])).slice(0, 100) || null,
    dataDisponibilizacao: data,
    texto: corpo.slice(0, LIMITE_DO_TEXTO_DA_PUBLICACAO),
    link: texto(primeiro(bruto, ["link"])).slice(0, 500) || null,
  };
  const extras = {
    meio: texto(primeiro(bruto, ["meiocompleto", "meioCompleto", "meio"])).slice(0, 100) || null,
    partes: (Array.isArray(bruto?.destinatarios) ? bruto.destinatarios : []).map((d) => texto(d?.nome)).filter(Boolean),
    advogados: (Array.isArray(bruto?.destinatarioadvogados) ? bruto.destinatarioadvogados : [])
      .map(({ advogado: a } = {}) => (a?.nome ? `${texto(a.nome)}${a.numero_oab ? ` - OAB ${texto(a.numero_oab)}/${texto(a.uf_oab)}` : ""}` : ""))
      .filter(Boolean),
  };
  return Object.freeze({ ...publicacao, ...extras, assinatura: assinaturaDaPublicacao(publicacao) });
};

export const trechoDoTexto = (valor, tamanho = 300) => {
  const limpo = texto(valor).replace(/\s+/g, " ");
  return limpo.length > tamanho ? `${limpo.slice(0, tamanho - 1)}…` : limpo;
};
