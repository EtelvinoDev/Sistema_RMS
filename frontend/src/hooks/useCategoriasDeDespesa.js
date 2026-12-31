import { useEffect, useState } from "react";
import { api } from "../services/api.js";

export function useCategoriasDeDespesa() {
  const [categorias, setCategorias] = useState([]);

  useEffect(() => {
    let ativo = true;
    api
      .get("/api/financeiro/categorias")
      .then((dados) => ativo && setCategorias(dados))
      .catch(() => {});
    return () => {
      ativo = false;
    };
  }, []);

  return categorias;
}
