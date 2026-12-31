export const criarRepositorioDeNotificacoesDeTarefas = (db) => ({
  async gerarPendentes(hoje, agora) {
    await db.query(
      "INSERT IGNORE INTO notificacoes_tarefas (tarefa_id, prazo_referencia, criada_em) SELECT id, prazo, ? FROM tarefas WHERE status <> 'concluida' AND prazo <= ?",
      [agora, hoje]
    );
  },

  async listarVigentes(limite = 50) {
    const [linhas] = await db.query(
      `SELECT n.id, n.tarefa_id, n.lida_em, t.titulo, t.prazo
         FROM notificacoes_tarefas n
         JOIN tarefas t ON t.id = n.tarefa_id AND t.prazo = n.prazo_referencia AND t.status <> 'concluida'
        ORDER BY (n.lida_em IS NULL) DESC, t.prazo DESC, n.id DESC
        LIMIT ?`,
      [limite]
    );
    return linhas.map((l) => ({ id: l.id, tipo: "tarefa", tarefaId: l.tarefa_id, titulo: l.titulo, prazo: l.prazo, lida: Boolean(l.lida_em) }));
  },

  async marcarLida(id, agora) {
    await db.query("UPDATE notificacoes_tarefas SET lida_em = ? WHERE id = ? AND lida_em IS NULL", [agora, id]);
  },

  async marcarTodasLidas(agora) {
    await db.query("UPDATE notificacoes_tarefas SET lida_em = ? WHERE lida_em IS NULL", [agora]);
  },
});
