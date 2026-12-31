import { useState } from "react";
import { camposDoMonitorado, monitoradoVazio, paraEnvioDeMonitorado, validarFormularioDeMonitorado } from "../utils/crm.js";
import Janela from "./Janela.jsx";

export default function FormularioDeMonitorado({ monitorado, clientes, protocolos, ocupado, aoSalvar, aoExcluir, erroDoServidor, aoFechar }) {
  const [campos, setCampos] = useState(() => (monitorado ? camposDoMonitorado(monitorado) : monitoradoVazio()));
  const [erros, setErros] = useState([]);
  const alterar = (campo) => (e) => setCampos({ ...campos, [campo]: e.target.value });

  const enviar = async () => {
    const encontrados = validarFormularioDeMonitorado(campos);
    setErros(encontrados);
    if (!encontrados.length && (await aoSalvar(paraEnvioDeMonitorado(campos)))) aoFechar();
  };

  return (
    <Janela
      titulo={monitorado ? "Editar processo monitorado" : "Monitorar processo"}
      aoFechar={aoFechar}
      aoEnviar={enviar}
      erroDoServidor={erroDoServidor}
      erros={erros}
      acoes={
        <>
          <button className="btn" type="submit" disabled={ocupado}>{ocupado ? "Consultando o DataJud..." : "Salvar"}</button>
          <button className="btn sec" type="button" onClick={aoFechar}>Cancelar</button>
          {monitorado && <button className="btn perigo" type="button" onClick={() => aoExcluir(monitorado)}>Excluir</button>}
        </>
      }
    >
      <label>Número do processo (CNJ) *
        <input autoFocus placeholder="0000000-00.0000.0.00.0000" value={campos.numeroCnj} onChange={alterar("numeroCnj")} disabled={Boolean(monitorado)} />
      </label>
      <label>Apelido<input placeholder="Ex.: Ação previdenciária da Maria" value={campos.apelido} onChange={alterar("apelido")} /></label>
      <label>Cliente
        <select value={campos.clienteId} onChange={alterar("clienteId")}>
          <option value="">Nenhum</option>
          {clientes.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
        </select>
      </label>
      <label>Protocolo do escritório
        <select value={campos.processoId} onChange={alterar("processoId")}>
          <option value="">Nenhum</option>
          {protocolos.map((p) => <option key={p.id} value={p.id}>{p.numero} · {p.titulo}</option>)}
        </select>
      </label>
      <label>Advogado responsável (recebe a tarefa de revisão)<input value={campos.responsavel} onChange={alterar("responsavel")} /></label>
      <label className="rotulo-em-linha">
        <input type="checkbox" checked={campos.ativo} onChange={(e) => setCampos({ ...campos, ativo: e.target.checked })} />
        Monitoramento ativo
      </label>
      {!monitorado && <p className="dica">Ao salvar, o histórico atual do processo é importado como já conhecido. Só as movimentações que surgirem depois geram tarefa de revisão.</p>}
    </Janela>
  );
}
