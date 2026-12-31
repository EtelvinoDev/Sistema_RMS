import { useState } from "react";
import { validarNovaSenha } from "../utils/usuarios.js";
import Janela from "./Janela.jsx";

export default function FormularioDeSenha({ usuario, aoSalvar, erroDoServidor, aoFechar }) {
  const [senha, setSenha] = useState("");
  const [erros, setErros] = useState([]);

  const enviar = async () => {
    const encontrados = validarNovaSenha(senha);
    setErros(encontrados);
    if (!encontrados.length && (await aoSalvar(senha))) aoFechar();
  };

  return (
    <Janela
      titulo={`Redefinir a senha de ${usuario.login}`}
      aoFechar={aoFechar}
      aoEnviar={enviar}
      erroDoServidor={erroDoServidor}
      erros={erros}
      acoes={
        <>
          <button className="btn" type="submit">Salvar nova senha</button>
          <button className="btn sec" type="button" onClick={aoFechar}>Cancelar</button>
        </>
      }
    >
      <label>Nova senha * (mínimo de 8 caracteres)<input autoFocus type="password" value={senha} onChange={(e) => setSenha(e.target.value)} autoComplete="new-password" /></label>
      <p className="dica">Combine a senha com a pessoa por um canal seguro. Quem estiver logado com a senha antiga é desconectado agora.</p>
    </Janela>
  );
}
