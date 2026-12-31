import { Router } from "express";
import { assincrono } from "../middlewares/assincrono.js";
import { idDa, validarId } from "../middlewares/parametros.js";

const periodoDa = (req) => ({ de: req.query.de, ate: req.query.ate });

export const criarRotasFinanceiras = ({ financeiro, relatorios }) => {
  const rotas = Router();
  rotas.param("id", validarId);

  rotas.get("/financeiro/categorias", (req, res) => res.json(financeiro.categorias()));

  rotas.get("/financeiro/resumo", assincrono(async (req, res) => res.json(await financeiro.resumo(periodoDa(req)))));

  rotas.get(
    "/financeiro/relatorio.pdf",
    assincrono(async (req, res) => {
      const { arquivo, nome } = await relatorios.financeiroEmPdf(periodoDa(req));
      res.setHeader("Content-Type", "application/pdf");
      res.setHeader("Content-Disposition", `attachment; filename="${nome}"`);
      res.send(arquivo);
    })
  );

  rotas.get("/processos/:id/financeiro", assincrono(async (req, res) => res.json(await financeiro.detalheDoProcesso(idDa(req)))));

  rotas.put(
    "/processos/:id/financeiro",
    assincrono(async (req, res) => {
      await financeiro.definirValorContratado(idDa(req), req.body?.valorContratado);
      res.json({ ok: true });
    })
  );

  rotas.post(
    "/processos/:id/despesas",
    assincrono(async (req, res) => res.status(201).json({ id: await financeiro.criarDespesa(idDa(req), req.body) }))
  );

  rotas.put(
    "/despesas/:id",
    assincrono(async (req, res) => res.json({ id: await financeiro.editarDespesa(idDa(req), req.body) }))
  );

  rotas.delete(
    "/despesas/:id",
    assincrono(async (req, res) => {
      await financeiro.excluirDespesa(idDa(req));
      res.json({ ok: true });
    })
  );

  return rotas;
};
