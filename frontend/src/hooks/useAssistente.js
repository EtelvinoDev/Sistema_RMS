import { useCallback, useState } from "react";
import { api } from "../services/api.js";
import { notificarAtualizacao } from "../services/eventos.js";
import { montarHistorico } from "../utils/assistente.js";

let contador = 0;
const novoId = () => `m${(contador += 1)}`;

export function useAssistente(pagina) {
  const [status, setStatus] = useState(null);
  const [mensagens, setMensagens] = useState([]);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState("");

  const carregarStatus = useCallback(async () => {
    try {
      setStatus(await api.get("/api/agente/status"));
    } catch (e) {
      setStatus({ disponivel: false });
      setErro(e.message);
    }
  }, []);

  const enviar = async (texto) => {
    const limpo = texto.trim();
    if (!limpo || enviando) return false;
    const atuais = [...mensagens, { id: novoId(), papel: "usuario", texto: limpo }];
    setMensagens(atuais);
    setErro("");
    setEnviando(true);
    try {
      const r = await api.post("/api/agente/conversar", { mensagens: montarHistorico(atuais), pagina });
      setMensagens([...atuais, { id: novoId(), papel: "assistente", texto: r.resposta, propostas: r.propostas.map((p) => ({ ...p, estado: "pendente" })) }]);
      return true;
    } catch (e) {
      setMensagens(mensagens);
      setErro(e.message);
      return false;
    } finally {
      setEnviando(false);
    }
  };

  const atualizarProposta = (mensagemId, propostaId, mudanca) =>
    setMensagens((atuais) => atuais.map((m) => (m.id === mensagemId ? { ...m, propostas: m.propostas.map((p) => (p.id === propostaId ? { ...p, ...mudanca } : p)) } : m)));

  const confirmar = async (mensagemId, proposta) => {
    atualizarProposta(mensagemId, proposta.id, { estado: "confirmando", erro: "" });
    try {
      const criada = await api.post("/api/agente/confirmar", { tipo: proposta.tipo, dados: proposta.dados });
      atualizarProposta(mensagemId, proposta.id, { estado: "confirmada", idCriado: criada.id });
      notificarAtualizacao();
    } catch (e) {
      atualizarProposta(mensagemId, proposta.id, { estado: "pendente", erro: e.message });
    }
  };

  return {
    status,
    mensagens,
    enviando,
    erro,
    carregarStatus,
    enviar,
    confirmar,
    descartar: (mensagemId, proposta) => atualizarProposta(mensagemId, proposta.id, { estado: "descartada" }),
    limpar: () => {
      setMensagens([]);
      setErro("");
    },
  };
}
