import { agruparPorEtapa, ETAPAS, etapaVizinha, rotuloDoTotal } from "../utils/crm.js";
import { formatarMoeda } from "../utils/dinheiro.js";

function CartaoDeOportunidade({ oportunidade, aoAbrir, aoMover }) {
  const { id, titulo, clienteNome, area, etapa, valorEstimadoCentavos, responsavel } = oportunidade;
  const anterior = etapaVizinha(etapa, -1);
  const proxima = etapaVizinha(etapa, 1);
  return (
    <li className={`cartao etapa-${etapa.replace(" ", "-")}`}>
      <button type="button" className="cartao-corpo" onClick={() => aoAbrir(oportunidade)}>
        <strong>{titulo}</strong>
        <span className="prazo">{clienteNome}</span>
        <span className="selo-area">{area}</span>
        {valorEstimadoCentavos !== null && <span className="valor-estimado">{formatarMoeda(valorEstimadoCentavos / 100)}</span>}
        {responsavel && <span className="prazo">Resp.: {responsavel}</span>}
      </button>
      <div className="cartao-mover">
        <button type="button" disabled={!anterior} aria-label={`Mover "${titulo}" para a etapa anterior`} onClick={() => aoMover(id, anterior)}>‹</button>
        <button type="button" disabled={!proxima} aria-label={`Mover "${titulo}" para a próxima etapa`} onClick={() => aoMover(id, proxima)}>›</button>
      </div>
    </li>
  );
}

export default function QuadroDoFunil({ oportunidades, aoAbrir, aoAdicionar, aoMover }) {
  const porEtapa = agruparPorEtapa(oportunidades);
  return (
    <div className="quadro quadro-funil">
      {ETAPAS.map(({ valor, titulo }) => (
        <section key={valor} className="coluna" aria-label={titulo}>
          <header>
            <h2>{titulo}</h2>
            <span className="contagem">{porEtapa[valor].length}</span>
          </header>
          {rotuloDoTotal(porEtapa[valor]) && <span className="total-da-etapa">{rotuloDoTotal(porEtapa[valor])}</span>}
          <ul>
            {porEtapa[valor].map((o) => <CartaoDeOportunidade key={o.id} oportunidade={o} aoAbrir={aoAbrir} aoMover={aoMover} />)}
          </ul>
          <button type="button" className="adicionar" onClick={() => aoAdicionar(valor)}>+ Adicionar oportunidade</button>
        </section>
      ))}
    </div>
  );
}
