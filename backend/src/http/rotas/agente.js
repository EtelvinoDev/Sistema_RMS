import { Router } from "express";
import { assincrono } from "../middlewares/assincrono.js";

export const criarRotasDoAgente = ({ agente }) => {
  const rotas = Router();

  rotas.get("/agente/status", (req, res) => res.json(agente.status()));
  rotas.post("/agente/conversar", assincrono(async (req, res) => res.json(await agente.conversar(req.body ?? {}, req.acesso))));
  rotas.post("/agente/confirmar", assincrono(async (req, res) => res.status(201).json(await agente.confirmar(req.body ?? {}, req.acesso))));

  return rotas;
};
