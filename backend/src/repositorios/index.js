import { criarRepositorioDeDocumentos } from "./documentos.js";
import { criarRepositorioDeHistorico } from "./historico.js";
import { criarRepositorioDeNotificacoes } from "./notificacoes.js";
import { criarRepositorioDeProcessos } from "./processos.js";
import { criarRepositorioDeUsuarios } from "./usuarios.js";

/**
 * Monta o conjunto de repositórios sobre um executor SQL (pool ou conexão de transação).
 * O mesmo código roda dentro e fora de transações.
 */
export const criarRepositorios = (executor) =>
  Object.freeze({
    processos: criarRepositorioDeProcessos(executor),
    documentos: criarRepositorioDeDocumentos(executor),
    historico: criarRepositorioDeHistorico(executor),
    notificacoes: criarRepositorioDeNotificacoes(executor),
    usuarios: criarRepositorioDeUsuarios(executor),
  });
