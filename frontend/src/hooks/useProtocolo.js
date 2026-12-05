import { useCallback, useEffect, useState } from "react";
import { api } from "../services/api.js";

/** Carrega um protocolo (registrando o acesso) e oferece recarga e execução segura de ações. */
export function useProtocolo(id) {
  const [protocolo, setProtocolo] = useState(null);
  const [erro, setErro] = useState("");

  useEffect(() => {
    let ativo = true;
    api
      .get(`/api/processos/${id}`)
      .then((dados) => ativo && setProtocolo(dados))
      .catch((e) => ativo && setErro(e.message));
    return () => {
      ativo = false;
    };
  }, [id]);

  /** Recarrega sem contar como novo acesso. */
  const recarregar = useCallback(async () => setProtocolo(await api.get(`/api/processos/${id}?acesso=0`)), [id]);

  /** Executa uma ação e mostra o erro (se houver) na tela, em vez de deixá-lo escapar. */
  const tentar = useCallback(async (acao) => {
    try {
      await acao();
      setErro("");
    } catch (e) {
      setErro(e.message);
    }
  }, []);

  return { protocolo, erro, recarregar, tentar };
}
