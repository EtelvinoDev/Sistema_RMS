import { formatarData, formatarDataHora } from "../utils/formatar.js";
import Etiqueta from "./Etiqueta.jsx";
import Status from "./Status.jsx";

const campos = (p) => [
  ["Status", <Status valor={p.status} />],
  ["Responsáveis", p.responsaveis.length ? p.responsaveis.map((n) => <Etiqueta key={n} nome={n} />) : "—"],
  ["Editado por", p.editadoPor || "—"],
  ["Data de movimentação", formatarData(p.dataMovimentacao)],
  ["Prazo de entrega", formatarData(p.prazo)],
  ["Data de criação", formatarDataHora(p.criadoEm)],
  ["Data de salvamento", formatarDataHora(p.salvoEm)],
  ["Último acesso", formatarDataHora(p.ultimoAcesso)],
  ["Partes envolvidas", p.partes || "—"],
  ["Descrição", p.descricao || "—"],
];

export default function InformacoesDoProcesso({ protocolo }) {
  return (
    <>
      <h2>Informações do processo</h2>
      <dl className="info">
        {campos(protocolo).map(([rotulo, valor]) => (
          <div key={rotulo}><dt>{rotulo}</dt><dd>{valor}</dd></div>
        ))}
      </dl>
    </>
  );
}
