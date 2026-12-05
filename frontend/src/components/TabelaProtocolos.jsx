import { Link } from "react-router-dom";
import { formatarData, formatarDataHora } from "../utils/formatar.js";
import Etiqueta from "./Etiqueta.jsx";
import Status from "./Status.jsx";

const COLUNAS = ["Protocolo", "Título", "Status", "Responsáveis", "Prazo", "Último acesso", "Última edição"];

export default function TabelaProtocolos({ itens }) {
  if (!itens.length) return <p className="vazio">Nenhum protocolo encontrado.</p>;
  return (
    <div className="tabela-rolagem">
      <table>
        <thead>
          <tr>{COLUNAS.map((coluna) => <th key={coluna}>{coluna}</th>)}</tr>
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
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
