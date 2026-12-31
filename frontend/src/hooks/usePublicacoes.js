import { useState } from "react";
import { api } from "../services/api.js";
import { notificarAtualizacao } from "../services/eventos.js";
import { useColecao } from "./useColecao.js";

export function usePublicacoes() {
  const [somentePendentes, setSomentePendentes] = useState(true);
  const publicacoes = useColecao(somentePendentes ? "/api/publicacoes?pendentes=1" : "/api/publicacoes");
  const advogados = useColecao("/api/advogados");
  const [ocupado, setOcupado] = useState(false);
  const [resumo, setResumo] = useState(null);

  const verificar = async (caminho) => {
    setOcupado(true);
    setResumo(null);
    try {
      const ok = await publicacoes.executar(async () => setResumo(await api.post(caminho)));
      await advogados.carregar();
      if (ok) notificarAtualizacao();
      return ok;
    } finally {
      setOcupado(false);
    }
  };

  const erro = publicacoes.erro || advogados.erro;
  const limparErro = () => {
    publicacoes.limparErro();
    advogados.limparErro();
  };

  return {
    publicacoes: publicacoes.itens,
    advogados: advogados.itens,
    carregando: publicacoes.carregando || advogados.carregando,
    erro,
    limparErro,
    ocupado,
    resumo,
    somentePendentes,
    alternarFiltro: setSomentePendentes,
    verificarTodos: () => verificar("/api/publicacoes/verificar"),
    verificarUm: (id) => verificar(`/api/advogados/${id}/verificar`),
    cadastrarAdvogado: (dados) => advogados.executar(() => api.post("/api/advogados", dados)),
    editarAdvogado: (id, dados) => advogados.executar(() => api.put(`/api/advogados/${id}`, dados)),
    excluirAdvogado: (id) => advogados.executar(() => api.del(`/api/advogados/${id}`)),
    revisar: (id) => publicacoes.executar(() => api.post(`/api/publicacoes/${id}/revisar`)),
    revisarTodas: () => publicacoes.executar(() => api.post("/api/publicacoes/revisar-todas")),
  };
}
