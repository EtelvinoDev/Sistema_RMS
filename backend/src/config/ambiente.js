import { fileURLToPath } from "node:url";

const aPartirDaqui = (relativo) => fileURLToPath(new URL(relativo, import.meta.url));

const OITO_HORAS_MS = 8 * 60 * 60 * 1000;

/**
 * Lê as variáveis de ambiente uma única vez e devolve uma configuração imutável.
 * Receber `env` por parâmetro torna a função pura e fácil de testar.
 */
export const lerConfiguracao = (env = process.env) => {
  const banco = Object.freeze({
    host: env.DB_HOST || "127.0.0.1",
    porta: Number(env.DB_PORT || 3306),
    usuario: env.DB_USER,
    senha: env.DB_PASSWORD,
    nome: env.DB_NAME || "rms_protocolos",
  });

  const mysqlEmbutido = env.MYSQL_EXE
    ? Object.freeze({ exe: env.MYSQL_EXE, base: env.MYSQL_BASE, dados: env.MYSQL_DADOS, porta: banco.porta, log: env.MYSQL_LOG })
    : null;

  return Object.freeze({
    porta: Number(env.PORT || 3001),
    banco,
    mysqlEmbutido,
    arquivoParar: env.PARAR_ARQUIVO || null,
    sessao: Object.freeze({ duracaoMs: OITO_HORAS_MS, cookie: "rms_sessao" }),
    login: Object.freeze({ maxTentativas: 10, janelaMs: 15 * 60 * 1000 }),
    tamanhoMaximoUploadBytes: 50 * 1024 * 1024,
    caminhos: Object.freeze({
      documentos: aPartirDaqui("../../storage"),
      frontend: aPartirDaqui("../../../frontend/dist"),
      pid: aPartirDaqui("../../servidor.pid"),
      esquema: aPartirDaqui("../../../database/schema.sql"),
    }),
  });
};
