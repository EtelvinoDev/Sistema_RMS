import { Router } from "express";
import { assincrono } from "../middlewares/assincrono.js";
import { idDa, validarId } from "../middlewares/parametros.js";

const confirmar = (acao) =>
  assincrono(async (req, res) => {
    await acao(req);
    res.json({ ok: true });
  });

export const criarRotasDeMonitoramento = ({ monitoramento }) => {
  const rotas = Router();
  rotas.param("id", validarId);

  rotas.get("/monitoramento", assincrono(async (req, res) => res.json(await monitoramento.listar())));
  rotas.post("/monitoramento", assincrono(async (req, res) => res.status(201).json({ id: await monitoramento.cadastrar(req.body) })));
  rotas.post("/monitoramento/verificar", assincrono(async (req, res) => res.json(await monitoramento.verificarTodos())));
  rotas.get("/monitoramento/:id", assincrono(async (req, res) => res.json(await monitoramento.obter(idDa(req)))));
  rotas.put("/monitoramento/:id", assincrono(async (req, res) => res.json({ id: await monitoramento.editar(idDa(req), req.body) })));
  rotas.delete("/monitoramento/:id", confirmar((req) => monitoramento.excluir(idDa(req))));
  rotas.post("/monitoramento/:id/verificar", assincrono(async (req, res) => res.json(await monitoramento.verificar(idDa(req)))));
  rotas.post("/monitoramento/:id/revisar-todas", confirmar((req) => monitoramento.revisarTodas(idDa(req))));
  rotas.post("/movimentacoes/:id/revisar", confirmar((req) => monitoramento.revisarMovimentacao(idDa(req))));

  return rotas;
};
