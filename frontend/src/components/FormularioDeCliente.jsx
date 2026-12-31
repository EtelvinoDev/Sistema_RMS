import { useState } from "react";
import { camposDoCliente, clienteVazio, validarFormularioDeCliente } from "../utils/crm.js";
import Janela from "./Janela.jsx";

export default function FormularioDeCliente({ cliente, aoSalvar, aoExcluir, erroDoServidor, aoFechar }) {
  const [campos, setCampos] = useState(() => (cliente ? camposDoCliente(cliente) : clienteVazio()));
  const [erros, setErros] = useState([]);
  const alterar = (campo) => (e) => setCampos({ ...campos, [campo]: e.target.value });
  const juridica = campos.tipo === "pessoa juridica";

  const enviar = async () => {
    const encontrados = validarFormularioDeCliente(campos);
    setErros(encontrados);
    if (!encontrados.length && (await aoSalvar(campos))) aoFechar();
  };

  return (
    <Janela
      titulo={cliente ? "Editar cliente" : "Novo cliente"}
      aoFechar={aoFechar}
      aoEnviar={enviar}
      erroDoServidor={erroDoServidor}
      erros={erros}
      acoes={
        <>
          <button className="btn" type="submit">Salvar</button>
          <button className="btn sec" type="button" onClick={aoFechar}>Cancelar</button>
          {cliente && <button className="btn perigo" type="button" onClick={() => aoExcluir(cliente)}>Excluir</button>}
        </>
      }
    >
      <label>Tipo
        <select value={campos.tipo} onChange={alterar("tipo")}>
          <option value="pessoa fisica">Pessoa física</option>
          <option value="pessoa juridica">Pessoa jurídica</option>
        </select>
      </label>
      <label>{juridica ? "Razão social *" : "Nome *"}<input autoFocus value={campos.nome} onChange={alterar("nome")} /></label>
      <label>{juridica ? "CNPJ" : "CPF"}<input inputMode="numeric" value={campos.documento} onChange={alterar("documento")} /></label>
      <label>Telefone / WhatsApp<input inputMode="tel" placeholder="(83) 99999-0000" value={campos.telefone} onChange={alterar("telefone")} /></label>
      <label>E-mail<input type="email" value={campos.email} onChange={alterar("email")} /></label>
      <label>Observações<textarea rows="3" value={campos.observacoes} onChange={alterar("observacoes")} /></label>
    </Janela>
  );
}
