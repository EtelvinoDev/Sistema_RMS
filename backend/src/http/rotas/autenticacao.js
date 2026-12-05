import { Router } from "express";
import { assincrono } from "../middlewares/assincrono.js";
import { cookieDeSessao, lerCookie } from "../middlewares/sessao.js";

export const criarRotasDeAutenticacao = ({ autenticacao, config }) => {
  const { cookie: nomeDoCookie, duracaoMs } = config.sessao;
  const rotas = Router();

  rotas.post(
    "/login",
    assincrono(async (req, res) => {
      const { usuario, senha } = req.body ?? {};
      const sessao = await autenticacao.entrar({ usuario, senha, origem: req.ip });
      res.setHeader("Set-Cookie", cookieDeSessao(nomeDoCookie, sessao.token, duracaoMs));
      res.json({ usuario: sessao.usuario });
    })
  );

  rotas.post("/logout", (req, res) => {
    autenticacao.sair(lerCookie(req.headers.cookie, nomeDoCookie));
    res.setHeader("Set-Cookie", cookieDeSessao(nomeDoCookie, "", 0));
    res.json({ ok: true });
  });

  return rotas;
};
