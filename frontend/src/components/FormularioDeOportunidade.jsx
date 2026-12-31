import { useState } from "react";
import { Link } from "react-router-dom";
import { camposDaOportunidade, ETAPAS, oportunidadeVazia, paraEnvioDeOportunidade, validarFormularioDeOportunidade } from "../utils/crm.js";
import Janela from "./Janela.jsx";

export default function FormularioDeOportunidade({ oportunidade, etapaInicial, clientes, areas, aoSalvar, aoExcluir, erroDoServidor, aoFechar }) {
  const [campos, setCampos] = useState(() => (oportunidade ? camposDaOportunidade(oportunidade) : oportunidadeVazia(etapaInicial)));
  const [erros, setErros] = useState([]);
  const alterar = (campo) => (e) => setCampos({ ...campos, [campo]: e.target.value });

  const enviar = async () => {
    const encontrados = validarFormularioDeOportunidade(campos);
    setErros(encontrados);
    if (!encontrados.length && (await aoSalvar(paraEnvioDeOportunidade(campos)))) aoFechar();
  };

  return (
    <Janela
      titulo={oportunidade ? "Editar oportunidade" : "Nova oportunidade"}
      aoFechar={aoFechar}
      aoEnviar={enviar}
      erroDoServidor={erroDoServidor}
      erros={erros}
      acoes={
        <>
          <button className="btn" type="submit">Salvar</button>
          <button className="btn sec" type="button" onClick={aoFechar}>Cancelar</button>
          {oportunidade && <button className="btn perigo" type="button" onClick={() => aoExcluir(oportunidade)}>Excluir</button>}
        </>
      }
    >
      <label>Cliente *
        <select value={campos.clienteId} onChange={alterar("clienteId")}>
          <option value="">Selecione</option>
          {clientes.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
        </select>
      </label>
      {!clientes.length && <p className="dica">Nenhum cliente cadastrado. <Link to="/clientes">Cadastre o cliente primeiro.</Link></p>}
      <label>Título *<input autoFocus placeholder="Ex.: Aposentadoria por idade" value={campos.titulo} onChange={alterar("titulo")} /></label>
      <label>Área de atuação *
        <select value={campos.area} onChange={alterar("area")}>
          <option value="">Selecione</option>
          {areas.map((area) => <option key={area}>{area}</option>)}
        </select>
      </label>
      <label>Etapa do funil
        <select value={campos.etapa} onChange={alterar("etapa")}>
          {ETAPAS.map((e) => <option key={e.valor} value={e.valor}>{e.titulo}</option>)}
        </select>
      </label>
      <label>Origem<input placeholder="Indicação, WhatsApp, site..." value={campos.origem} onChange={alterar("origem")} /></label>
      <label>Valor estimado (R$)<input inputMode="decimal" placeholder="0,00" value={campos.valorEstimado} onChange={alterar("valorEstimado")} /></label>
      <label>Advogado responsável<input value={campos.responsavel} onChange={alterar("responsavel")} /></label>
      <label>Observações<textarea rows="3" value={campos.observacoes} onChange={alterar("observacoes")} /></label>
    </Janela>
  );
}
