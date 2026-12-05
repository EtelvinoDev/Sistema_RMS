import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import CampoResponsaveis from "../components/CampoResponsaveis.jsx";
import { useTitulo } from "../hooks/useTitulo.js";
import { useProtocolos } from "../services/contexto.js";
import { paraEnvio, protocoloVazio, responsaveisDisponiveis, STATUS, validarFormulario } from "../utils/protocolos.js";

function Formulario() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { lista, buscar, salvar } = useProtocolos();
  const existente = id ? buscar(id) : null;
  const [campos, setCampos] = useState(() => (existente ? { ...existente } : protocoloVazio()));
  const [erros, setErros] = useState([]);

  useTitulo(existente ? "Editar protocolo" : "Novo protocolo");

  if (id && !existente) return <p className="vazio">Protocolo não encontrado.</p>;

  const alterar = (campo) => (e) => setCampos({ ...campos, [campo]: e.target.value });

  const enviar = async (e) => {
    e.preventDefault();
    const encontrados = validarFormulario(campos, lista, existente?.id);
    setErros(encontrados);
    if (encontrados.length) return;
    try {
      navigate(`/processos/${await salvar(paraEnvio(campos), existente?.id)}`);
    } catch (falha) {
      setErros([falha.message]);
    }
  };

  return (
    <>
      <h1>{existente ? `Editar protocolo ${existente.numero}` : "Novo protocolo"}</h1>
      <form className="formulario" onSubmit={enviar} noValidate>
        {erros.length > 0 && <ul className="erros">{erros.map((x) => <li key={x}>{x}</li>)}</ul>}
        <label>Número do protocolo *<input value={campos.numero} onChange={alterar("numero")} /></label>
        <label>Título / assunto *<input value={campos.titulo} onChange={alterar("titulo")} /></label>
        <label className="larga">Partes envolvidas<input value={campos.partes} onChange={alterar("partes")} /></label>
        <label className="larga">Descrição<textarea rows="4" value={campos.descricao} onChange={alterar("descricao")} /></label>
        <label>Status *
          <select value={campos.status} onChange={alterar("status")}>{STATUS.map((s) => <option key={s}>{s}</option>)}</select>
        </label>
        <label>Data de movimentação<input type="date" value={campos.dataMovimentacao} onChange={alterar("dataMovimentacao")} /></label>
        <label>Prazo de entrega *<input type="date" value={campos.prazo} onChange={alterar("prazo")} /></label>
        <div className="larga">
          <span className="rotulo">Responsáveis</span>
          <CampoResponsaveis valor={campos.responsaveis} sugestoes={responsaveisDisponiveis(lista)} onChange={(responsaveis) => setCampos({ ...campos, responsaveis })} />
        </div>
        <div className="acoes larga">
          <button className="btn" type="submit">Salvar</button>
          <Link className="btn sec" to={existente ? `/processos/${existente.id}` : "/processos"}>Cancelar</Link>
        </div>
      </form>
    </>
  );
}

export default function ProtocoloForm() {
  const { carregando, carregar } = useProtocolos();
  useEffect(() => {
    carregar();
  }, [carregar]);
  if (carregando) return <p className="vazio">Carregando...</p>;
  return <Formulario />;
}
