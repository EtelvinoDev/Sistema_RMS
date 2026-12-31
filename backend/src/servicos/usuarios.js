import bcrypt from "bcryptjs";
import { ErroDeConflito, ErroDeValidacao, ErroNaoEncontrado } from "../compartilhado/erros.js";
import { normalizarEdicaoDeUsuario, normalizarNovoUsuario, PAPEIS, SEGMENTOS, validarEdicaoDeUsuario, validarNovoUsuario, validarSenha } from "../dominio/usuario.js";

const CUSTO_DO_HASH = 10;

const semSenha = ({ senhaHash: _senhaHash, ...usuario }) => usuario;

export const criarServicoDeUsuarios = ({ repos, transacao, relogio, sessoes, gerarHash = (senha) => bcrypt.hash(senha, CUSTO_DO_HASH) }) => {
  const exigirUsuario = async (id) => {
    const usuario = await repos.usuarios.buscarPorId(id);
    if (!usuario) throw new ErroNaoEncontrado("Usuário não encontrado.");
    return usuario;
  };

  const eAdministradorAtivo = (u) => u.papel === PAPEIS.ADMINISTRADOR && u.ativo;

  const garantirAdministradorRestante = async (alvo) => {
    if (eAdministradorAtivo(alvo) && (await repos.usuarios.contarAdministradoresAtivos(alvo.id)) === 0) throw new ErroDeConflito("O sistema precisa ter pelo menos um administrador ativo.");
  };

  return {
    opcoes: () => ({ segmentos: SEGMENTOS, papeis: Object.values(PAPEIS) }),

    async listar() {
      return (await repos.usuarios.listar()).map(semSenha);
    },

    async criar(entrada) {
      const novo = normalizarNovoUsuario(entrada);
      const erros = validarNovoUsuario(novo);
      if (!erros.length && (await repos.usuarios.existeLogin(novo.login))) throw new ErroDeConflito("Já existe um usuário com este nome.");
      if (erros.length) throw new ErroDeValidacao(erros);
      const senhaHash = await gerarHash(novo.senha);
      return transacao(async (r) => {
        const id = await r.usuarios.inserir({ login: novo.login, senhaHash, papel: novo.papel, ativo: novo.ativo }, relogio.agora());
        await r.usuarios.substituirSegmentos(id, novo.segmentos);
        return id;
      });
    },

    async editar(id, entrada, login) {
      const alvo = await exigirUsuario(id);
      const edicao = normalizarEdicaoDeUsuario(entrada);
      const erros = validarEdicaoDeUsuario(edicao);
      if (erros.length) throw new ErroDeValidacao(erros);
      const mudaPapelOuSituacao = edicao.papel !== alvo.papel || edicao.ativo !== alvo.ativo;
      if (alvo.login === login && mudaPapelOuSituacao) throw new ErroDeConflito("Você não pode alterar o próprio papel nem desativar a própria conta.");
      if (!(edicao.papel === PAPEIS.ADMINISTRADOR && edicao.ativo)) await garantirAdministradorRestante(alvo);
      await transacao(async (r) => {
        await r.usuarios.atualizar(id, { papel: edicao.papel, ativo: edicao.ativo });
        await r.usuarios.substituirSegmentos(id, edicao.segmentos);
      });
      return id;
    },

    async redefinirSenha(id, senha) {
      const alvo = await exigirUsuario(id);
      const erro = validarSenha(senha);
      if (erro) throw new ErroDeValidacao([erro]);
      await repos.usuarios.definirSenha(id, await gerarHash(String(senha)));
      sessoes.removerDoUsuario(alvo.login);
    },

    async excluir(id, login) {
      const alvo = await exigirUsuario(id);
      if (alvo.login === login) throw new ErroDeConflito("Você não pode excluir a própria conta.");
      await garantirAdministradorRestante(alvo);
      await repos.usuarios.excluir(id);
      sessoes.removerDoUsuario(alvo.login);
    },
  };
};
