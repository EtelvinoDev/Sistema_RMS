import { corDaEtiqueta } from "../utils/cores.js";

export default function Etiqueta({ nome, onRemover }) {
  return (
    <span className="etiqueta" style={{ background: corDaEtiqueta(nome) }}>
      {nome}
      {onRemover && (
        <button type="button" aria-label={`Remover ${nome}`} onClick={() => onRemover(nome)}>
          ×
        </button>
      )}
    </span>
  );
}
