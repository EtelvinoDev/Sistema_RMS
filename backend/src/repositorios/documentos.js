export const criarRepositorioDeDocumentos = (db) => {
  const consultar = async (sql, parametros) => (await db.query(sql, parametros))[0];

  return {
    async listarPorProcesso(processoId) {
      const linhas = await consultar("SELECT id, nome, tipo, incluido_em FROM documentos WHERE processo_id = ? ORDER BY id", [processoId]);
      return linhas.map((d) => ({ id: d.id, nome: d.nome, tipo: d.tipo, incluidoEm: d.incluido_em }));
    },

    async buscarPorId(id) {
      const [d] = await consultar("SELECT id, processo_id, nome, tipo, caminho FROM documentos WHERE id = ?", [id]);
      return d ? { id: d.id, processoId: d.processo_id, nome: d.nome, tipo: d.tipo, arquivo: d.caminho } : null;
    },

    async arquivosDoProcesso(processoId) {
      return (await consultar("SELECT caminho FROM documentos WHERE processo_id = ?", [processoId])).map((d) => d.caminho);
    },

    async inserir({ processoId, nome, tipo, arquivo }, agora) {
      await consultar("INSERT INTO documentos (processo_id, nome, tipo, caminho, incluido_em) VALUES (?, ?, ?, ?, ?)", [processoId, nome, tipo, arquivo, agora]);
    },

    async excluir(id) {
      await consultar("DELETE FROM documentos WHERE id = ?", [id]);
    },
  };
};
