import { useState } from "react";
import { agruparPorColuna, COLUNAS } from "../utils/tarefas.js";
import ColunaDeTarefas from "./ColunaDeTarefas.jsx";

export default function QuadroDeTarefas({ tarefas, hoje, aoAbrir, aoAdicionar, aoMover }) {
  const [arrastandoId, setArrastandoId] = useState(null);
  const colunas = agruparPorColuna(tarefas);

  const soltar = (status, indice) => {
    if (arrastandoId !== null) aoMover(arrastandoId, status, indice);
    setArrastandoId(null);
  };

  return (
    <div className="quadro">
      {COLUNAS.map((coluna) => (
        <ColunaDeTarefas
          key={coluna.valor}
          coluna={coluna}
          tarefas={colunas[coluna.valor]}
          hoje={hoje}
          arrastandoId={arrastandoId}
          aoAbrir={aoAbrir}
          aoAdicionar={aoAdicionar}
          aoMover={aoMover}
          aoComecarArrasto={setArrastandoId}
          aoTerminarArrasto={() => setArrastandoId(null)}
          aoSoltar={soltar}
        />
      ))}
    </div>
  );
}
