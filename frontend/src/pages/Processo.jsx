import { Link, useNavigate, useParams } from "react-router-dom";
import HistoricoDoProcesso from "../components/HistoricoDoProcesso.jsx";
import InformacoesDoProcesso from "../components/InformacoesDoProcesso.jsx";
import ResumoFinanceiroDoProcesso from "../components/ResumoFinanceiroDoProcesso.jsx";
import SecaoDeDocumentos from "../components/SecaoDeDocumentos.jsx";
import { useProtocolo } from "../hooks/useProtocolo.js";
import { useTitulo } from "../hooks/useTitulo.js";
import { api } from "../services/api.js";
import { useAcesso } from "../services/acesso.js";
import { useProtocolos } from "../services/contexto.js";
import { notificarAtualizacao } from "../services/eventos.js";
import { perguntaDeStatus } from "../utils/protocolos.js";

export default function Processo() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { remover } = useProtocolos();
  const { pode } = useAcesso();
  const { protocolo: p, erro, recarregar, tentar } = useProtocolo(id);
  useTitulo(p ? `Processo ${p.numero}` : "Processo");

  if (!p) return <p className="vazio">{erro || "Carregando..."}</p>;

  const confirmarE = (pergunta, acao) => window.confirm(pergunta) && tentar(acao);

  const excluir = () =>
    confirmarE(`Excluir o protocolo ${p.numero}? Documentos, histórico e lançamentos financeiros dele também serão apagados.`, async () => {
      await remover(p.id);
      navigate("/processos");
    });

  const mudarStatus = (destino) =>
    confirmarE(perguntaDeStatus(p.numero, destino), async () => {
      await api.post(`/api/processos/${p.id}/status`, { status: destino });
      await recarregar();
      notificarAtualizacao();
    });

  const anexar = (arquivo) =>
    tentar(async () => {
      const dados = new FormData();
      dados.append("arquivo", arquivo);
      await api.post(`/api/processos/${p.id}/documentos`, dados);
      await recarregar();
    });

  const removerDocumento = (documento) =>
    confirmarE(`Remover o documento ${documento.nome}?`, async () => {
      await api.del(`/api/documentos/${documento.id}`);
      await recarregar();
    });

  return (
    <>
      <div className="topo">
        <h1>{p.numero} · {p.titulo}</h1>
        <div className="acoes">
          {p.status === "em aberto" && (
            <>
              <button className="btn sec" type="button" onClick={() => mudarStatus("arquivado")}>Arquivar</button>
              <button className="btn ok" type="button" onClick={() => mudarStatus("deferido")}>Encerrar (deferido)</button>
            </>
          )}
          {pode("financeiro") && <Link className="btn sec" to={`/financeiro/${p.id}`}>Financeiro</Link>}
          <Link className="btn" to={`/processos/${p.id}/editar`}>Editar</Link>
          <button className="btn perigo" type="button" onClick={excluir}>Excluir</button>
        </div>
      </div>
      {erro && <p className="erros">{erro}</p>}
      <InformacoesDoProcesso protocolo={p} />
      {pode("financeiro") && <ResumoFinanceiroDoProcesso processoId={p.id} />}
      <SecaoDeDocumentos documentos={p.documentos} onAnexar={anexar} onRemover={removerDocumento} />
      <HistoricoDoProcesso itens={p.historico} />
    </>
  );
}
