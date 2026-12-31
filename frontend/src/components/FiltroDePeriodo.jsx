import { periodoRapido, validarPeriodo } from "../utils/financeiro.js";

export default function FiltroDePeriodo({ periodo, aoMudar }) {
  const erro = validarPeriodo(periodo);
  const alterar = (campo) => (e) => aoMudar({ ...periodo, [campo]: e.target.value });

  return (
    <div className="filtro-periodo">
      <label>De<input type="date" value={periodo.de} onChange={alterar("de")} /></label>
      <label>Até<input type="date" value={periodo.ate} onChange={alterar("ate")} /></label>
      <div className="atalhos">
        <button type="button" className="btn sec" onClick={() => aoMudar(periodoRapido("mes"))}>Este mês</button>
        <button type="button" className="btn sec" onClick={() => aoMudar(periodoRapido("ano"))}>Este ano</button>
        <button type="button" className="btn sec" onClick={() => aoMudar(periodoRapido("tudo"))}>Todo o período</button>
      </div>
      {erro && <p className="erros" role="alert">{erro}</p>}
    </div>
  );
}
