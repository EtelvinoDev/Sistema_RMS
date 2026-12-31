import { timingSafeEqual } from "node:crypto";
import { ErroDeAplicacao, ErroDeConfiguracao } from "../../compartilhado/erros.js";

const iguais = (a, b) => {
  const [bufferA, bufferB] = [Buffer.from(a), Buffer.from(b)];
  return bufferA.length === bufferB.length && timingSafeEqual(bufferA, bufferB);
};

export const exigirTokenDeIntegracao = ({ token }) => (req, res, next) => {
  if (!token) return next(new ErroDeConfiguracao("Integrações externas desligadas: defina INTEGRACAO_TOKEN no arquivo .env."));
  const enviado = String(req.get("x-integracao-token") ?? "");
  if (!enviado || !iguais(enviado, token)) return next(new ErroDeAplicacao("Token de integração inválido.", 401));
  next();
};
