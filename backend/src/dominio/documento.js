import path from "node:path";

const TIPOS_EXECUTAVEIS_NO_NAVEGADOR = /html|svg|xml|javascript/i;

export const deveForcarDownload = (tipo) => TIPOS_EXECUTAVEIS_NO_NAVEGADOR.test(tipo || "");

export const decodificarNomeOriginal = (nome) => Buffer.from(nome, "latin1").toString("utf8");

export const extensaoSegura = (nomeOriginal) => path.extname(nomeOriginal).replace(/[^.\w]/g, "").slice(0, 10);

export const cabecalhoDeDisposicao = (nome, tipo) =>
  `${deveForcarDownload(tipo) ? "attachment" : "inline"}; filename*=UTF-8''${encodeURIComponent(nome)}`;
