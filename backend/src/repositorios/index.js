import { criarRepositorioDeAlertas } from "./alertas.js";
import { criarRepositorioDeClientes } from "./clientes.js";
import { criarRepositorioDeCompromissos } from "./compromissos.js";
import { criarRepositorioDoWhatsapp } from "./whatsapp.js";
import { criarRepositorioDeDocumentos } from "./documentos.js";
import { criarRepositorioFinanceiro } from "./financeiro.js";
import { criarRepositorioDeHistorico } from "./historico.js";
import { criarRepositorioDeMonitoramento } from "./monitoramento.js";
import { criarRepositorioDeNotificacoes } from "./notificacoes.js";
import { criarRepositorioDeNotificacoesDeTarefas } from "./notificacoes-tarefas.js";
import { criarRepositorioDeOportunidades } from "./oportunidades.js";
import { criarRepositorioDePublicacoes } from "./publicacoes.js";
import { criarRepositorioDeProcessos } from "./processos.js";
import { criarRepositorioDeResponsaveis } from "./responsaveis.js";
import { criarRepositorioDeTarefas } from "./tarefas.js";
import { criarRepositorioDeUsuarios } from "./usuarios.js";

export const criarRepositorios = (executor) =>
  Object.freeze({
    processos: criarRepositorioDeProcessos(executor),
    alertas: criarRepositorioDeAlertas(executor),
    compromissos: criarRepositorioDeCompromissos(executor),
    whatsapp: criarRepositorioDoWhatsapp(executor),
    clientes: criarRepositorioDeClientes(executor),
    oportunidades: criarRepositorioDeOportunidades(executor),
    monitoramento: criarRepositorioDeMonitoramento(executor),
    publicacoes: criarRepositorioDePublicacoes(executor),
    documentos: criarRepositorioDeDocumentos(executor),
    financeiro: criarRepositorioFinanceiro(executor),
    historico: criarRepositorioDeHistorico(executor),
    notificacoes: criarRepositorioDeNotificacoes(executor),
    notificacoesDeTarefas: criarRepositorioDeNotificacoesDeTarefas(executor),
    responsaveis: criarRepositorioDeResponsaveis(executor),
    tarefas: criarRepositorioDeTarefas(executor),
    usuarios: criarRepositorioDeUsuarios(executor),
  });
