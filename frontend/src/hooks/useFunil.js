import { useEffect, useState } from "react";
import { api } from "../services/api.js";
import { useColecao } from "./useColecao.js";

const SEM_OPCOES = Object.freeze({ etapas: [], areas: [] });

export function useFunil() {
  const { itens, carregando, erro, limparErro, executar, definirErro } = useColecao("/api/oportunidades");
  const [clientes, setClientes] = useState([]);
  const [opcoes, setOpcoes] = useState(SEM_OPCOES);

  useEffect(() => {
    let ativo = true;
    Promise.all([api.get("/api/clientes"), api.get("/api/oportunidades/opcoes")])
      .then(([listaDeClientes, listaDeOpcoes]) => {
        if (!ativo) return;
        setClientes(listaDeClientes);
        setOpcoes(listaDeOpcoes);
      })
      .catch((e) => ativo && definirErro(e.message));
    return () => {
      ativo = false;
    };
  }, [definirErro]);

  return {
    oportunidades: itens,
    clientes,
    areas: opcoes.areas,
    carregando,
    erro,
    limparErro,
    criar: (dados) => executar(() => api.post("/api/oportunidades", dados)),
    editar: (id, dados) => executar(() => api.put(`/api/oportunidades/${id}`, dados)),
    excluir: (id) => executar(() => api.del(`/api/oportunidades/${id}`)),
    mover: (id, etapa) => executar(() => api.post(`/api/oportunidades/${id}/mover`, { etapa })),
  };
}
