import { useState } from "react";
import { Link } from "react-router-dom";
import { formatarMoeda, formatarPercentual } from "../utils/dinheiro.js";
import { ordenarLinhas } from "../utils/financeiro.js";
import Status from "./Status.jsx";

const COLUNAS = Object.freeze([
  { chave: "numero", rotulo: "Protocolo" },
  { chave: "contratado", rotulo: "Contratado", numerica: true },
  { chave: "despesas", rotulo: "Despesas", numerica: true },
  { chave: "pendentes", rotulo: "Pendentes", numerica: true },
  { chave: "saldo", rotulo: "Saldo", numerica: true },
  { chave: "percentualConsumido", rotulo: "% consumo", numerica: true },
  { chave: "participacao", rotulo: "% do total", numerica: true },
]);

export default function TabelaFinanceira({ linhas, totais }) {
  const [ordem, setOrdem] = useState({ chave: "despesas", direcao: "desc" });

  const ordenarPor = (chave) => setOrdem((atual) => ({ chave, direcao: atual.chave === chave && atual.direcao === "desc" ? "asc" : "desc" }));
  const ariaSort = (chave) => (ordem.chave === chave ? (ordem.direcao === "asc" ? "ascending" : "descending") : "none");

  if (!linhas.length) return <p className="vazio">Nenhum protocolo cadastrado.</p>;

  return (
    <div className="tabela-rolagem">
      <table className="tabela-financeira">
        <thead>
          <tr>
            {COLUNAS.map(({ chave, rotulo, numerica }) => (
              <th key={chave} aria-sort={ariaSort(chave)} className={numerica ? "num" : ""}>
                <button type="button" onClick={() => ordenarPor(chave)}>{rotulo}{ordem.chave === chave ? (ordem.direcao === "asc" ? " ▲" : " ▼") : ""}</button>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {ordenarLinhas(linhas, ordem.chave, ordem.direcao).map((p) => (
            <tr key={p.processoId}>
              <td>
                <Link to={`/financeiro/${p.processoId}`}>{p.numero}</Link>
                <small>{p.titulo} <Status valor={p.status} /> · <Link to={`/processos/${p.processoId}`}>Ver processo</Link></small>
              </td>
              <td className="num">{formatarMoeda(p.contratado)}</td>
              <td className="num">{formatarMoeda(p.despesas)}</td>
              <td className="num">{formatarMoeda(p.pendentes)}</td>
              <td className={`num ${p.saldo < 0 ? "negativo" : "positivo"}`}>{formatarMoeda(p.saldo)}</td>
              <td className="num">{formatarPercentual(p.percentualConsumido)}</td>
              <td className="num">{formatarPercentual(p.participacao)}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <th>Total ({totais.quantidadeDeProtocolos})</th>
            <td className="num">{formatarMoeda(totais.contratado)}</td>
            <td className="num">{formatarMoeda(totais.despesas)}</td>
            <td className="num">{formatarMoeda(totais.pendentes)}</td>
            <td className={`num ${totais.saldo < 0 ? "negativo" : "positivo"}`}>{formatarMoeda(totais.saldo)}</td>
            <td className="num">{formatarPercentual(totais.percentualConsumido)}</td>
            <td className="num">{linhas.length ? "100%" : "—"}</td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}
