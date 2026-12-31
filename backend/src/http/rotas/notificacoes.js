import { Router } from "express";
import { assincrono } from "../middlewares/assincrono.js";
import { idDa, validarId } from "../middlewares/parametros.js";

export const criarRotasDeNotificacoes = ({ notificacoes }) => {
  const rotas = Router();
  rotas.param("id", validarId);

  rotas.get("/notificacoes", assincrono(async (req, res) => res.json(await notificacoes.listar(req.acesso))));

  rotas.post(
    "/notificacoes/lidas",
    assincrono(async (req, res) => {
      await notificacoes.marcarTodasComoLidas(req.acesso);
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

  rotas.post(
    "/notificacoes/tarefas/:id/lida",
    assincrono(async (req, res) => {
      await notificacoes.marcarTarefaComoLida(idDa(req));
      res.json({ ok: true });
    })
  );

  rotas.post(
    "/notificacoes/prazos/:id/lida",
    assincrono(async (req, res) => {
      await notificacoes.marcarPrazoComoLido(idDa(req));
      res.json({ ok: true });
    })
  );

  rotas.post(
    "/notificacoes/publicacoes/:id/lida",
    assincrono(async (req, res) => {
      await notificacoes.marcarPublicacaoComoLida(idDa(req));
      res.json({ ok: true });
    })
  );

  return rotas;
};
