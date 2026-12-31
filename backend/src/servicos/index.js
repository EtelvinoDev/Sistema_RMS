import { relogioDoSistema } from "../compartilhado/relogio.js";
import { LimitadorDeTentativas } from "./limitador-de-tentativas.js";
import { criarServicoDeAlertas } from "./alertas.js";
import { criarServicoDeAutenticacao } from "./autenticacao.js";
import { criarServicoDeCompromissos } from "./compromissos.js";
import { criarServicoDeDocumentosGerados } from "./documentos-gerados.js";
import { criarServicoDeRedacao } from "./redacao.js";
import { criarServicoDoWhatsapp } from "./whatsapp.js";
import { criarBuscaDeProcessosDoCliente } from "./processos-do-cliente.js";
import { lerFeriadosExtras } from "../dominio/prazos.js";
import { criarClienteDoWhatsapp } from "../infra/whatsapp.js";
import { criarEmailer } from "../infra/email.js";
import { criarClienteDataJud } from "../infra/datajud.js";
import { criarClienteDjen } from "../infra/djen.js";
import { criarClienteDeIA } from "../infra/ia.js";
import { criarServicoDoAgente } from "./agente.js";
import { criarServicoDeClientes } from "./clientes.js";
import { criarServicoDeDocumentos } from "./documentos.js";
import { criarServicoFinanceiro } from "./financeiro.js";
import { criarServicoDeRelatorios } from "./relatorios.js";
import { gerarPdfFinanceiro } from "../infra/pdf/relatorio-financeiro.js";
import { criarServicoDeMonitoramento } from "./monitoramento.js";
import { criarServicoDeNotificacoes } from "./notificacoes.js";
import { criarServicoDeOportunidades } from "./oportunidades.js";
import { criarServicoDePublicacoes } from "./publicacoes.js";
import { criarServicoDeProtocolos } from "./protocolos.js";
import { criarServicoDeResponsaveis } from "./responsaveis.js";
import { criarServicoDeTarefas } from "./tarefas.js";
import { criarServicoDeUsuarios } from "./usuarios.js";
import { RepositorioDeSessoes } from "./sessoes.js";

export const criarServicos = ({ banco, armazenamento, config, relogio = relogioDoSistema, gerarPdf = gerarPdfFinanceiro, datajud = criarClienteDataJud(config.datajud), djen = criarClienteDjen(config.djen), claude = criarClienteDeIA(config), emailer = criarEmailer(config.email), whatsapp = criarClienteDoWhatsapp(config.whatsapp) }) => {
  const dependencias = { repos: banco.repos, transacao: banco.transacao, relogio, armazenamento };
  const sessoes = new RepositorioDeSessoes({ duracaoMs: config.sessao.duracaoMs, relogio });
  const limitador = new LimitadorDeTentativas({ maximo: config.login.maxTentativas, janelaMs: config.login.janelaMs, relogio });

  const financeiro = criarServicoFinanceiro(dependencias);
  const tarefas = criarServicoDeTarefas(dependencias);

  const servicos = {
    autenticacao: criarServicoDeAutenticacao({ repos: banco.repos, sessoes, limitador }),
    usuarios: criarServicoDeUsuarios({ ...dependencias, sessoes }),
    protocolos: criarServicoDeProtocolos(dependencias),
    documentos: criarServicoDeDocumentos(dependencias),
    financeiro,
    notificacoes: criarServicoDeNotificacoes(dependencias),
    relatorios: criarServicoDeRelatorios({ financeiro, gerarPdf, relogio }),
    responsaveis: criarServicoDeResponsaveis(dependencias),
    tarefas,
    clientes: criarServicoDeClientes({ ...dependencias, djen }),
    oportunidades: criarServicoDeOportunidades(dependencias),
    monitoramento: criarServicoDeMonitoramento({ ...dependencias, datajud, tarefas }),
    publicacoes: criarServicoDePublicacoes({ ...dependencias, djen, tarefas }),
  };

  const extras = {
    alertas: criarServicoDeAlertas({ ...dependencias, publicacoes: servicos.publicacoes, emailer }),
    compromissos: criarServicoDeCompromissos(dependencias),
    documentosGerados: criarServicoDeDocumentosGerados({ ...dependencias, documentos: servicos.documentos }),
    whatsapp: criarServicoDoWhatsapp({
      repos: dependencias.repos,
      relogio: dependencias.relogio,
      whatsapp,
      claude,
      emailer,
      servicos: { monitoramento: servicos.monitoramento, publicacoes: servicos.publicacoes },
      busca: criarBuscaDeProcessosDoCliente({ repos: dependencias.repos, relogio: dependencias.relogio, djen: null, feriadosExtras: lerFeriadosExtras(process.env.FERIADOS_EXTRAS) }),
      nomeDoEscritorio: config.whatsapp.nomeDoEscritorio,
    }),
    redacao: criarServicoDeRedacao({ claude, publicacoes: servicos.publicacoes, monitoramento: servicos.monitoramento }),
  };

  const todos = { ...servicos, ...extras };

  return Object.freeze({ ...todos, agente: criarServicoDoAgente({ claude, servicos: todos, relogio }) });
};
