import { useEffect } from "react";

/** Fecha um painel ao clicar fora dele (e dos elementos `ignorar`) ou ao apertar Esc. */
export function useFecharAoClicarFora({ ativo, painel, ignorar, aoFechar }) {
  useEffect(() => {
    if (!ativo) return undefined;
    const fora = (e) => {
      if (!painel.current?.contains(e.target) && !ignorar.current?.contains(e.target)) aoFechar();
    };
    const esc = (e) => e.key === "Escape" && aoFechar();
    document.addEventListener("mousedown", fora);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", fora);
      document.removeEventListener("keydown", esc);
    };
  }, [ativo, painel, ignorar, aoFechar]);
}
