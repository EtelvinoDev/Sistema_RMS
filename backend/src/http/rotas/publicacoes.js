import { Router } from "express";
import { assincrono } from "../middlewares/assincrono.js";
import { idDa, validarId } from "../middlewares/parametros.js";

const confirmar = (acao) =>
  assincrono(async (req, res) => {
    await acao(req);
    res.json({ ok: true });
  });

export const criarRotasDePublicacoes = ({ publicacoes }) => {
  const rotas = Router();
  rotas.param("id", validarId);

  rotas.get("/advogados", assincrono(async (req, res) => res.json(await publicacoes.listarAdvogados())));
  rotas.post("/advogados", assincrono(async (req, res) => res.status(201).json({ id: await publicacoes.cadastrarAdvogado(req.body) })));
  rotas.put("/advogados/:id", assincrono(async (req, res) => res.json({ id: await publicacoes.editarAdvogado(idDa(req), req.body) })));
  rotas.delete("/advogados/:id", confirmar((req) => publicacoes.excluirAdvogado(idDa(req))));
  rotas.post("/advogados/:id/verificar", assincrono(async (req, res) => res.json(await publicacoes.verificarAdvogado(idDa(req)))));

  rotas.get("/publicacoes", assincrono(async (req, res) => res.json(await publicacoes.listar({ apenasPendentes: req.query.pendentes === "1", numeroCnj: req.query.processo }))));
  rotas.post("/publicacoes/verificar", assincrono(async (req, res) => res.json(await publicacoes.verificarTodos())));
  rotas.post("/publicacoes/revisar-todas", confirmar(() => publicacoes.revisarTodas()));
  rotas.post("/publicacoes/:id/revisar", confirmar((req) => publicacoes.revisar(idDa(req))));

  return rotas;
};
