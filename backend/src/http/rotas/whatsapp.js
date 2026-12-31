import { Router } from "express";
import { assincrono } from "../middlewares/assincrono.js";
import { idDa, validarId } from "../middlewares/parametros.js";
import { campos, validar } from "../validacao.js";

export const criarRotaPublicaDoWhatsapp = ({ whatsapp }) => {
  const rotas = Router();

  rotas.get("/whatsapp/webhook", (req, res) => {
    const desafio = whatsapp.verificarDesafio({ modo: req.query["hub.mode"], token: req.query["hub.verify_token"], desafio: req.query["hub.challenge"] });
    if (desafio === null) return res.status(403).type("text/plain").send("Verificação recusada.");
    return res.status(200).type("text/plain").send(desafio);
  });

  rotas.post("/whatsapp/webhook", (req, res) => {
    if (!whatsapp.configurado) return res.status(503).json({ erro: "O WhatsApp não está configurado." });
    if (!whatsapp.assinaturaValida(req.rawBody, req.get("x-hub-signature-256"))) return res.status(401).json({ erro: "Assinatura inválida." });
    res.sendStatus(200);
    return setImmediate(() => whatsapp.processarWebhook(req.body).catch((erro) => console.warn("WhatsApp:", erro.message)));
  });

  return rotas;
};

const REGRAS_DA_RESPOSTA = { texto: campos.texto("a mensagem", { max: 1500, obrigatorio: true }) };

export const criarRotasDoAtendimento = ({ whatsapp }) => {
  const rotas = Router();
  rotas.param("id", validarId);

  rotas.get("/whatsapp/estado", (req, res) => res.json(whatsapp.estado()));
  rotas.get("/whatsapp/conversas", assincrono(async (req, res) => res.json(await whatsapp.listarConversas())));
  rotas.get("/whatsapp/conversas/:id", assincrono(async (req, res) => res.json(await whatsapp.obterConversa(idDa(req)))));
  rotas.post("/whatsapp/conversas/:id/responder", assincrono(async (req, res) => (await whatsapp.responderManual(idDa(req), validar(req.body, REGRAS_DA_RESPOSTA).texto, req.acesso.login), res.json({ ok: true }))));
  rotas.post("/whatsapp/conversas/:id/assumir", assincrono(async (req, res) => (await whatsapp.assumir(idDa(req)), res.json({ ok: true }))));
  rotas.post("/whatsapp/conversas/:id/devolver", assincrono(async (req, res) => (await whatsapp.devolverParaIa(idDa(req)), res.json({ ok: true }))));
  rotas.post("/whatsapp/conversas/:id/atendida", assincrono(async (req, res) => (await whatsapp.marcarAtendida(idDa(req)), res.json({ ok: true }))));

  return rotas;
};
