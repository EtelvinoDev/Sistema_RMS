export const STATUS = Object.freeze({
  EM_ABERTO: "em aberto",
  DEFERIDO: "deferido",
  ARQUIVADO: "arquivado",
});

export const STATUS_VALIDOS = Object.freeze(Object.values(STATUS));

/**
 * Máquina de estados do protocolo: só protocolos em aberto podem ser encerrados,
 * e cada destino corresponde a uma ação registrada no histórico.
 */
const ENCERRAMENTOS = Object.freeze({
  [STATUS.DEFERIDO]: "Encerramento",
  [STATUS.ARQUIVADO]: "Arquivamento",
});

export const ehDestinoDeEncerramento = (status) => Object.hasOwn(ENCERRAMENTOS, status);
export const acaoDeEncerramento = (destino) => ENCERRAMENTOS[destino];
export const podeSerEncerrado = (statusAtual) => statusAtual === STATUS.EM_ABERTO;
