import { useCallback, useEffect, useState } from "react";
import { api } from "../services/api.js";
import { aoAtualizar } from "../services/eventos.js";
import { caminhoDeLeitura, chaveDaNotificacao } from "../utils/notificacoes.js";

const INTERVALO_DE_ATUALIZACAO_MS = 60_000;
const SEM_NOTIFICACOES = Object.freeze({ naoLidas: 0, itens: [] });

export function useNotificacoes(chaveDeAtualizacao) {
  const [dados, setDados] = useState(SEM_NOTIFICACOES);

  useEffect(() => {
    let ativo = true;
    const buscar = () => {
      if (document.hidden) return undefined;
      return api
        .get("/api/notificacoes")
        .then((d) => ativo && setDados(d))
        .catch(() => {});
    };
    buscar();
    const timer = setInterval(buscar, INTERVALO_DE_ATUALIZACAO_MS);
    const cancelar = aoAtualizar(buscar);
    document.addEventListener("visibilitychange", buscar);
    return () => {
      ativo = false;
      clearInterval(timer);
      cancelar();
      document.removeEventListener("visibilitychange", buscar);
    };
  }, [chaveDeAtualizacao]);

  const marcarComoLida = useCallback((notificacao) => {
    if (notificacao.lida) return;
    const chave = chaveDaNotificacao(notificacao);
    setDados((d) => ({ naoLidas: d.naoLidas - 1, itens: d.itens.map((i) => (chaveDaNotificacao(i) === chave ? { ...i, lida: true } : i)) }));
    api.post(caminhoDeLeitura(notificacao)).catch(() => {});
  }, []);

  const marcarTodasComoLidas = useCallback(async () => {
    await api.post("/api/notificacoes/lidas").catch(() => {});
    setDados((d) => ({ naoLidas: 0, itens: d.itens.map((i) => ({ ...i, lida: true })) }));
  }, []);

  return { ...dados, marcarComoLida, marcarTodasComoLidas };
}
