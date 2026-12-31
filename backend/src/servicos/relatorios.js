import { formatarDiaLocal } from "../compartilhado/datas.js";

export const criarServicoDeRelatorios = ({ financeiro, gerarPdf, relogio }) => ({
  async financeiroEmPdf(consulta) {
    const dados = await financeiro.relatorio(consulta);
    return { arquivo: await gerarPdf(dados), nome: `relatorio-financeiro-${formatarDiaLocal(relogio.agora())}.pdf` };
  },
});
