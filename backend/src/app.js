import fs from "node:fs";
import path from "node:path";
import express from "express";
import { criarRotasDeAutenticacao } from "./http/rotas/autenticacao.js";
import { criarRotasDeDocumentos } from "./http/rotas/documentos.js";
import { criarRotasDeNotificacoes } from "./http/rotas/notificacoes.js";
import { criarRotasDeProtocolos } from "./http/rotas/protocolos.js";
import { apiNaoEncontrada, cabecalhosDeSeguranca, exigirBancoPronto, tratarErros } from "./http/middlewares/erros.js";
import { exigirSessao } from "./http/middlewares/sessao.js";

/**
 * Monta a aplicação Express sem iniciá-la (sem `listen`): assim os testes
 * podem subir o app em qualquer porta, com serviços reais ou de teste.
 */
export const criarApp = ({ servicos, config, upload, bancoPronto = Promise.resolve(), registrarErro }) => {
  const app = express();
  app.disable("x-powered-by");
  app.use(cabecalhosDeSeguranca);
  app.use(express.json());

  app.use("/api", exigirBancoPronto(bancoPronto));
  app.use("/api", criarRotasDeAutenticacao({ autenticacao: servicos.autenticacao, config }));
  app.use("/api", exigirSessao({ autenticacao: servicos.autenticacao, nomeDoCookie: config.sessao.cookie }));
  app.use("/api", criarRotasDeProtocolos(servicos));
  app.use("/api", criarRotasDeDocumentos({ documentos: servicos.documentos, upload }));
  app.use("/api", criarRotasDeNotificacoes(servicos));
  app.use("/api", apiNaoEncontrada);

  const pastaFront = config.caminhos.frontend;
  if (fs.existsSync(pastaFront)) {
    app.use(express.static(pastaFront));
    app.get(/^\/(?!api).*/, (req, res) => res.sendFile(path.join(pastaFront, "index.html")));
  }

  app.use(tratarErros(registrarErro));
  return app;
};
