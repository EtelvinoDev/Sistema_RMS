import { ErroDeConfiguracao, ErroDeIntegracao } from "../compartilhado/erros.js";
import { normalizarMovimento } from "../dominio/movimentacao.js";
import { aliasDoTribunal, normalizarNumeroCnj } from "../dominio/processo-judicial.js";

const PREFIXO_DA_CHAVE = /^(Authorization:\s*)?APIKey\s+/i;

export const criarClienteDataJud = ({ chave, urlBase, buscar = globalThis.fetch, tempoLimiteMs = 20_000 }) => {
  const credencial = String(chave ?? "").trim().replace(PREFIXO_DA_CHAVE, "");

  const requisitar = async (alias, corpo) => {
    let resposta;
    try {
      resposta = await buscar(`${urlBase}/api_publica_${alias}/_search`, {
        method: "POST",
        headers: { Authorization: `APIKey ${credencial}`, "Content-Type": "application/json" },
        body: JSON.stringify(corpo),
        signal: AbortSignal.timeout(tempoLimiteMs),
      });
    } catch (erro) {
      const esgotou = erro?.name === "TimeoutError" || erro?.name === "AbortError";
      throw new ErroDeIntegracao(esgotou ? "O DataJud demorou demais para responder." : "Não foi possível conectar ao DataJud.");
    }
    if (resposta.status === 401 || resposta.status === 403) throw new ErroDeIntegracao("O DataJud recusou a chave (DATAJUD_API_KEY). O CNJ pode ter trocado a chave pública.");
    if (!resposta.ok) throw new ErroDeIntegracao(`O DataJud respondeu com erro ${resposta.status}.`);
    try {
      return await resposta.json();
    } catch {
      throw new ErroDeIntegracao("Resposta inválida do DataJud.");
    }
  };

  return Object.freeze({
    configurado: Boolean(credencial),

    async consultar(numeroCnj) {
      if (!credencial) throw new ErroDeConfiguracao("Configure DATAJUD_API_KEY no arquivo .env para consultar o DataJud.");
      const digitos = normalizarNumeroCnj(numeroCnj);
      const alias = aliasDoTribunal(digitos);
      if (!alias) throw new ErroDeIntegracao("Este tribunal não é coberto pela API pública do DataJud.");

      const dados = await requisitar(alias, { query: { match: { numeroProcesso: digitos } }, size: 10 });
      const registros = (dados?.hits?.hits ?? []).map((hit) => hit?._source).filter(Boolean);
      if (!registros.length) return { encontrado: false, classe: null, orgaoJulgador: null, movimentos: [] };

      const principal = registros[0];
      const unicos = new Map();
      for (const registro of registros) {
        for (const bruto of registro.movimentos ?? []) {
          const movimento = normalizarMovimento(bruto, registro.grau);
          if (movimento) unicos.set(movimento.assinatura, movimento);
        }
      }
      return {
        encontrado: true,
        classe: principal.classe?.nome ?? null,
        orgaoJulgador: principal.orgaoJulgador?.nome ?? null,
        movimentos: [...unicos.values()].sort((a, b) => a.dataHora - b.dataHora),
      };
    },
  });
};
