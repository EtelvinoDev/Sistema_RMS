import { ErroDeAplicacao, ErroDeConflito, ErroDeRequisicao, ErroDeValidacao, ErroNaoEncontrado } from "../../compartilhado/erros.js";

const TRADUTORES = Object.freeze([
  (e) => e instanceof ErroDeAplicacao && e,
  (e) => e.code === "ER_DUP_ENTRY" && new ErroDeConflito("Já existe um protocolo com este número."),
  (e) => e.code === "LIMIT_FILE_SIZE" && new ErroDeAplicacao("O arquivo passa de 50 MB.", 413),
  (e) => e.type === "entity.parse.failed" && new ErroDeRequisicao("Requisição inválida."),
  (e) => e.code === "ENOENT" && new ErroNaoEncontrado("Arquivo não encontrado no servidor."),
]);

export const traduzirErro = (erro) => TRADUTORES.map((traduzir) => traduzir(erro)).find(Boolean) || null;

export const corpoDoErro = (erro) => (erro instanceof ErroDeValidacao ? { erro: erro.message, erros: erro.erros } : { erro: erro.message });

export const tratarErros = (registrar = console.error) => (erro, req, res, next) => {
  const conhecido = traduzirErro(erro);
  if (conhecido) return res.status(conhecido.status).json(corpoDoErro(conhecido));
  registrar(erro);
  res.status(500).json({ erro: "Erro interno do servidor." });
};

export const apiNaoEncontrada = (req, res) => res.status(404).json({ erro: "Rota não encontrada." });

const POLITICA_DE_CONTEUDO = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'";

export const cabecalhosDeSeguranca = ({ https = false } = {}) => (req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "same-origin");
  res.setHeader("Content-Security-Policy", POLITICA_DE_CONTEUDO);
  res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=(), payment=()");
  res.setHeader("Cross-Origin-Opener-Policy", "same-origin");
  res.setHeader("Cross-Origin-Resource-Policy", "same-origin");
  if (https) res.setHeader("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
  next();
};

export const semArmazenamentoEmCache = (req, res, next) => {
  res.setHeader("Cache-Control", "no-store");
  next();
};

export const exigirBancoPronto = (bancoPronto) => async (req, res, next) => {
  try {
    await bancoPronto;
    next();
  } catch {
    res.status(503).json({ erro: "O banco de dados não iniciou. Veja o arquivo dados/mysql-erro.log." });
  }
};
