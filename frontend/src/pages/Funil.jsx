import { useState } from "react";
import FormularioDeOportunidade from "../components/FormularioDeOportunidade.jsx";
import QuadroDoFunil from "../components/QuadroDoFunil.jsx";
import { useFunil } from "../hooks/useFunil.js";
import { useTitulo } from "../hooks/useTitulo.js";
import { filtrarOportunidades } from "../utils/crm.js";
import "../styles/quadro.css";
import "../styles/crm.css";

export default function Funil() {
  useTitulo("Funil de atendimento");
  const { oportunidades, clientes, areas, carregando, erro, limparErro, criar, editar, excluir, mover } = useFunil();
  const [janela, setJanela] = useState(null);
  const [filtros, setFiltros] = useState({ busca: "", area: "" });

  const abrir = (nova) => {
    limparErro();
    setJanela(nova);
  };
  const fechar = () => setJanela(null);
  const alterarFiltro = (campo) => (e) => setFiltros((atual) => ({ ...atual, [campo]: e.target.value }));

  const remover = async (oportunidade) => {
    if (window.confirm(`Excluir a oportunidade "${oportunidade.titulo}"?`) && (await excluir(oportunidade.id))) fechar();
  };

  return (
    <>
      <div className="topo">
        <h1>Funil de atendimento</h1>
        <button type="button" className="btn" onClick={() => abrir({})}>Nova oportunidade</button>
      </div>
      <div className="filtros-quadro">
        <input type="search" placeholder="Buscar por título, cliente ou responsável" value={filtros.busca} onChange={alterarFiltro("busca")} />
        <select value={filtros.area} onChange={alterarFiltro("area")} aria-label="Filtrar por área">
          <option value="">Todas as áreas</option>
          {areas.map((area) => <option key={area}>{area}</option>)}
        </select>
      </div>
      {!janela && erro && <p className="erros">{erro}</p>}
      {carregando ? (
        <p className="vazio">Carregando...</p>
      ) : (
        <QuadroDoFunil oportunidades={filtrarOportunidades(oportunidades, filtros)} aoAbrir={(oportunidade) => abrir({ oportunidade })} aoAdicionar={(etapa) => abrir({ etapa })} aoMover={mover} />
      )}
      {janela && (
        <FormularioDeOportunidade
          key={janela.oportunidade?.id ?? `nova-${janela.etapa}`}
          oportunidade={janela.oportunidade}
          etapaInicial={janela.etapa}
          clientes={clientes}
          areas={areas}
          aoSalvar={(dados) => (janela.oportunidade ? editar(janela.oportunidade.id, dados) : criar(dados))}
          aoExcluir={remover}
          erroDoServidor={erro}
          aoFechar={fechar}
        />
      )}
    </>
  );
}
