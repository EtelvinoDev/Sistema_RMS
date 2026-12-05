export const criarRepositorioDeNotificacoes = (db) => ({
  /** Cria (uma única vez por protocolo/prazo) as notificações dos protocolos em aberto vencidos ou que vencem hoje. */
  async gerarPendentes(hoje, agora) {
    await db.query(
      "INSERT IGNORE INTO notificacoes (processo_id, prazo_referencia, criada_em) SELECT id, prazo_entrega, ? FROM processos WHERE status = 'em aberto' AND prazo_entrega <= ?",
      [agora, hoje]
    );
  },

  /** Só aparecem notificações cujo protocolo continua em aberto e com o mesmo prazo. */
  async listarVigentes(limite = 50) {
    const [linhas] = await db.query(
      `SELECT n.id, n.processo_id, n.lida_em, p.numero_protocolo, p.titulo, p.prazo_entrega
         FROM notificacoes n
         JOIN processos p ON p.id = n.processo_id AND p.prazo_entrega = n.prazo_referencia AND p.status = 'em aberto'
        ORDER BY (n.lida_em IS NULL) DESC, p.prazo_entrega DESC, n.id DESC
        LIMIT ?`,
      [limite]
    );
    return linhas.map((l) => ({ id: l.id, processoId: l.processo_id, numero: l.numero_protocolo, titulo: l.titulo, prazo: l.prazo_entrega, lida: Boolean(l.lida_em) }));
  },

  async marcarLida(id, agora) {
    await db.query("UPDATE notificacoes SET lida_em = ? WHERE id = ? AND lida_em IS NULL", [agora, id]);
  },

  async marcarTodasLidas(agora) {
    await db.query("UPDATE notificacoes SET lida_em = ? WHERE lida_em IS NULL", [agora]);
  },
});
