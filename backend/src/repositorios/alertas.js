export const criarRepositorioDeAlertas = (db) => {
  const consultar = async (sql, parametros) => (await db.query(sql, parametros))[0];

  return {
    async existe(publicacaoId, limiar) {
      return (await consultar("SELECT id FROM alertas_prazo WHERE publicacao_id = ? AND limiar = ?", [publicacaoId, limiar])).length > 0;
    },
    async registrar({ publicacaoId, limiar, prazoFinal, providencia, numeroCnj }, agora) {
      const [r] = await db.query("INSERT IGNORE INTO alertas_prazo (publicacao_id, limiar, prazo_final, providencia, numero_cnj, criado_em) VALUES (?, ?, ?, ?, ?, ?)", [publicacaoId, limiar, prazoFinal, providencia.slice(0, 200), numeroCnj ?? null, agora]);
      return r.insertId;
    },
    async marcarEmailEnviado(ids, agora) {
      if (ids.length) await db.query("UPDATE alertas_prazo SET email_enviado_em = ? WHERE id IN (?)", [agora, ids]);
    },
    async listarParaNotificacao(limite = 50) {
      const linhas = await consultar("SELECT a.id, a.limiar, a.prazo_final, a.providencia, a.numero_cnj, a.lida_em FROM alertas_prazo a JOIN publicacoes p ON p.id = a.publicacao_id WHERE p.revisada_em IS NULL ORDER BY a.prazo_final ASC, a.id DESC LIMIT ?", [limite]);
      return linhas.map((l) => ({ id: l.id, tipo: "prazo", titulo: l.providencia, numeroCnj: l.numero_cnj, prazo: l.prazo_final, limiar: l.limiar, lida: Boolean(l.lida_em) }));
    },
    async marcarLida(id, agora) {
      await db.query("UPDATE alertas_prazo SET lida_em = COALESCE(lida_em, ?) WHERE id = ?", [agora, id]);
    },
    async marcarTodasLidas(agora) {
      await db.query("UPDATE alertas_prazo SET lida_em = ? WHERE lida_em IS NULL", [agora]);
    },
  };
};
