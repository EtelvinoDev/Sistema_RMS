import { useCallback, useEffect, useState } from "react";
import { api } from "../services/api.js";
import { montarConsulta } from "../utils/financeiro.js";

export function useResumoFinanceiro(periodo) {
  const consulta = montarConsulta(periodo);
  const [versao, setVersao] = useState(0);
  const [resposta, setResposta] = useState({ consulta: null, resumo: null, erro: "" });

  useEffect(() => {
    let ativo = true;
    api
      .get(`/api/financeiro/resumo${consulta}`)
      .then((resumo) => ativo && setResposta({ consulta, resumo, erro: "" }))
      .catch((e) => ativo && setResposta({ consulta, resumo: null, erro: e.message }));
    return () => {
      ativo = false;
    };
  }, [consulta, versao]);

  const recarregar = useCallback(() => setVersao((v) => v + 1), []);
  return { resumo: resposta.resumo, erro: resposta.erro, carregando: resposta.consulta !== consulta, consulta, recarregar };
}
