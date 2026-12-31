import { agruparPor } from "../compartilhado/colecoes.js";
import { ErroDeValidacao, ErroNaoEncontrado } from "../compartilhado/erros.js";
import { CATEGORIAS_DE_DESPESA, centavosParaReais, consolidar, normalizarDespesa, normalizarPeriodo, normalizarValorContratado, validarDespesa, validarPeriodo } from "../dominio/financeiro.js";

const despesaParaApi = (d) => ({ id: d.id, processoId: d.processoId, descricao: d.descricao, categoria: d.categoria, valor: centavosParaReais(d.valorCentavos), data: d.data, situacao: d.situacao });
const dadosDoProtocolo = ({ id, numero, titulo, status }) => ({ id, numero, titulo, status });

export const criarServicoFinanceiro = ({ repos, relogio }) => {
  const exigirPeriodo = (consulta) => {
    const periodo = normalizarPeriodo(consulta);
    const erros = validarPeriodo(periodo);
    if (erros.length) throw new ErroDeValidacao(erros);
    return periodo;
  };

  const exigirProtocolo = async (id) => {
    const protocolo = await repos.processos.buscarPorId(id);
    if (!protocolo) throw new ErroNaoEncontrado("Protocolo não encontrado.");
    return protocolo;
  };

  const exigirDespesa = async (id) => {
    const despesa = await repos.financeiro.buscarDespesa(id);
    if (!despesa) throw new ErroNaoEncontrado("Despesa não encontrada.");
    return despesa;
  };

  const validar = (entrada) => {
    const despesa = normalizarDespesa(entrada);
    const erros = validarDespesa(despesa);
    if (erros.length) throw new ErroDeValidacao(erros);
    return despesa;
  };

  const carregarBase = async (periodo) => {
    const [processos, contratados, despesas] = await Promise.all([repos.processos.listar(), repos.financeiro.valoresContratados(), repos.financeiro.listarDespesas(periodo)]);
    return { processos, contratados, despesas };
  };

  return {
    categorias: () => CATEGORIAS_DE_DESPESA,

    async resumo(consulta) {
      const periodo = exigirPeriodo(consulta);
      return { periodo, ...consolidar(await carregarBase(periodo)) };
    },

    async relatorio(consulta) {
      const periodo = exigirPeriodo(consulta);
      const base = await carregarBase(periodo);
      const despesasPorProtocolo = agruparPor(base.despesas, (d) => d.processoId);
      return {
        periodo,
        geradoEm: relogio.agora(),
        ...consolidar(base),
        detalhes: base.processos.map((p) => ({ processo: dadosDoProtocolo(p), despesas: (despesasPorProtocolo.get(p.id) ?? []).map(despesaParaApi) })),
      };
    },

    async detalheDoProcesso(id) {
      const protocolo = await exigirProtocolo(id);
      const [contratado, despesas] = await Promise.all([repos.financeiro.valorContratadoDe(id), repos.financeiro.listarDespesas({ processoId: id })]);
      const consolidado = consolidar({ processos: [protocolo], contratados: new Map([[id, contratado]]), despesas });
      return { processo: dadosDoProtocolo(protocolo), valorContratado: centavosParaReais(contratado), resumo: consolidado.porProcesso[0], porCategoria: consolidado.porCategoria, despesas: despesas.map(despesaParaApi) };
    },

    async definirValorContratado(id, valor) {
      await exigirProtocolo(id);
      const centavos = normalizarValorContratado(valor);
      if (centavos === null) throw new ErroDeValidacao(["Informe um valor contratado válido (zero ou mais, com até duas casas decimais)."]);
      await repos.financeiro.definirValorContratado(id, centavos, relogio.agora());
    },

    async validarDespesa(processoId, entrada) {
      await exigirProtocolo(processoId);
      return validar(entrada);
    },

    async criarDespesa(processoId, entrada) {
      await exigirProtocolo(processoId);
      return repos.financeiro.inserirDespesa(processoId, validar(entrada), relogio.agora());
    },

    async editarDespesa(id, entrada) {
      await exigirDespesa(id);
      await repos.financeiro.atualizarDespesa(id, validar(entrada), relogio.agora());
      return id;
    },

    async excluirDespesa(id) {
      if (!(await repos.financeiro.excluirDespesa(id))) throw new ErroNaoEncontrado("Despesa não encontrada.");
    },
  };
};
