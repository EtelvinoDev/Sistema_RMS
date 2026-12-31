import { Link } from "react-router-dom";
import { formatarMoeda, formatarPercentual } from "../utils/dinheiro.js";

export default function BarrasDeConsumo({ titulo, linhas }) {
  return (
    <section className="grafico" aria-label={titulo}>
      <h3>{titulo}</h3>
      {linhas.length === 0 ? (
        <p className="vazio">Sem dados no período.</p>
      ) : (
        <ul className="barras">
          {linhas.map((p) => {
            const proporcao = p.contratado > 0 ? Math.min((p.despesas / p.contratado) * 100, 100) : p.despesas > 0 ? 100 : 0;
            return (
              <li key={p.processoId}>
                <div className="barras-texto">
                  <Link to={`/financeiro/${p.processoId}`}>{p.numero}</Link>
                  <span>{formatarMoeda(p.despesas)} de {formatarMoeda(p.contratado)} ({formatarPercentual(p.percentualConsumido)})</span>
                </div>
                <div className="barra-trilho" role="progressbar" aria-label={`Consumo do protocolo ${p.numero}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(proporcao)}>
                  <div className={`barra-preenchimento${p.saldo < 0 ? " acima" : ""}`} style={{ width: `${proporcao}%` }} />
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
