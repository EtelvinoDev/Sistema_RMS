import { diasDeAtraso, somarDias } from "./datas.js";
import { formatarData } from "./formatar.js";

export const STATUS = Object.freeze(["em aberto", "deferido", "arquivado"]);

export const FILTROS_DE_PRAZO = Object.freeze([
  { valor: "", rotulo: "Qualquer prazo" },
  { valor: "vencidos", rotulo: "Vencidos" },
  { valor: "7", rotulo: "Próximos 7 dias" },
  { valor: "30", rotulo: "Próximos 30 dias" },
]);

export const protocoloVazio = () => ({ numero: "", titulo: "", partes: "", descricao: "", status: "em aberto", dataMovimentacao: "", prazo: "", responsaveis: [] });

export const responsaveisDisponiveis = (lista) => [...new Set(lista.flatMap((p) => p.responsaveis))];

export const contarPorStatus = (lista) => Object.fromEntries(STATUS.map((status) => [status, lista.filter((p) => p.status === status).length]));

/** Protocolos acessados mais recentemente (não altera a lista original). */
export const maisRecentes = (lista, limite = 5) =>
  lista
    .filter((p) => p.ultimoAcesso)
    .sort((a, b) => b.ultimoAcesso.localeCompare(a.ultimoAcesso))
    .slice(0, limite);

/** Cada filtro preenchido vira um predicado; o protocolo precisa satisfazer todos (composição). */
const criteriosDe = ({ busca, status, responsavel, prazo }, hoje) => {
  const termo = busca?.trim().toLowerCase();
  return [
    termo && ((p) => [p.numero, p.titulo, ...p.responsaveis].some((valor) => valor.toLowerCase().includes(termo))),
    status && ((p) => p.status === status),
    responsavel && ((p) => p.responsaveis.includes(responsavel)),
    prazo === "vencidos" && ((p) => p.prazo < hoje),
    prazo && prazo !== "vencidos" && ((p) => p.prazo >= hoje && p.prazo <= somarDias(hoje, Number(prazo))),
  ].filter(Boolean);
};

export const filtrarProtocolos = (lista, filtros, hoje) => {
  const criterios = criteriosDe(filtros, hoje);
  return lista.filter((p) => criterios.every((criterio) => criterio(p)));
};

/** Validação imediata do formulário (o servidor repete as mesmas regras). */
export const validarFormulario = (campos, lista, idAtual) => {
  const numero = campos.numero.trim();
  const erros = [];
  if (!numero) erros.push("Informe o número do protocolo.");
  else if (lista.some((p) => p.numero === numero && p.id !== idAtual)) erros.push("Já existe um protocolo com este número.");
  if (!campos.titulo.trim()) erros.push("Informe o título.");
  if (!campos.prazo) erros.push("Informe o prazo de entrega.");
  return erros;
};

export const paraEnvio = (campos) => ({
  numero: campos.numero.trim(),
  titulo: campos.titulo.trim(),
  partes: campos.partes,
  descricao: campos.descricao,
  status: campos.status,
  dataMovimentacao: campos.dataMovimentacao,
  prazo: campos.prazo,
  responsaveis: campos.responsaveis,
});

export const perguntaDeStatus = (numero, destino) =>
  destino === "arquivado" ? `Arquivar o protocolo ${numero}?` : `Encerrar o protocolo ${numero} como deferido?`;

export const textoDaNotificacao = (prazo, hoje) => {
  const dias = diasDeAtraso(prazo, hoje);
  if (dias <= 0) return "O prazo de entrega é hoje";
  return `Em atraso há ${dias} ${dias === 1 ? "dia" : "dias"} (prazo: ${formatarData(prazo)})`;
};
