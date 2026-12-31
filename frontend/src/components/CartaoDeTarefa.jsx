import { Link } from "react-router-dom";
import { formatarData } from "../utils/formatar.js";
import { colunaVizinha, progressoDasEtapas, situacaoDoPrazo, textoDaSituacao } from "../utils/tarefas.js";
import Etiqueta from "./Etiqueta.jsx";

export default function CartaoDeTarefa({ tarefa, hoje, arrastando, aoAbrir, aoMover, aoComecarArrasto, aoTerminarArrasto, aoSoltarSobre }) {
  const situacao = situacaoDoPrazo(tarefa, hoje);
  const esquerda = colunaVizinha(tarefa.status, -1);
  const direita = colunaVizinha(tarefa.status, 1);
  const { feitas, total } = progressoDasEtapas(tarefa.etapas);
  const comentarios = tarefa.comentarios?.length ?? 0;

  const comecar = (e) => {
    e.dataTransfer?.setData("text/plain", String(tarefa.id));
    aoComecarArrasto(tarefa.id);
  };
  const soltar = (e) => {
    e.preventDefault();
    e.stopPropagation();
    aoSoltarSobre();
  };

  return (
    <li className={`cartao ${situacao.tipo}${arrastando ? " arrastando" : ""}`} draggable onDragStart={comecar} onDragEnd={aoTerminarArrasto} onDragOver={(e) => e.preventDefault()} onDrop={soltar}>
      <button type="button" className="cartao-corpo" onClick={aoAbrir}>
        <strong>{tarefa.titulo}</strong>
        <span className={`prazo ${situacao.tipo}`}>{textoDaSituacao(situacao)} · {formatarData(tarefa.prazo)}</span>
      </button>
      {(total > 0 || comentarios > 0) && (
        <div className="cartao-detalhes">
          {total > 0 && <span className={feitas === total ? "completo" : undefined} title="Pontos concluídos">{feitas}/{total} pontos</span>}
          {comentarios > 0 && <span title="Comentários">{comentarios} {comentarios === 1 ? "comentário" : "comentários"}</span>}
        </div>
      )}
      {tarefa.processoId && <Link className="cartao-protocolo" to={`/processos/${tarefa.processoId}`}>Protocolo {tarefa.processoNumero}</Link>}
      {tarefa.responsaveis.length > 0 && <div>{tarefa.responsaveis.map((nome) => <Etiqueta key={nome} nome={nome} />)}</div>}
      <div className="cartao-mover">
        <button type="button" disabled={!esquerda} onClick={() => aoMover(esquerda)} aria-label={`Mover "${tarefa.titulo}" para a coluna anterior`}>‹</button>
        <button type="button" disabled={!direita} onClick={() => aoMover(direita)} aria-label={`Mover "${tarefa.titulo}" para a próxima coluna`}>›</button>
      </div>
    </li>
  );
}
