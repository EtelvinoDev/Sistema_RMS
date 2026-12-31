import { useState } from "react";
import { LIMITE_DE_TEXTO_DA_ETAPA, progressoDasEtapas } from "../utils/tarefas.js";

export default function ChecklistDaTarefa({ etapas, onChange }) {
  const [novo, setNovo] = useState("");
  const { feitas, total } = progressoDasEtapas(etapas);

  const adicionar = () => {
    const texto = novo.trim();
    if (!texto) return;
    onChange([...etapas, { texto, concluida: false }]);
    setNovo("");
  };

  const aoTeclar = (e) => {
    if (e.key !== "Enter") return;
    e.preventDefault();
    adicionar();
  };

  const alternar = (indice) => onChange(etapas.map((etapa, i) => (i === indice ? { ...etapa, concluida: !etapa.concluida } : etapa)));
  const remover = (indice) => onChange(etapas.filter((_, i) => i !== indice));

  return (
    <section className="checklist" aria-label="Pontos da tarefa">
      <div className="checklist-topo">
        <span className="rotulo">Pontos a marcar</span>
        {total > 0 && <span className="checklist-contagem">{feitas}/{total} concluídos</span>}
      </div>
      {total > 0 && (
        <div className="checklist-barra" role="progressbar" aria-label="Progresso dos pontos" aria-valuemin={0} aria-valuemax={total} aria-valuenow={feitas}>
          <div style={{ width: `${(feitas / total) * 100}%` }} />
        </div>
      )}
      {total > 0 && (
        <ul className="checklist-lista">
          {etapas.map((etapa, indice) => (
            <li key={indice} className={etapa.concluida ? "feita" : undefined}>
              <label>
                <input type="checkbox" checked={etapa.concluida} onChange={() => alternar(indice)} />
                <span>{etapa.texto}</span>
              </label>
              <button type="button" aria-label={`Remover ponto "${etapa.texto}"`} onClick={() => remover(indice)}>×</button>
            </li>
          ))}
        </ul>
      )}
      <div className="checklist-novo">
        <input value={novo} placeholder="Novo ponto (ex.: reunir documentos)" aria-label="Novo ponto" maxLength={LIMITE_DE_TEXTO_DA_ETAPA} onChange={(e) => setNovo(e.target.value)} onKeyDown={aoTeclar} />
        <button type="button" className="btn sec" onClick={adicionar} disabled={!novo.trim()}>Adicionar</button>
      </div>
    </section>
  );
}
