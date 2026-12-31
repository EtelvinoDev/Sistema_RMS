import { Router } from "express";
import { assincrono } from "../middlewares/assincrono.js";
import { idDa, validarId } from "../middlewares/parametros.js";

export const criarRotasDeTarefas = ({ tarefas, responsaveis }) => {
  const rotas = Router();
  rotas.param("id", validarId);
  rotas.param("comentarioId", validarId);

  rotas.get("/tarefas", assincrono(async (req, res) => res.json(await tarefas.listar())));

  rotas.post(
    "/tarefas",
    assincrono(async (req, res) => res.status(201).json({ id: await tarefas.criar(req.body, req.usuario) }))
  );

  rotas.put(
    "/tarefas/:id",
    assincrono(async (req, res) => res.json({ id: await tarefas.editar(idDa(req), req.body) }))
  );

  rotas.post(
    "/tarefas/:id/mover",
    assincrono(async (req, res) => {
      await tarefas.mover(idDa(req), req.body ?? {});
      res.json({ ok: true });
    })
  );

  rotas.post(
    "/tarefas/:id/comentarios",
    assincrono(async (req, res) => res.status(201).json(await tarefas.comentar(idDa(req), req.body?.texto, req.usuario)))
  );

  rotas.delete(
    "/tarefas/:id/comentarios/:comentarioId",
    assincrono(async (req, res) => {
      await tarefas.excluirComentario(idDa(req), Number(req.params.comentarioId));
      res.json({ ok: true });
    })
  );

  rotas.delete(
    "/tarefas/:id",
    assincrono(async (req, res) => {
      await tarefas.excluir(idDa(req));
      res.json({ ok: true });
    })
  );

  rotas.get("/responsaveis", assincrono(async (req, res) => res.json(await responsaveis.listar())));

  return rotas;
};
