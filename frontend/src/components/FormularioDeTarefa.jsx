import { useEffect, useState } from "react";
import { useComentariosDaTarefa } from "../hooks/useComentariosDaTarefa.js";
import { camposDaTarefa, paraEnvioDeTarefa, tarefaVazia, validarFormularioDeTarefa } from "../utils/tarefas.js";
import CampoResponsaveis from "./CampoResponsaveis.jsx";
import ChecklistDaTarefa from "./ChecklistDaTarefa.jsx";
import ComentariosDaTarefa from "./ComentariosDaTarefa.jsx";

export default function FormularioDeTarefa({ tarefa, statusInicial, inicial, protocolos, sugestoes, aoSalvar, aoExcluir, aoComentar, aoExcluirComentario, erroDoServidor, aoFechar }) {
  const [campos, setCampos] = useState(() => (tarefa ? camposDaTarefa(tarefa) : { ...tarefaVazia(statusInicial), ...inicial }));
  const { comentarios, comentar, excluir: excluirComentario, rascunhos } = useComentariosDaTarefa({ tarefa, aoComentar, aoExcluir: aoExcluirComentario });
  const [erros, setErros] = useState([]);

  useEffect(() => {
    const aoApertarEsc = (e) => e.key === "Escape" && aoFechar();
    document.addEventListener("keydown", aoApertarEsc);
    return () => document.removeEventListener("keydown", aoApertarEsc);
  }, [aoFechar]);

  const alterar = (campo) => (e) => setCampos({ ...campos, [campo]: e.target.value });

  const enviar = async (e) => {
    e.preventDefault();
    const encontrados = validarFormularioDeTarefa(campos);
    setErros(encontrados);
    if (!encontrados.length && (await aoSalvar(paraEnvioDeTarefa({ ...campos, comentarios: rascunhos })))) aoFechar();
  };

  const titulo = tarefa ? "Editar tarefa" : "Nova tarefa";

  return (
    <div className="janela-fundo" onMouseDown={(e) => e.target === e.currentTarget && aoFechar()}>
      <form className="janela janela-larga" role="dialog" aria-modal="true" aria-label={titulo} onSubmit={enviar} noValidate>
        <h2>{titulo}</h2>
        {erroDoServidor && <p className="erros" role="alert">{erroDoServidor}</p>}
        {erros.length > 0 && <ul className="erros">{erros.map((erro) => <li key={erro}>{erro}</li>)}</ul>}
        <div className="janela-grade">
          <div className="janela-campos">
            <label>Título *<input autoFocus value={campos.titulo} onChange={alterar("titulo")} /></label>
            <label>Descrição<textarea rows="3" value={campos.descricao} onChange={alterar("descricao")} /></label>
            <label>Prazo *<input type="date" value={campos.prazo} onChange={alterar("prazo")} /></label>
            <label>Protocolo vinculado (opcional)
              <select value={campos.processoId} onChange={alterar("processoId")}>
                <option value="">Nenhum</option>
                {protocolos.map((p) => <option key={p.id} value={p.id}>{p.numero} · {p.titulo}</option>)}
              </select>
            </label>
            <div>
              <span className="rotulo">Responsáveis</span>
              <CampoResponsaveis valor={campos.responsaveis} sugestoes={sugestoes} onChange={(responsaveis) => setCampos({ ...campos, responsaveis })} />
            </div>
            <ChecklistDaTarefa etapas={campos.etapas} onChange={(etapas) => setCampos({ ...campos, etapas })} />
          </div>
          <ComentariosDaTarefa
            comentarios={comentarios}
            aoComentar={comentar}
            aoExcluir={excluirComentario}
            aviso={tarefa ? undefined : "Os comentários desta tarefa serão salvos junto com ela."}
          />
        </div>
        <div className="acoes janela-acoes">
          <button className="btn" type="submit">Salvar</button>
          <button className="btn sec" type="button" onClick={aoFechar}>Cancelar</button>
          {tarefa && <button className="btn perigo" type="button" onClick={() => aoExcluir(tarefa)}>Excluir</button>}
        </div>
      </form>
    </div>
  );
}
