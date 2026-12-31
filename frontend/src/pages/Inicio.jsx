import { useEffect } from "react";
import TabelaProtocolos from "../components/TabelaProtocolos.jsx";
import { useTitulo } from "../hooks/useTitulo.js";
import { useProtocolos } from "../services/contexto.js";
import { contarPorStatus, maisRecentes } from "../utils/protocolos.js";

export default function Inicio() {
  useTitulo("Página inicial");
  const { lista, carregar } = useProtocolos();
  useEffect(() => {
    carregar();
  }, [carregar]);

  return (
    <>
      <h1>Página inicial</h1>
      <div className="resumo">
        <div><strong>{lista.length}</strong><span>Total</span></div>
        {Object.entries(contarPorStatus(lista)).map(([status, quantidade]) => (
          <div key={status}><strong>{quantidade}</strong><span>{status}</span></div>
        ))}
      </div>
      <h2>Acessados recentemente</h2>
      <TabelaProtocolos itens={maisRecentes(lista)} />
      <h2>Todos os protocolos</h2>
      <TabelaProtocolos itens={lista} />
    </>
  );
}
