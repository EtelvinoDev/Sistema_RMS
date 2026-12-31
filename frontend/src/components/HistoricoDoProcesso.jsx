import { formatarDataHora } from "../utils/formatar.js";

export default function HistoricoDoProcesso({ itens }) {
  return (
    <>
      <h2>Histórico de edições e movimentações</h2>
      <ol className="historico">
        {itens.map((h) => (
          <li key={`${h.dataHora}-${h.acao}-${h.campos}`}><time>{formatarDataHora(h.dataHora)}</time> <strong>{h.acao}</strong> — {h.campos}</li>
        ))}
      </ol>
    </>
  );
}
