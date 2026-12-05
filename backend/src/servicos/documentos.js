import { ErroNaoEncontrado } from "../compartilhado/erros.js";
import { decodificarNomeOriginal } from "../dominio/documento.js";

export const criarServicoDeDocumentos = ({ repos, transacao, relogio, armazenamento }) => {
  const exigirDocumento = async (id) => {
    const documento = await repos.documentos.buscarPorId(id);
    if (!documento) throw new ErroNaoEncontrado("Documento não encontrado.");
    return documento;
  };

  return {
    /**
     * @param {{nomeOriginal: string, tipo: string, arquivoArmazenado: string}} arquivo
     * O arquivo já foi gravado em disco pelo upload; se algo falhar, ele é removido (sem órfãos).
     */
    async anexar(processoId, { nomeOriginal, tipo, arquivoArmazenado }) {
      try {
        if (!(await repos.processos.buscarPorId(processoId))) throw new ErroNaoEncontrado("Protocolo não encontrado.");
        const nome = decodificarNomeOriginal(nomeOriginal);
        const agora = relogio.agora();
        await transacao(async (r) => {
          await r.documentos.inserir({ processoId, nome, tipo, arquivo: arquivoArmazenado }, agora);
          await r.historico.registrar(processoId, "Documento anexado", nome, agora);
        });
      } catch (erro) {
        await armazenamento.apagar(arquivoArmazenado);
        throw erro;
      }
    },

    async abrir(id) {
      const { nome, tipo, arquivo } = await exigirDocumento(id);
      return { nome, tipo, caminho: armazenamento.caminhoDe(arquivo) };
    },

    async remover(id) {
      const documento = await exigirDocumento(id);
      await transacao(async (r) => {
        await r.documentos.excluir(documento.id);
        await r.historico.registrar(documento.processoId, "Documento removido", documento.nome, relogio.agora());
      });
      await armazenamento.apagar(documento.arquivo);
    },
  };
};
