import { useCallback, useEffect, useState } from "react";
import PainelDoProcesso from "../components/PainelDoProcesso.jsx";
import { useMonitoramento } from "../hooks/useMonitoramento.js";
import { useTitulo } from "../hooks/useTitulo.js";
import { api } from "../services/api.js";
import { formatarNumeroCnj } from "../utils/crm.js";
import { formatarDiaLocal } from "../utils/datas.js";
import { formatarData, formatarDataHora } from "../utils/formatar.js";
import { DIAS_PARA_A_VENCER, formatarPrazoFinal, organizarPrazos } from "../utils/prazos.js";
import "../styles/crm.css";

const CONTADORES = [
  { chave: "vencido", titulo: "Vencido", legenda: "prazos já passados" },
  { chave: "hoje", titulo: "Vence hoje", legenda: "último dia é hoje" },
  { chave: "avencer", titulo: "A vencer", legenda: `próximos ${DIAS_PARA_A_VENCER} dias` },
  { chave: "noprazo", titulo: "No prazo", legenda: `mais de ${DIAS_PARA_A_VENCER} dias` },
];

export default function Prazos() {
  useTitulo("Painel de Prazos");
  const m = useMonitoramento();
  const [publicacoes, setPublicacoes] = useState(null);
  const [erro, setErro] = useState("");
  const [aba, setAba] = useState("prazos");
  const [aberto, setAberto] = useState(null);

  const carregar = useCallback(() => api.get("/api/publicacoes?pendentes=1").then((lista) => { setPublicacoes(lista ?? []); setErro(""); }).catch((e) => setErro(e.message)), []);
  useEffect(() => { carregar(); }, [carregar]);

  const revisar = async (id) => {
    await api.post(`/api/publicacoes/${id}/revisar`).catch((e) => setErro(e.message));
    carregar();
  };
  const fechar = () => {
    setAberto(null);
    carregar();
  };

  const { contadores, itens, semAnalise } = organizarPrazos(publicacoes ?? [], formatarDiaLocal());
  const abrir = (numeroCnj) => numeroCnj && setAberto(numeroCnj);
  const andamentoNoDatajud = (numeroCnj) => {
    const monitorado = m.monitorados.find((x) => x.numeroCnj === numeroCnj);
    if (!monitorado) return <span className="prazo">Não monitorado</span>;
    if (!monitorado.ultimaMovimentacaoEm) return <span className="prazo">Sem movimentações</span>;
    return <>{monitorado.ultimaMovimentacaoNome ?? "Movimentação"}<br /><span className="prazo">{formatarDataHora(monitorado.ultimaMovimentacaoEm)}</span></>;
  };
  const botaoDoProcesso = (p) => (p.numeroCnj ? <button type="button" className="link-botao" onClick={() => abrir(p.numeroCnj)}>{formatarNumeroCnj(p.numeroCnj)}</button> : "—");

  return (
    <>
      <div className="topo"><h1>Painel de Prazos</h1></div>
      {erro && <p className="erros" role="alert">{erro}</p>}
      <p className="dica">Prazos calculados em dias úteis a partir das publicações do DJEN ainda não revisadas. Confirme sempre a data no tribunal.</p>

      <div className="contadores-de-prazo">
        {CONTADORES.map((c) => (
          <div key={c.chave} className={`contador-de-prazo ${c.chave}`}>
            <span>{c.titulo}</span>
            <strong>{contadores[c.chave]}</strong>
            <small>{c.legenda}</small>
          </div>
        ))}
      </div>

      <div className="abas" role="tablist">
        <button type="button" role="tab" aria-selected={aba === "prazos"} className={aba === "prazos" ? "ativa" : ""} onClick={() => setAba("prazos")}>Prazos e compromissos <span className="selo-area">{itens.length}</span></button>
        <button type="button" role="tab" aria-selected={aba === "sem"} className={aba === "sem" ? "ativa" : ""} onClick={() => setAba("sem")}>Sem análise <span className="selo-area">{semAnalise.length}</span></button>
      </div>

      {publicacoes === null && <p className="vazio">Carregando...</p>}
      {publicacoes && aba === "prazos" && (itens.length === 0 ? <p className="vazio">Nenhum prazo em aberto.</p> : (
        <table className="tabela-de-prazos">
          <thead><tr><th>Situação</th><th>Prazo final</th><th>Providência</th><th>Processo</th><th>Último andamento (DataJud)</th><th /></tr></thead>
          <tbody>
            {itens.map(({ publicacao: p, situacao }) => (
              <tr key={p.id}>
                <td><span className={`chip-de-prazo ${situacao.chave}`}>{situacao.rotulo}</span></td>
                <td>{formatarPrazoFinal(p.prazo.prazoFinal)}</td>
                <td>{p.prazo.acao}</td>
                <td>{botaoDoProcesso(p)}</td>
                <td>{andamentoNoDatajud(p.numeroCnj)}</td>
                <td><button type="button" className="btn sec pequeno" onClick={() => revisar(p.id)}>Marcar como revisada</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      ))}
      {publicacoes && aba === "sem" && (semAnalise.length === 0 ? <p className="vazio">Todas as publicações pendentes têm prazo identificado.</p> : (
        <table className="tabela-de-prazos">
          <thead><tr><th>Disponibilização</th><th>Tipo</th><th>Processo</th><th>Último andamento (DataJud)</th><th /></tr></thead>
          <tbody>
            {semAnalise.map((p) => (
              <tr key={p.id}>
                <td>{formatarData(p.dataDisponibilizacao)}</td>
                <td>{p.tipo ?? "—"}</td>
                <td>{botaoDoProcesso(p)}</td>
                <td>{andamentoNoDatajud(p.numeroCnj)}</td>
                <td><button type="button" className="btn sec pequeno" onClick={() => revisar(p.id)}>Marcar como revisada</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      ))}

      {aberto && (
        <PainelDoProcesso
          key={aberto}
          numeroCnj={aberto}
          monitorado={m.monitorados.find((x) => x.numeroCnj === aberto)}
          ocupado={m.ocupado}
          resumo={m.resumo}
          obter={m.obter}
          aoRevisar={m.revisarMovimentacao}
          aoRevisarTodas={m.revisarTodas}
          aoVerificar={m.verificarUm}
          aoMonitorar={(numeroCnj) => m.cadastrar({ numeroCnj })}
          erroDoServidor={m.erro}
          aoFechar={fechar}
        />
      )}
    </>
  );
}
