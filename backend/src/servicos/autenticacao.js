import bcrypt from "bcryptjs";
import { ErroNaoAutorizado } from "../compartilhado/erros.js";
import { acessoDoUsuario } from "../dominio/usuario.js";

const HASH_FALSO = bcrypt.hashSync("senha-inexistente", 10);

export const criarServicoDeAutenticacao = ({ repos, sessoes, limitador, compararSenha = bcrypt.compare }) => ({
  async entrar({ usuario = "", senha = "", origem = "" }) {
    const login = String(usuario);
    const chave = `${origem}|${login.toLowerCase()}`;
    limitador.exigirLivre(chave);

    const cadastrado = await repos.usuarios.buscarPorLogin(login);
    const senhaConfere = await compararSenha(String(senha), cadastrado?.senhaHash ?? HASH_FALSO);
    if (!cadastrado || !cadastrado.ativo || !senhaConfere) {
      limitador.registrarFalha(chave);
      throw new ErroNaoAutorizado("Usuário ou senha inválidos.");
    }

    limitador.zerar(chave);
    const acesso = acessoDoUsuario(cadastrado);
    return { token: sessoes.criar(cadastrado.login), usuario: cadastrado.login, papel: acesso.papel, segmentos: acesso.segmentos };
  },

  sair: (token) => sessoes.remover(token),

  usuarioDaSessao: (token) => sessoes.obter(token)?.usuario ?? null,

  async acessoDaSessao(token) {
    const login = sessoes.obter(token)?.usuario;
    if (!login) return null;
    const cadastrado = await repos.usuarios.buscarPorLogin(login);
    if (!cadastrado || !cadastrado.ativo) {
      sessoes.remover(token);
      return null;
    }
    return acessoDoUsuario(cadastrado);
  },
});
