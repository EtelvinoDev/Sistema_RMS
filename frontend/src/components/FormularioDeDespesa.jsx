import { useEffect, useState } from "react";
import { interpretarValor } from "../utils/dinheiro.js";
import { camposDaDespesa, despesaVazia } from "../utils/financeiro.js";

const SITUACOES = Object.freeze([{ valor: "pendente", rotulo: "Pendente" }, { valor: "paga", rotulo: "Paga" }]);

const validar = (campos) => {
  const erros = [];
  if (!campos.descricao.trim()) erros.push("Informe a descrição da despesa.");
  if (!campos.categoria) erros.push("Escolha a categoria.");
  const valor = interpretarValor(campos.valor);
  if (valor === null || valor <= 0) erros.push("Informe um valor maior que zero (ex.: 1.234,56).");
  if (!campos.data) erros.push("Informe a data da despesa.");
  return erros;
};

export default function FormularioDeDespesa({ despesa, categorias, aoSalvar, aoFechar }) {
  const [campos, setCampos] = useState(() => (despesa ? camposDaDespesa(despesa) : despesaVazia()));
  const [erros, setErros] = useState([]);

  useEffect(() => {
    const aoApertarEsc = (e) => e.key === "Escape" && aoFechar();
    document.addEventListener("keydown", aoApertarEsc);
    return () => document.removeEventListener("keydown", aoApertarEsc);
  }, [aoFechar]);

  const alterar = (campo) => (e) => setCampos({ ...campos, [campo]: e.target.value });

  const enviar = async (e) => {
    e.preventDefault();
    const encontrados = validar(campos);
    setErros(encontrados);
    if (encontrados.length) return;
    const dados = { descricao: campos.descricao.trim(), categoria: campos.categoria, valor: interpretarValor(campos.valor), data: campos.data, situacao: campos.situacao };
    if (await aoSalvar(dados)) aoFechar();
  };

  const titulo = despesa ? "Editar despesa" : "Nova despesa";

  return (
    <div className="janela-fundo" onMouseDown={(e) => e.target === e.currentTarget && aoFechar()}>
      <form className="janela" role="dialog" aria-modal="true" aria-label={titulo} onSubmit={enviar} noValidate>
        <h2>{titulo}</h2>
        {erros.length > 0 && <ul className="erros">{erros.map((erro) => <li key={erro}>{erro}</li>)}</ul>}
        <label>Descrição *<input autoFocus value={campos.descricao} onChange={alterar("descricao")} /></label>
        <label>Categoria *
          <select value={campos.categoria} onChange={alterar("categoria")}>
            <option value="">Escolha...</option>
            {categorias.map((categoria) => <option key={categoria}>{categoria}</option>)}
          </select>
        </label>
        <label>Valor (R$) *<input inputMode="decimal" placeholder="0,00" value={campos.valor} onChange={alterar("valor")} /></label>
        <label>Data *<input type="date" value={campos.data} onChange={alterar("data")} /></label>
        <label>Situação
          <select value={campos.situacao} onChange={alterar("situacao")}>{SITUACOES.map(({ valor, rotulo }) => <option key={valor} value={valor}>{rotulo}</option>)}</select>
        </label>
        <div className="acoes janela-acoes">
          <button className="btn" type="submit">Salvar</button>
          <button className="btn sec" type="button" onClick={aoFechar}>Cancelar</button>
        </div>
      </form>
    </div>
  );
}
