import { useEffect, useState } from "react";
import FormularioDeMonitorado from "../components/FormularioDeMonitorado.jsx";
import PainelDoProcesso from "../components/PainelDoProcesso.jsx";
import { useColecao } from "../hooks/useColecao.js";
import { useMonitoramento } from "../hooks/useMonitoramento.js";
import { useTitulo } from "../hooks/useTitulo.js";
import { useProtocolos } from "../services/contexto.js";
import { formatarNumeroCnj, resumoDaVerificacao, situacaoDoMonitorado } from "../utils/crm.js";
import { formatarDataHora } from "../utils/formatar.js";
import "../styles/crm.css";

export default function Monitoramento() {
  useTitulo("Processos monitorados");
  const { lista: protocolos, carregar: carregarProtocolos } = useProtocolos();
  const { itens: clientes } = useColecao("/api/clientes");
  const m = useMonitoramento();
  const [janela, setJanela] = useState(null);

  useEffect(() => {
    carregarProtocolos();
  }, [carregarProtocolos]);

  const abrir = (nova) => {
    m.limparErro();
    setJanela(nova);
  };
  const fechar = () => setJanela(null);

  const remover = async (monitorado) => {
    if (window.confirm(`Parar de monitorar o processo ${formatarNumeroCnj(monitorado.numeroCnj)}? As movimentações salvas serão apagadas.`) && (await m.excluir(monitorado.id))) fechar();
  };

  const salvar = (dados) => (janela.formulario.id ? m.editar(janela.formulario.id, dados) : m.cadastrar(dados));

  return (
    <>
      <div className="topo">
        <h1>Processos monitorados</h1>
        <div className="acoes">
          <button type="button" className="btn sec" disabled={m.ocupado || !m.monitorados.length} onClick={m.verificarTodos}>{m.ocupado ? "Consultando o DataJud..." : "Verificar agora"}</button>
          <button type="button" className="btn" onClick={() => abrir({ formulario: {} })}>Monitorar processo</button>
        </div>
      </div>
      <p className="dica">O sistema consulta o DataJud (CNJ) e, quando surge uma movimentação nova, abre uma tarefa de revisão para o responsável. O n8n pode fazer essa verificação sozinho a cada poucas horas.</p>
      {!janela && m.erro && <p className="erros">{m.erro}</p>}
      {!janela && m.resumo && <p className="aviso-ok" role="status">{resumoDaVerificacao(m.resumo)}</p>}
      {m.carregando ? (
        <p className="vazio">Carregando...</p>
      ) : !m.monitorados.length ? (
        <p className="vazio">Nenhum processo monitorado ainda.</p>
      ) : (
        <div className="tabela-rolagem">
          <table>
            <thead>
              <tr>{["Processo", "Tribunal", "Cliente", "Responsável", "Situação", "Última consulta", ""].map((titulo) => <th key={titulo}>{titulo}</th>)}</tr>
            </thead>
            <tbody>
              {m.monitorados.map((p) => {
                const situacao = situacaoDoMonitorado(p);
                return (
                  <tr key={p.id}>
                    <td><strong>{p.apelido || formatarNumeroCnj(p.numeroCnj)}</strong>{p.apelido && <span className="prazo bloco">{formatarNumeroCnj(p.numeroCnj)}</span>}</td>
                    <td>{p.tribunal.toUpperCase()}</td>
                    <td>{p.clienteNome ?? "—"}</td>
                    <td>{p.responsavel ?? "—"}</td>
                    <td><span className={`situacao ${situacao.tipo}`} title={p.ultimoErro ?? undefined}>{situacao.rotulo}</span></td>
                    <td>{formatarDataHora(p.ultimaConsultaEm)}</td>
                    <td className="acoes">
                      <button type="button" className="btn sec pequeno" onClick={() => abrir({ movimentacoes: p })}>Movimentações</button>
                      <button type="button" className="btn sec pequeno" onClick={() => abrir({ formulario: p })}>Editar</button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {janela?.formulario && (
        <FormularioDeMonitorado
          key={janela.formulario.id ?? "novo"}
          monitorado={janela.formulario.id ? janela.formulario : undefined}
          clientes={clientes}
          protocolos={protocolos}
          ocupado={m.ocupado}
          aoSalvar={salvar}
          aoExcluir={remover}
          erroDoServidor={m.erro}
          aoFechar={fechar}
        />
      )}
      {janela?.movimentacoes && (
        <PainelDoProcesso
          key={janela.movimentacoes.id}
          numeroCnj={janela.movimentacoes.numeroCnj}
          monitorado={janela.movimentacoes}
          ocupado={m.ocupado}
          resumo={m.resumo}
          obter={m.obter}
          aoRevisar={m.revisarMovimentacao}
          aoRevisarTodas={m.revisarTodas}
          aoVerificar={m.verificarUm}
          erroDoServidor={m.erro}
          aoFechar={fechar}
        />
      )}
    </>
  );
}
