import { Router } from "express";
import { assincrono } from "../middlewares/assincrono.js";
import { idDa, validarId } from "../middlewares/parametros.js";

export const criarRotasDeClientes = ({ clientes }) => {
  const rotas = Router();
  rotas.param("id", validarId);

  rotas.get("/clientes", assincrono(async (req, res) => res.json(await clientes.listar())));
  rotas.get("/clientes/:id", assincrono(async (req, res) => res.json(await clientes.obter(idDa(req)))));
  rotas.get("/clientes/:id/processos", assincrono(async (req, res) => res.json(await clientes.processosDoCliente(idDa(req)))));
  rotas.post("/clientes", assincrono(async (req, res) => res.status(201).json({ id: await clientes.criar(req.body) })));
  rotas.put("/clientes/:id", assincrono(async (req, res) => res.json({ id: await clientes.editar(idDa(req), req.body) })));
  rotas.delete(
    "/clientes/:id",
    assincrono(async (req, res) => {
      await clientes.excluir(idDa(req));
      res.json({ ok: true });
    })
  );

  return rotas;
};
