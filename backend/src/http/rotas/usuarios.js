import { Router } from "express";
import { assincrono } from "../middlewares/assincrono.js";
import { idDa, validarId } from "../middlewares/parametros.js";

export const criarRotasDeUsuarios = ({ usuarios }) => {
  const rotas = Router();
  rotas.param("id", validarId);

  rotas.get("/sessao", (req, res) => res.json(req.acesso));

  rotas.get("/usuarios/opcoes", (req, res) => res.json(usuarios.opcoes()));
  rotas.get("/usuarios", assincrono(async (req, res) => res.json(await usuarios.listar())));
  rotas.post("/usuarios", assincrono(async (req, res) => res.status(201).json({ id: await usuarios.criar(req.body) })));
  rotas.put("/usuarios/:id", assincrono(async (req, res) => res.json({ id: await usuarios.editar(idDa(req), req.body, req.usuario) })));
  rotas.post(
    "/usuarios/:id/senha",
    assincrono(async (req, res) => {
      await usuarios.redefinirSenha(idDa(req), (req.body ?? {}).senha);
      res.json({ ok: true });
    })
  );
  rotas.delete(
    "/usuarios/:id",
    assincrono(async (req, res) => {
      await usuarios.excluir(idDa(req), req.usuario);
      res.json({ ok: true });
    })
  );

  return rotas;
};
