import { Link } from "react-router-dom";
import { despesaVazia } from "../utils/financeiroInicial.js";
import { formatarMoeda } from "../utils/dinheiro.js";

export default function PainelFinanceiroInicial({ valorContratado, aoMudarValor, despesas, aoMudarDespesas, categorias, existente }) {
  const alterar = (indice, campo) => (e) => aoMudarDespesas(despesas.map((d, i) => (i === indice ? { ...d, [campo]: e.target.value } : d)));
  const remover = (indice) => aoMudarDespesas(despesas.filter((_, i) => i !== indice));

  return (
    <aside className="painel-financeiro-inicial" aria-label="Financeiro do protocolo">
      <h2>Financeiro</h2>
      <p className="dica">Opcional: preencha agora ou deixe em branco e lance depois pela tela Financeiro.</p>
      <label>Valor contratado (R$)
        <input inputMode="decimal" placeholder="ex.: 5.000,00" value={valorContratado} onChange={(e) => aoMudarValor(e.target.value)} />
      </label>

      {existente && (
        <p className="prazo">
          Já lançado: {existente.quantidade} despesa(s), {formatarMoeda(existente.total)}. <Link to={`/financeiro/${existente.id}`}>Ver financeiro</Link>
        </p>
      )}

      <h3>Despesas iniciais</h3>
      {despesas.length === 0 && <p className="vazio">Nenhuma despesa a lançar agora.</p>}
      {despesas.map((d, i) => (
        <fieldset key={i} className="despesa-inicial">
          <legend>Despesa {i + 1}</legend>
          <label>Descrição<input value={d.descricao} onChange={alterar(i, "descricao")} /></label>
          <label>Categoria
            <select value={d.categoria} onChange={alterar(i, "categoria")}>
              <option value="">Escolha...</option>
              {categorias.map((c) => <option key={c}>{c}</option>)}
            </select>
          </label>
          <div className="duas-colunas">
            <label>Valor (R$)<input inputMode="decimal" value={d.valor} onChange={alterar(i, "valor")} /></label>
            <label>Data<input type="date" value={d.data} onChange={alterar(i, "data")} /></label>
          </div>
          <label>Situação
            <select value={d.situacao} onChange={alterar(i, "situacao")}><option value="pendente">Pendente</option><option value="paga">Paga</option></select>
          </label>
          <button type="button" className="link-botao" onClick={() => remover(i)}>Remover</button>
        </fieldset>
      ))}
      <button type="button" className="btn sec pequeno" onClick={() => aoMudarDespesas([...despesas, despesaVazia()])}>+ Adicionar despesa</button>
    </aside>
  );
}
