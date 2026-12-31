import { ErroDeRequisicao, ErroDeValidacao, ErroNaoEncontrado } from "../compartilhado/erros.js";
import { AREAS_DE_ATUACAO, centavosDaOportunidade, ETAPAS_FINAIS, ETAPAS_VALIDAS, normalizarOportunidade, validarOportunidade } from "../dominio/oportunidade.js";

export const criarServicoDeOportunidades = ({ repos, relogio }) => {
  const exigirOportunidade = async (id) => {
    const oportunidade = await repos.oportunidades.buscarPorId(id);
    if (!oportunidade) throw new ErroNaoEncontrado("Oportunidade não encontrada.");
    return oportunidade;
  };

  const validar = async (entrada) => {
    const oportunidade = normalizarOportunidade(entrada);
    const erros = validarOportunidade(oportunidade);
    if (!erros.length && !(await repos.clientes.existe(oportunidade.clienteId))) erros.push("Cliente não encontrado.");
    if (erros.length) throw new ErroDeValidacao(erros);
    return oportunidade;
  };

  const fechadaEm = (etapa, anterior, agora) => (ETAPAS_FINAIS.includes(etapa) ? anterior ?? agora : null);

  return {
    listar: () => repos.oportunidades.listar(),

    validarEntrada: validar,
    opcoes: () => ({ etapas: ETAPAS_VALIDAS, areas: AREAS_DE_ATUACAO }),

    async criar(entrada) {
      const oportunidade = await validar(entrada);
      const agora = relogio.agora();
      return repos.oportunidades.inserir(oportunidade, centavosDaOportunidade(oportunidade), fechadaEm(oportunidade.etapa, null, agora), agora);
    },

    async editar(id, entrada) {
      const atual = await exigirOportunidade(id);
      const oportunidade = await validar(entrada);
      const agora = relogio.agora();
      await repos.oportunidades.atualizar(id, oportunidade, centavosDaOportunidade(oportunidade), fechadaEm(oportunidade.etapa, atual.fechadaEm, agora), agora);
      return id;
    },

    async mover(id, { etapa } = {}) {
      if (!ETAPAS_VALIDAS.includes(etapa)) throw new ErroDeRequisicao("Etapa inválida.");
      const atual = await exigirOportunidade(id);
      const agora = relogio.agora();
      await repos.oportunidades.definirEtapa(id, etapa, fechadaEm(etapa, atual.fechadaEm, agora), agora);
    },

    async excluir(id) {
      await exigirOportunidade(id);
      await repos.oportunidades.excluir(id);
    },
  };
};
