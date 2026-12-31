import { useState } from "react";
import FormularioDeSenha from "../components/FormularioDeSenha.jsx";
import FormularioDeUsuario from "../components/FormularioDeUsuario.jsx";
import { useUsuarios } from "../hooks/useUsuarios.js";
import { useTitulo } from "../hooks/useTitulo.js";
import { useAcesso } from "../services/acesso.js";
import { rotuloDoPapel } from "../utils/acesso.js";
import { formatarDataHora } from "../utils/formatar.js";
import { rotulosDosSegmentos } from "../utils/usuarios.js";
import "../styles/crm.css";

export default function Usuarios() {
  useTitulo("Usuários");
  const { acesso } = useAcesso();
  const u = useUsuarios();
  const [janela, setJanela] = useState(null);

  const abrir = (nova) => {
    u.limparErro();
    setJanela(nova);
  };
  const fechar = () => setJanela(null);

  const remover = async (usuario) => {
    if (window.confirm(`Excluir a conta de ${usuario.login}? A pessoa perde o acesso agora. O que ela já criou no sistema continua.`) && (await u.excluir(usuario.id))) fechar();
  };

  return (
    <>
      <div className="topo">
        <h1>Usuários</h1>
        <button type="button" className="btn" onClick={() => abrir({})}>Nova conta</button>
      </div>
      <p className="dica">Você cria as contas e escolhe, conta a conta, quais segmentos cada pessoa acessa. Pode alterar a qualquer momento: vale na próxima ação da pessoa, sem ela precisar sair e entrar.</p>
      {!janela && u.erro && <p className="erros">{u.erro}</p>}
      {u.carregando ? (
        <p className="vazio">Carregando...</p>
      ) : (
        <div className="tabela-rolagem">
          <table>
            <thead>
              <tr>{["Usuário", "Papel", "Segmentos liberados", "Situação", "Criada em", ""].map((titulo) => <th key={titulo}>{titulo}</th>)}</tr>
            </thead>
            <tbody>
              {u.usuarios.map((usuario) => {
                const rotulos = rotulosDosSegmentos(usuario, u.segmentos);
                return (
                  <tr key={usuario.id}>
                    <td><strong>{usuario.login}</strong>{usuario.login === acesso?.login && <span className="selo-area">você</span>}</td>
                    <td>{rotuloDoPapel(usuario.papel)}</td>
                    <td>{rotulos.length ? <span className="chips">{rotulos.map((r) => <span key={r} className="selo-area">{r}</span>)}</span> : <span className="prazo">Nenhum</span>}</td>
                    <td><span className={`situacao ${usuario.ativo ? "emdia" : "pausado"}`}>{usuario.ativo ? "Ativa" : "Desativada"}</span></td>
                    <td>{usuario.criadoEm ? formatarDataHora(usuario.criadoEm) : "—"}</td>
                    <td className="acoes">
                      <button type="button" className="btn sec pequeno" onClick={() => abrir({ usuario })}>Editar</button>
                      <button type="button" className="btn sec pequeno" onClick={() => abrir({ senhaDe: usuario })}>Senha</button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {janela && !janela.senhaDe && (
        <FormularioDeUsuario
          key={janela.usuario?.id ?? "nova"}
          usuario={janela.usuario}
          segmentos={u.segmentos}
          ehVoce={janela.usuario?.login === acesso?.login}
          aoSalvar={(dados) => (janela.usuario ? u.editar(janela.usuario.id, dados) : u.criar(dados))}
          aoRedefinirSenha={(usuario) => abrir({ senhaDe: usuario })}
          aoExcluir={remover}
          erroDoServidor={u.erro}
          aoFechar={fechar}
        />
      )}
      {janela?.senhaDe && <FormularioDeSenha key={janela.senhaDe.id} usuario={janela.senhaDe} aoSalvar={(senha) => u.redefinirSenha(janela.senhaDe.id, senha)} erroDoServidor={u.erro} aoFechar={fechar} />}
    </>
  );
}
