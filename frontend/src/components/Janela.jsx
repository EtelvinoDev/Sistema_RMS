import { useEffect } from "react";

export default function Janela({ titulo, aoFechar, aoEnviar, larga = false, erroDoServidor, erros = [], acoes, children }) {
  useEffect(() => {
    const aoApertarEsc = (e) => e.key === "Escape" && aoFechar();
    document.addEventListener("keydown", aoApertarEsc);
    return () => document.removeEventListener("keydown", aoApertarEsc);
  }, [aoFechar]);

  const enviar = (e) => {
    e.preventDefault();
    aoEnviar?.(e);
  };

  return (
    <div className="janela-fundo" onMouseDown={(e) => e.target === e.currentTarget && aoFechar()}>
      <form className={`janela${larga ? " janela-larga" : ""}`} role="dialog" aria-modal="true" aria-label={titulo} onSubmit={enviar} noValidate>
        <h2>{titulo}</h2>
        {erroDoServidor && <p className="erros" role="alert">{erroDoServidor}</p>}
        {erros.length > 0 && <ul className="erros">{erros.map((erro) => <li key={erro}>{erro}</li>)}</ul>}
        {children}
        <div className="acoes janela-acoes">{acoes}</div>
      </form>
    </div>
  );
}
