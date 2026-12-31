import { randomUUID } from "node:crypto";
import { ErroDeConfiguracao, ErroDeIntegracao } from "../compartilhado/erros.js";

const MAXIMO_DE_TOKENS = 4096;

const respostaDaFerramenta = (conteudo, comErro) => {
  if (comErro) return { erro: String(conteudo) };
  try {
    const dados = JSON.parse(conteudo);
    return dados && typeof dados === "object" && !Array.isArray(dados) ? dados : { resultado: dados };
  } catch {
    return { resultado: String(conteudo) };
  }
};

export const paraConteudosDoGemini = (mensagens) => {
  const nomes = new Map();
  const conteudos = [];
  const adicionar = (papel, partes) => {
    if (!partes.length) return;
    const ultimo = conteudos.at(-1);
    if (ultimo?.role === papel) ultimo.parts.push(...partes);
    else conteudos.push({ role: papel, parts: partes });
  };
  for (const mensagem of mensagens) {
    const blocos = typeof mensagem.content === "string" ? [{ type: "text", text: mensagem.content }] : mensagem.content;
    const partes = [];
    for (const bloco of blocos) {
      if (bloco.type === "text") partes.push({ text: bloco.text });
      else if (bloco.type === "tool_use") {
        nomes.set(bloco.id, bloco.name);
        partes.push({ functionCall: { name: bloco.name, args: bloco.input ?? {} }, ...(bloco.assinatura ? { thoughtSignature: bloco.assinatura } : {}) });
      } else if (bloco.type === "tool_result") {
        partes.push({ functionResponse: { name: nomes.get(bloco.tool_use_id) ?? "ferramenta", response: respostaDaFerramenta(bloco.content, bloco.is_error) } });
      }
    }
    adicionar(mensagem.role === "assistant" ? "model" : "user", partes);
  }
  return conteudos;
};

const declaracaoDaFerramenta = ({ name, description, input_schema: esquema }) => {
  const declaracao = { name, description };
  if (Object.keys(esquema?.properties ?? {}).length) {
    declaracao.parameters = { type: "object", properties: esquema.properties, ...(esquema.required?.length ? { required: esquema.required } : {}) };
  }
  return declaracao;
};

const mensagemDoErro = (dados) => String(dados?.error?.message ?? "").slice(0, 200);

export const criarClienteGemini = ({ chave, modelo, urlBase, buscar = globalThis.fetch, tempoLimiteMs = 90_000 }) => {
  const credencial = String(chave ?? "").trim();

  return Object.freeze({
    provedor: "gemini",
    configurado: Boolean(credencial),
    modelo,

    async responder({ sistema, mensagens, ferramentas = [], maximoDeTokens = MAXIMO_DE_TOKENS }) {
      if (!credencial) throw new ErroDeConfiguracao("O assistente está desligado: configure GEMINI_API_KEY no arquivo .env.");
      const corpo = {
        systemInstruction: { parts: [{ text: sistema }] },
        contents: paraConteudosDoGemini(mensagens),
        generationConfig: { maxOutputTokens: maximoDeTokens },
        ...(ferramentas.length ? { tools: [{ functionDeclarations: ferramentas.map(declaracaoDaFerramenta) }] } : {}),
      };
      let resposta;
      try {
        resposta = await buscar(`${urlBase}/v1beta/models/${encodeURIComponent(modelo)}:generateContent`, {
          method: "POST",
          headers: { "x-goog-api-key": credencial, "content-type": "application/json" },
          body: JSON.stringify(corpo),
          signal: AbortSignal.timeout(tempoLimiteMs),
        });
      } catch (erro) {
        const esgotou = erro?.name === "TimeoutError" || erro?.name === "AbortError";
        throw new ErroDeIntegracao(esgotou ? "O assistente demorou demais para responder." : "Não foi possível conectar ao Google (Gemini).");
      }
      let dados;
      try {
        dados = await resposta.json();
      } catch {
        throw new ErroDeIntegracao("Resposta inválida do Google (Gemini).");
      }
      if (!resposta.ok) {
        const detalhe = mensagemDoErro(dados);
        if (resposta.status === 401 || resposta.status === 403 || /api key/i.test(detalhe)) throw new ErroDeIntegracao("O Google recusou a chave (GEMINI_API_KEY).");
        if (resposta.status === 404) throw new ErroDeIntegracao(`O modelo "${modelo}" não está disponível para esta chave. Troque GEMINI_MODEL no arquivo .env por um modelo da lista do Google AI Studio.`);
        if (resposta.status === 429) throw new ErroDeIntegracao("O limite de uso do Gemini foi atingido. Tente novamente em instantes.");
        throw new ErroDeIntegracao(`O Google (Gemini) respondeu com erro ${resposta.status}. ${detalhe}`.trim());
      }
      const candidato = dados?.candidates?.[0];
      const partes = Array.isArray(candidato?.content?.parts) ? candidato.content.parts : [];
      const conteudo = [];
      for (const parte of partes) {
        if (parte.thought === true) continue;
        if (typeof parte.text === "string" && parte.text) conteudo.push({ type: "text", text: parte.text });
        else if (parte.functionCall) conteudo.push({ type: "tool_use", id: `fc_${randomUUID()}`, name: parte.functionCall.name, input: parte.functionCall.args ?? {}, ...(parte.thoughtSignature ? { assinatura: parte.thoughtSignature } : {}) });
      }
      return { conteudo, motivoDeParada: conteudo.some((b) => b.type === "tool_use") ? "tool_use" : (candidato?.finishReason ?? dados?.promptFeedback?.blockReason ?? "end_turn") };
    },
  });
};
