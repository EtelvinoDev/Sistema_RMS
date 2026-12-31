import { useState } from "react";
import { formatarDataHora } from "../utils/formatar.js";
import { LIMITE_DE_COMENTARIO } from "../utils/tarefas.js";

export default function ComentariosDaTarefa({ comentarios, aoComentar, aoExcluir, aviso }) {
  const [texto, setTexto] = useState("");
  const [enviando, setEnviando] = useState(false);

  const enviar = async () => {
    const limpo = texto.trim();
    if (!limpo || enviando) return;
    setEnviando(true);
    if (await aoComentar(limpo)) setTexto("");
    setEnviando(false);
  };

  const aoTeclar = (e) => {
    if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      enviar();
    }
  };

  return (
    <aside className="comentarios" aria-label="Comentários">
      <h3>Comentários{comentarios.length > 0 && <span className="contagem">{comentarios.length}</span>}</h3>
      {aviso && <p className="comentarios-aviso">{aviso}</p>}
      {comentarios.length === 0 ? (
        <p className="vazio comentarios-vazio">Nenhum comentário ainda.</p>
      ) : (
        <ul className="comentarios-lista">
          {comentarios.map((c, indice) => (
            <li key={c.id ?? `novo-${indice}`}>
              <header>
                <strong>{c.autor}</strong>
                {c.criadoEm && <time dateTime={String(c.criadoEm)}>{formatarDataHora(c.criadoEm)}</time>}
                <button type="button" aria-label={`Excluir comentário de ${c.autor}`} onClick={() => aoExcluir(c)}>Excluir</button>
              </header>
              <p>{c.texto}</p>
            </li>
          ))}
        </ul>
      )}
      <div className="comentarios-novo">
        <textarea rows="3" value={texto} placeholder="Escreva um comentário" aria-label="Novo comentário" maxLength={LIMITE_DE_COMENTARIO} onChange={(e) => setTexto(e.target.value)} onKeyDown={aoTeclar} />
        <button type="button" className="btn" onClick={enviar} disabled={!texto.trim() || enviando}>Comentar</button>
      </div>
    </aside>
  );
}
