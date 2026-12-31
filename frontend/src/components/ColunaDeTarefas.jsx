import CartaoDeTarefa from "./CartaoDeTarefa.jsx";

export default function ColunaDeTarefas({ coluna, tarefas, hoje, arrastandoId, aoAbrir, aoMover, aoAdicionar, aoComecarArrasto, aoTerminarArrasto, aoSoltar }) {
  return (
    <section className="coluna" aria-label={coluna.titulo} onDragOver={(e) => e.preventDefault()} onDrop={() => aoSoltar(coluna.valor)}>
      <header>
        <h2>{coluna.titulo}</h2>
        <span className="contagem" aria-label={`${tarefas.length} tarefas`}>{tarefas.length}</span>
      </header>
      <ul>
        {tarefas.map((tarefa, indice) => (
          <CartaoDeTarefa
            key={tarefa.id}
            tarefa={tarefa}
            hoje={hoje}
            arrastando={arrastandoId === tarefa.id}
            aoAbrir={() => aoAbrir(tarefa)}
            aoMover={(destino) => aoMover(tarefa.id, destino)}
            aoComecarArrasto={aoComecarArrasto}
            aoTerminarArrasto={aoTerminarArrasto}
            aoSoltarSobre={() => aoSoltar(coluna.valor, indice)}
          />
        ))}
      </ul>
      <button type="button" className="adicionar" onClick={() => aoAdicionar(coluna.valor)}>+ Adicionar tarefa</button>
    </section>
  );
}
