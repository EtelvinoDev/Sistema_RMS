import { createHash } from "node:crypto";

export const CLASSIFICACOES_DE_MOVIMENTACAO = Object.freeze(["despacho", "decisao", "sentenca", "intimacao", "audiencia", "peticao", "juntada", "outros"]);
export const LIMITE_DO_RESUMO = 2000;

const texto = (valor) => String(valor ?? "").trim();

const legivel = (nome) => {
  const comEspacos = texto(nome).replaceAll("_", " ");
  return comEspacos.charAt(0).toUpperCase() + comEspacos.slice(1);
};

const complementosEmTexto = (lista) =>
  (Array.isArray(lista) ? lista : [])
    .map((c) => [legivel(c?.nome), texto(c?.descricao || c?.valor)].filter(Boolean).join(": "))
    .filter(Boolean)
    .join("; ");

export const assinaturaDaMovimentacao = ({ grau, codigo, nome, dataHora, complementos }) =>
  createHash("sha256").update([grau ?? "", codigo ?? "", nome, dataHora.toISOString(), complementos].join("|")).digest("hex");

export const normalizarMovimento = (bruto, grau) => {
  const dataHora = new Date(bruto?.dataHora);
  const nome = texto(bruto?.nome);
  if (Number.isNaN(dataHora.getTime()) || !nome) return null;
  const movimento = {
    grau: texto(grau) || null,
    codigo: Number.isInteger(bruto?.codigo) ? bruto.codigo : null,
    nome: nome.slice(0, 255),
    complementos: complementosEmTexto(bruto?.complementosTabelados),
    dataHora,
  };
  return Object.freeze({ ...movimento, assinatura: assinaturaDaMovimentacao(movimento) });
};

export const classificacaoValida = (valor) => (CLASSIFICACOES_DE_MOVIMENTACAO.includes(texto(valor).toLowerCase()) ? texto(valor).toLowerCase() : "outros");

export const validarResumo = (resumo) => {
  const limpo = texto(resumo);
  if (!limpo) return "Informe o resumo da movimentação.";
  return limpo.length > LIMITE_DO_RESUMO ? `O resumo deve ter no máximo ${LIMITE_DO_RESUMO} caracteres.` : null;
};
