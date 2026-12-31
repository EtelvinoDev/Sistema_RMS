import { ErroDeConflito, ErroDeIntegracao, ErroDeRequisicao, ErroDeValidacao, ErroNaoEncontrado } from "../compartilhado/erros.js";
import { formatarDiaLocal } from "../compartilhado/datas.js";
import { classificacaoValida, validarResumo } from "../dominio/movimentacao.js";
import { normalizarAdvogado, validarAdvogado } from "../dominio/publicacao.js";
import { calcularPrazo, datasDaPublicacao, lerFeriadosExtras } from "../dominio/prazos.js";
import { sugerirRecursos } from "../dominio/recursos.js";

const DIAS_DA_PRIMEIRA_CONSULTA = 7;
const DIAS_DE_SOBREPOSICAO = 2;
const LIMITE_DE_PENDENTES_PARA_RESUMO = 50;
const PADRAO_DE_LIMITE = 20;
const LIMITE_DA_LISTAGEM = 200;

const diasAntes = (data, dias) => {
  const recuada = new Date(data);
  recuada.setDate(recuada.getDate() - dias);
  return formatarDiaLocal(recuada);
};

export const criarServicoDePublicacoes = ({ repos, relogio, djen, tarefas, feriadosExtras = lerFeriadosExtras(process.env.FERIADOS_EXTRAS) }) => {
  let verificando = false;

  const exigirAdvogado = async (id) => {
    const advogado = await repos.publicacoes.buscarAdvogado(id);
    if (!advogado) throw new ErroNaoEncontrado("Advogado monitorado não encontrado.");
    return advogado;
  };

  const validar = async (entrada, idAtual = 0) => {
    const advogado = normalizarAdvogado(entrada);
    const erros = validarAdvogado(advogado);
    if (!erros.length && (await repos.publicacoes.existeOab(advogado.numeroOab, advogado.ufOab, idAtual))) erros.push("Esta OAB já está sendo monitorada.");
    if (erros.length) throw new ErroDeValidacao(erros);
    return advogado;
  };

  const verificarAdvogado = async (advogado) => {
    const hoje = relogio.agora();
    const inicio = diasAntes(advogado.ultimaConsultaEm ?? hoje, advogado.ultimaConsultaEm ? DIAS_DE_SOBREPOSICAO : DIAS_DA_PRIMEIRA_CONSULTA);
    let consulta;
    try {
      consulta = await djen.consultarPorOab({ numeroOab: advogado.numeroOab, ufOab: advogado.ufOab, inicio, fim: formatarDiaLocal(hoje) });
    } catch (erro) {
      if (!(erro instanceof ErroDeIntegracao)) throw erro;
      await repos.publicacoes.registrarFalha(advogado.id, erro.message);
      return { id: advogado.id, nome: advogado.nome, novas: 0, ignoradas: 0, erro: erro.message };
    }
    const novas = await repos.publicacoes.inserirNovas(advogado.id, consulta.publicacoes, hoje);
    await repos.publicacoes.registrarConsulta(advogado.id, hoje);
    return { id: advogado.id, nome: advogado.nome, novas, ignoradas: consulta.ignoradas, erro: null };
  };

  const comTrava = async (trabalho) => {
    if (verificando) throw new ErroDeConflito("Já existe uma verificação de publicações em andamento. Aguarde terminar.");
    verificando = true;
    try {
      return await trabalho();
    } finally {
      verificando = false;
    }
  };

  return {
    listarAdvogados: () => repos.publicacoes.listarAdvogados(),

    async cadastrarAdvogado(entrada) {
      return repos.publicacoes.inserirAdvogado(await validar(entrada), relogio.agora());
    },

    async editarAdvogado(id, entrada) {
      await exigirAdvogado(id);
      await repos.publicacoes.atualizarAdvogado(id, await validar(entrada, id));
      return id;
    },

    async excluirAdvogado(id) {
      await exigirAdvogado(id);
      await repos.publicacoes.excluirAdvogado(id);
    },

    async listar({ apenasPendentes = false, numeroCnj = "" } = {}) {
      const lista = await repos.publicacoes.listar({ apenasPendentes, limite: LIMITE_DA_LISTAGEM, numeroCnj: String(numeroCnj ?? "").replace(/\D/g, "") || null });
      return lista.map((p) => {
        const datas = datasDaPublicacao(p.dataDisponibilizacao, feriadosExtras);
        return { ...p, ...datas, prazo: calcularPrazo(p, feriadosExtras), recursos: sugerirRecursos({ ...p, ...datas }, feriadosExtras) };
      });
    },

    verificarTodos: () =>
      comTrava(async () => {
        const resultados = [];
        for (const advogado of await repos.publicacoes.listarAdvogadosAtivos()) resultados.push(await verificarAdvogado(advogado));
        return {
          verificados: resultados.length,
          novas: resultados.reduce((total, r) => total + r.novas, 0),
          falhas: resultados.filter((r) => r.erro).length,
          ignoradas: resultados.reduce((total, r) => total + r.ignoradas, 0),
          resultados,
        };
      }),

    verificarAdvogado: (id) =>
      comTrava(async () => {
        const resultado = await verificarAdvogado(await exigirAdvogado(id));
        return resultado;
      }),

    async revisar(id) {
      if (!(await repos.publicacoes.marcarRevisada(id, relogio.agora()))) throw new ErroNaoEncontrado("Publicação não encontrada.");
    },

    revisarTodas: () => repos.publicacoes.marcarTodasRevisadas(relogio.agora()),

    pendentesDeResumo(limite) {
      const quantidade = Number.isInteger(limite) && limite > 0 ? Math.min(limite, LIMITE_DE_PENDENTES_PARA_RESUMO) : PADRAO_DE_LIMITE;
      return repos.publicacoes.semResumo(quantidade);
    },

    async registrarResumo(id, { resumo, classificacao } = {}) {
      const erro = validarResumo(resumo);
      if (erro) throw new ErroDeRequisicao(erro);
      if (!(await repos.publicacoes.definirResumo(id, String(resumo).trim(), classificacaoValida(classificacao)))) throw new ErroNaoEncontrado("Publicação não encontrada.");
    },
  };
};
