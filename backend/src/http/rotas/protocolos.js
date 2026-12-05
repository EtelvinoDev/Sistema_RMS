import { Router } from "express";
import { assincrono } from "../middlewares/assincrono.js";
import { idDa, validarId } from "../middlewares/parametros.js";

export const criarRotasDeProtocolos = ({ protocolos }) => {
  const rotas = Router();
  rotas.param("id", validarId);

  rotas.get("/processos", assincrono(async (req, res) => res.json(await protocolos.listar())));

  rotas.get(
    "/processos/:id",
    assincrono(async (req, res) => res.json(await protocolos.obter(idDa(req), { registrarAcesso: req.query.acesso !== "0" })))
  );

  rotas.post(
    "/processos",
    assincrono(async (req, res) => res.status(201).json({ id: await protocolos.criar(req.body, req.usuario) }))
  );

  rotas.put(
    "/processos/:id",
    assincrono(async (req, res) => res.json({ id: await protocolos.editar(idDa(req), req.body, req.usuario) }))
  );

  rotas.delete(
    "/processos/:id",
    assincrono(async (req, res) => {
      await protocolos.excluir(idDa(req));
      res.json({ ok: true });
    })
  );

  rotas.post(
    "/processos/:id/status",
    assincrono(async (req, res) => {
      await protocolos.mudarStatus(idDa(req), req.body?.status, req.usuario);
      res.json({ ok: true });
    })
  );

  return rotas;
};
