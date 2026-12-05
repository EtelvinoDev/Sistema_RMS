import { useCallback, useEffect, useState } from "react";
import { api } from "../services/api.js";
import { aoAtualizar } from "../services/eventos.js";

const INTERVALO_DE_ATUALIZACAO_MS = 60_000;
const SEM_NOTIFICACOES = Object.freeze({ naoLidas: 0, itens: [] });

/** Mantém as notificações atualizadas (a cada minuto, a cada navegação e por evento). */
export function useNotificacoes(chaveDeAtualizacao) {
  const [dados, setDados] = useState(SEM_NOTIFICACOES);

  useEffect(() => {
    let ativo = true;
    const buscar = () =>
      api
        .get("/api/notificacoes")
        .then((d) => ativo && setDados(d))
        .catch(() => {});
    buscar();
    const timer = setInterval(buscar, INTERVALO_DE_ATUALIZACAO_MS);
    const cancelar = aoAtualizar(buscar);
    return () => {
      ativo = false;
      clearInterval(timer);
      cancelar();
    };
  }, [chaveDeAtualizacao]);

  /** Atualização otimista: marca na tela primeiro e avisa o servidor em seguida. */
  const marcarComoLida = useCallback((notificacao) => {
    if (notificacao.lida) return;
    setDados((d) => ({ naoLidas: d.naoLidas - 1, itens: d.itens.map((i) => (i.id === notificacao.id ? { ...i, lida: true } : i)) }));
    api.post(`/api/notificacoes/${notificacao.id}/lida`).catch(() => {});
  }, []);

  const marcarTodasComoLidas = useCallback(async () => {
    await api.post("/api/notificacoes/lidas").catch(() => {});
    setDados((d) => ({ naoLidas: 0, itens: d.itens.map((i) => ({ ...i, lida: true })) }));
  }, []);

  return { ...dados, marcarComoLida, marcarTodasComoLidas };
}
