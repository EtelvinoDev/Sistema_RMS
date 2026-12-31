import { useState } from "react";
import { api } from "../services/api.js";
import { salvarArquivo } from "../utils/arquivos.js";
import Janela from "./Janela.jsx";

export default function JanelaDeTextoIA({ titulo, endpoint, corpo, pedirOrientacoes = false, nomeDoArquivo, processoId, telefone, aoFechar }) {
  const [orientacoes, setOrientacoes] = useState("");
  const [texto, setTexto] = useState("");
  const [aviso, setAviso] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState("");
  const [mensagem, setMensagem] = useState("");

  const executar = async (acao) => {
    setOcupado(true);
    setErro("");
    setMensagem("");
    try {
      await acao();
    } catch (falha) {
      setErro(falha.message);
    } finally {
      setOcupado(false);
    }
  };

  const gerar = () =>
    executar(async () => {
      const r = await api.post(endpoint, { ...corpo, orientacoes });
      setTexto(r.texto);
      setAviso(r.aviso);
    });

  const baixar = (formato) =>
    executar(async () => {
      const { blob, nome } = await api.baixar("/api/documentos-gerados", { titulo, texto, formato, nomeDoArquivo });
      salvarArquivo(blob, nome);
    });

  const salvar = () =>
    executar(async () => {
      await api.post("/api/documentos-gerados", { titulo, texto, formato: "docx", nomeDoArquivo, salvarNoProcessoId: processoId });
      setMensagem("Salvo nos documentos do processo (Word).");
    });

  const copiar = () =>
    executar(async () => {
      await navigator.clipboard.writeText(texto);
      setMensagem("Texto copiado.");
    });

  const digitos = String(telefone ?? "").replace(/\D/g, "");
  const whatsapp = telefone !== undefined ? `https://wa.me/${digitos.length >= 10 ? (digitos.length <= 11 ? `55${digitos}` : digitos) : ""}?text=${encodeURIComponent(texto)}` : null;

  return (
    <Janela
      titulo={titulo}
      larga
      aoFechar={aoFechar}
      erroDoServidor={erro}
      acoes={
        <>
          <button type="button" className="btn" disabled={ocupado} onClick={gerar}>{ocupado && !texto ? "Gerando..." : texto ? "Gerar de novo" : "Gerar com IA"}</button>
          {texto && (
            <>
              <button type="button" className="btn sec" disabled={ocupado} onClick={copiar}>Copiar</button>
              <button type="button" className="btn sec" disabled={ocupado} onClick={() => baixar("docx")}>Baixar Word</button>
              <button type="button" className="btn sec" disabled={ocupado} onClick={() => baixar("pdf")}>Baixar PDF</button>
              <button type="button" className="btn sec" disabled={ocupado || !processoId} title={processoId ? "" : "Ligue o processo a um protocolo para salvar nos documentos dele"} onClick={salvar}>Salvar nos documentos do processo</button>
              {whatsapp && <a className="btn sec" href={whatsapp} target="_blank" rel="noopener noreferrer">Abrir no WhatsApp</a>}
            </>
          )}
          <button type="button" className="btn sec" onClick={aoFechar}>Fechar</button>
        </>
      }
    >
      {pedirOrientacoes && (
        <label>Orientações para a IA (opcional)
          <textarea rows={2} value={orientacoes} placeholder="Ex.: requerer prorrogação de 10 dias para juntar documentos" onChange={(e) => setOrientacoes(e.target.value)} />
        </label>
      )}
      {!texto && !ocupado && <p className="dica">A IA usa a intimação e as movimentações do processo. Revise tudo antes de usar.</p>}
      {aviso && <p className="aviso-atualizando" role="status">{aviso}</p>}
      {mensagem && <p className="dica" role="status">{mensagem}</p>}
      {texto && <textarea className="texto-gerado" rows={16} value={texto} onChange={(e) => setTexto(e.target.value)} aria-label="Texto gerado" />}
    </Janela>
  );
}
