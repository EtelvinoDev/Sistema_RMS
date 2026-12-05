import { useState } from "react";
import Etiqueta from "./Etiqueta.jsx";

/** Campo de etiquetas: clique em "+ Adicionar", digite o nome e confirme com Enter ou OK. */
export default function CampoResponsaveis({ valor, onChange, sugestoes }) {
  const [aberto, setAberto] = useState(false);
  const [nome, setNome] = useState("");

  const adicionar = () => {
    const limpo = nome.trim();
    if (limpo && !valor.includes(limpo)) onChange([...valor, limpo]);
    setNome("");
    setAberto(false);
  };

  const aoTeclar = (e) => {
    if (e.key !== "Enter") return;
    e.preventDefault();
    adicionar();
  };

  return (
    <div className="etiquetas-campo">
      {valor.map((n) => <Etiqueta key={n} nome={n} onRemover={(x) => onChange(valor.filter((v) => v !== x))} />)}
      {aberto ? (
        <span className="etiqueta-nova">
          <input autoFocus list="sugestoes-resp" placeholder="Nome" value={nome} onChange={(e) => setNome(e.target.value)} onKeyDown={aoTeclar} />
          <datalist id="sugestoes-resp">
            {sugestoes.filter((s) => !valor.includes(s)).map((s) => <option key={s} value={s} />)}
          </datalist>
          <button type="button" onClick={adicionar}>OK</button>
        </span>
      ) : (
        <button type="button" className="mais" onClick={() => setAberto(true)}>+ Adicionar</button>
      )}
    </div>
  );
}
