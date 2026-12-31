import { useCallback, useEffect, useState } from "react";
import { api } from "../services/api.js";

export function useFinanceiroDoProcesso(id) {
  const [detalhe, setDetalhe] = useState(null);
  const [erro, setErro] = useState("");

  useEffect(() => {
    let ativo = true;
    api
      .get(`/api/processos/${id}/financeiro`)
      .then((dados) => ativo && setDetalhe(dados))
      .catch((e) => ativo && setErro(e.message));
    return () => {
      ativo = false;
    };
  }, [id]);

  const executar = useCallback(
    async (acao) => {
      try {
        await acao();
        setDetalhe(await api.get(`/api/processos/${id}/financeiro`));
        setErro("");
        return true;
      } catch (e) {
        setErro(e.message);
        return false;
      }
    },
    [id]
  );

  const definirValorContratado = useCallback((valor) => executar(() => api.put(`/api/processos/${id}/financeiro`, { valorContratado: valor })), [executar, id]);
  const criarDespesa = useCallback((dados) => executar(() => api.post(`/api/processos/${id}/despesas`, dados)), [executar, id]);
  const editarDespesa = useCallback((despesaId, dados) => executar(() => api.put(`/api/despesas/${despesaId}`, dados)), [executar]);
  const excluirDespesa = useCallback((despesaId) => executar(() => api.del(`/api/despesas/${despesaId}`)), [executar]);

  return { detalhe, erro, definirValorContratado, criarDespesa, editarDespesa, excluirDespesa };
}
