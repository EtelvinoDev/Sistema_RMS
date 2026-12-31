import { Router } from "express";
import { assincrono } from "../middlewares/assincrono.js";
import { idDa, validarId } from "../middlewares/parametros.js";

export const criarRotasDeOportunidades = ({ oportunidades }) => {
  const rotas = Router();
  rotas.param("id", validarId);

  rotas.get("/oportunidades", assincrono(async (req, res) => res.json(await oportunidades.listar())));
  rotas.get("/oportunidades/opcoes", (req, res) => res.json(oportunidades.opcoes()));
  rotas.post("/oportunidades", assincrono(async (req, res) => res.status(201).json({ id: await oportunidades.criar(req.body) })));
  rotas.put("/oportunidades/:id", assincrono(async (req, res) => res.json({ id: await oportunidades.editar(idDa(req), req.body) })));
  rotas.post(
    "/oportunidades/:id/mover",
    assincrono(async (req, res) => {
      await oportunidades.mover(idDa(req), req.body ?? {});
      res.json({ ok: true });
    })
  );
  rotas.delete(
    "/oportunidades/:id",
    assincrono(async (req, res) => {
      await oportunidades.excluir(idDa(req));
      res.json({ ok: true });
    })
  );

  return rotas;
};
