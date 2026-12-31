import { formatarNumeroCnj } from "./crm.js";
import { diasDeAtraso } from "./datas.js";
import { formatarData } from "./formatar.js";

export const ehDeTarefa = (notificacao) => notificacao.tipo === "tarefa";
export const ehDePublicacao = (notificacao) => notificacao.tipo === "publicacao";
export const ehDePrazo = (notificacao) => notificacao.tipo === "prazo";

const origem = (n) => (ehDeTarefa(n) ? "tarefa" : ehDePublicacao(n) ? "publicacao" : ehDePrazo(n) ? "prazo" : "protocolo");

export const chaveDaNotificacao = (n) => `${origem(n)}-${n.id}`;

export const caminhoDeLeitura = (n) =>
  ehDeTarefa(n) ? `/api/notificacoes/tarefas/${n.id}/lida` : ehDePublicacao(n) ? `/api/notificacoes/publicacoes/${n.id}/lida` : ehDePrazo(n) ? `/api/notificacoes/prazos/${n.id}/lida` : `/api/notificacoes/${n.id}/lida`;

export const destinoDaNotificacao = (n) => (ehDeTarefa(n) ? "/tarefas" : ehDePublicacao(n) || ehDePrazo(n) ? "/prazos" : `/processos/${n.processoId}`);

export const detalheDaNotificacao = (n) => {
  if (ehDeTarefa(n)) return `Tarefa · ${n.titulo}`;
  if (ehDePrazo(n)) return `Prazo · ${n.titulo}${n.numeroCnj ? ` · ${formatarNumeroCnj(n.numeroCnj)}` : ""}`;
  if (ehDePublicacao(n)) return `${n.numeroCnj ? `${formatarNumeroCnj(n.numeroCnj)} · ` : ""}${n.titulo}`;
  return `${n.numero} · ${n.titulo}`;
};

export const textoDaNotificacao = (n, hoje) => {
  if (ehDePrazo(n)) return n.limiar === 0 ? `Prazo vence HOJE (${formatarData(n.prazo)})` : n.limiar === 1 ? `Prazo vence em até 1 dia (${formatarData(n.prazo)})` : `Prazo vence em até ${n.limiar} dias (${formatarData(n.prazo)})`;
  if (ehDePublicacao(n)) return `Nova publicação no DJEN (${formatarData(n.prazo)})`;
  const dias = diasDeAtraso(n.prazo, hoje);
  if (dias <= 0) return ehDeTarefa(n) ? "O prazo da tarefa é hoje" : "O prazo de entrega é hoje";
  return `${ehDeTarefa(n) ? "Tarefa em" : "Em"} atraso há ${dias} ${dias === 1 ? "dia" : "dias"} (prazo: ${formatarData(n.prazo)})`;
};
