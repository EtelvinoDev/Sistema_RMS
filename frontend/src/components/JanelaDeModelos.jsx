import { useEffect, useState } from "react";
import { api } from "../services/api.js";
import { salvarArquivo } from "../utils/arquivos.js";
import { formatarDiaLocal } from "../utils/datas.js";
import Janela from "./Janela.jsx";

const CHAVE_DE_MEMORIA = "rms.modelos.padroes";
const CAMPOS_LEMBRADOS = ["cidade", "advogadoNome", "advogadoOab", "advogadoEndereco"];

const lerPadroes = () => {
  try {
    return JSON.parse(localStorage.getItem(CHAVE_DE_MEMORIA) ?? "{}");
  } catch {
    return {};
  }
};

export default function JanelaDeModelos({ cliente, aoFechar }) {
  const [modelos, setModelos] = useState([]);
  const [modeloId, setModeloId] = useState("");
  const [campos, setCampos] = useState(() => ({ data: formatarDiaLocal(), ...lerPadroes() }));
  const [texto, setTexto] = useState("");
  const [titulo, setTitulo] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState("");

  useEffect(() => {
    api.get("/api/modelos-de-documentos").then((lista) => {
      setModelos(lista ?? []);
      setModeloId(lista?.[0]?.id ?? "");
    }).catch((e) => setErro(e.message));
  }, []);

  const modelo = modelos.find((m) => m.id === modeloId);
  const alterar = (chave) => (e) => {
    setCampos((atual) => ({ ...atual, [chave]: e.target.value }));
    setTexto("");
  };

  const executar = async (acao) => {
    setOcupado(true);
    setErro("");
    try {
      await acao();
    } catch (falha) {
      setErro(falha.message);
    } finally {
      setOcupado(false);
    }
  };

  const montar = () =>
    executar(async () => {
      const r = await api.post("/api/modelos-de-documentos/montar", { modeloId, clienteId: cliente.id, campos });
      setTitulo(r.titulo);
      setTexto(r.texto);
      try {
        localStorage.setItem(CHAVE_DE_MEMORIA, JSON.stringify(Object.fromEntries(CAMPOS_LEMBRADOS.map((c) => [c, campos[c] ?? ""]))));
      } catch {
        setErro("");
      }
    });

  const baixar = (formato) =>
    executar(async () => {
      const { blob, nome } = await api.baixar("/api/documentos-gerados", { titulo, texto, formato, nomeDoArquivo: `${modelo.nome} - ${cliente.nome}` });
      salvarArquivo(blob, nome);
    });

  return (
    <Janela
      titulo={`Documentos de ${cliente.nome}`}
      larga
      aoFechar={aoFechar}
      erroDoServidor={erro}
      acoes={
        <>
          <button type="button" className="btn" disabled={ocupado || !modeloId} onClick={montar}>{texto ? "Atualizar texto" : "Pré-visualizar"}</button>
          {texto && <button type="button" className="btn sec" disabled={ocupado} onClick={() => baixar("docx")}>Baixar Word</button>}
          {texto && <button type="button" className="btn sec" disabled={ocupado} onClick={() => baixar("pdf")}>Baixar PDF</button>}
          <button type="button" className="btn sec" onClick={aoFechar}>Fechar</button>
        </>
      }
    >
      <label>Modelo
        <select value={modeloId} onChange={(e) => { setModeloId(e.target.value); setTexto(""); }}>
          {modelos.map((m) => <option key={m.id} value={m.id}>{m.nome}</option>)}
        </select>
      </label>
      <p className="dica">Nome e CPF/CNPJ vêm do cadastro do cliente. O que ficar em branco sai como [MARCADOR] no documento.</p>
      <div className="campos-do-modelo">
        {modelo?.campos.map((c) => (
          <label key={c.chave}>{c.rotulo}
            <input type={c.tipo === "date" ? "date" : "text"} value={campos[c.chave] ?? ""} onChange={alterar(c.chave)} />
          </label>
        ))}
      </div>
      {texto && <textarea className="texto-gerado" rows={14} value={texto} onChange={(e) => setTexto(e.target.value)} aria-label="Texto do documento" />}
    </Janela>
  );
}
