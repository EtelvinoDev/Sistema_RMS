import { ErroDeConfiguracao, ErroDeIntegracao } from "../compartilhado/erros.js";

const VERSAO_DA_API = "2023-06-01";

export const criarClienteClaude = ({ chave, modelo, urlBase, buscar = globalThis.fetch, tempoLimiteMs = 90_000, maximoDeTokens = 1500 }) => {
  const credencial = String(chave ?? "").trim();

  return Object.freeze({
    provedor: "anthropic",
    configurado: Boolean(credencial),
    modelo,

    async responder({ sistema, mensagens, ferramentas = [], maximoDeTokens: limite = maximoDeTokens }) {
      if (!credencial) throw new ErroDeConfiguracao("O assistente está desligado: configure ANTHROPIC_API_KEY no arquivo .env.");
      let resposta;
      try {
        resposta = await buscar(`${urlBase}/v1/messages`, {
          method: "POST",
          headers: { "x-api-key": credencial, "anthropic-version": VERSAO_DA_API, "content-type": "application/json" },
          body: JSON.stringify({ model: modelo, max_tokens: limite, system: sistema, messages: mensagens, ...(ferramentas.length ? { tools: ferramentas } : {}) }),
          signal: AbortSignal.timeout(tempoLimiteMs),
        });
      } catch (erro) {
        const esgotou = erro?.name === "TimeoutError" || erro?.name === "AbortError";
        throw new ErroDeIntegracao(esgotou ? "O assistente demorou demais para responder." : "Não foi possível conectar à Anthropic.");
      }
      if (resposta.status === 401 || resposta.status === 403) throw new ErroDeIntegracao("A Anthropic recusou a chave (ANTHROPIC_API_KEY).");
      if (resposta.status === 429) throw new ErroDeIntegracao("O limite de uso da Anthropic foi atingido. Tente novamente em instantes.");
      let dados;
      try {
        dados = await resposta.json();
      } catch {
        throw new ErroDeIntegracao("Resposta inválida da Anthropic.");
      }
      if (!resposta.ok) {
        const detalhe = resposta.status === 400 || resposta.status === 404 ? ` ${String(dados?.error?.message ?? "").slice(0, 200)}` : "";
        throw new ErroDeIntegracao(`A Anthropic respondeu com erro ${resposta.status}.${detalhe}`.trim());
      }
      if (!Array.isArray(dados?.content)) throw new ErroDeIntegracao("Resposta inválida da Anthropic.");
      return { conteudo: dados.content, motivoDeParada: dados.stop_reason };
    },
  });
};
