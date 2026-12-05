import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import TabelaProtocolos from "../components/TabelaProtocolos.jsx";
import { useTitulo } from "../hooks/useTitulo.js";
import { useProtocolos } from "../services/contexto.js";
import { formatarDiaLocal } from "../utils/datas.js";
import { FILTROS_DE_PRAZO, filtrarProtocolos, responsaveisDisponiveis, STATUS } from "../utils/protocolos.js";

const SEM_FILTROS = Object.freeze({ busca: "", status: "", responsavel: "", prazo: "" });

export default function Processos() {
  useTitulo("Processos");
  const { lista, carregar } = useProtocolos();
  const [filtros, setFiltros] = useState(SEM_FILTROS);

  useEffect(() => {
    carregar();
  }, [carregar]);

  const alterar = (campo) => (e) => setFiltros((atual) => ({ ...atual, [campo]: e.target.value }));
  const itens = filtrarProtocolos(lista, filtros, formatarDiaLocal());

  return (
    <>
      <div className="topo">
        <h1>Processos</h1>
        <Link className="btn" to="/processos/novo">Novo protocolo</Link>
      </div>
      <div className="filtros">
        <input type="search" placeholder="Buscar por número, título ou responsável" value={filtros.busca} onChange={alterar("busca")} />
        <select value={filtros.status} onChange={alterar("status")}>
          <option value="">Todos os status</option>
          {STATUS.map((s) => <option key={s}>{s}</option>)}
        </select>
        <select value={filtros.responsavel} onChange={alterar("responsavel")}>
          <option value="">Todos os responsáveis</option>
          {responsaveisDisponiveis(lista).map((r) => <option key={r}>{r}</option>)}
        </select>
        <select value={filtros.prazo} onChange={alterar("prazo")}>
          {FILTROS_DE_PRAZO.map(({ valor, rotulo }) => <option key={valor} value={valor}>{rotulo}</option>)}
        </select>
      </div>
      <TabelaProtocolos itens={itens} />
    </>
  );
}
