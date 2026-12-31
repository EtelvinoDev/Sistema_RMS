import { Router } from "express";
import { ErroDeRequisicao } from "../../compartilhado/erros.js";
import { cabecalhoDeDisposicao } from "../../dominio/documento.js";
import { assincrono } from "../middlewares/assincrono.js";
import { idDa, validarId } from "../middlewares/parametros.js";

export const criarRotasDeDocumentos = ({ documentos, upload }) => {
  const rotas = Router();
  rotas.param("id", validarId);

  rotas.post(
    "/processos/:id/documentos",
    upload.single("arquivo"),
    assincrono(async (req, res) => {
      if (!req.file) throw new ErroDeRequisicao("Nenhum arquivo enviado.");
      await documentos.anexar(idDa(req), {
        nomeOriginal: req.file.originalname,
        tipo: req.file.mimetype,
        arquivoArmazenado: req.file.filename,
      });
      res.status(201).json({ ok: true });
    })
  );

  rotas.get(
    "/documentos/:id/arquivo",
    assincrono(async (req, res) => {
      const { nome, tipo, caminho } = await documentos.abrir(idDa(req));
      res.setHeader("X-Content-Type-Options", "nosniff");
      res.setHeader("Content-Type", tipo || "application/octet-stream");
      res.setHeader("Content-Disposition", cabecalhoDeDisposicao(nome, tipo));
      res.sendFile(caminho);
    })
  );

  rotas.delete(
    "/documentos/:id",
    assincrono(async (req, res) => {
      await documentos.remover(idDa(req));
      res.json({ ok: true });
    })
  );

  return rotas;
};
