import { useCallback, useMemo, useState } from "react";
import { api } from "./api.js";
import { Contexto } from "./contexto.js";

export function ProtocolosProvider({ children }) {
  const [lista, setLista] = useState([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState("");

  const carregar = useCallback(async () => {
    try {
      setLista(await api.get("/api/processos"));
      setErro("");
    } catch (e) {
      if (e.status === 403) {
        setLista([]);
        setErro("");
      } else {
        setErro(e.message);
      }
    } finally {
      setCarregando(false);
    }
  }, []);

  const salvar = useCallback(
    async (dados, id) => {
      const resposta = id ? await api.put(`/api/processos/${id}`, dados) : await api.post("/api/processos", dados);
      await carregar();
      return resposta.id;
    },
    [carregar]
  );

  const remover = useCallback(
    async (id) => {
      await api.del(`/api/processos/${id}`);
      await carregar();
    },
    [carregar]
  );

  const valor = useMemo(
    () => ({ lista, carregando, erro, carregar, salvar, remover, buscar: (id) => lista.find((p) => p.id === Number(id)) }),
    [lista, carregando, erro, carregar, salvar, remover]
  );

  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}
