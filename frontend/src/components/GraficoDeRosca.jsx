import { caminhosDaFatia, corDoItem, fatiasDaRosca } from "../utils/graficos.js";
import { formatarMoeda, formatarPercentual } from "../utils/dinheiro.js";

const CENTRO = 60;
const RAIOS = Object.freeze({ externo: 52, interno: 32 });

export default function GraficoDeRosca({ titulo, itens, centro, mensagemSemDados = "Sem dados no período.", aviso }) {
  const comValor = itens.filter((item) => item.valor > 0);
  const total = comValor.reduce((soma, item) => soma + item.valor, 0);
  const cores = comValor.map(corDoItem);

  return (
    <section className="grafico" aria-label={titulo}>
      <h3>{titulo}</h3>
      {total <= 0 ? (
        <p className="vazio">{mensagemSemDados}</p>
      ) : (
        <>
          <svg viewBox="0 0 120 120" role="img" aria-label={`${titulo}: ${comValor.map((i) => `${i.rotulo} ${formatarPercentual((i.valor / total) * 100)}`).join(", ")}`}>
            {fatiasDaRosca(comValor.map((i) => i.valor)).flatMap((fatia) =>
              caminhosDaFatia({ cx: CENTRO, cy: CENTRO, raioExterno: RAIOS.externo, raioInterno: RAIOS.interno, inicio: fatia.inicio, fim: fatia.fim }).map((d, parte) => <path key={`${fatia.indice}-${parte}`} d={d} fill={cores[fatia.indice]} />)
            )}
            {centro && <text x={CENTRO} y={CENTRO + 4} textAnchor="middle" className="grafico-centro">{centro}</text>}
          </svg>
          <ul className="legenda">
            {comValor.map((item, indice) => (
              <li key={item.rotulo}>
                <span className="amostra" style={{ background: cores[indice] }} />
                <span className="legenda-rotulo">{item.rotulo}</span>
                <span className="legenda-valor">{formatarMoeda(item.valor)} <b>({formatarPercentual((item.valor / total) * 100)})</b></span>
              </li>
            ))}
          </ul>
        </>
      )}
      {aviso && <p className="aviso-negativo">{aviso}</p>}
    </section>
  );
}
