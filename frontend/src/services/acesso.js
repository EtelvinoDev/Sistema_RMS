import { createContext, useContext } from "react";
import { podeAcessar } from "../utils/acesso.js";

export const AcessoContexto = createContext({ acesso: null });

export const useAcesso = () => {
  const { acesso } = useContext(AcessoContexto);
  return { acesso, pode: (segmento) => podeAcessar(acesso, segmento) };
};
