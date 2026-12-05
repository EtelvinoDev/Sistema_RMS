import { ErroDeRequisicao } from "../../compartilhado/erros.js";

/** Uso: router.param("id", validarId) — rejeita ids que não sejam inteiros positivos. */
export const validarId = (req, res, next, valor) => {
  if (!/^\d{1,10}$/.test(valor)) return next(new ErroDeRequisicao("Identificador inválido."));
  next();
};

export const idDa = (req) => Number(req.params.id);
