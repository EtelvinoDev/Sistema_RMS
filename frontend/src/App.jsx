import { Suspense, lazy } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import Layout from "./components/Layout.jsx";
import RotaDeSegmento from "./components/RotaDeSegmento.jsx";
import Login from "./pages/Login.jsx";
import SemAcesso from "./pages/SemAcesso.jsx";
import { ProtocolosProvider } from "./services/protocolos.jsx";
import "./styles/App.css";

const Inicio = lazy(() => import("./pages/Inicio.jsx"));
const Processo = lazy(() => import("./pages/Processo.jsx"));
const ProtocoloForm = lazy(() => import("./pages/ProtocoloForm.jsx"));
const Clientes = lazy(() => import("./pages/Clientes.jsx"));
const Financeiro = lazy(() => import("./pages/Financeiro.jsx"));
const FinanceiroDoProcesso = lazy(() => import("./pages/FinanceiroDoProcesso.jsx"));
const Funil = lazy(() => import("./pages/Funil.jsx"));
const Monitoramento = lazy(() => import("./pages/Monitoramento.jsx"));
const Publicacoes = lazy(() => import("./pages/Publicacoes.jsx"));
const Processos = lazy(() => import("./pages/Processos.jsx"));
const Calendario = lazy(() => import("./pages/Calendario.jsx"));
const Prazos = lazy(() => import("./pages/Prazos.jsx"));
const Whatsapp = lazy(() => import("./pages/Whatsapp.jsx"));
const Usuarios = lazy(() => import("./pages/Usuarios.jsx"));
const Tarefas = lazy(() => import("./pages/Tarefas.jsx"));

function App() {
    return (
        <ProtocolosProvider>
            <Suspense fallback={<p className="vazio">Carregando...</p>}>
                <Routes>
                <Route path="/login" element={<div className="pagina"><main className="conteudo"><Login /></main></div>} />
                <Route element={<Layout />}>
                    <Route path="/inicio" element={<RotaDeSegmento segmento="protocolos"><Inicio /></RotaDeSegmento>} />
                    <Route path="/processos" element={<RotaDeSegmento segmento="protocolos"><Processos /></RotaDeSegmento>} />
                    <Route path="/processos/novo" element={<RotaDeSegmento segmento="protocolos"><ProtocoloForm key="novo" /></RotaDeSegmento>} />
                    <Route path="/processos/:id" element={<RotaDeSegmento segmento="protocolos"><Processo /></RotaDeSegmento>} />
                    <Route path="/processos/:id/editar" element={<RotaDeSegmento segmento="protocolos"><ProtocoloForm key="editar" /></RotaDeSegmento>} />
                    <Route path="/tarefas" element={<RotaDeSegmento segmento="tarefas"><Tarefas /></RotaDeSegmento>} />
                    <Route path="/clientes" element={<RotaDeSegmento segmento="clientes"><Clientes /></RotaDeSegmento>} />
                    <Route path="/funil" element={<RotaDeSegmento segmento="funil"><Funil /></RotaDeSegmento>} />
                    <Route path="/monitoramento" element={<RotaDeSegmento segmento="monitoramento"><Monitoramento /></RotaDeSegmento>} />
                    <Route path="/publicacoes" element={<RotaDeSegmento segmento="publicacoes"><Publicacoes /></RotaDeSegmento>} />
                    <Route path="/prazos" element={<RotaDeSegmento segmento="publicacoes"><Prazos /></RotaDeSegmento>} />
                    <Route path="/whatsapp" element={<RotaDeSegmento segmento="whatsapp"><Whatsapp /></RotaDeSegmento>} />
                    <Route path="/calendario" element={<RotaDeSegmento segmento="agenda"><Calendario /></RotaDeSegmento>} />
                    <Route path="/financeiro" element={<RotaDeSegmento segmento="financeiro"><Financeiro /></RotaDeSegmento>} />
                    <Route path="/financeiro/:id" element={<RotaDeSegmento segmento="financeiro"><FinanceiroDoProcesso /></RotaDeSegmento>} />
                    <Route path="/usuarios" element={<RotaDeSegmento administrador><Usuarios /></RotaDeSegmento>} />
                    <Route path="/sem-acesso" element={<SemAcesso />} />
                </Route>
                <Route path="*" element={<Navigate to="/inicio" replace />} />
            </Routes>
                </Suspense>
        </ProtocolosProvider>
    );
}

export default App;
