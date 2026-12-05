import { relogioDoSistema } from "../compartilhado/relogio.js";
import { LimitadorDeTentativas } from "./limitador-de-tentativas.js";
import { criarServicoDeAutenticacao } from "./autenticacao.js";
import { criarServicoDeDocumentos } from "./documentos.js";
import { criarServicoDeNotificacoes } from "./notificacoes.js";
import { criarServicoDeProtocolos } from "./protocolos.js";
import { RepositorioDeSessoes } from "./sessoes.js";

/**
 * Raiz de composição dos serviços: todas as dependências entram por parâmetro
 * (injeção de dependência), o que permite trocar banco, disco e relógio nos testes.
 */
export const criarServicos = ({ banco, armazenamento, config, relogio = relogioDoSistema }) => {
  const dependencias = { repos: banco.repos, transacao: banco.transacao, relogio, armazenamento };
  const sessoes = new RepositorioDeSessoes({ duracaoMs: config.sessao.duracaoMs, relogio });
  const limitador = new LimitadorDeTentativas({ maximo: config.login.maxTentativas, janelaMs: config.login.janelaMs, relogio });

  return Object.freeze({
    autenticacao: criarServicoDeAutenticacao({ repos: banco.repos, sessoes, limitador }),
    protocolos: criarServicoDeProtocolos(dependencias),
    documentos: criarServicoDeDocumentos(dependencias),
    notificacoes: criarServicoDeNotificacoes(dependencias),
  });
};
