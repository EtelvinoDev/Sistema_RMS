import { ErroDeAplicacao, ErroDeConflito, ErroDeRequisicao, ErroDeValidacao, ErroNaoEncontrado } from "../../compartilhado/erros.js";

/**
 * Cadeia de tradutores: cada um converte um erro técnico (banco, upload, parser)
 * em erro de aplicação, ou devolve falso para passar ao próximo.
 */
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

export const cabecalhosDeSeguranca = (req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "same-origin");
  next();
};

/** Segura as requisições da API enquanto o banco embutido ainda está iniciando. */
export const exigirBancoPronto = (bancoPronto) => async (req, res, next) => {
  try {
    await bancoPronto;
    next();
  } catch {
    res.status(503).json({ erro: "O banco de dados não iniciou. Veja o arquivo dados/mysql-erro.log." });
  }
};
