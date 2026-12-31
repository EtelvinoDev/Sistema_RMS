import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../services/api.js";
import { formatarMoeda } from "../utils/dinheiro.js";

export default function ResumoFinanceiroDoProcesso({ processoId }) {
  const [resumo, setResumo] = useState(null);

  useEffect(() => {
    let ativo = true;
    Promise.resolve(api.get(`/api/processos/${processoId}/financeiro`))
      .then((d) => ativo && d?.resumo && setResumo(d.resumo))
      .catch(() => {});
    return () => {
      ativo = false;
    };
  }, [processoId]);

  return (
    <section className="resumo-financeiro-do-processo" aria-label="Financeiro do processo">
      <h2>Financeiro</h2>
      {resumo ? (
        <dl>
          <div><dt>Contratado</dt><dd>{formatarMoeda(resumo.contratado)}</dd></div>
          <div><dt>Despesas</dt><dd>{formatarMoeda(resumo.despesas)}</dd></div>
          <div><dt>Saldo</dt><dd className={resumo.saldo < 0 ? "negativo" : "positivo"}>{formatarMoeda(resumo.saldo)}</dd></div>
        </dl>
      ) : (
        <p className="vazio">Nada lançado ainda.</p>
      )}
      <Link className="btn sec pequeno" to={`/financeiro/${processoId}`}>Abrir financeiro deste processo</Link>
    </section>
  );
}
