import { useCallback, useEffect, useState } from "react";
import { api } from "../services/api.js";

export function useColecao(caminho) {
  const [itens, setItens] = useState([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState("");

  const carregar = useCallback(async () => {
    try {
      setItens(await api.get(caminho));
      setErro("");
    } catch (e) {
      setErro(e.message);
    } finally {
      setCarregando(false);
    }
  }, [caminho]);

  useEffect(() => {
    let ativo = true;
    api
      .get(caminho)
      .then((dados) => ativo && setItens(dados))
      .catch((e) => ativo && setErro(e.message))
      .finally(() => ativo && setCarregando(false));
    return () => {
      ativo = false;
    };
  }, [caminho]);

  const executar = useCallback(
    async (acao) => {
      try {
        await acao();
        await carregar();
        return true;
      } catch (e) {
        setErro(e.message);
        return false;
      }
    },
    [carregar]
  );

  const limparErro = useCallback(() => setErro(""), []);

  return { itens, carregando, erro, limparErro, carregar, executar, definirErro: setErro };
}
