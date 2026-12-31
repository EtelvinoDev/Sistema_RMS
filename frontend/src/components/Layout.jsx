import { useEffect, useState } from "react";
import { NavLink, Navigate, Outlet, useLocation, useNavigate } from "react-router-dom";
import logo from "../assets/emblema-rms.png";
import { api } from "../services/api.js";
import { AcessoContexto } from "../services/acesso.js";
import { useProtocolos } from "../services/contexto.js";
import { encerrarSessao, haSessao } from "../services/sessao.js";
import { podeAcessar } from "../utils/acesso.js";
import "../styles/telas.css";
import AssistenteDeIA from "./AssistenteDeIA.jsx";
import Icone from "./Icone.jsx";
import Notificacoes from "./Notificacoes.jsx";

const SEGMENTOS_DAS_NOTIFICACOES = Object.freeze(["protocolos", "tarefas", "publicacoes"]);

const ITENS_DO_MENU = Object.freeze([
  { para: "/inicio", texto: "Página inicial", icone: "inicio", exato: false, segmento: "protocolos" },
  { para: "/processos", texto: "Processos", icone: "lista", exato: true, segmento: "protocolos" },
  { para: "/processos/novo", texto: "Novo protocolo", icone: "novo", exato: false, segmento: "protocolos" },
  { para: "/financeiro", texto: "Financeiro", icone: "moeda", exato: false, segmento: "financeiro" },
  { para: "/tarefas", texto: "Tarefas", icone: "tarefas", exato: false, segmento: "tarefas" },
  { para: "/clientes", texto: "Clientes", icone: "pessoas", exato: false, segmento: "clientes" },
  { para: "/funil", texto: "Funil de atendimento", icone: "funil", exato: false, segmento: "funil" },
  { para: "/monitoramento", texto: "Monitoramento", icone: "radar", exato: false, segmento: "monitoramento" },
  { para: "/publicacoes", texto: "Publicações", icone: "jornal", exato: false, segmento: "publicacoes" },
  { para: "/prazos", texto: "Painel de prazos", icone: "quadro", exato: false, segmento: "publicacoes" },
  { para: "/calendario", texto: "Calendário", icone: "calendario", exato: false, segmento: "agenda" },
  { para: "/whatsapp", texto: "WhatsApp", icone: "whatsapp", exato: false, segmento: "whatsapp" },
  { para: "/usuarios", texto: "Usuários", icone: "usuario", exato: false, administrador: true },
]);

export default function Layout() {
  const navigate = useNavigate();
  const { erro } = useProtocolos();
  const { pathname } = useLocation();
  const [aberto, setAberto] = useState(false);
  const [acesso, setAcesso] = useState(null);
  const [falhaDeAcesso, setFalhaDeAcesso] = useState("");

  useEffect(() => {
    if (!haSessao()) return undefined;
    let ativo = true;
    api
      .get("/api/sessao")
      .then((dados) => {
        if (!ativo) return;
        setAcesso(dados);
        setFalhaDeAcesso("");
      })
      .catch((e) => ativo && setFalhaDeAcesso(e.message));
    return () => {
      ativo = false;
    };
  }, [pathname]);

  if (!haSessao()) return <Navigate to="/login" replace />;

  const sair = async () => {
    await api.post("/api/logout").catch(() => {});
    encerrarSessao();
    navigate("/login");
  };

  return (
    <div className="app">
      <aside className={`menu${aberto ? "" : " recolhido"}`}>
        <div className="menu-topo">
          <button type="button" className="alternar" onClick={() => setAberto(!aberto)} aria-expanded={aberto} aria-label={aberto ? "Recolher menu" : "Expandir menu"}>
            <Icone nome="menu" />
          </button>
          {SEGMENTOS_DAS_NOTIFICACOES.some((s) => podeAcessar(acesso, s)) && <Notificacoes recolhido={!aberto} />}
        </div>
        <img src={logo} alt="Roseno, Morais & Sexto Advogados" />
        <nav>
          {ITENS_DO_MENU.filter((item) => (item.administrador ? acesso?.administrador : podeAcessar(acesso, item.segmento))).map(({ para, texto, icone, exato }) => (
            <NavLink key={para} to={para} end={exato} title={texto}>
              <Icone nome={icone} />
              <span>{texto}</span>
            </NavLink>
          ))}
        </nav>
        <button type="button" className="sair" onClick={sair} title="Sair">
          <Icone nome="sair" />
          <span>Sair</span>
        </button>
      </aside>
      <main className="principal">
        {erro && <p className="erros">{erro}</p>}
        {falhaDeAcesso && !acesso && <p className="erros" role="alert">Não foi possível carregar o seu acesso: {falhaDeAcesso}</p>}
        <AcessoContexto.Provider value={{ acesso }}>{acesso ? <Outlet /> : !falhaDeAcesso && <p className="vazio">Carregando...</p>}</AcessoContexto.Provider>
      </main>
      {podeAcessar(acesso, "assistente") && <AssistenteDeIA />}
    </div>
  );
}
