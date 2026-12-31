import { formatarDiaLocal } from "./datas.js";
import { agruparMaiores } from "./graficos.js";

export const SEM_PERIODO = Object.freeze({ de: "", ate: "" });

const DATA_ISO = /^\d{4}-\d{2}-\d{2}$/;
const dataValida = (valor) => DATA_ISO.test(valor) && formatarDiaLocalDeTexto(valor) === valor;
const formatarDiaLocalDeTexto = (valor) => {
  const [ano, mes, dia] = valor.split("-").map(Number);
  return formatarDiaLocal(new Date(ano, mes - 1, dia));
};

export const validarPeriodo = ({ de, ate }) => {
  if (de && !dataValida(de)) return "Data inicial inválida.";
  if (ate && !dataValida(ate)) return "Data final inválida.";
  if (de && ate && de > ate) return "A data inicial não pode ser depois da data final.";
  return null;
};

export const periodoRapido = (tipo, hoje = new Date()) => {
  const ano = hoje.getFullYear();
  const mes = hoje.getMonth();
  if (tipo === "mes") return { de: formatarDiaLocal(new Date(ano, mes, 1)), ate: formatarDiaLocal(new Date(ano, mes + 1, 0)) };
  if (tipo === "ano") return { de: `${ano}-01-01`, ate: `${ano}-12-31` };
  return SEM_PERIODO;
};

export const montarConsulta = ({ de, ate }) => {
  const partes = [de && `de=${de}`, ate && `ate=${ate}`].filter(Boolean);
  return partes.length ? `?${partes.join("&")}` : "";
};

export const itensDeConsumo = (totais) =>
  totais.contratado > 0
    ? [
        { rotulo: "Despesas", valor: totais.despesas, cor: totais.saldo < 0 ? "#b32222" : "#315B96" },
        { rotulo: "Saldo disponível", valor: Math.max(totais.saldo, 0), cor: "#2f8f5b" },
      ]
    : [];

export const itensPorCategoria = (porCategoria) => porCategoria.map((c) => ({ rotulo: c.categoria, valor: c.valor }));

export const itensPorProtocolo = (porProcesso, limite = 5) => agruparMaiores(porProcesso.map((p) => ({ rotulo: p.numero, valor: p.despesas })), limite);

export const maioresConsumos = (porProcesso, limite = 8) =>
  porProcesso
    .filter((p) => p.despesas > 0 || p.contratado > 0)
    .sort((a, b) => b.despesas - a.despesas)
    .slice(0, limite);

export const ordenarLinhas = (linhas, chave, direcao = "asc") => {
  const fator = direcao === "asc" ? 1 : -1;
  const comparar = (a, b) => (chave === "numero" ? a.numero.localeCompare(b.numero, "pt-BR", { numeric: true }) : (a[chave] ?? -Infinity) - (b[chave] ?? -Infinity));
  return [...linhas].sort((a, b) => fator * comparar(a, b));
};

export const despesaVazia = (hoje = formatarDiaLocal()) => ({ descricao: "", categoria: "", valor: "", data: hoje, situacao: "pendente" });

export const camposDaDespesa = (despesa) => ({ descricao: despesa.descricao, categoria: despesa.categoria, valor: despesa.valor.toFixed(2).replace(".", ","), data: despesa.data, situacao: despesa.situacao });
