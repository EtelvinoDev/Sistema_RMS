import { ErroNaoAutorizado } from "../../compartilhado/erros.js";

/** Extrai o valor de um cookie do cabeçalho `Cookie` (o valor pode conter '='). */
export const lerCookie = (cabecalho = "", nome) => {
  for (const parte of cabecalho.split(";")) {
    const separador = parte.indexOf("=");
    if (separador > 0 && parte.slice(0, separador).trim() === nome) return parte.slice(separador + 1).trim();
  }
  return undefined;
};

export const cookieDeSessao = (nome, token, duracaoMs) =>
  `${nome}=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${Math.floor(duracaoMs / 1000)}`;

export const exigirSessao = ({ autenticacao, nomeDoCookie }) => (req, res, next) => {
  const usuario = autenticacao.usuarioDaSessao(lerCookie(req.headers.cookie, nomeDoCookie));
  if (!usuario) return next(new ErroNaoAutorizado("Sessão expirada. Faça login novamente."));
  req.usuario = usuario;
  next();
};
