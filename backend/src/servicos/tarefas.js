import { ErroDeRequisicao, ErroDeValidacao, ErroNaoEncontrado } from "../compartilhado/erros.js";
import { estaPendente, normalizarTarefa, reposicionar, STATUS_DA_TAREFA, STATUS_DA_TAREFA_VALIDOS, validarComentario, validarTarefa } from "../dominio/tarefa.js";

export const criarServicoDeTarefas = ({ repos, transacao, relogio }) => {
  const exigirTarefa = async (id) => {
    const tarefa = await repos.tarefas.buscarPorId(id);
    if (!tarefa) throw new ErroNaoEncontrado("Tarefa não encontrada.");
    return tarefa;
  };

  const validar = async (entrada) => {
    const tarefa = normalizarTarefa(entrada);
    const temVinculo = Number.isInteger(tarefa.processoId) && tarefa.processoId > 0;
    const processoExiste = temVinculo ? await repos.processos.existe(tarefa.processoId) : true;
    const erros = validarTarefa(tarefa, { processoExiste });
    if (erros.length) throw new ErroDeValidacao(erros);
    return tarefa;
  };

  const posicaoValida = (posicao) => posicao === undefined || posicao === null || (Number.isInteger(posicao) && posicao >= 0);

  return {
    listar: () => repos.tarefas.listar(),

    validarEntrada: validar,

    async criar(entrada, usuario) {
      const tarefa = await validar(entrada);
      const agora = relogio.agora();
      const concluidaEm = estaPendente(tarefa.status) ? null : agora;
      return transacao(async (r) => {
        const id = await r.tarefas.inserir({ ...tarefa, concluidaEm }, agora);
        for (const comentario of tarefa.comentarios) await r.tarefas.inserirComentario(id, usuario, comentario, agora);
        return id;
      });
    },

    async editar(id, entrada) {
      await exigirTarefa(id);
      const tarefa = await validar(entrada);
      await repos.tarefas.atualizar(id, tarefa, relogio.agora());
      return id;
    },

    async mover(id, { status, posicao } = {}) {
      if (!STATUS_DA_TAREFA_VALIDOS.includes(status)) throw new ErroDeRequisicao("Status inválido.");
      if (!posicaoValida(posicao)) throw new ErroDeRequisicao("Posição inválida.");
      const atual = await exigirTarefa(id);
      const agora = relogio.agora();

      await transacao(async (r) => {
        if (atual.status !== status) {
          await r.tarefas.mudarStatus(id, status, status === STATUS_DA_TAREFA.CONCLUIDA ? agora : null, agora);
        }
        const idsDaColuna = await r.tarefas.idsDaColuna(status);
        await r.tarefas.definirPosicoes(reposicionar(idsDaColuna, id, posicao ?? undefined));
      });
    },

    async comentar(tarefaId, texto, usuario) {
      await exigirTarefa(tarefaId);
      const erro = validarComentario(texto);
      if (erro) throw new ErroDeValidacao([erro]);
      const agora = relogio.agora();
      const limpo = String(texto).trim();
      const id = await repos.tarefas.inserirComentario(tarefaId, usuario, limpo, agora);
      return { id, autor: usuario, texto: limpo, criadoEm: agora };
    },

    async excluirComentario(tarefaId, comentarioId) {
      const comentario = await repos.tarefas.buscarComentario(comentarioId);
      if (!comentario || comentario.tarefaId !== tarefaId) throw new ErroNaoEncontrado("Comentário não encontrado.");
      await repos.tarefas.excluirComentario(comentarioId);
    },

    async excluir(id) {
      if (!(await repos.tarefas.excluir(id))) throw new ErroNaoEncontrado("Tarefa não encontrada.");
    },
  };
};
