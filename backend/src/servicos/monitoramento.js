import { ErroDeConfiguracao, ErroDeConflito, ErroDeIntegracao, ErroDeRequisicao, ErroDeValidacao, ErroNaoEncontrado } from "../compartilhado/erros.js";
import { formatarDiaLocal } from "../compartilhado/datas.js";
import { classificacaoValida, validarResumo } from "../dominio/movimentacao.js";
import { normalizarMonitorado, validarMonitorado } from "../dominio/monitoramento.js";
import { aliasDoTribunal, formatarNumeroCnj } from "../dominio/processo-judicial.js";

const AUTOR_DAS_TAREFAS_AUTOMATICAS = "DataJud";
const MAXIMO_DE_LINHAS_NA_TAREFA = 15;
const LIMITE_DE_PENDENTES_PARA_RESUMO = 50;
const PADRAO_DE_LIMITE = 20;

const formatarDataHora = (data) => new Date(data).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short", timeStyle: "short" });

const linhaDaMovimentacao = (v) => `• ${formatarDataHora(v.dataHora)} — ${v.nome}${v.complementos ? ` (${v.complementos})` : ""}`;

const descreverMovimentacoes = (monitorado, movimentacoes) => {
  const linhas = movimentacoes.slice(0, MAXIMO_DE_LINHAS_NA_TAREFA).map(linhaDaMovimentacao);
  const restantes = movimentacoes.length - linhas.length;
  if (restantes > 0) linhas.push(`… e mais ${restantes} movimentação(ões). Veja todas em Processos monitorados.`);
  return [`Processo ${formatarNumeroCnj(monitorado.numeroCnj)} (${monitorado.tribunal.toUpperCase()})`, "", ...linhas].join("\n");
};

