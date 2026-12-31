import fs from "node:fs";
import path from "node:path";
import express from "express";
import { criarRotasDeAutenticacao } from "./http/rotas/autenticacao.js";
import { criarRotasDoAgente } from "./http/rotas/agente.js";
import { criarRotasDeClientes } from "./http/rotas/clientes.js";
import { criarRotasDeDocumentos } from "./http/rotas/documentos.js";
import { criarRotasFinanceiras } from "./http/rotas/financeiro.js";
import { criarRotasDeIntegracoes } from "./http/rotas/integracoes.js";
import { criarRotasDeMonitoramento } from "./http/rotas/monitoramento.js";
import { criarRotasDeUsuarios } from "./http/rotas/usuarios.js";
import { criarRotasExtras } from "./http/rotas/extras.js";
import { criarRotaPublicaDoWhatsapp, criarRotasDoAtendimento } from "./http/rotas/whatsapp.js";
import { criarRotasDeNotificacoes } from "./http/rotas/notificacoes.js";
import { criarRotasDePublicacoes } from "./http/rotas/publicacoes.js";
import { criarRotasDeOportunidades } from "./http/rotas/oportunidades.js";
import { criarRotasDeProtocolos } from "./http/rotas/protocolos.js";
import { criarRotasDeTarefas } from "./http/rotas/tarefas.js";
import compression from "compression";
import { apiNaoEncontrada, cabecalhosDeSeguranca, exigirBancoPronto, semArmazenamentoEmCache, tratarErros } from "./http/middlewares/erros.js";
import { limitadoresDaApi } from "./http/middlewares/limite-de-requisicoes.js";
import { REGRAS_DE_ACESSO } from "./http/regras-de-acesso.js";
import { controlarAcesso, exigirSessao } from "./http/middlewares/sessao.js";
import { exigirTokenDeIntegracao } from "./http/middlewares/token-de-integracao.js";

const UM_ANO_EM_SEGUNDOS = 31_536_000;
const UMA_HORA_EM_SEGUNDOS = 3_600;

const definirCacheDoArquivoEstatico = (res, arquivo) => {
  const normalizado = arquivo.replaceAll("\\", "/");
  if (normalizado.endsWith(".html")) res.setHeader("Cache-Control", "no-cache");
  else if (normalizado.includes("/assets/")) res.setHeader("Cache-Control", `public, max-age=${UM_ANO_EM_SEGUNDOS}, immutable`);
  else res.setHeader("Cache-Control", `public, max-age=${UMA_HORA_EM_SEGUNDOS}`);
};

export const criarApp = ({ servicos, config, upload, bancoPronto = Promise.resolve(), registrarErro }) => {
  const app = express();
  app.disable("x-powered-by");
  app.set("trust proxy", config.seguranca?.confiarNoProxy ? 1 : false);
  const limites = limitadoresDaApi();
  app.use(compression());
  app.use(cabecalhosDeSeguranca({ https: config.seguranca?.https }));
  app.use(express.json({ limit: "256kb", verify: (req, res, corpo) => void (req.originalUrl.startsWith("/api/whatsapp/webhook") && (req.rawBody = corpo)) }));

  app.use("/api", semArmazenamentoEmCache);
  app.use("/api", limites.geral);
  app.use("/api", exigirBancoPronto(bancoPronto));
  app.use("/api", criarRotasDeAutenticacao({ autenticacao: servicos.autenticacao, config }));
  app.use("/api", criarRotaPublicaDoWhatsapp(servicos));
  app.use("/api/integracoes", exigirTokenDeIntegracao(config.integracao));
  app.use("/api", criarRotasDeIntegracoes(servicos));
  app.use("/api", exigirSessao({ autenticacao: servicos.autenticacao, nomeDoCookie: config.sessao.cookie }));
  app.use("/api", controlarAcesso(REGRAS_DE_ACESSO));
  app.use("/api", limites.porUsuario);
  app.use("/api", limites.caros);
  app.use("/api", criarRotasDeUsuarios(servicos));
  app.use("/api", criarRotasDeProtocolos(servicos));
  app.use("/api", criarRotasDeDocumentos({ documentos: servicos.documentos, upload }));
  app.use("/api", criarRotasFinanceiras(servicos));
  app.use("/api", criarRotasDeTarefas(servicos));
  app.use("/api", criarRotasDoAgente(servicos));
  app.use("/api", criarRotasDeClientes(servicos));
  app.use("/api", criarRotasExtras(servicos));
  app.use("/api", criarRotasDoAtendimento(servicos));
  app.use("/api", criarRotasDeOportunidades(servicos));
  app.use("/api", criarRotasDeMonitoramento(servicos));
  app.use("/api", criarRotasDePublicacoes(servicos));
  app.use("/api", criarRotasDeNotificacoes(servicos));
  app.use("/api", apiNaoEncontrada);

  const pastaFront = config.caminhos.frontend;
  if (fs.existsSync(pastaFront)) {
    app.use(express.static(pastaFront, { dotfiles: "ignore", index: false, setHeaders: definirCacheDoArquivoEstatico }));
    app.get(/^\/(?!api).*/, (req, res) => res.set("Cache-Control", "no-cache").sendFile(path.join(pastaFront, "index.html"), { dotfiles: "ignore" }));
  }

  app.use(tratarErros(registrarErro));
  app.locals.encerrarLimitadores = limites.encerrar;
  return app;
};
