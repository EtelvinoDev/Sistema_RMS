import { Router } from "express";
import { assincrono } from "../middlewares/assincrono.js";
import { idDa, validarId } from "../middlewares/parametros.js";

export const criarRotasDeNotificacoes = ({ notificacoes }) => {
  const rotas = Router();
  rotas.param("id", validarId);

  rotas.get("/notificacoes", assincrono(async (req, res) => res.json(await notificacoes.listar())));

  rotas.post(
    "/notificacoes/lidas",
    assincrono(async (req, res) => {
      await notificacoes.marcarTodasComoLidas();
      res.json({ ok: true });
    })
  );

  rotas.post(
    "/notificacoes/:id/lida",
    assincrono(async (req, res) => {
      await notificacoes.marcarComoLida(idDa(req));
      res.json({ ok: true });
    })
  );

  return rotas;
};
