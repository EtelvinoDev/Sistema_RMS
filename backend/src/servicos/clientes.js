import { ErroDeConflito, ErroDeValidacao, ErroNaoEncontrado } from "../compartilhado/erros.js";
import { normalizarCliente, validarCliente } from "../dominio/cliente.js";
import { lerFeriadosExtras } from "../dominio/prazos.js";
import { criarBuscaDeProcessosDoCliente } from "./processos-do-cliente.js";


export const criarServicoDeClientes = ({ repos, relogio, djen, feriadosExtras = lerFeriadosExtras(process.env.FERIADOS_EXTRAS) }) => {
  const busca = criarBuscaDeProcessosDoCliente({ repos, relogio, djen, feriadosExtras });

  const exigirCliente = async (id) => {
    const cliente = await repos.clientes.buscarPorId(id);
    if (!cliente) throw new ErroNaoEncontrado("Cliente não encontrado.");
    return cliente;
  };

  const validar = async (entrada, ignorarId = 0) => {
    const cliente = normalizarCliente(entrada);
    const erros = validarCliente(cliente);
    if (erros.length) throw new ErroDeValidacao(erros);
    if (cliente.documento && (await repos.clientes.existeDocumento(cliente.documento, ignorarId))) throw new ErroDeConflito("Já existe um cliente com este CPF/CNPJ.");
    return cliente;
  };

  return {
    listar: () => repos.clientes.listar(),
    obter: exigirCliente,

    async criar(entrada) {
      const cliente = await validar(entrada);
      return repos.clientes.inserir(cliente, relogio.agora());
    },

    async editar(id, entrada) {
      await exigirCliente(id);
      const cliente = await validar(entrada, id);
      await repos.clientes.atualizar(id, cliente, relogio.agora());
      return id;
    },

    processosDoCliente: async (id) => busca.executar(await exigirCliente(id)),

    async excluir(id) {
      const cliente = await exigirCliente(id);
      if (cliente.totalDeOportunidades > 0) throw new ErroDeConflito("Este cliente tem oportunidades no funil. Exclua ou transfira as oportunidades antes.");
      await repos.clientes.excluir(id);
    },
  };
};
