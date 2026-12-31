import { useState } from "react";
import CartaoDePublicacao from "../components/CartaoDePublicacao.jsx";
import FormularioDeAdvogado from "../components/FormularioDeAdvogado.jsx";
import { usePublicacoes } from "../hooks/usePublicacoes.js";
import { useTitulo } from "../hooks/useTitulo.js";
import { formatarDataHora } from "../utils/formatar.js";
import { formatarOab, resumoDaBuscaDePublicacoes, situacaoDoAdvogado } from "../utils/publicacoes.js";
import "../styles/crm.css";

export default function Publicacoes() {
  useTitulo("Publicações (DJEN)");
  const p = usePublicacoes();
  const [janela, setJanela] = useState(null);

  const abrir = (nova) => {
    p.limparErro();
    setJanela(nova);
  };
  const fechar = () => setJanela(null);

  const remover = async (advogado) => {
    if (window.confirm(`Parar de monitorar a OAB de ${advogado.nome}? As publicações já recebidas continuam no sistema.`) && (await p.excluirAdvogado(advogado.id))) fechar();
  };

  return (
    <>
      <div className="topo">
        <h1>Publicações (DJEN)</h1>
        <div className="acoes">
          <button type="button" className="btn sec" disabled={p.ocupado || !p.advogados.length} onClick={p.verificarTodos}>{p.ocupado ? "Consultando o DJEN..." : "Verificar agora"}</button>
          <button type="button" className="btn" onClick={() => abrir({})}>Monitorar OAB</button>
        </div>
      </div>
      <p className="dica">O sistema consulta o Diário de Justiça Eletrônico Nacional pela OAB dos advogados e abre uma tarefa de revisão por processo. <strong>O prazo não é calculado aqui</strong>: confira sempre pela data de disponibilização/publicação e pelas regras do caso.</p>
      {!janela && p.erro && <p className="erros">{p.erro}</p>}
      {!janela && p.resumo && <p className="aviso-ok" role="status">{resumoDaBuscaDePublicacoes(p.resumo)}</p>}

      <h2 className="subtitulo">Advogados monitorados</h2>
      {!p.advogados.length ? (
        <p className="vazio">{p.carregando ? "Carregando..." : "Nenhuma OAB monitorada ainda."}</p>
      ) : (
        <div className="tabela-rolagem">
          <table>
            <thead>
              <tr>{["Advogado", "OAB", "Situação", "Última consulta", ""].map((titulo) => <th key={titulo}>{titulo}</th>)}</tr>
            </thead>
            <tbody>
              {p.advogados.map((a) => {
                const situacao = situacaoDoAdvogado(a);
                return (
                  <tr key={a.id}>
                    <td><strong>{a.nome}</strong></td>
                    <td>{formatarOab(a)}</td>
                    <td><span className={`situacao ${situacao.tipo}`} title={a.ultimoErro ?? undefined}>{situacao.rotulo}</span></td>
                    <td>{formatarDataHora(a.ultimaConsultaEm)}</td>
                    <td className="acoes">
                      <button type="button" className="btn sec pequeno" disabled={p.ocupado || !a.ativo} onClick={() => p.verificarUm(a.id)}>Consultar</button>
                      <button type="button" className="btn sec pequeno" onClick={() => abrir({ advogado: a })}>Editar</button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <div className="topo secao">
        <h2 className="subtitulo">Publicações</h2>
        <div className="acoes">
          <select value={p.somentePendentes ? "pendentes" : "todas"} onChange={(e) => p.alternarFiltro(e.target.value === "pendentes")} aria-label="Filtro das publicações">
            <option value="pendentes">Somente pendentes</option>
            <option value="todas">Todas</option>
          </select>
          <button type="button" className="btn sec pequeno" disabled={!p.publicacoes.some((x) => !x.revisadaEm)} onClick={p.revisarTodas}>Marcar todas como revisadas</button>
        </div>
      </div>
      {!p.publicacoes.length ? (
        <p className="vazio">{p.carregando ? "Carregando..." : p.somentePendentes ? "Nenhuma publicação pendente." : "Nenhuma publicação recebida ainda."}</p>
      ) : (
        <ul className="lista-de-publicacoes">
          {p.publicacoes.map((publicacao) => <CartaoDePublicacao key={publicacao.id} publicacao={publicacao} aoRevisar={p.revisar} />)}
        </ul>
      )}

      {janela && (
        <FormularioDeAdvogado
          key={janela.advogado?.id ?? "novo"}
          advogado={janela.advogado}
          aoSalvar={(dados) => (janela.advogado ? p.editarAdvogado(janela.advogado.id, dados) : p.cadastrarAdvogado(dados))}
          aoExcluir={remover}
          erroDoServidor={p.erro}
          aoFechar={fechar}
        />
      )}
    </>
  );
}
