import { useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useLocation, useNavigate } from "react-router-dom";
import { useFecharAoClicarFora } from "../hooks/useFecharAoClicarFora.js";
import { useNotificacoes } from "../hooks/useNotificacoes.js";
import { formatarDiaLocal } from "../utils/datas.js";
import { textoDaNotificacao } from "../utils/protocolos.js";
import Icone from "./Icone.jsx";

export default function Notificacoes({ recolhido }) {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { naoLidas, itens, marcarComoLida, marcarTodasComoLidas } = useNotificacoes(pathname);
  const [aberto, setAberto] = useState(false);
  const botao = useRef(null);
  const painel = useRef(null);

  useFecharAoClicarFora({ ativo: aberto, painel, ignorar: botao, aoFechar: () => setAberto(false) });

  const abrir = (notificacao) => {
    setAberto(false);
    marcarComoLida(notificacao);
    navigate(`/processos/${notificacao.processoId}`);
  };

  const hoje = formatarDiaLocal();

  return (
    <>
      <button ref={botao} type="button" className="sino" onClick={() => setAberto(!aberto)} aria-expanded={aberto} aria-label={`Notificações: ${naoLidas} não lidas`} title="Notificações">
        <Icone nome="sino" />
        {naoLidas > 0 && <span className="contador">{naoLidas > 99 ? "99+" : naoLidas}</span>}
      </button>
      {aberto &&
        createPortal(
          <div ref={painel} className={`painel-notif${recolhido ? " recolhido" : ""}`} role="dialog" aria-label="Notificações">
            <div className="painel-notif-topo">
              <strong>Notificações</strong>
              {naoLidas > 0 && <button type="button" onClick={marcarTodasComoLidas}>Marcar todas como lidas</button>}
            </div>
            {itens.length === 0 ? (
              <p className="vazio">Nenhuma notificação.</p>
            ) : (
              <ul>
                {itens.map((n) => (
                  <li key={n.id}>
                    <button type="button" className={n.lida ? "lida" : ""} onClick={() => abrir(n)}>
                      <strong>{textoDaNotificacao(n.prazo, hoje)}</strong>
                      <span>{n.numero} · {n.titulo}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>,
          document.body
        )}
    </>
  );
}
