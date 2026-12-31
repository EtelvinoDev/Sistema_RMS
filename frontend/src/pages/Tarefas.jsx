import { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import FormularioDeTarefa from "../components/FormularioDeTarefa.jsx";
import QuadroDeTarefas from "../components/QuadroDeTarefas.jsx";
import { useResponsaveis } from "../hooks/useResponsaveis.js";
import { useTarefas } from "../hooks/useTarefas.js";
import { useTitulo } from "../hooks/useTitulo.js";
import { useProtocolos } from "../services/contexto.js";
import { formatarDiaLocal } from "../utils/datas.js";
import { filtrarTarefas, responsaveisDasTarefas } from "../utils/tarefas.js";
import "../styles/quadro.css";

export default function Tarefas() {
  useTitulo("Tarefas");
  const { lista: protocolos, carregar: carregarProtocolos } = useProtocolos();
  const { tarefas, carregando, erro, limparErro, criar, editar, excluir, mover, comentar, excluirComentario } = useTarefas();
  const [janela, setJanela] = useState(null);
  const [filtros, setFiltros] = useState({ responsavel: "", busca: "" });
  const sugestoes = useResponsaveis(janela !== null);

  useEffect(() => {
    carregarProtocolos();
  }, [carregarProtocolos]);

  const local = useLocation();
  const navegar = useNavigate();
  useEffect(() => {
    const inicial = local.state?.novaTarefa;
    if (!inicial) return;
    setJanela({ inicial });
    navegar(local.pathname, { replace: true, state: null });
  }, [local, navegar]);

  const abrir = (novaJanela) => {
    limparErro();
    setJanela(novaJanela);
  };
  const fechar = () => setJanela(null);
  const alterarFiltro = (campo) => (e) => setFiltros((atual) => ({ ...atual, [campo]: e.target.value }));

  const salvar = (dados) => (janela.tarefa ? editar(janela.tarefa.id, dados) : criar(dados));

  const remover = async (tarefa) => {
    if (window.confirm(`Excluir a tarefa "${tarefa.titulo}"?`) && (await excluir(tarefa.id))) fechar();
  };

  return (
    <>
      <div className="topo">
        <h1>Tarefas</h1>
        <button type="button" className="btn" onClick={() => abrir({ status: undefined })}>Nova tarefa</button>
      </div>
      <div className="filtros-quadro">
        <input type="search" placeholder="Buscar por título ou protocolo" value={filtros.busca} onChange={alterarFiltro("busca")} />
        <select value={filtros.responsavel} onChange={alterarFiltro("responsavel")} aria-label="Filtrar por responsável">
          <option value="">Todos os responsáveis</option>
          {responsaveisDasTarefas(tarefas).map((nome) => <option key={nome}>{nome}</option>)}
        </select>
      </div>
      {!janela && erro && <p className="erros">{erro}</p>}
      {carregando ? (
        <p className="vazio">Carregando...</p>
      ) : (
        <QuadroDeTarefas tarefas={filtrarTarefas(tarefas, filtros)} hoje={formatarDiaLocal()} aoAbrir={(tarefa) => abrir({ tarefa })} aoAdicionar={(status) => abrir({ status })} aoMover={mover} />
      )}
      {janela && (
        <FormularioDeTarefa
          key={janela.tarefa?.id ?? `nova-${janela.status}`}
          tarefa={janela.tarefa}
          statusInicial={janela.status}
          inicial={janela.inicial}
          protocolos={protocolos}
          sugestoes={sugestoes}
          aoSalvar={salvar}
          aoExcluir={remover}
          aoComentar={comentar}
          aoExcluirComentario={excluirComentario}
          erroDoServidor={erro}
          aoFechar={fechar}
        />
      )}
    </>
  );
}
