import path from "node:path";

const TIPOS_EXECUTAVEIS_NO_NAVEGADOR = /html|svg|xml|javascript/i;

/** Tipos que o navegador poderia executar são sempre baixados, nunca exibidos. */
export const deveForcarDownload = (tipo) => TIPOS_EXECUTAVEIS_NO_NAVEGADOR.test(tipo || "");

/** O multer entrega o nome original como latin1; aqui ele volta a UTF-8 (acentos). */
export const decodificarNomeOriginal = (nome) => Buffer.from(nome, "latin1").toString("utf8");

/** Mantém somente uma extensão curta e inofensiva. */
export const extensaoSegura = (nomeOriginal) => path.extname(nomeOriginal).replace(/[^.\w]/g, "").slice(0, 10);

export const cabecalhoDeDisposicao = (nome, tipo) =>
  `${deveForcarDownload(tipo) ? "attachment" : "inline"}; filename*=UTF-8''${encodeURIComponent(nome)}`;