export const criarServicoDeMonitoramento = ({ repos, transacao, relogio, datajud, tarefas }) => {
  let verificando = false;

  const exigirMonitorado = async (id) => {
    const monitorado = await repos.monitoramento.buscarPorId(id);
    if (!monitorado) throw new ErroNaoEncontrado("Processo monitorado não encontrado.");
    return monitorado;
  };

  const exigirDataJud = () => {
    if (!datajud.configurado) throw new ErroDeConfiguracao("Configure DATAJUD_API_KEY no arquivo .env para consultar o DataJud.");
  };

  const validar = async (entrada, { idAtual = 0 } = {}) => {
    const monitorado = normalizarMonitorado(entrada);
    const [clienteExiste, processoExiste, numeroJaExiste] = await Promise.all([
      monitorado.clienteId ? repos.clientes.existe(monitorado.clienteId) : true,
      monitorado.processoId ? repos.processos.existe(monitorado.processoId) : true,
      repos.monitoramento.existeNumero(monitorado.numeroCnj, idAtual),
    ]);
    const erros = validarMonitorado(monitorado, { clienteExiste, processoExiste, numeroJaExiste });
    if (erros.length) throw new ErroDeValidacao(erros);
    return monitorado;
  };

  const abrirTarefaDeRevisao = async (monitorado) => {
    const pendentes = await repos.monitoramento.semTarefa(monitorado.id);
    if (!pendentes.length) return null;
    const nome = monitorado.apelido || formatarNumeroCnj(monitorado.numeroCnj);
    const tarefaId = await tarefas.criar(
      {
        titulo: `Revisar movimentação: ${nome}`.slice(0, 255),
        descricao: descreverMovimentacoes(monitorado, pendentes),
        prazo: formatarDiaLocal(relogio.agora()),
        processoId: monitorado.processoId,
        responsaveis: monitorado.responsavel ? [monitorado.responsavel] : [],
      },
      AUTOR_DAS_TAREFAS_AUTOMATICAS
    );
    await repos.monitoramento.vincularTarefa(pendentes.map((p) => p.id), tarefaId);
    return tarefaId;
  };

  const falhou = async (monitorado, mensagem) => {
    await repos.monitoramento.registrarFalha(monitorado.id, mensagem);
    return { id: monitorado.id, numeroCnj: monitorado.numeroCnj, novas: 0, tarefaId: null, erro: mensagem };
  };

  const verificarProcesso = async (monitorado) => {
    let consulta;
    try {
      consulta = await datajud.consultar(monitorado.numeroCnj);
    } catch (erro) {
      if (!(erro instanceof ErroDeIntegracao)) throw erro;
      return falhou(monitorado, erro.message);
    }
    if (!consulta.encontrado) return falhou(monitorado, "Processo não localizado no DataJud (pode ser sigiloso ou ainda não sincronizado).");

    const linhaDeBase = monitorado.ultimaConsultaEm === null;
    const agora = relogio.agora();
    const novas = await transacao(async (r) => {
      const inseridas = await r.monitoramento.inserirNovas(monitorado.id, consulta.movimentos, linhaDeBase ? agora : null, agora);
      await r.monitoramento.registrarConsulta(monitorado.id, consulta, agora);
      return inseridas;
    });
    const tarefaId = await abrirTarefaDeRevisao(monitorado);
    return { id: monitorado.id, numeroCnj: monitorado.numeroCnj, novas: linhaDeBase ? 0 : novas, importadas: linhaDeBase ? novas : 0, tarefaId, erro: null };
  };

  const comTrava = async (trabalho) => {
    if (verificando) throw new ErroDeConflito("Já existe uma verificação em andamento. Aguarde terminar.");
    verificando = true;
    try {
      return await trabalho();
    } finally {
      verificando = false;
    }
  };

  return {
    listar: () => repos.monitoramento.listar(),

    async obter(id) {
      const monitorado = await exigirMonitorado(id);
      return { ...monitorado, movimentacoes: await repos.monitoramento.listarMovimentacoes(id) };
    },

    async cadastrar(entrada) {
      const monitorado = await validar(entrada);
      const id = await repos.monitoramento.inserir({ ...monitorado, tribunal: aliasDoTribunal(monitorado.numeroCnj) }, relogio.agora());
      if (datajud.configurado && monitorado.ativo) await comTrava(async () => verificarProcesso(await exigirMonitorado(id))).catch(() => {});
      return id;
    },

    async editar(id, entrada) {
      const atual = await exigirMonitorado(id);
      const monitorado = await validar({ ...entrada, numeroCnj: atual.numeroCnj }, { idAtual: id });
      await repos.monitoramento.atualizar(id, monitorado);
      return id;
    },

    async excluir(id) {
      await exigirMonitorado(id);
      await repos.monitoramento.excluir(id);
    },

    verificar: (id) =>
      comTrava(async () => {
        exigirDataJud();
        return verificarProcesso(await exigirMonitorado(id));
      }),

    verificarTodos: () =>
      comTrava(async () => {
        exigirDataJud();
        const resultados = [];
        for (const monitorado of await repos.monitoramento.listarAtivos()) {
          try {
            resultados.push(await verificarProcesso(monitorado));
          } catch (erro) {
            if (erro instanceof ErroDeConfiguracao) throw erro;
            resultados.push(await falhou(monitorado, "Erro inesperado ao processar o processo."));
          }
        }
        return {
          verificados: resultados.length,
          comNovidades: resultados.filter((r) => r.novas > 0).length,
          novas: resultados.reduce((total, r) => total + r.novas, 0),
          falhas: resultados.filter((r) => r.erro).length,
          resultados,
        };
      }),

    async revisarMovimentacao(id) {
      if (!(await repos.monitoramento.marcarRevisada(id, relogio.agora()))) throw new ErroNaoEncontrado("Movimentação não encontrada.");
    },

    async revisarTodas(monitoradoId) {
      await exigirMonitorado(monitoradoId);
      await repos.monitoramento.marcarTodasRevisadas(monitoradoId, relogio.agora());
    },

    pendentesDeResumo(limite) {
      const quantidade = Number.isInteger(limite) && limite > 0 ? Math.min(limite, LIMITE_DE_PENDENTES_PARA_RESUMO) : PADRAO_DE_LIMITE;
      return repos.monitoramento.semResumo(quantidade);
    },

    async registrarResumo(id, { resumo, classificacao } = {}) {
      const erro = validarResumo(resumo);
      if (erro) throw new ErroDeRequisicao(erro);
      const salvo = await repos.monitoramento.definirResumo(id, String(resumo).trim(), classificacaoValida(classificacao));
      if (!salvo) throw new ErroNaoEncontrado("Movimentação não encontrada.");
    },
  };
};
