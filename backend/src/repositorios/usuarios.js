const paraUsuario = (linha, segmentos = []) => ({
  id: linha.id,
  login: linha.login,
  senhaHash: linha.senha_hash,
  papel: linha.papel,
  ativo: Boolean(linha.ativo),
  criadoEm: linha.criado_em,
  segmentos,
});

export const criarRepositorioDeUsuarios = (db) => {
  const consultar = async (sql, parametros) => (await db.query(sql, parametros))[0];

  const segmentosDe = async (ids) => {
    if (!ids.length) return new Map();
    const porUsuario = new Map();
    for (const { usuario_id: id, segmento } of await consultar("SELECT usuario_id, segmento FROM usuario_segmentos WHERE usuario_id IN (?) ORDER BY segmento", [ids])) porUsuario.set(id, [...(porUsuario.get(id) ?? []), segmento]);
    return porUsuario;
  };

  const montar = async (linhas) => {
    const segmentos = await segmentosDe(linhas.map((l) => l.id));
    return linhas.map((l) => paraUsuario(l, segmentos.get(l.id) ?? []));
  };

  return {
    async buscarPorLogin(login) {
      const [usuario] = await montar(await consultar("SELECT * FROM usuarios WHERE login = ?", [login]));
      return usuario ?? null;
    },
    async buscarPorId(id) {
      const [usuario] = await montar(await consultar("SELECT * FROM usuarios WHERE id = ?", [id]));
      return usuario ?? null;
    },
    async listar() {
      return montar(await consultar("SELECT * FROM usuarios ORDER BY login"));
    },
    async existeLogin(login, ignorarId = 0) {
      return (await consultar("SELECT 1 FROM usuarios WHERE login = ? AND id <> ?", [login, ignorarId])).length > 0;
    },
    async contarAdministradoresAtivos(ignorarId = 0) {
      const [{ total }] = await consultar("SELECT COUNT(*) AS total FROM usuarios WHERE papel = 'administrador' AND ativo = 1 AND id <> ?", [ignorarId]);
      return Number(total);
    },
    async inserir({ login, senhaHash, papel, ativo }, agora) {
      const [resultado] = await db.query("INSERT INTO usuarios (login, senha_hash, papel, ativo, criado_em) VALUES (?, ?, ?, ?, ?)", [login, senhaHash, papel, ativo ? 1 : 0, agora]);
      return resultado.insertId;
    },
    async atualizar(id, { papel, ativo }) {
      await db.query("UPDATE usuarios SET papel = ?, ativo = ? WHERE id = ?", [papel, ativo ? 1 : 0, id]);
    },
    async substituirSegmentos(id, segmentos) {
      await db.query("DELETE FROM usuario_segmentos WHERE usuario_id = ?", [id]);
      if (segmentos.length) await db.query("INSERT INTO usuario_segmentos (usuario_id, segmento) VALUES ?", [segmentos.map((s) => [id, s])]);
    },
    async definirSenha(id, senhaHash) {
      await db.query("UPDATE usuarios SET senha_hash = ? WHERE id = ?", [senhaHash, id]);
    },
    async excluir(id) {
      return (await db.query("DELETE FROM usuarios WHERE id = ?", [id]))[0].affectedRows > 0;
    },
  };
};
