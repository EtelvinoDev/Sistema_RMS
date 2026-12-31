import { api } from "../services/api.js";
import { useColecao } from "./useColecao.js";

export function useClientes() {
  const { itens, carregando, erro, limparErro, executar } = useColecao("/api/clientes");
  return {
    clientes: itens,
    carregando,
    erro,
    limparErro,
    criar: (dados) => executar(() => api.post("/api/clientes", dados)),
    editar: (id, dados) => executar(() => api.put(`/api/clientes/${id}`, dados)),
    excluir: (id) => executar(() => api.del(`/api/clientes/${id}`)),
  };
}
