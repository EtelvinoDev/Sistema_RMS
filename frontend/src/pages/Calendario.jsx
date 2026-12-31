import { useCallback, useEffect, useMemo, useState } from "react";
import Janela from "../components/Janela.jsx";
import { useTitulo } from "../hooks/useTitulo.js";
import { api } from "../services/api.js";
import { salvarArquivo } from "../utils/arquivos.js";
import { NOMES_DOS_MESES, ROTULOS_DE_EVENTO, gerarIcs, linkDoGoogleAgenda, paraIso, semanasDoMes } from "../utils/calendario.js";
import { formatarNumeroCnj } from "../utils/crm.js";
import { formatarData } from "../utils/formatar.js";
import { STATUS_CONCLUIDA } from "../utils/tarefas.js";
import "../styles/crm.css";

const DIAS_DA_SEMANA = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
const MAXIMO_POR_DIA = 3;
const compromissoVazio = (data) => ({ titulo: "", tipo: "audiencia", data, hora: "", local: "", numeroCnj: "", observacoes: "" });

export default function Calendario() {
  useTitulo("Calendário");
  const hoje = paraIso(new Date());
  const [ano, setAno] = useState(Number(hoje.slice(0, 4)));
  const [mes, setMes] = useState(Number(hoje.slice(5, 7)) - 1);
  const [selecionado, setSelecionado] = useState(hoje);
  const [publicacoes, setPublicacoes] = useState([]);
  const [tarefas, setTarefas] = useState([]);
  const [compromissos, setCompromissos] = useState([]);
  const [erro, setErro] = useState("");
  const [edicao, setEdicao] = useState(null);

  const semanas = useMemo(() => semanasDoMes(ano, mes), [ano, mes]);
  const de = semanas[0][0].iso;
  const ate = semanas.at(-1).at(-1).iso;

  const carregar = useCallback(async () => {
    try {
      const opcional = (consulta) => consulta.catch(() => []);
      const [p, t, c] = await Promise.all([opcional(api.get("/api/publicacoes?pendentes=1")), opcional(api.get("/api/tarefas")), opcional(api.get(`/api/compromissos?de=${de}&ate=${ate}`))]);
      setPublicacoes(p ?? []);
      setTarefas(t ?? []);
      setCompromissos(c ?? []);
      setErro("");
    } catch (falha) {
      setErro(falha.message);
    }
  }, [de, ate]);

  useEffect(() => {
    carregar();
  }, [carregar]);

  const eventosPorDia = useMemo(() => {
    const mapa = new Map();
    const incluir = (e) => e.data && e.data >= de && e.data <= ate && mapa.set(e.data, [...(mapa.get(e.data) ?? []), e]);
    for (const p of publicacoes) {
      if (p.prazo) incluir({ chave: `prazo-${p.id}`, data: p.prazo.prazoFinal, tipo: "prazo", titulo: p.prazo.acao, detalhe: p.numeroCnj ? `Processo ${formatarNumeroCnj(p.numeroCnj)}` : "" });
    }
    for (const t of tarefas) {
      if (t.prazo && t.status !== STATUS_CONCLUIDA) incluir({ chave: `tarefa-${t.id}`, data: String(t.prazo).slice(0, 10), tipo: "tarefa", titulo: t.titulo, detalhe: "" });
    }
    for (const c of compromissos) {
      incluir({ chave: `compromisso-${c.id}`, data: String(c.data).slice(0, 10), hora: c.hora, tipo: c.tipo, titulo: c.titulo, local: c.local, detalhe: [c.numeroCnj && `Processo ${formatarNumeroCnj(c.numeroCnj)}`, c.observacoes].filter(Boolean).join(" · "), compromisso: c });
    }
    for (const lista of mapa.values()) lista.sort((a, b) => (a.hora ?? "99:99").localeCompare(b.hora ?? "99:99"));
    return mapa;
  }, [publicacoes, tarefas, compromissos, de, ate]);

  const mudarMes = (delta) => {
    const data = new Date(ano, mes + delta, 1);
    setAno(data.getFullYear());
    setMes(data.getMonth());
  };

  const exportar = () => {
    const eventos = [...eventosPorDia.values()].flat().filter((e) => e.data.startsWith(`${ano}-${String(mes + 1).padStart(2, "0")}`));
    salvarArquivo(new Blob([gerarIcs(eventos)], { type: "text/calendar;charset=utf-8" }), `calendario-${ano}-${String(mes + 1).padStart(2, "0")}.ics`);
  };

  const salvar = async () => {
    try {
      const corpo = { ...edicao, numeroCnj: edicao.numeroCnj };
      if (edicao.id) await api.put(`/api/compromissos/${edicao.id}`, corpo);
      else await api.post("/api/compromissos", corpo);
      setEdicao(null);
      carregar();
    } catch (falha) {
      setEdicao((atual) => ({ ...atual, erro: falha.message }));
    }
  };

  const excluir = async (id) => {
    try {
      await api.del(`/api/compromissos/${id}`);
      carregar();
    } catch (falha) {
      setErro(falha.message);
    }
  };

  const doDia = eventosPorDia.get(selecionado) ?? [];
  const campo = (chave) => (e) => setEdicao((atual) => ({ ...atual, [chave]: e.target.value }));

  return (
    <>
      <div className="topo">
        <h1>Calendário</h1>
        <div className="acoes">
          <button type="button" className="btn" onClick={() => setEdicao(compromissoVazio(selecionado))}>Novo compromisso</button>
          <button type="button" className="btn sec" onClick={exportar}>Exportar .ics (Google Agenda)</button>
        </div>
      </div>
      {erro && <p className="erros" role="alert">{erro}</p>}

      <div className="calendario-navegacao">
        <button type="button" className="btn sec pequeno" onClick={() => mudarMes(-1)} aria-label="Mês anterior">‹</button>
        <strong>{NOMES_DOS_MESES[mes]} de {ano}</strong>
        <button type="button" className="btn sec pequeno" onClick={() => mudarMes(1)} aria-label="Próximo mês">›</button>
        <button type="button" className="btn sec pequeno" onClick={() => { setAno(Number(hoje.slice(0, 4))); setMes(Number(hoje.slice(5, 7)) - 1); setSelecionado(hoje); }}>Hoje</button>
        <span className="legenda-do-calendario">
          {["prazo", "tarefa", "audiencia", "diligencia"].map((t) => <span key={t} className={`evento-do-calendario ${t}`}>{ROTULOS_DE_EVENTO[t]}</span>)}
        </span>
      </div>

      <div className="grade-do-calendario" role="grid">
        {DIAS_DA_SEMANA.map((d) => <div key={d} className="cabecalho-do-calendario">{d}</div>)}
        {semanas.flat().map((dia) => {
          const eventos = eventosPorDia.get(dia.iso) ?? [];
          return (
            <button type="button" key={dia.iso} className={`dia-do-calendario${dia.doMes ? "" : " fora"}${dia.iso === hoje ? " hoje" : ""}${dia.iso === selecionado ? " selecionado" : ""}`} onClick={() => setSelecionado(dia.iso)}>
              <span className="numero-do-dia">{dia.dia}</span>
              {eventos.slice(0, MAXIMO_POR_DIA).map((e) => <span key={e.chave} className={`evento-do-calendario ${e.tipo}`}>{e.hora ? `${e.hora} ` : ""}{e.titulo}</span>)}
              {eventos.length > MAXIMO_POR_DIA && <span className="mais-eventos">+{eventos.length - MAXIMO_POR_DIA}</span>}
            </button>
          );
        })}
      </div>

      <section className="agenda-do-dia">
        <h2>{formatarData(selecionado)}</h2>
        {!doDia.length && <p className="vazio">Nada marcado para este dia.</p>}
        {doDia.map((e) => (
          <div key={e.chave} className="item-da-agenda">
            <div>
              <span className={`evento-do-calendario ${e.tipo}`}>{ROTULOS_DE_EVENTO[e.tipo]}</span> <strong>{e.hora ? `${e.hora} · ` : ""}{e.titulo}</strong>
              {e.local && <div className="prazo">Local: {e.local}</div>}
              {e.detalhe && <div className="prazo">{e.detalhe}</div>}
            </div>
            <div className="acoes">
              <a className="btn sec pequeno" href={linkDoGoogleAgenda(e)} target="_blank" rel="noopener noreferrer">Google Agenda</a>
              {e.compromisso && <button type="button" className="btn sec pequeno" onClick={() => setEdicao({ ...e.compromisso, hora: e.compromisso.hora ?? "", local: e.compromisso.local ?? "", numeroCnj: e.compromisso.numeroCnj ?? "", observacoes: e.compromisso.observacoes ?? "", data: String(e.compromisso.data).slice(0, 10) })}>Editar</button>}
              {e.compromisso && <button type="button" className="btn sec pequeno" onClick={() => excluir(e.compromisso.id)}>Excluir</button>}
            </div>
          </div>
        ))}
      </section>

      {edicao && (
        <Janela
          titulo={edicao.id ? "Editar compromisso" : "Novo compromisso"}
          aoFechar={() => setEdicao(null)}
          aoEnviar={salvar}
          erroDoServidor={edicao.erro}
          acoes={
            <>
              <button type="submit" className="btn">Salvar</button>
              <button type="button" className="btn sec" onClick={() => setEdicao(null)}>Cancelar</button>
            </>
          }
        >
          <label>Título *<input value={edicao.titulo} onChange={campo("titulo")} /></label>
          <label>Tipo
            <select value={edicao.tipo} onChange={campo("tipo")}>
              {["audiencia", "diligencia", "reuniao", "outro"].map((t) => <option key={t} value={t}>{ROTULOS_DE_EVENTO[t]}</option>)}
            </select>
          </label>
          <div className="campos-do-modelo">
            <label>Data *<input type="date" value={edicao.data} onChange={campo("data")} /></label>
            <label>Hora<input type="time" value={edicao.hora} onChange={campo("hora")} /></label>
          </div>
          <label>Local<input value={edicao.local} onChange={campo("local")} /></label>
          <label>Número do processo (opcional)<input value={edicao.numeroCnj} onChange={campo("numeroCnj")} /></label>
          <label>Observações<textarea rows={2} value={edicao.observacoes} onChange={campo("observacoes")} /></label>
        </Janela>
      )}
    </>
  );
}
