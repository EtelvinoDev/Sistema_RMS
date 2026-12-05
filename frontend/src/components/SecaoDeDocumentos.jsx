import { formatarDataHora } from "../utils/formatar.js";

export default function SecaoDeDocumentos({ documentos, onAnexar, onRemover }) {
  const aoEscolher = (e) => {
    const arquivo = e.target.files[0];
    e.target.value = "";
    if (arquivo) onAnexar(arquivo);
  };

  return (
    <>
      <div className="topo">
        <h2>Documentos arquivados</h2>
        <label className="btn">
          Anexar documento
          <input type="file" hidden onChange={aoEscolher} />
        </label>
      </div>
      {documentos.length === 0 ? (
        <p className="vazio">Nenhum documento anexado.</p>
      ) : (
        <div className="tabela-rolagem">
          <table>
            <thead><tr><th>Nome</th><th>Tipo</th><th>Incluído em</th><th /></tr></thead>
            <tbody>
              {documentos.map((d) => (
                <tr key={d.id}>
                  <td>{d.nome}</td>
                  <td>{d.tipo}</td>
                  <td>{formatarDataHora(d.incluidoEm)}</td>
                  <td className="acoes">
                    <a href={`/api/documentos/${d.id}/arquivo`} target="_blank" rel="noreferrer">Abrir</a>
                    <button type="button" className="link-perigo" onClick={() => onRemover(d)}>Remover</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
