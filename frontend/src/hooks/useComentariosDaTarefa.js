import { useCallback, useState } from "react";
import { AUTOR_DO_RASCUNHO } from "../utils/tarefas.js";

export function useComentariosDaTarefa({ tarefa, aoComentar, aoExcluir }) {
  const [comentarios, setComentarios] = useState(() => tarefa?.comentarios ?? []);

  const comentar = useCallback(
    async (texto) => {
      const criado = tarefa ? await aoComentar(tarefa.id, texto) : { autor: AUTOR_DO_RASCUNHO, texto, criadoEm: null };
      if (criado) setComentarios((atuais) => [...atuais, criado]);
      return Boolean(criado);
    },
    [tarefa, aoComentar]
  );

  const excluir = useCallback(
    async (comentario) => {
      const apagar = () => setComentarios((atuais) => atuais.filter((c) => c !== comentario));
      if (!tarefa) return apagar();
      if (window.confirm("Excluir este comentário?") && (await aoExcluir(tarefa.id, comentario.id))) apagar();
    },
    [tarefa, aoExcluir]
  );

  const rascunhos = tarefa ? [] : comentarios.map((c) => c.texto);

  return { comentarios, comentar, excluir, rascunhos };
}
