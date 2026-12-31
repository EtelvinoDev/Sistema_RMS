import { useEffect, useState } from "react";
import { api } from "../services/api.js";
import { useColecao } from "./useColecao.js";

const SEM_OPCOES = Object.freeze({ segmentos: [], papeis: [] });

export function useUsuarios() {
  const { itens, carregando, erro, limparErro, executar, definirErro } = useColecao("/api/usuarios");
  const [opcoes, setOpcoes] = useState(SEM_OPCOES);

  useEffect(() => {
    let ativo = true;
    api
      .get("/api/usuarios/opcoes")
      .then((dados) => ativo && setOpcoes(dados))
      .catch((e) => ativo && definirErro(e.message));
    return () => {
      ativo = false;
    };
  }, [definirErro]);

  return {
    usuarios: itens,
    segmentos: opcoes.segmentos,
    carregando,
    erro,
    limparErro,
    criar: (dados) => executar(() => api.post("/api/usuarios", dados)),
    editar: (id, dados) => executar(() => api.put(`/api/usuarios/${id}`, dados)),
    redefinirSenha: (id, senha) => executar(() => api.post(`/api/usuarios/${id}/senha`, { senha })),
    excluir: (id) => executar(() => api.del(`/api/usuarios/${id}`)),
  };
}
