import { formatarDiaLocal } from "../compartilhado/datas.js";
import { ordenarNotificacoes } from "../dominio/notificacao.js";
import { temAcesso } from "../dominio/usuario.js";

export const criarServicoDeNotificacoes = ({ repos, relogio }) => {
  const sincronizar = () => {
    const agora = relogio.agora();
    const hoje = formatarDiaLocal(agora);
    return Promise.all([repos.notificacoes.gerarPendentes(hoje, agora), repos.notificacoesDeTarefas.gerarPendentes(hoje, agora)]);
  };

  const fontes = [
    { segmento: "protocolos", listar: () => repos.notificacoes.listarVigentes(), marcarTodasLidas: (agora) => repos.notificacoes.marcarTodasLidas(agora) },
    { segmento: "tarefas", listar: () => repos.notificacoesDeTarefas.listarVigentes(), marcarTodasLidas: (agora) => repos.notificacoesDeTarefas.marcarTodasLidas(agora) },
    { segmento: "publicacoes", listar: () => repos.publicacoes.listarParaNotificacao(), marcarTodasLidas: (agora) => repos.publicacoes.marcarTodasNotificacoesLidas(agora) },
    { segmento: "publicacoes", listar: () => repos.alertas.listarParaNotificacao(), marcarTodasLidas: (agora) => repos.alertas.marcarTodasLidas(agora) },
  ];
  const fontesPermitidas = (acesso) => fontes.filter((fonte) => temAcesso(acesso, [fonte.segmento]));

  return {
    async listar(acesso) {
      await sincronizar();
      const listas = await Promise.all(fontesPermitidas(acesso).map((fonte) => fonte.listar()));
      const itens = ordenarNotificacoes(listas.flat());
      return { naoLidas: itens.filter((n) => !n.lida).length, itens };
    },

    async marcarTodasComoLidas(acesso) {
      await sincronizar();
      const agora = relogio.agora();
      await Promise.all(fontesPermitidas(acesso).map((fonte) => fonte.marcarTodasLidas(agora)));
    },

    marcarComoLida: (id) => repos.notificacoes.marcarLida(id, relogio.agora()),

    marcarTarefaComoLida: (id) => repos.notificacoesDeTarefas.marcarLida(id, relogio.agora()),

    marcarPrazoComoLido: (id) => repos.alertas.marcarLida(id, relogio.agora()),

    marcarPublicacaoComoLida: (id) => repos.publicacoes.marcarNotificacaoLida(id, relogio.agora()),
  };
};
