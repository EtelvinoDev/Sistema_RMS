const ATUALIZAR = "rms:atualizar";

export const notificarAtualizacao = () => window.dispatchEvent(new Event(ATUALIZAR));

export const aoAtualizar = (ouvinte) => {
  window.addEventListener(ATUALIZAR, ouvinte);
  return () => window.removeEventListener(ATUALIZAR, ouvinte);
};
