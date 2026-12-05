import bcrypt from "bcryptjs";
import { ErroNaoAutorizado } from "../compartilhado/erros.js";

/** Hash descartável: garante que usuário inexistente gaste o mesmo tempo que senha errada. */
const HASH_FALSO = bcrypt.hashSync("senha-inexistente", 10);

export const criarServicoDeAutenticacao = ({ repos, sessoes, limitador, compararSenha = bcrypt.compare }) => ({
  /** @returns {Promise<{token: string, usuario: string}>} */
  async entrar({ usuario = "", senha = "", origem = "" }) {
    const login = String(usuario);
    const chave = `${origem}|${login.toLowerCase()}`;
    limitador.exigirLivre(chave);

    const cadastrado = await repos.usuarios.buscarPorLogin(login);
    const senhaConfere = await compararSenha(String(senha), cadastrado?.senhaHash ?? HASH_FALSO);
    if (!cadastrado || !senhaConfere) {
      limitador.registrarFalha(chave);
      throw new ErroNaoAutorizado("Usuário ou senha inválidos.");
    }

    limitador.zerar(chave);
    return { token: sessoes.criar(cadastrado.login), usuario: cadastrado.login };
  },

  sair: (token) => sessoes.remover(token),

  usuarioDaSessao: (token) => sessoes.obter(token)?.usuario ?? null,
});
