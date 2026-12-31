import { useState } from "react";
import { advogadoVazio, camposDoAdvogado, UFS, validarFormularioDeAdvogado } from "../utils/publicacoes.js";
import Janela from "./Janela.jsx";

export default function FormularioDeAdvogado({ advogado, aoSalvar, aoExcluir, erroDoServidor, aoFechar }) {
  const [campos, setCampos] = useState(() => (advogado ? camposDoAdvogado(advogado) : advogadoVazio()));
  const [erros, setErros] = useState([]);
  const alterar = (campo) => (e) => setCampos({ ...campos, [campo]: e.target.value });

  const enviar = async () => {
    const encontrados = validarFormularioDeAdvogado(campos);
    setErros(encontrados);
    if (!encontrados.length && (await aoSalvar(campos))) aoFechar();
  };

  return (
    <Janela
      titulo={advogado ? "Editar advogado monitorado" : "Monitorar OAB"}
      aoFechar={aoFechar}
      aoEnviar={enviar}
      erroDoServidor={erroDoServidor}
      erros={erros}
      acoes={
        <>
          <button className="btn" type="submit">Salvar</button>
          <button className="btn sec" type="button" onClick={aoFechar}>Cancelar</button>
          {advogado && <button className="btn perigo" type="button" onClick={() => aoExcluir(advogado)}>Excluir</button>}
        </>
      }
    >
      <label>Nome do advogado *<input autoFocus value={campos.nome} onChange={alterar("nome")} /></label>
      <label>Número da OAB *<input inputMode="numeric" placeholder="12345 (ou 12345A para suplementar)" value={campos.numeroOab} onChange={alterar("numeroOab")} /></label>
      <label>UF da OAB *
        <select value={campos.ufOab} onChange={alterar("ufOab")}>
          <option value="">Selecione</option>
          {UFS.map((uf) => <option key={uf}>{uf}</option>)}
        </select>
      </label>
      <label className="rotulo-em-linha">
        <input type="checkbox" checked={campos.ativo} onChange={(e) => setCampos({ ...campos, ativo: e.target.checked })} />
        Monitoramento ativo
      </label>
      {!advogado && <p className="dica">Na primeira consulta o sistema busca as publicações dos últimos 7 dias. Tudo que chegar fica pendente de revisão e gera uma tarefa por processo.</p>}
    </Janela>
  );
}
