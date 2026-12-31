import "../styles/crm.css";
import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { useAssistente } from "../hooks/useAssistente.js";
import { destinoDaProposta, detalhesDaProposta, SUGESTOES } from "../utils/assistente.js";
import Icone from "./Icone.jsx";

const DESTINO_DOS_DADOS = Object.freeze({ anthropic: "à Anthropic", gemini: "ao Google (Gemini)" });

function CartaoDeProposta({ proposta, aoConfirmar, aoDescartar }) {
  const { estado } = proposta;
  return (
    <div className={`proposta ${estado}`}>
      <strong>{proposta.rotulo}</strong>
      <dl>
        {detalhesDaProposta(proposta).map(([rotulo, valor]) => (
          <div key={rotulo}>
            <dt>{rotulo}</dt>
            <dd>{valor}</dd>
          </div>
        ))}
      </dl>
      {proposta.erro && <p className="erros" role="alert">{proposta.erro}</p>}
      {(estado === "pendente" || estado === "confirmando") && (
        <div className="acoes">
          <button type="button" className="btn pequeno" disabled={estado === "confirmando"} onClick={aoConfirmar}>{estado === "confirmando" ? "Criando..." : "Confirmar e criar"}</button>
          <button type="button" className="btn sec pequeno" disabled={estado === "confirmando"} onClick={aoDescartar}>Descartar</button>
        </div>
      )}
      {estado === "confirmada" && <p className="proposta-resultado">✓ Criada. <Link to={destinoDaProposta(proposta)}>Abrir</Link></p>}
      {estado === "descartada" && <p className="proposta-resultado">Descartada.</p>}
    </div>
  );
}

export default function AssistenteDeIA() {
  const { pathname } = useLocation();
  const assistente = useAssistente(pathname);
  const [aberto, setAberto] = useState(false);
  const [texto, setTexto] = useState("");
  const fim = useRef(null);
  const { carregarStatus } = assistente;

  useEffect(() => {
    if (aberto) carregarStatus();
  }, [aberto, carregarStatus]);

  useEffect(() => {
    fim.current?.scrollIntoView?.({ block: "end" });
  }, [assistente.mensagens, assistente.enviando]);

  const enviar = async (conteudo = texto) => {
    const enviado = await assistente.enviar(conteudo);
    if (enviado) setTexto("");
  };

  const aoApertarTecla = (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      enviar();
    }
  };

  if (!aberto) {
    return (
      <button type="button" className="assistente-botao" onClick={() => setAberto(true)} aria-label="Abrir o assistente de IA" title="Assistente de IA">
        <Icone nome="assistente" />
      </button>
    );
  }

  const desligado = assistente.status && !assistente.status.disponivel;

  return (
    <section className="painel-assistente" role="dialog" aria-label="Assistente de IA">
      <header>
        <h2>Assistente de IA</h2>
        <div className="acoes">
          <button type="button" className="btn sec pequeno" onClick={assistente.limpar} disabled={!assistente.mensagens.length}>Nova conversa</button>
          <button type="button" className="btn sec pequeno" onClick={() => setAberto(false)} aria-label="Fechar o assistente">Fechar</button>
        </div>
      </header>
      <p className="assistente-aviso">Para responder, os dados consultados são enviados {DESTINO_DOS_DADOS[assistente.status?.provedor] ?? "ao provedor de IA configurado"}. Confira as respostas antes de agir: o assistente não substitui o advogado nem calcula prazos.</p>

      <div className="assistente-mensagens" role="log" aria-live="polite">
        {desligado && <p className="vazio">O assistente está desligado. Peça ao administrador para configurar a ANTHROPIC_API_KEY ou a GEMINI_API_KEY no arquivo .env do sistema.</p>}
        {!desligado && !assistente.mensagens.length && (
          <div className="assistente-sugestoes">
            <p>Pergunte sobre tarefas, clientes, funil, processos e publicações, ou peça para criar uma tarefa ou oportunidade.</p>
            {SUGESTOES.map((sugestao) => <button key={sugestao} type="button" className="btn sec pequeno" disabled={assistente.enviando} onClick={() => enviar(sugestao)}>{sugestao}</button>)}
          </div>
        )}
        {assistente.mensagens.map((m) => (
          <div key={m.id} className={`balao ${m.papel}`}>
            <p>{m.texto}</p>
            {m.propostas?.map((proposta) => (
              <CartaoDeProposta key={proposta.id} proposta={proposta} aoConfirmar={() => assistente.confirmar(m.id, proposta)} aoDescartar={() => assistente.descartar(m.id, proposta)} />
            ))}
          </div>
        ))}
        {assistente.enviando && <p className="balao assistente digitando" role="status">Pensando...</p>}
        {assistente.erro && <p className="erros" role="alert">{assistente.erro}</p>}
        <div ref={fim} />
      </div>

      <form className="assistente-entrada" onSubmit={(e) => { e.preventDefault(); enviar(); }}>
        <textarea rows="2" maxLength={4000} placeholder="Escreva sua pergunta (Enter envia, Shift+Enter quebra a linha)" aria-label="Mensagem para o assistente" value={texto} onChange={(e) => setTexto(e.target.value)} onKeyDown={aoApertarTecla} disabled={desligado} />
        <button type="submit" className="btn" disabled={desligado || assistente.enviando || !texto.trim()}>Enviar</button>
      </form>
    </section>
  );
}
