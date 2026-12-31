import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import CartaoDeIndicador from "../components/CartaoDeIndicador.jsx";
import FormularioDeDespesa from "../components/FormularioDeDespesa.jsx";
import GraficoDeRosca from "../components/GraficoDeRosca.jsx";
import Icone from "../components/Icone.jsx";
import Status from "../components/Status.jsx";
import { useCategoriasDeDespesa } from "../hooks/useCategoriasDeDespesa.js";
import { useFinanceiroDoProcesso } from "../hooks/useFinanceiroDoProcesso.js";
import { useTitulo } from "../hooks/useTitulo.js";
import { formatarMoeda, formatarPercentual, interpretarValor, valorParaCampo } from "../utils/dinheiro.js";
import { formatarData } from "../utils/formatar.js";
import { itensDeConsumo, itensPorCategoria } from "../utils/financeiro.js";
import "../styles/financeiro.css";

const ROTULO_DA_SITUACAO = Object.freeze({ paga: "Paga", pendente: "Pendente" });

function ValorContratado({ valor, aoSalvar }) {
  const [texto, setTexto] = useState(() => valorParaCampo(valor));
  const novo = interpretarValor(texto);
  return (
    <form className="valor-contratado" onSubmit={(e) => (e.preventDefault(), novo !== null && aoSalvar(novo))}>
      <label>Valor contratado (R$)
        <input inputMode="decimal" value={texto} onChange={(e) => setTexto(e.target.value)} aria-invalid={novo === null} />
      </label>
      <button className="btn" type="submit" disabled={novo === null || novo === valor}>Salvar valor</button>
      {novo === null && <span className="erros-inline">Informe um valor válido (ex.: 15.000,00).</span>}
    </form>
  );
}

export default function FinanceiroDoProcesso() {
  const { id } = useParams();
  const { detalhe, erro, definirValorContratado, criarDespesa, editarDespesa, excluirDespesa } = useFinanceiroDoProcesso(id);
  const categorias = useCategoriasDeDespesa();
  const [janela, setJanela] = useState(null);
  useTitulo(detalhe ? `Financeiro ${detalhe.processo.numero}` : "Financeiro");

  if (!detalhe) return <p className="vazio">{erro || "Carregando..."}</p>;

  const { processo, resumo, porCategoria, despesas } = detalhe;
  const salvar = (dados) => (janela.despesa ? editarDespesa(janela.despesa.id, dados) : criarDespesa(dados));
  const alternarSituacao = (d) => editarDespesa(d.id, { descricao: d.descricao, categoria: d.categoria, valor: d.valor, data: d.data, situacao: d.situacao === "paga" ? "pendente" : "paga" });
  const excluir = (d) => window.confirm(`Excluir a despesa "${d.descricao}"?`) && excluirDespesa(d.id);

  return (
    <>
      <div className="topo">
        <div>
          <div className="linha-de-voltar"><Link to="/financeiro" className="btn sec btn-voltar"><Icone nome="voltar" />Voltar ao financeiro</Link>
          <Link to={`/processos/${id}`} className="btn sec btn-voltar">Ver processo</Link></div>
          <h1>{processo.numero} · {processo.titulo}</h1>
          <Status valor={processo.status} />
        </div>
        <button type="button" className="btn" onClick={() => setJanela({})}>Nova despesa</button>
      </div>
      {erro && <p className="erros" role="alert">{erro}</p>}
      <ValorContratado key={detalhe.valorContratado} valor={detalhe.valorContratado} aoSalvar={definirValorContratado} />
      <div className="indicadores">
        <CartaoDeIndicador rotulo="Valor contratado" valor={formatarMoeda(resumo.contratado)} />
        <CartaoDeIndicador rotulo="Despesas" valor={formatarMoeda(resumo.despesas)} />
        <CartaoDeIndicador rotulo="Saldo (contratado − despesas)" valor={formatarMoeda(resumo.saldo)} tom={resumo.saldo < 0 ? "negativo" : "positivo"} />
        <CartaoDeIndicador rotulo="Consumo do valor contratado" valor={formatarPercentual(resumo.percentualConsumido)} />
        <CartaoDeIndicador rotulo="Despesas pagas" valor={formatarMoeda(resumo.pagas)} tom="positivo" />
        <CartaoDeIndicador rotulo="Despesas pendentes" valor={formatarMoeda(resumo.pendentes)} tom={resumo.pendentes > 0 ? "negativo" : undefined} />
      </div>
      <div className="graficos">
        <GraficoDeRosca titulo="Verba contratada: despesas x saldo" itens={itensDeConsumo({ contratado: resumo.contratado, despesas: resumo.despesas, saldo: resumo.saldo })} centro={formatarPercentual(resumo.percentualConsumido)} mensagemSemDados="Nenhum valor contratado informado." aviso={resumo.saldo < 0 ? `Despesas acima do contratado em ${formatarMoeda(-resumo.saldo)}` : undefined} />
        <GraficoDeRosca titulo="Despesas por categoria" itens={itensPorCategoria(porCategoria)} mensagemSemDados="Nenhuma despesa lançada." />
      </div>
      <h2>Despesas</h2>
      {despesas.length === 0 ? (
        <p className="vazio">Nenhuma despesa lançada.</p>
      ) : (
        <div className="tabela-rolagem">
          <table>
            <thead><tr><th>Data</th><th>Categoria</th><th>Descrição</th><th>Situação</th><th className="num">Valor</th><th /></tr></thead>
            <tbody>
              {despesas.map((d) => (
                <tr key={d.id}>
                  <td>{formatarData(d.data)}</td>
                  <td>{d.categoria}</td>
                  <td>{d.descricao}</td>
                  <td>
                    <button type="button" className={`situacao ${d.situacao}`} onClick={() => alternarSituacao(d)} title="Clique para alternar entre paga e pendente">{ROTULO_DA_SITUACAO[d.situacao]}</button>
                  </td>
                  <td className="num">{formatarMoeda(d.valor)}</td>
                  <td className="acoes">
                    <button type="button" className="link" onClick={() => setJanela({ despesa: d })}>Editar</button>
                    <button type="button" className="link-perigo" onClick={() => excluir(d)}>Excluir</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {janela && <FormularioDeDespesa key={janela.despesa?.id ?? "nova"} despesa={janela.despesa} categorias={categorias} aoSalvar={salvar} aoFechar={() => setJanela(null)} />}
    </>
  );
}
