import { agruparPor } from "../compartilhado/colecoes.js";
import { dataValida } from "../compartilhado/datas.js";

export const CATEGORIAS_DE_DESPESA = Object.freeze(["Custas judiciais", "Honorários", "Perícia", "Diligências", "Cartório e certidões", "Deslocamento", "Outras"]);

export const SITUACAO_DA_DESPESA = Object.freeze({ PENDENTE: "pendente", PAGA: "paga" });
export const SITUACOES_VALIDAS = Object.freeze(Object.values(SITUACAO_DA_DESPESA));

export const LIMITE_DE_DESCRICAO = 255;
export const VALOR_MAXIMO_EM_CENTAVOS = 99_999_999_999;

export const reaisParaCentavos = (valor) => {
  let numero = valor;
  if (typeof numero === "string") {
    if (!/^\d+(\.\d{1,2})?$/.test(numero.trim())) return null;
    numero = Number(numero);
  }
  if (typeof numero !== "number" || !Number.isFinite(numero) || numero < 0) return null;
  const centavos = Math.round(numero * 100);
  if (Math.abs(numero * 100 - centavos) > 1e-6) return null;
  return centavos > VALOR_MAXIMO_EM_CENTAVOS ? null : centavos;
};

export const centavosParaReais = (centavos) => centavos / 100;

export const percentual = (parte, total) => (total > 0 ? Math.round((parte * 10_000) / total) / 100 : 0);

const somar = (itens, campo) => itens.reduce((soma, item) => soma + campo(item), 0);
const texto = (valor) => String(valor ?? "").trim();
const vazio = (valor) => valor === null || valor === undefined || valor === "";

export const normalizarDespesa = (entrada = {}) =>
  Object.freeze({
    descricao: texto(entrada.descricao),
    categoria: texto(entrada.categoria),
    valorCentavos: reaisParaCentavos(entrada.valor),
    data: entrada.data,
    situacao: vazio(entrada.situacao) ? SITUACAO_DA_DESPESA.PENDENTE : entrada.situacao,
  });

const REGRAS_DA_DESPESA = Object.freeze([
  (d) => {
    if (!d.descricao) return "Informe a descrição da despesa.";
    return d.descricao.length > LIMITE_DE_DESCRICAO ? `A descrição deve ter no máximo ${LIMITE_DE_DESCRICAO} caracteres.` : null;
  },
  (d) => (CATEGORIAS_DE_DESPESA.includes(d.categoria) ? null : "Categoria inválida."),
  (d) => (d.valorCentavos !== null && d.valorCentavos > 0 ? null : "Informe um valor maior que zero, com até duas casas decimais."),
  (d) => (dataValida(d.data) ? null : "Informe a data da despesa."),
  (d) => (SITUACOES_VALIDAS.includes(d.situacao) ? null : "Situação inválida."),
]);

export const validarDespesa = (despesa) => REGRAS_DA_DESPESA.map((regra) => regra(despesa)).filter(Boolean);

export const normalizarValorContratado = (valor) => reaisParaCentavos(valor);

export const normalizarPeriodo = (consulta = {}) => Object.freeze({ de: vazio(consulta.de) ? null : consulta.de, ate: vazio(consulta.ate) ? null : consulta.ate });

export const validarPeriodo = ({ de, ate }) => {
  const erros = [];
  if (de !== null && !dataValida(de)) erros.push("Data inicial inválida.");
  if (ate !== null && !dataValida(ate)) erros.push("Data final inválida.");
  if (!erros.length && de !== null && ate !== null && de > ate) erros.push("A data inicial não pode ser depois da data final.");
  return erros;
};

const ehPaga = (despesa) => despesa.situacao === SITUACAO_DA_DESPESA.PAGA;

const emReais = (linha) => ({
  ...linha,
  contratado: centavosParaReais(linha.contratado),
  despesas: centavosParaReais(linha.despesas),
  pagas: centavosParaReais(linha.pagas),
  pendentes: centavosParaReais(linha.pendentes),
  saldo: centavosParaReais(linha.saldo),
});

const linhaDeProtocolo = (processo, contratado, despesas) => {
  const total = somar(despesas, (d) => d.valorCentavos);
  const pagas = somar(despesas.filter(ehPaga), (d) => d.valorCentavos);
  return { processoId: processo.id, numero: processo.numero, titulo: processo.titulo, status: processo.status, contratado, despesas: total, pagas, pendentes: total - pagas, saldo: contratado - total };
};

const porCategoria = (despesas) => {
  const total = somar(despesas, (d) => d.valorCentavos);
  return [...agruparPor(despesas, (d) => d.categoria)]
    .map(([categoria, grupo]) => ({ categoria, centavos: somar(grupo, (d) => d.valorCentavos), quantidade: grupo.length }))
    .sort((a, b) => b.centavos - a.centavos || a.categoria.localeCompare(b.categoria, "pt-BR"))
    .map(({ categoria, centavos, quantidade }) => ({ categoria, valor: centavosParaReais(centavos), quantidade, percentual: percentual(centavos, total) }));
};

export const consolidar = ({ processos, contratados, despesas }) => {
  const despesasPorProtocolo = agruparPor(despesas, (d) => d.processoId);
  const linhas = processos.map((p) => linhaDeProtocolo(p, contratados.get(p.id) ?? 0, despesasPorProtocolo.get(p.id) ?? []));
  const totalDespesas = somar(linhas, (l) => l.despesas);
  const totalContratado = somar(linhas, (l) => l.contratado);
  const totalPagas = somar(linhas, (l) => l.pagas);

  return {
    totais: {
      contratado: centavosParaReais(totalContratado),
      despesas: centavosParaReais(totalDespesas),
      pagas: centavosParaReais(totalPagas),
      pendentes: centavosParaReais(totalDespesas - totalPagas),
      saldo: centavosParaReais(totalContratado - totalDespesas),
      percentualConsumido: totalContratado > 0 ? percentual(totalDespesas, totalContratado) : null,
      quantidadeDeDespesas: despesas.length,
      quantidadeDeProtocolos: processos.length,
    },
    porCategoria: porCategoria(despesas),
    porProcesso: linhas.map((l) => ({ ...emReais(l), percentualConsumido: l.contratado > 0 ? percentual(l.despesas, l.contratado) : null, participacao: percentual(l.despesas, totalDespesas) })),
  };
};
