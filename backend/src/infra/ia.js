import { ErroDeConfiguracao } from "../compartilhado/erros.js";
import { criarClienteClaude } from "./claude.js";
import { criarClienteGemini } from "./gemini.js";

const criarClienteDesligado = () =>
  Object.freeze({
    provedor: null,
    configurado: false,
    modelo: null,
    async responder() {
      throw new ErroDeConfiguracao("O assistente está desligado: configure ANTHROPIC_API_KEY ou GEMINI_API_KEY no arquivo .env.");
    },
  });

export const criarClienteDeIA = (config) => {
  const anthropic = config.anthropic;
  const gemini = config.gemini;
  const escolhido = config.ia?.provedor || (anthropic.chave ? "anthropic" : gemini.chave ? "gemini" : "");
  if (escolhido === "gemini" && gemini.chave) return criarClienteGemini(gemini);
  if (escolhido === "anthropic" && anthropic.chave) return criarClienteClaude(anthropic);
  return criarClienteDesligado();
};
