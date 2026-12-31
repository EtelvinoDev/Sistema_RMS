import { useState } from "react";
import BarrasDeConsumo from "../components/BarrasDeConsumo.jsx";
import CartaoDeIndicador from "../components/CartaoDeIndicador.jsx";
import FiltroDePeriodo from "../components/FiltroDePeriodo.jsx";
import GraficoDeRosca from "../components/GraficoDeRosca.jsx";
import TabelaFinanceira from "../components/TabelaFinanceira.jsx";
import { useResumoFinanceiro } from "../hooks/useResumoFinanceiro.js";
import { useTitulo } from "../hooks/useTitulo.js";
import { api } from "../services/api.js";
import { salvarArquivo } from "../utils/arquivos.js";
import { formatarMoeda, formatarPercentual } from "../utils/dinheiro.js";
import { itensDeConsumo, itensPorCategoria, itensPorProtocolo, maioresConsumos, SEM_PERIODO, validarPeriodo } from "../utils/financeiro.js";
import "../styles/financeiro.css";

const tomDoSaldo = (saldo) => (saldo < 0 ? "negativo" : "positivo");

export default function Financeiro() {
  useTitulo("Financeiro");
  const [periodo, setPeriodo] = useState(SEM_PERIODO);
  const [periodoAplicado, setPeriodoAplicado] = useState(SEM_PERIODO);
  const [erroDoRelatorio, setErroDoRelatorio] = useState("");
  const [gerando, setGerando] = useState(false);
  const periodoInvalido = validarPeriodo(periodo) !== null;
  const { resumo, erro, carregando, consulta } = useResumoFinanceiro(periodoAplicado);

  const mudarPeriodo = (novo) => {
    setPeriodo(novo);
    if (validarPeriodo(novo) === null) setPeriodoAplicado(novo);
  };

  const baixarRelatorio = async () => {
    setGerando(true);
    setErroDoRelatorio("");
    try {
      const { blob, nome } = await api.baixar(`/api/financeiro/relatorio.pdf${consulta}`);
      salvarArquivo(blob, nome);
    } catch (e) {
      setErroDoRelatorio(e.message);
    } finally {
      setGerando(false);
    }
  };

  const totais = resumo?.totais;

  return (
    <>
      <div className="topo">
        <h1>Financeiro</h1>
        <button type="button" className="btn" onClick={baixarRelatorio} disabled={gerando || periodoInvalido}>{gerando ? "Gerando PDF..." : "Baixar relatório em PDF"}</button>
      </div>
      <FiltroDePeriodo periodo={periodo} aoMudar={mudarPeriodo} />
      {erro && <p className="erros">{erro}</p>}
      {erroDoRelatorio && <p className="erros" role="alert">{erroDoRelatorio}</p>}
      {!resumo ? (
        <p className="vazio">{erro ? "" : "Carregando..."}</p>
      ) : (
        <div className={carregando ? "atualizando" : ""}>
          <div className="indicadores">
            <CartaoDeIndicador rotulo="Valor contratado" valor={formatarMoeda(totais.contratado)} />
            <CartaoDeIndicador rotulo="Despesas" valor={formatarMoeda(totais.despesas)} />
            <CartaoDeIndicador rotulo="Saldo (contratado − despesas)" valor={formatarMoeda(totais.saldo)} tom={tomDoSaldo(totais.saldo)} />
            <CartaoDeIndicador rotulo="Consumo do valor contratado" valor={formatarPercentual(totais.percentualConsumido)} />
            <CartaoDeIndicador rotulo="Despesas pagas" valor={formatarMoeda(totais.pagas)} tom="positivo" />
            <CartaoDeIndicador rotulo="Despesas pendentes" valor={formatarMoeda(totais.pendentes)} tom={totais.pendentes > 0 ? "negativo" : undefined} />
          </div>
          <div className="graficos">
            <GraficoDeRosca titulo="Verba contratada: despesas x saldo" itens={itensDeConsumo(totais)} centro={formatarPercentual(totais.percentualConsumido)} mensagemSemDados="Nenhum valor contratado informado." aviso={totais.saldo < 0 ? `Despesas acima do contratado em ${formatarMoeda(-totais.saldo)}` : undefined} />
            <GraficoDeRosca titulo="Despesas por categoria" itens={itensPorCategoria(resumo.porCategoria)} />
            <GraficoDeRosca titulo="Participação de cada protocolo nas despesas" itens={itensPorProtocolo(resumo.porProcesso)} />
            <BarrasDeConsumo titulo="Despesas x valor contratado, por protocolo" linhas={maioresConsumos(resumo.porProcesso)} />
          </div>
          <h2>Todos os protocolos</h2>
          <TabelaFinanceira linhas={resumo.porProcesso} totais={totais} />
        </div>
      )}
    </>
  );
}
