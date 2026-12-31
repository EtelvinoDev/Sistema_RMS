import { useState } from "react";
import { alternarSegmento, camposDoUsuario, paraEnvioDeUsuario, usuarioVazio, validarFormularioDeUsuario } from "../utils/usuarios.js";
import Janela from "./Janela.jsx";

export default function FormularioDeUsuario({ usuario, segmentos, ehVoce, aoSalvar, aoRedefinirSenha, aoExcluir, erroDoServidor, aoFechar }) {
  const novo = !usuario;
  const [campos, setCampos] = useState(() => (usuario ? camposDoUsuario(usuario) : usuarioVazio()));
  const [erros, setErros] = useState([]);
  const alterar = (campo) => (e) => setCampos({ ...campos, [campo]: e.target.value });
  const administrador = campos.papel === "administrador";

  const enviar = async () => {
    const encontrados = validarFormularioDeUsuario(campos, { novo });
    setErros(encontrados);
    if (!encontrados.length && (await aoSalvar(paraEnvioDeUsuario(campos, { novo })))) aoFechar();
  };

  return (
    <Janela
      titulo={novo ? "Nova conta" : `Conta de ${usuario.login}`}
      aoFechar={aoFechar}
      aoEnviar={enviar}
      erroDoServidor={erroDoServidor}
      erros={erros}
      acoes={
        <>
          <button className="btn" type="submit">Salvar</button>
          <button className="btn sec" type="button" onClick={aoFechar}>Cancelar</button>
          {!novo && <button className="btn sec" type="button" onClick={() => aoRedefinirSenha(usuario)}>Redefinir senha</button>}
          {!novo && !ehVoce && <button className="btn perigo" type="button" onClick={() => aoExcluir(usuario)}>Excluir</button>}
        </>
      }
    >
      <label>Usuário *<input autoFocus={novo} value={campos.login} onChange={alterar("login")} disabled={!novo} autoComplete="off" /></label>
      {novo && <label>Senha * (mínimo de 8 caracteres)<input type="password" value={campos.senha} onChange={alterar("senha")} autoComplete="new-password" /></label>}
      <label>Papel
        <select value={campos.papel} onChange={alterar("papel")} disabled={ehVoce}>
          <option value="funcionario">Funcionário</option>
          <option value="administrador">Administrador</option>
        </select>
      </label>
      {ehVoce && <p className="dica">Você não pode alterar o próprio papel nem desativar a própria conta.</p>}
      <fieldset className="segmentos" disabled={administrador}>
        <legend>Segmentos liberados</legend>
        {administrador && <p className="dica">Administradores acessam todos os segmentos e a gestão de usuários.</p>}
        {segmentos.map((s) => (
          <label key={s.id} className="rotulo-em-linha">
            <input type="checkbox" checked={administrador || campos.segmentos.includes(s.id)} onChange={() => setCampos({ ...campos, segmentos: alternarSegmento(campos.segmentos, s.id) })} />
            {s.rotulo}
          </label>
        ))}
      </fieldset>
      <label className="rotulo-em-linha">
        <input type="checkbox" checked={campos.ativo} disabled={ehVoce} onChange={(e) => setCampos({ ...campos, ativo: e.target.checked })} />
        Conta ativa (desativada, a pessoa é desconectada e não consegue entrar)
      </label>
    </Janela>
  );
}
