import { useEffect, useState } from "react";
import { api } from "../services/api.js";

export function useResponsaveis(chave) {
  const [nomes, setNomes] = useState([]);

  useEffect(() => {
    let ativo = true;
    api
      .get("/api/responsaveis")
      .then((dados) => ativo && setNomes(dados))
      .catch(() => {});
    return () => {
      ativo = false;
    };
  }, [chave]);

  return nomes;
}
