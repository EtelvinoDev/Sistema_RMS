import crypto from "node:crypto";
import { ErroDeIntegracao } from "../compartilhado/erros.js";

const TEMPO_LIMITE_MS = 15_000;
const TAMANHO_MAXIMO_DA_MENSAGEM = 4000;

const iguais = (a, b) => {
  const x = Buffer.from(String(a ?? ""));
  const y = Buffer.from(String(b ?? ""));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
};

export const criarClienteDoWhatsapp = (config, { http = fetch } = {}) => {
  const configurado = Boolean(config?.token && config.numeroId && config.segredoDoApp && config.tokenDeVerificacao);

  return Object.freeze({
    configurado,

    verificarDesafio: ({ modo, token, desafio }) => (configurado && modo === "subscribe" && iguais(token, config.tokenDeVerificacao) ? String(desafio ?? "") : null),

    assinaturaValida(corpoBruto, cabecalho) {
      if (!configurado || !Buffer.isBuffer(corpoBruto) || typeof cabecalho !== "string" || !cabecalho.startsWith("sha256=")) return false;
      const esperado = crypto.createHmac("sha256", config.segredoDoApp).update(corpoBruto).digest("hex");
      return iguais(cabecalho.slice("sha256=".length), esperado);
    },

    async enviarTexto(para, texto) {
      if (!configurado) throw new ErroDeIntegracao("O WhatsApp não está configurado.");
      let resposta;
      try {
        resposta = await http(`https://graph.facebook.com/${config.versaoDaApi}/${config.numeroId}/messages`, {
          method: "POST",
          headers: { Authorization: `Bearer ${config.token}`, "Content-Type": "application/json" },
          body: JSON.stringify({ messaging_product: "whatsapp", to: String(para), type: "text", text: { preview_url: false, body: String(texto).slice(0, TAMANHO_MAXIMO_DA_MENSAGEM) } }),
          signal: AbortSignal.timeout(TEMPO_LIMITE_MS),
        });
      } catch {
        throw new ErroDeIntegracao("Não foi possível falar com o WhatsApp agora.");
      }
      if (!resposta.ok) throw new ErroDeIntegracao(`O WhatsApp recusou o envio (código ${resposta.status}).`);
      const dados = await resposta.json().catch(() => ({}));
      return dados?.messages?.[0]?.id ?? null;
    },
  });
};
