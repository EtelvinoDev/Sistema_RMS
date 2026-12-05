import { formatarDiaLocal } from "../compartilhado/datas.js";

export const criarServicoDeNotificacoes = ({ repos, relogio }) => {
  /** Garante que todo protocolo em aberto vencido (ou que vence hoje) tenha sua notificação. */
  const sincronizar = () => {
    const agora = relogio.agora();
    return repos.notificacoes.gerarPendentes(formatarDiaLocal(agora), agora);
  };

  return {
    async listar() {
      await sincronizar();
      const itens = await repos.notificacoes.listarVigentes();
      return { naoLidas: itens.filter((n) => !n.lida).length, itens };
    },

    async marcarTodasComoLidas() {
      await sincronizar();
      await repos.notificacoes.marcarTodasLidas(relogio.agora());
    },

    marcarComoLida: (id) => repos.notificacoes.marcarLida(id, relogio.agora()),
  };
};
