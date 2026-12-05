export const criarRepositorioDeHistorico = (db) => ({
  async registrar(processoId, acao, detalhes, agora) {
    await db.query("INSERT INTO historico (processo_id, acao, campos_alterados, data_hora) VALUES (?, ?, ?, ?)", [processoId, acao, detalhes, agora]);
  },

  async listarPorProcesso(processoId) {
    const [linhas] = await db.query("SELECT acao, campos_alterados, data_hora FROM historico WHERE processo_id = ? ORDER BY id", [processoId]);
    return linhas.map((h) => ({ acao: h.acao, campos: h.campos_alterados, dataHora: h.data_hora }));
  },
});
