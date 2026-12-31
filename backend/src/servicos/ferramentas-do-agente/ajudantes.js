import { formatarDiaLocal } from "../../compartilhado/datas.js";

export const LIMITE_DE_ITENS = 30;
export const LIMITE_DO_RESULTADO_EM_CARACTERES = 12_000;
export const TRECHO_DA_PUBLICACAO = 400;
export const MOVIMENTACOES_POR_PROCESSO = 15;
export const MAIORES_DESPESAS = 10;
export const PUBLICACOES_POR_PROCESSO = 5;
export const TEXTO_DA_PUBLICACAO_DO_PROCESSO = 2500;
export const DIAS_DA_AGENDA_PADRAO = 7;
const DIAS_PARA_A_VENCER = 7;
const MS_POR_DIA = 86_400_000;

export const hojeDo = (relogio) => () => formatarDiaLocal(relogio.agora());

export const somarDias = (iso, dias) => new Date(Date.parse(`${iso}T00:00:00Z`) + dias * MS_POR_DIA).toISOString().slice(0, 10);

export const situacaoDoPrazo = (prazoFinal, hoje) => {
  const dias = Math.round((new Date(`${prazoFinal}T00:00:00Z`) - new Date(`${hoje}T00:00:00Z`)) / MS_POR_DIA);
  if (dias < 0) return { situacao: "vencido", dias_para_vencer: dias };
  if (dias === 0) return { situacao: "vence_hoje", dias_para_vencer: 0 };
  return { situacao: dias <= DIAS_PARA_A_VENCER ? "a_vencer" : "no_prazo", dias_para_vencer: dias };
};

export const dadosDoPrazo = (p, hoje) =>
  p.prazo
    ? { providencia: p.prazo.acao, prazo_final: p.prazo.prazoFinal, dias: p.prazo.dias, tipo_de_dias: p.prazo.tipoDeDias, confianca: p.prazo.confianca, publicado_em: p.publicadoEm, inicio_do_prazo: p.inicioDoPrazo, ...situacaoDoPrazo(p.prazo.prazoFinal, hoje) }
    : null;

export const semAcento = (valor) => String(valor ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

export const contem = (campos, busca) => !busca || semAcento(campos.join(" ")).includes(semAcento(busca).trim());

export const lista = (itens) => ({ total: itens.length, exibidos: Math.min(itens.length, LIMITE_DE_ITENS), itens: itens.slice(0, LIMITE_DE_ITENS) });

export const esquema = (propriedades = {}, obrigatorias = []) => ({ type: "object", properties: propriedades, required: obrigatorias });
