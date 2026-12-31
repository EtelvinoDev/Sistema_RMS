import { fileURLToPath } from "node:url";

const aPartirDaqui = (relativo) => fileURLToPath(new URL(relativo, import.meta.url));

const OITO_HORAS_MS = 8 * 60 * 60 * 1000;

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
    datajud: Object.freeze({ chave: env.DATAJUD_API_KEY || "", urlBase: (env.DATAJUD_URL || "https://api-publica.datajud.cnj.jus.br").replace(/\/+$/, "") }),
    email: Object.freeze({ host: env.SMTP_HOST || "", porta: Number(env.SMTP_PORT) || 587, usuario: env.SMTP_USER || "", senha: env.SMTP_PASS || "", de: env.SMTP_FROM || env.SMTP_USER || "", para: (env.ALERTAS_EMAIL_PARA || "").split(/[,;\s]+/).filter(Boolean) }),
    djen: Object.freeze({ urlBase: (env.DJEN_URL || "https://comunicaapi.pje.jus.br/api/v1").replace(/\/+$/, "") }),
    anthropic: Object.freeze({ chave: env.ANTHROPIC_API_KEY || "", modelo: env.ANTHROPIC_MODEL || "claude-sonnet-5-5", urlBase: (env.ANTHROPIC_URL || "https://api.anthropic.com").replace(/\/+$/, "") }),
    ia: Object.freeze({ provedor: String(env.IA_PROVEDOR || "").trim().toLowerCase() }),
    gemini: Object.freeze({ chave: env.GEMINI_API_KEY || "", modelo: env.GEMINI_MODEL || "gemini-3.5-flash", urlBase: (env.GEMINI_URL || "https://generativelanguage.googleapis.com").replace(/\/+$/, "") }),
    integracao: Object.freeze({ token: env.INTEGRACAO_TOKEN || "" }),
    whatsapp: Object.freeze({ token: env.WHATSAPP_TOKEN || "", numeroId: env.WHATSAPP_PHONE_NUMBER_ID || "", tokenDeVerificacao: env.WHATSAPP_VERIFY_TOKEN || "", segredoDoApp: env.WHATSAPP_APP_SECRET || "", versaoDaApi: env.WHATSAPP_API_VERSION || "v21.0", nomeDoEscritorio: env.ESCRITORIO_NOME || "Roseno, Morais & Sexto Advogados" }),
    seguranca: Object.freeze({ https: env.HTTPS === "true", confiarNoProxy: env.TRUST_PROXY === "true", endereco: env.HOST || "127.0.0.1" }),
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
