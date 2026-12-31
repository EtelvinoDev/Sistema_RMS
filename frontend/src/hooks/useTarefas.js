import { useCallback, useEffect, useState } from "react";
import { api } from "../services/api.js";
import { notificarAtualizacao } from "../services/eventos.js";
import { moverNaLista } from "../utils/tarefas.js";

export function useTarefas() {
  const [tarefas, setTarefas] = useState([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState("");

  const carregar = useCallback(async () => {
    try {
      setTarefas(await api.get("/api/tarefas"));
      setErro("");
    } catch (e) {
      setErro(e.message);
    } finally {
      setCarregando(false);
    }
  }, []);

  useEffect(() => {
    let ativo = true;
    api
      .get("/api/tarefas")
      .then((dados) => ativo && setTarefas(dados))
      .catch((e) => ativo && setErro(e.message))
      .finally(() => ativo && setCarregando(false));
    return () => {
      ativo = false;
    };
  }, []);

  const executar = useCallback(
    async (acao, { avisarSino = true } = {}) => {
      try {
        await acao();
        await carregar();
        if (avisarSino) notificarAtualizacao();
        return true;
      } catch (e) {
        setErro(e.message);
        return false;
      }
    },
    [carregar]
  );

  const criar = useCallback((dados) => executar(() => api.post("/api/tarefas", dados)), [executar]);
  const editar = useCallback((id, dados) => executar(() => api.put(`/api/tarefas/${id}`, dados)), [executar]);
  const excluir = useCallback((id) => executar(() => api.del(`/api/tarefas/${id}`)), [executar]);

  const comentar = useCallback(
    async (id, texto) => {
      let criado = null;
      const ok = await executar(async () => (criado = await api.post(`/api/tarefas/${id}/comentarios`, { texto })), { avisarSino: false });
      return ok ? criado : null;
    },
    [executar]
  );

  const excluirComentario = useCallback((tarefaId, comentarioId) => executar(() => api.del(`/api/tarefas/${tarefaId}/comentarios/${comentarioId}`), { avisarSino: false }), [executar]);

  const mover = useCallback(
    async (id, status, indice) => {
      setTarefas((atual) => moverNaLista(atual, id, status, indice));
      try {
        await api.post(`/api/tarefas/${id}/mover`, { status, posicao: indice });
        notificarAtualizacao();
      } catch (e) {
        await carregar();
        setErro(e.message);
      }
    },
    [carregar]
  );

  const limparErro = useCallback(() => setErro(""), []);

  return { tarefas, carregando, erro, limparErro, criar, editar, excluir, mover, comentar, excluirComentario };
}
