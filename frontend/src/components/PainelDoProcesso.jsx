import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAcesso } from "../services/acesso.js";
import { api } from "../services/api.js";
import { formatarDataHora } from "../utils/formatar.js";
import { formatarData } from "../utils/formatar.js";
import { formatarNumeroCnj, resumoDaVerificacao, ROTULOS_DE_CLASSIFICACAO } from "../utils/crm.js";
import { formatarDiaLocal } from "../utils/datas.js";
import { formatarPrazoFinal, situacaoDoPrazo } from "../utils/prazos.js";
import { linkDaTramitacao, linkDoDjen, linkSeguro, oQueEstaSendoPedido } from "../utils/publicacoes.js";
import CartaoDePublicacao from "./CartaoDePublicacao.jsx";
import JanelaDeTextoIA from "./JanelaDeTextoIA.jsx";

export default function PainelDoProcesso({ numeroCnj, monitorado, ocupado, resumo, obter, aoRevisar, aoRevisarTodas, aoVerificar, aoMonitorar, publicacoesExternas, erroDoServidor, aoFechar }) {
  const [detalhe, setDetalhe] = useState(null);
  const [falha, setFalha] = useState("");
  const [versao, setVersao] = useState(0);
  const [publicacoes, setPublicacoes] = useState([]);
  const [textoAberto, setTextoAberto] = useState(false);
  const [janelaIA, setJanelaIA] = useState(null);
  const navegar = useNavigate();
  const { pode } = useAcesso();

  useEffect(() => {
    const aoApertarEsc = (e) => e.key === "Escape" && aoFechar();
    document.addEventListener("keydown", aoApertarEsc);
    return () => document.removeEventListener("keydown", aoApertarEsc);
  }, [aoFechar]);

  useEffect(() => {
    let ativo = true;
    api
      .get(`/api/publicacoes?processo=${numeroCnj}`)
      .then((lista) => ativo && setPublicacoes(lista?.length ? lista : publicacoesExternas ?? []))
      .catch(() => ativo && setPublicacoes(publicacoesExternas ?? []));
    return () => {
      ativo = false;
    };
  }, [numeroCnj, versao]);

  useEffect(() => {
    if (!monitorado) return undefined;
    let ativo = true;
    obter(monitorado.id)
      .then((dados) => {
        if (!ativo) return;
        setDetalhe(dados);
        setFalha("");
      })
      .catch((e) => ativo && setFalha(e.message));
    return () => {
      ativo = false;
    };
  }, [obter, monitorado, versao]);

  useEffect(() => {
    if (monitorado && aoVerificar) Promise.resolve(aoVerificar(monitorado.id)).then((ok) => ok && setVersao((v) => v + 1));
  }, [monitorado?.id]);

  const depoisDe = (acao) => async (...argumentos) => {
    if (await acao(...argumentos)) setVersao((atual) => atual + 1);
  };
  const revisarPublicacao = async (id) => {
    await api.post(`/api/publicacoes/${id}/revisar`);
    return true;
  };

  const movimentacoes = detalhe?.movimentacoes ?? [];
  const cabecalho = detalhe ?? monitorado ?? {};
  const ultimaMovimentacao = movimentacoes.reduce((maior, m) => (!maior || m.dataHora > maior ? m.dataHora : maior), null);
  const ultima = publicacoes[0];
  const prazo = ultima?.prazo;
  const situacao = prazo ? situacaoDoPrazo(prazo.prazoFinal, formatarDiaLocal()) : null;
  const pedidos = ultima ? oQueEstaSendoPedido(ultima.texto) : [];
  const linkDoTribunal = publicacoes.map((p) => linkSeguro(p.link)).find(Boolean) ?? linkDoDjen(numeroCnj);
  const linkTramitacao = linkDaTramitacao(numeroCnj);
  const numero = formatarNumeroCnj(numeroCnj);

  const manifestar = () =>
    navegar("/tarefas", {
      state: {
        novaTarefa: {
          titulo: `${prazo?.acao ?? "Manifestação"} · ${numero}`,
          descricao: prazo?.justificativa ?? (movimentacoes[0] ? `Movimentação: ${movimentacoes[0].nome} em ${formatarDataHora(movimentacoes[0].dataHora)}` : ""),
          prazo: prazo?.prazoFinal ?? "",
          processoId: cabecalho.processoId ?? "",
        },
      },
    });

  return (
    <div className="painel-fundo" onMouseDown={(e) => e.target === e.currentTarget && aoFechar()}>
      <aside className="painel-processo" role="dialog" aria-label={`Processo ${numero}`}>
        <header className="painel-topo">
          <div>
            <small>PROCESSO</small>
            <h2>{numero}</h2>
            <span className="prazo">
              {(monitorado?.tribunal ?? ultima?.tribunal ?? "").toUpperCase()}
              {cabecalho.classe ? ` · ${cabecalho.classe}` : ultima?.classe ? ` · ${ultima.classe}` : ""}
              {cabecalho.orgaoJulgador ? ` · ${cabecalho.orgaoJulgador}` : ""}
            </span>
          </div>
          <button type="button" className="btn sec pequeno" onClick={aoFechar}>Fechar</button>
        </header>

        {(falha || erroDoServidor) && <p className="erros" role="alert">{falha || erroDoServidor}</p>}
        {resumo && <p className="dica" role="status">{resumoDaVerificacao(resumo)}</p>}

        <section>
          <h3>Último ato publicado</h3>
          {!ultima && <p className="vazio">Nenhuma publicação do DJEN encontrada para este processo.</p>}
          {ultima && (
            <>
              <p className="prazo">
                Disponibilizado: {formatarData(ultima.dataDisponibilizacao)} · Publicado: {formatarData(ultima.publicadoEm)} · Início do prazo: {formatarData(ultima.inicioDoPrazo)}
              </p>
              {ultima.orgao && <p className="prazo">Órgão: {ultima.orgao}</p>}
              {(ultima.resumo || pedidos[0]) && <p>{ultima.resumo ?? pedidos[0]}</p>}
              <div className={`bloco-prazo${situacao ? ` ${situacao.chave}` : ""}`}>
                {prazo ? (
                  <>
                    <strong>{prazo.acao}</strong>
                    <span>Até {formatarPrazoFinal(prazo.prazoFinal)} · {prazo.dias} dias {prazo.tipoDeDias} · confiança {prazo.confianca === "alta" ? "alta" : "média"}</span>
                    <em className="situacao-do-prazo">{situacao.rotulo}</em>
                    {prazo.justificativa && <small>{prazo.justificativa}</small>}
                  </>
                ) : (
                  <span>Prazo não identificado no texto da publicação. Confira manualmente.</span>
                )}
              </div>
              {ultima.recursos && (
                <div className="bloco-recursos">
                  <strong>Recursos possíveis · {ultima.recursos.rotulo}{ultima.recursos.juizado ? " (Juizado)" : ""}</strong>
                  {ultima.recursos.recursos.map((r) => <span key={r.nome}>{r.nome}: até {formatarPrazoFinal(r.prazoFinal)} · {r.dias} dias úteis · {r.base}</span>)}
                  <small>{ultima.recursos.aviso}</small>
                </div>
              )}
              <div className="acoes">
                <button type="button" className="btn pequeno" onClick={manifestar}>Realizar manifestação</button>
                <button type="button" className="btn pequeno" onClick={() => setJanelaIA("minuta")}>Gerar minuta (IA)</button>
                <button type="button" className="btn sec pequeno" onClick={() => setJanelaIA("resumo")}>Resumo para o cliente</button>
                <a className="btn sec pequeno" href={linkDoTribunal} target="_blank" rel="noopener noreferrer">Abrir no tribunal</a>
                {linkTramitacao
                  ? <a className="btn sec pequeno" href={linkTramitacao} target="_blank" rel="noopener noreferrer">Abrir no Tramitação</a>
                  : <button type="button" className="btn sec pequeno" disabled title="Defina VITE_TRAMITACAO_URL no .env do frontend">Abrir no Tramitação</button>}
                {cabecalho.processoId && pode("protocolos") && <Link className="btn sec pequeno" to={`/processos/${cabecalho.processoId}`}>Abrir protocolo</Link>}
                {cabecalho.processoId && pode("financeiro") && <Link className="btn sec pequeno" to={`/financeiro/${cabecalho.processoId}`}>Financeiro</Link>}
                <button type="button" className="btn sec pequeno" onClick={() => setTextoAberto(!textoAberto)}>{textoAberto ? "Ocultar texto" : "Ver texto da publicação"}</button>
              </div>
              {textoAberto && <p className="texto-da-publicacao caixa-do-texto">{ultima.texto}</p>}
            </>
          )}
        </section>

        {prazo && (
          <section>
            <h3>Conferência</h3>
            <p className="prazo">
              Prazo final calculado: <strong>{formatarPrazoFinal(prazo.prazoFinal)}</strong>. Conta em dias úteis a partir da publicação, com feriados nacionais e recesso forense; feriados locais só entram se estiverem em FERIADOS_EXTRAS. Confirme no tribunal antes de depender da data.
            </p>
          </section>
        )}

        {monitorado && (
          <section>
            <h3>Últimas movimentações no tribunal</h3>
            <p className="prazo">Último acesso: {formatarDataHora(cabecalho.ultimaConsultaEm)} · Última movimentação: {ultimaMovimentacao ? formatarDataHora(ultimaMovimentacao) : "—"}</p>
            {ocupado && <p className="aviso-atualizando" role="status">Atualizando os dados do tribunal… o resultado pode mudar em instantes.</p>}
            {cabecalho.ultimoErro && <p className="erros">{cabecalho.ultimoErro}</p>}
            {!detalhe && !falha && <p className="vazio">Carregando...</p>}
            {detalhe && !movimentacoes.length && <p className="vazio">Nenhuma movimentação registrada ainda.</p>}
            <ol className="linha-do-tempo">
              {movimentacoes.map((m) => (
                <li key={m.id} className={m.revisadaEm ? "" : "nova"}>
                  <div className="linha-do-tempo-topo">
                    <strong>{m.nome}</strong>
                    {m.classificacao && <span className="selo-area">{ROTULOS_DE_CLASSIFICACAO[m.classificacao] ?? m.classificacao}</span>}
                    {!m.revisadaEm && <span className="selo-nova">Nova</span>}
                  </div>
                  <span className="prazo">{formatarDataHora(m.dataHora)}{m.grau ? ` · ${m.grau}` : ""}{m.complementos ? ` · ${m.complementos}` : ""}</span>
                  {m.resumo && <p className="resumo-ia"><span>Resumo da IA</span>{m.resumo}</p>}
                  {!m.revisadaEm && <button type="button" className="btn sec pequeno" onClick={depoisDe(() => aoRevisar(m.id))}>Marcar como revisada</button>}
                </li>
              ))}
            </ol>
            <div className="acoes">
              <button className="btn pequeno" type="button" disabled={ocupado} onClick={depoisDe(() => aoVerificar(monitorado.id))}>{ocupado ? "Consultando..." : "Verificar agora"}</button>
              <button className="btn sec pequeno" type="button" disabled={!movimentacoes.some((m) => !m.revisadaEm)} onClick={depoisDe(() => aoRevisarTodas(monitorado.id))}>Marcar todas como revisadas</button>
            </div>
          </section>
        )}

        {!monitorado && aoMonitorar && (
          <section>
            <h3>Movimentações no tribunal</h3>
            <p className="vazio">Este processo ainda não é monitorado pelo DataJud.</p>
            <div className="acoes">
              <button type="button" className="btn pequeno" disabled={ocupado} onClick={() => aoMonitorar(numeroCnj)}>{ocupado ? "Consultando..." : "Monitorar no DataJud"}</button>
            </div>
          </section>
        )}

        {publicacoes.length > 1 && (
          <section>
            <h3>Outras publicações do processo (DJEN)</h3>
            <ul className="lista-de-publicacoes">
              {publicacoes.slice(1).map((p) => <CartaoDePublicacao key={p.id} publicacao={p} aoRevisar={depoisDe(revisarPublicacao)} />)}
            </ul>
          </section>
        )}
      </aside>
      {janelaIA && (
        <JanelaDeTextoIA
          titulo={janelaIA === "minuta" ? `Minuta de manifestação · ${numero}` : `Resumo para o cliente · ${numero}`}
          endpoint={janelaIA === "minuta" ? "/api/ia/minuta" : "/api/ia/resumo-cliente"}
          corpo={{ numeroCnj, publicacoes: publicacoes.slice(0, 3).map((p) => ({ dataDisponibilizacao: p.dataDisponibilizacao, tipo: p.tipo, orgao: p.orgao, texto: p.texto, prazo: p.prazo })) }}
          pedirOrientacoes={janelaIA === "minuta"}
          nomeDoArquivo={`${janelaIA === "minuta" ? "Minuta" : "Resumo ao cliente"} - ${numero}`}
          processoId={pode("protocolos") ? cabecalho.processoId : undefined}
          telefone={janelaIA === "resumo" ? cabecalho.clienteTelefone ?? "" : undefined}
          aoFechar={() => setJanelaIA(null)}
        />
      )}
    </div>
  );
}
