const paraDespesa = (l) => ({
  id: l.id,
  processoId: l.processo_id,
  descricao: l.descricao,
  categoria: l.categoria,
  valorCentavos: Number(l.valor_centavos),
  data: l.data,
  situacao: l.situacao,
  criadaEm: l.criada_em,
  atualizadaEm: l.atualizada_em,
});

export const criarRepositorioFinanceiro = (db) => {
  const consultar = async (sql, parametros) => (await db.query(sql, parametros))[0];

  return {
    async valoresContratados() {
      const linhas = await consultar("SELECT processo_id, valor_contratado_centavos FROM processo_financeiro");
      return new Map(linhas.map((l) => [l.processo_id, Number(l.valor_contratado_centavos)]));
    },

    async valorContratadoDe(processoId) {
      const [linha] = await consultar("SELECT valor_contratado_centavos FROM processo_financeiro WHERE processo_id = ?", [processoId]);
      return linha ? Number(linha.valor_contratado_centavos) : 0;
    },

    async definirValorContratado(processoId, centavos, agora) {
      await consultar(
        "INSERT INTO processo_financeiro (processo_id, valor_contratado_centavos, atualizado_em) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE valor_contratado_centavos = VALUES(valor_contratado_centavos), atualizado_em = VALUES(atualizado_em)",
        [processoId, centavos, agora]
      );
    },

    async listarDespesas({ de = null, ate = null, processoId = null } = {}) {
      const condicoes = [];
      const parametros = [];
      if (processoId !== null) (condicoes.push("processo_id = ?"), parametros.push(processoId));
      if (de !== null) (condicoes.push("data >= ?"), parametros.push(de));
      if (ate !== null) (condicoes.push("data <= ?"), parametros.push(ate));
      const onde = condicoes.length ? `WHERE ${condicoes.join(" AND ")}` : "";
      return (await consultar(`SELECT * FROM despesas ${onde} ORDER BY data, id`, parametros)).map(paraDespesa);
    },

    async buscarDespesa(id) {
      const [linha] = await consultar("SELECT * FROM despesas WHERE id = ?", [id]);
      return linha ? paraDespesa(linha) : null;
    },

    async inserirDespesa(processoId, d, agora) {
      const [resultado] = await db.query(
        "INSERT INTO despesas (processo_id, descricao, categoria, valor_centavos, data, situacao, criada_em, atualizada_em) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
        [processoId, d.descricao, d.categoria, d.valorCentavos, d.data, d.situacao, agora, agora]
      );
      return resultado.insertId;
    },

    async atualizarDespesa(id, d, agora) {
      await consultar("UPDATE despesas SET descricao = ?, categoria = ?, valor_centavos = ?, data = ?, situacao = ?, atualizada_em = ? WHERE id = ?", [d.descricao, d.categoria, d.valorCentavos, d.data, d.situacao, agora, id]);
    },

    async excluirDespesa(id) {
      const [resultado] = await db.query("DELETE FROM despesas WHERE id = ?", [id]);
      return resultado.affectedRows > 0;
    },
  };
};
