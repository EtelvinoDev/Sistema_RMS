import { useCallback, useEffect, useState } from "react";
import { api } from "../services/api.js";
import { formatarData } from "../utils/formatar.js";
import { formatarDocumento, formatarNumeroCnj } from "../utils/crm.js";
import Janela from "./Janela.jsx";

const ROTULOS_DE_ORIGEM = { sistema: "Sistema", djen: "DJEN" };

export default function ProcessosDoCliente({ cliente, aoAnalisar, aoFechar }) {
  const [resultado, setResultado] = useState(null);
  const [erro, setErro] = useState("");
  const [verificando, setVerificando] = useState(false);
  const [soConfirmados, setSoConfirmados] = useState(true);

  const verificar = useCallback(async () => {
    setVerificando(true);
    setErro("");
    try {
      setResultado(await api.get(`/api/clientes/${cliente.id}/processos`));
    } catch (falha) {
      setErro(falha.message);
    } finally {
      setVerificando(false);
    }
  }, [cliente.id]);

  useEffect(() => {
    verificar();
  }, [verificar]);

  const todos = resultado?.processos ?? [];
  const processos = soConfirmados ? todos.filter((p) => p.confirmado) : todos;
  const ocultos = todos.length - processos.length;

  return (
    <Janela
      titulo={`Processos de ${cliente.nome}`}
      larga
      aoFechar={aoFechar}
      erroDoServidor={erro}
      acoes={
        <>
          <button type="button" className="btn" disabled={verificando} onClick={verificar}>{verificando ? "Verificando..." : "Verificar novamente"}</button>
          <button type="button" className="btn sec" onClick={aoFechar}>Fechar</button>
        </>
      }
    >
      <p className="dica">
        {cliente.documento ? `CPF/CNPJ ${formatarDocumento(cliente.documento)}. ` : ""}
        Reúne os processos ligados ao cliente no sistema e as publicações do DJEN dos últimos {resultado?.diasConsultadosNoDjen ?? 365} dias. Um processo só é confirmado quando o CPF/CNPJ do cliente aparece no texto da publicação ou quando ele foi ligado ao cliente no cadastro; os demais têm só o nome igual e podem ser de um homônimo.
      </p>
      {resultado?.avisos.map((aviso) => <p key={aviso} className="aviso-atualizando" role="status">{aviso}</p>)}
      {verificando && !resultado && <p className="vazio">Consultando o sistema e o DJEN...</p>}
      {resultado && (
        <label className="filtro-confirmados">
          <input type="checkbox" checked={soConfirmados} onChange={(e) => setSoConfirmados(e.target.checked)} /> Mostrar só processos confirmados
          {ocultos > 0 && <span className="prazo"> ({ocultos} sem confirmação {ocultos === 1 ? "oculto" : "ocultos"})</span>}
        </label>
      )}
      {resultado && !processos.length && <p className="vazio">{ocultos ? "Nenhum processo confirmado. Desmarque o filtro para ver os que só têm o nome igual." : "Nenhum processo encontrado para este cliente."}</p>}
      {processos.length > 0 && (
        <div className="tabela-rolagem">
          <table className="tabela-de-prazos">
            <thead><tr><th>Processo</th><th>Órgão</th><th>Último ato</th><th>Origem</th><th /></tr></thead>
            <tbody>
              {processos.map((p) => (
                <tr key={p.numeroCnj}>
                  <td>
                    <strong>{formatarNumeroCnj(p.numeroCnj)}</strong>
                    {p.apelido && <><br /><span className="prazo">{p.apelido}</span></>}
                    <br />
                    {p.confirmado
                      ? <span className="selo-area selo-confirmado">{p.confirmadoPor === "cpf" ? "Confirmado pelo CPF" : "Ligado ao cliente"}</span>
                      : <span className="selo-area" title={`Partes no DJEN: ${p.partes.join(", ")}`}>Nome igual, não confirmado</span>}
                  </td>
                  <td>{[p.tribunal?.toUpperCase(), p.orgao].filter(Boolean).join(" · ") || "—"}</td>
                  <td>{p.ultimaPublicacao ? <>{formatarData(p.ultimaPublicacao)}<br /><span className="prazo">{p.publicacoes[0]?.tipo ?? ""}</span></> : "—"}</td>
                  <td>{p.origens.map((o) => <span key={o} className="selo-area">{ROTULOS_DE_ORIGEM[o] ?? o}</span>)}</td>
                  <td><button type="button" className="btn pequeno" onClick={() => aoAnalisar(p)}>Análise</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Janela>
  );
}
