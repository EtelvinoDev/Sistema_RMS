export const criarRepositorioDeUsuarios = (db) => ({
  async buscarPorLogin(login) {
    const [[u]] = await db.query("SELECT login, senha_hash FROM usuarios WHERE login = ?", [login]);
    return u ? { login: u.login, senhaHash: u.senha_hash } : null;
  },
});
