import { ErroDeIntegracao } from "../compartilhado/erros.js";
import { normalizarPublicacao } from "../dominio/publicacao.js";

const ITENS_POR_PAGINA = 100;
const dormirPadrao = (ms) => new Promise((resolver) => setTimeout(resolver, ms));

export const criarClienteDjen = ({ urlBase, buscar = globalThis.fetch, dormir = dormirPadrao, tempoLimiteMs = 20_000, pausaEntrePaginasMs = 500, maximoDePaginas = 20 }) => {
  const pagina = async (parametros) => {
    let resposta;
    try {
      resposta = await buscar(`${urlBase}/comunicacao?${new URLSearchParams(parametros)}`, { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(tempoLimiteMs) });
    } catch (erro) {
      const esgotou = erro?.name === "TimeoutError" || erro?.name === "AbortError";
      throw new ErroDeIntegracao(esgotou ? "O DJEN demorou demais para responder." : "Não foi possível conectar ao DJEN.");
    }
    if (resposta.status === 429) throw new ErroDeIntegracao("O DJEN limitou as requisições. Tente novamente mais tarde.");
    if (!resposta.ok) throw new ErroDeIntegracao(`O DJEN respondeu com erro ${resposta.status}.`);
    let dados;
    try {
      dados = await resposta.json();
    } catch {
      throw new ErroDeIntegracao("Resposta inválida do DJEN.");
    }
    return { itens: Array.isArray(dados?.items) ? dados.items : [], restante: resposta.headers?.get?.("x-ratelimit-remaining") };
  };

  const coletar = async (filtro, inicio, fim) => {
      const publicacoes = new Map();
      let ignoradas = 0;
      for (let numero = 1; numero <= maximoDePaginas; numero += 1) {
        const { itens, restante } = await pagina({ ...filtro, dataDisponibilizacaoInicio: inicio, dataDisponibilizacaoFim: fim, pagina: numero, itensPorPagina: ITENS_POR_PAGINA });
        for (const item of itens) {
          const publicacao = normalizarPublicacao(item);
          if (publicacao) publicacoes.set(publicacao.assinatura, publicacao);
          else ignoradas += 1;
        }
        if (itens.length < ITENS_POR_PAGINA) break;
        if (restante === "0") throw new ErroDeIntegracao("O DJEN limitou as requisições durante a consulta. Tente novamente mais tarde.");
        await dormir(pausaEntrePaginasMs);
      }
      return { publicacoes: [...publicacoes.values()], ignoradas };
  };

  return Object.freeze({
    consultarPorOab: ({ numeroOab, ufOab, inicio, fim }) => coletar({ numeroOab, ufOab }, inicio, fim),
    consultarPorNomeDaParte: ({ nomeParte, inicio, fim }) => coletar({ nomeParte }, inicio, fim),
    consultarPorTexto: ({ texto, inicio, fim }) => coletar({ texto }, inicio, fim),
  });
};
