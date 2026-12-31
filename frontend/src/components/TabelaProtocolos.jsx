import { Link } from "react-router-dom";
import { useAcesso } from "../services/acesso.js";
import { formatarData, formatarDataHora } from "../utils/formatar.js";
import Etiqueta from "./Etiqueta.jsx";
import Status from "./Status.jsx";

const COLUNAS = ["Protocolo", "Título", "Status", "Responsáveis", "Prazo", "Último acesso", "Última edição", "Financeiro"];

export default function TabelaProtocolos({ itens }) {
  const { pode } = useAcesso();
  const colunas = pode("financeiro") ? COLUNAS : COLUNAS.filter((coluna) => coluna !== "Financeiro");
  if (!itens.length) return <p className="vazio">Nenhum protocolo encontrado.</p>;
  return (
    <div className="tabela-rolagem">
      <table>
        <thead>
          <tr>{colunas.map((coluna) => <th key={coluna}>{coluna}</th>)}</tr>
        </thead>
        <tbody>
          {itens.map((p) => (
            <tr key={p.id}>
              <td><Link to={`/processos/${p.id}`}>{p.numero}</Link></td>
              <td>{p.titulo}</td>
              <td><Status valor={p.status} /></td>
              <td>{p.responsaveis.map((nome) => <Etiqueta key={nome} nome={nome} />)}</td>
              <td>{formatarData(p.prazo)}</td>
              <td>{formatarDataHora(p.ultimoAcesso)}</td>
              <td>{formatarDataHora(p.salvoEm)}</td>
              {pode("financeiro") && <td><Link to={`/financeiro/${p.id}`}>Financeiro</Link></td>}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
