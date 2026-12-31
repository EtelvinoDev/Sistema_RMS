import { ErroNaoAutorizado, ErroProibido } from "../../compartilhado/erros.js";
import { temAcesso } from "../../dominio/usuario.js";

export const lerCookie = (cabecalho = "", nome) => {
  for (const parte of cabecalho.split(";")) {
    const separador = parte.indexOf("=");
    if (separador > 0 && parte.slice(0, separador).trim() === nome) return parte.slice(separador + 1).trim();
  }
  return undefined;
};

export const cookieDeSessao = (nome, token, duracaoMs, { seguro = false } = {}) =>
  `${nome}=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${Math.floor(duracaoMs / 1000)}${seguro ? "; Secure" : ""}`;

export const exigirSessao = ({ autenticacao, nomeDoCookie }) => async (req, res, next) => {
  try {
    const acesso = await autenticacao.acessoDaSessao(lerCookie(req.headers.cookie, nomeDoCookie));
    if (!acesso) return next(new ErroNaoAutorizado("Sessão expirada. Faça login novamente."));
    req.usuario = acesso.login;
    req.acesso = acesso;
    next();
  } catch (erro) {
    next(erro);
  }
};

const METODOS_DE_LEITURA = new Set(["GET", "HEAD"]);

export const controlarAcesso = (regras) => (req, res, next) => {
  const acesso = req.acesso;
  const regra = regras.find((r) => r.padrao.test(req.path));
  if (!regra) return acesso.administrador ? next() : next(new ErroProibido());
  if (regra.livre) return next();
  if (regra.administrador) return acesso.administrador ? next() : next(new ErroProibido("Apenas administradores podem acessar esta área."));
  const necessarios = regra.leitura ? (METODOS_DE_LEITURA.has(req.method) ? regra.leitura : regra.escrita) : regra.segmentos;
  next(temAcesso(acesso, necessarios) ? undefined : new ErroProibido());
};
