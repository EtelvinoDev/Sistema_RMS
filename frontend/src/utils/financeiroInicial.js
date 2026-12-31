import { interpretarValor } from "./dinheiro.js";
import { despesaVazia } from "./financeiro.js";

export { despesaVazia };

export const despesaEmBranco = (d) => !d.descricao.trim() && !String(d.valor).trim() && !d.categoria;

export const validarFinanceiroInicial = ({ valorContratado, despesas }) => {
  const erros = [];
  if (valorContratado.trim() && interpretarValor(valorContratado) === null) erros.push("Valor contratado inválido (ex.: 5.000,00).");
  despesas.filter((d) => !despesaEmBranco(d)).forEach((d, i) => {
    const prefixo = `Despesa ${i + 1}:`;
    if (!d.descricao.trim()) erros.push(`${prefixo} informe a descrição.`);
    if (!d.categoria) erros.push(`${prefixo} escolha a categoria.`);
    const valor = interpretarValor(d.valor);
    if (valor === null || valor <= 0) erros.push(`${prefixo} informe um valor maior que zero.`);
    if (!d.data) erros.push(`${prefixo} informe a data.`);
  });
  return erros;
};

export const enviarFinanceiroInicial = async (api, processoId, { valorContratado, valorInicial, despesas }) => {
  try {
    if (valorContratado.trim() && valorContratado.trim() !== valorInicial.trim()) await api.put(`/api/processos/${processoId}/financeiro`, { valorContratado: interpretarValor(valorContratado) });
    for (const d of despesas.filter((x) => !despesaEmBranco(x))) {
      await api.post(`/api/processos/${processoId}/despesas`, { descricao: d.descricao.trim(), categoria: d.categoria, valor: interpretarValor(d.valor), data: d.data, situacao: d.situacao });
    }
    return "";
  } catch (falha) {
    return falha.message;
  }
};
