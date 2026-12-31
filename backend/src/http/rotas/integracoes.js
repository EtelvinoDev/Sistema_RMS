import { Router } from "express";
import { assincrono } from "../middlewares/assincrono.js";
import { idDa, validarId } from "../middlewares/parametros.js";

export const criarRotasDeIntegracoes = ({ monitoramento, publicacoes }) => {
  const rotas = Router();
  rotas.param("id", validarId);

  rotas.post("/integracoes/datajud/verificar", assincrono(async (req, res) => res.json(await monitoramento.verificarTodos())));

  rotas.get(
    "/integracoes/movimentacoes/sem-resumo",
    assincrono(async (req, res) => res.json(await monitoramento.pendentesDeResumo(Number(req.query.limite))))
  );

  rotas.put(
    "/integracoes/movimentacoes/:id/resumo",
    assincrono(async (req, res) => {
      await monitoramento.registrarResumo(idDa(req), req.body ?? {});
      res.json({ ok: true });
    })
  );

  rotas.post("/integracoes/djen/verificar", assincrono(async (req, res) => res.json(await publicacoes.verificarTodos())));

  rotas.get(
    "/integracoes/publicacoes/sem-resumo",
    assincrono(async (req, res) => res.json(await publicacoes.pendentesDeResumo(Number(req.query.limite))))
  );

  rotas.put(
    "/integracoes/publicacoes/:id/resumo",
    assincrono(async (req, res) => {
      await publicacoes.registrarResumo(idDa(req), req.body ?? {});
      res.json({ ok: true });
    })
  );

  return rotas;
};
