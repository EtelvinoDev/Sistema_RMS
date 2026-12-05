const ATUALIZAR = "rms:atualizar";

/** Avisa o resto da interface (ex.: sino de notificações) que os dados mudaram. */
export const notificarAtualizacao = () => window.dispatchEvent(new Event(ATUALIZAR));

/** Registra um ouvinte e devolve a função que o remove. */
export const aoAtualizar = (ouvinte) => {
  window.addEventListener(ATUALIZAR, ouvinte);
  return () => window.removeEventListener(ATUALIZAR, ouvinte);
};
