import { useCallback, useEffect, useState } from "react";
import { useTitulo } from "../hooks/useTitulo.js";
import { api } from "../services/api.js";
import { formatarDataHora } from "../utils/formatar.js";
import "../styles/crm.css";

const INTERVALO_DE_ATUALIZACAO_MS = 15_000;
const nomeDa = (c) => c.clienteNome ?? c.nomePerfil ?? c.telefone;

export default function Whatsapp() {
  useTitulo("WhatsApp");
  const [estado, setEstado] = useState(null);
  const [conversas, setConversas] = useState([]);
  const [aberta, setAberta] = useState(null);
  const [texto, setTexto] = useState("");
  const [erro, setErro] = useState("");
  const [ocupado, setOcupado] = useState(false);

  const carregar = useCallback(async (id) => {
    try {
      const [lista, detalhe] = await Promise.all([api.get("/api/whatsapp/conversas"), id ? api.get(`/api/whatsapp/conversas/${id}`) : null]);
      setConversas(lista ?? []);
      if (detalhe) setAberta(detalhe);
      setErro("");
    } catch (falha) {
      setErro(falha.message);
    }
  }, []);

  useEffect(() => {
    api.get("/api/whatsapp/estado").then(setEstado).catch(() => {});
    carregar(null);
  }, [carregar]);

  useEffect(() => {
    const atualizar = () => !document.hidden && carregar(aberta?.id ?? null);
    const timer = setInterval(atualizar, INTERVALO_DE_ATUALIZACAO_MS);
    return () => clearInterval(timer);
  }, [carregar, aberta?.id]);

  const executar = async (acao) => {
    setOcupado(true);
    try {
      await acao();
      await carregar(aberta?.id ?? null);
    } catch (falha) {
      setErro(falha.message);
    } finally {
      setOcupado(false);
    }
  };

  const responder = () =>
    executar(async () => {
      await api.post(`/api/whatsapp/conversas/${aberta.id}/responder`, { texto });
      setTexto("");
    });
  const acao = (caminho) => () => executar(() => api.post(`/api/whatsapp/conversas/${aberta.id}/${caminho}`));

  return (
    <>
      <div className="topo"><h1>WhatsApp</h1></div>
      {erro && <p className="erros" role="alert">{erro}</p>}
      {estado && !estado.configurado && <p className="aviso-atualizando" role="status">O WhatsApp ainda não está configurado no servidor. Veja os passos em docs/WHATSAPP.md.</p>}
      {estado?.configurado && !estado.ia && <p className="aviso-atualizando" role="status">A IA está desligada: as mensagens ficam aguardando a equipe.</p>}
      <p className="dica">As respostas automáticas se identificam como assistente virtual. Ao responder manualmente, a IA para de atender essa conversa até você devolvê-la. O WhatsApp só permite resposta livre até 24 horas depois da última mensagem do cliente.</p>

      <div className="whatsapp-colunas">
        <ul className="lista-de-conversas">
          {!conversas.length && <li className="vazio">Nenhuma conversa ainda.</li>}
          {conversas.map((c) => (
            <li key={c.id}>
              <button type="button" className={`conversa${aberta?.id === c.id ? " selecionada" : ""}`} onClick={() => carregar(c.id)}>
                <strong>{nomeDa(c)}</strong>
                {c.aguardandoAtendente && <span className="selo-nova">Aguarda equipe</span>}
                {c.modo === "humano" && <span className="selo-area">Equipe</span>}
                {c.optout && <span className="selo-area">Não quer mensagens</span>}
                <span className="prazo">{c.ultimaMensagem?.texto?.slice(0, 70) ?? ""}</span>
              </button>
            </li>
          ))}
        </ul>

        <section className="conversa-aberta">
          {!aberta && <p className="vazio">Escolha uma conversa.</p>}
          {aberta && (
            <>
              <header>
                <h2>{nomeDa(aberta)}</h2>
                <span className="prazo">{aberta.telefone}{aberta.clienteId ? "" : " · sem cadastro de cliente"}{aberta.motivo && aberta.aguardandoAtendente ? ` · ${aberta.motivo}` : ""}</span>
                <div className="acoes">
                  {aberta.modo === "ia" ? <button type="button" className="btn sec pequeno" disabled={ocupado} onClick={acao("assumir")}>Assumir atendimento</button> : <button type="button" className="btn sec pequeno" disabled={ocupado} onClick={acao("devolver")}>Devolver à IA</button>}
                  {aberta.aguardandoAtendente && <button type="button" className="btn sec pequeno" disabled={ocupado} onClick={acao("atendida")}>Marcar como atendida</button>}
                </div>
              </header>
              <ol className="mensagens-do-whatsapp">
                {aberta.mensagens.map((m) => (
                  <li key={m.id} className={m.direcao === "entrada" ? "entrada" : "saida"}>
                    <p>{m.texto}</p>
                    <small>{m.direcao === "entrada" ? "Cliente" : m.autor === "ia" ? "Assistente (IA)" : m.autor} · {formatarDataHora(m.em)}</small>
                  </li>
                ))}
              </ol>
              <div className="resposta-do-whatsapp">
                <textarea rows={2} value={texto} maxLength={1500} placeholder="Escreva a resposta" onChange={(e) => setTexto(e.target.value)} aria-label="Resposta" />
                <button type="button" className="btn" disabled={ocupado || !texto.trim() || aberta.optout} onClick={responder}>Enviar</button>
              </div>
            </>
          )}
        </section>
      </div>
    </>
  );
}
