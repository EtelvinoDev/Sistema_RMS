import { useState } from "react";
import { api } from "../services/api.js";
import { notificarAtualizacao } from "../services/eventos.js";
import { useColecao } from "./useColecao.js";

const obterDetalhe = (id) => api.get(`/api/monitoramento/${id}`);

export function useMonitoramento() {
  const { itens, carregando, erro, limparErro, executar } = useColecao("/api/monitoramento");
  const [ocupado, setOcupado] = useState(false);
  const [resumo, setResumo] = useState(null);

  const comOcupado = async (acao) => {
    setOcupado(true);
    try {
      return await acao();
    } finally {
      setOcupado(false);
    }
  };

  const verificar = (caminho) =>
    comOcupado(async () => {
      setResumo(null);
      const ok = await executar(async () => setResumo(await api.post(caminho)));
      if (ok) notificarAtualizacao();
      return ok;
    });

  return {
    monitorados: itens,
    carregando,
    erro,
    limparErro,
    ocupado,
    resumo,
    cadastrar: (dados) =>
      comOcupado(async () => {
        const ok = await executar(() => api.post("/api/monitoramento", dados));
        if (ok) notificarAtualizacao();
        return ok;
      }),
    editar: (id, dados) => executar(() => api.put(`/api/monitoramento/${id}`, dados)),
    excluir: (id) => executar(() => api.del(`/api/monitoramento/${id}`)),
    verificarTodos: () => verificar("/api/monitoramento/verificar"),
    verificarUm: (id) => verificar(`/api/monitoramento/${id}/verificar`),
    obter: obterDetalhe,
    revisarMovimentacao: (id) => executar(() => api.post(`/api/movimentacoes/${id}/revisar`)),
    revisarTodas: (id) => executar(() => api.post(`/api/monitoramento/${id}/revisar-todas`)),
  };
}
