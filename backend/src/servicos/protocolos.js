import { ErroDeConflito, ErroDeRequisicao, ErroDeValidacao, ErroNaoEncontrado } from "../compartilhado/erros.js";
import { camposAlterados, normalizarProtocolo, validarProtocolo } from "../dominio/protocolo.js";
import { acaoDeEncerramento, ehDestinoDeEncerramento, podeSerEncerrado, STATUS } from "../dominio/status.js";

export const criarServicoDeProtocolos = ({ repos, transacao, relogio, armazenamento }) => {
  const exigirProtocolo = async (id) => {
    const protocolo = await repos.processos.buscarPorId(id);
    if (!protocolo) throw new ErroNaoEncontrado("Protocolo não encontrado.");
    return protocolo;
  };

  /** Normaliza a entrada e aplica as regras do domínio + a unicidade do número (que exige o banco). */
  const validar = async (entrada, idAtual) => {
    const protocolo = normalizarProtocolo(entrada);
    const numeroJaExiste = protocolo.numero ? await repos.processos.existeNumero(protocolo.numero, idAtual) : false;
    const erros = validarProtocolo(protocolo, { numeroJaExiste });
    if (erros.length) throw new ErroDeValidacao(erros);
    return protocolo;
  };

  return {
    listar: () => repos.processos.listar(),

    async obter(id, { registrarAcesso = true } = {}) {
      let protocolo = await exigirProtocolo(id);
      if (registrarAcesso) {
        const agora = relogio.agora();
        await repos.processos.registrarAcesso(id, agora);
        protocolo = { ...protocolo, ultimoAcesso: agora };
      }
      const [documentos, historico] = await Promise.all([repos.documentos.listarPorProcesso(id), repos.historico.listarPorProcesso(id)]);
      return { ...protocolo, documentos, historico };
    },

    async criar(entrada, usuario) {
      const protocolo = await validar(entrada);
      const agora = relogio.agora();
      return transacao(async (r) => {
        const id = await r.processos.inserir(protocolo, usuario, agora);
        await r.historico.registrar(id, "Criação", "Protocolo criado", agora);
        return id;
      });
    },

    async editar(id, entrada, usuario) {
      const atual = await exigirProtocolo(id);
      const novo = await validar(entrada, id);
      const alterados = camposAlterados(atual, novo);
      const agora = relogio.agora();
      await transacao(async (r) => {
        await r.processos.atualizar(id, novo, usuario, agora);
        await r.historico.registrar(id, "Edição", alterados.join(", ") || "Nenhum campo alterado", agora);
      });
      return id;
    },

    async mudarStatus(id, destino, usuario) {
      if (!ehDestinoDeEncerramento(destino)) throw new ErroDeRequisicao("Status inválido.");
      const atual = await exigirProtocolo(id);
      if (!podeSerEncerrado(atual.status)) throw new ErroDeConflito("Só é possível arquivar ou encerrar protocolos em aberto.");
      const agora = relogio.agora();
      await transacao(async (r) => {
        await r.processos.atualizarStatus(id, destino, usuario, agora);
        await r.historico.registrar(id, acaoDeEncerramento(destino), `Status alterado de ${STATUS.EM_ABERTO} para ${destino}`, agora);
      });
    },

    async excluir(id) {
      const arquivos = await repos.documentos.arquivosDoProcesso(id);
      if (!(await repos.processos.excluir(id))) throw new ErroNaoEncontrado("Protocolo não encontrado.");
      await Promise.all(arquivos.map((arquivo) => armazenamento.apagar(arquivo)));
    },
  };
};
