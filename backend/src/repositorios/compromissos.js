const paraCompromisso = (l) => ({ id: l.id, titulo: l.titulo, tipo: l.tipo, data: l.data, hora: l.hora, local: l.local_do_compromisso, numeroCnj: l.numero_cnj, processoId: l.processo_id, observacoes: l.observacoes });
const COLUNAS = "id, titulo, tipo, data, hora, local_do_compromisso, numero_cnj, processo_id, observacoes";

export const criarRepositorioDeCompromissos = (db) => {
  const consultar = async (sql, parametros) => (await db.query(sql, parametros))[0];
  const valores = (c) => [c.titulo, c.tipo, c.data, c.hora, c.local, c.numeroCnj, c.processoId, c.observacoes];

  return {
    async listar({ de, ate } = {}) {
      const condicoes = [];
      const parametros = [];
      if (de) (condicoes.push("data >= ?"), parametros.push(de));
      if (ate) (condicoes.push("data <= ?"), parametros.push(ate));
      const filtro = condicoes.length ? `WHERE ${condicoes.join(" AND ")}` : "";
      return (await consultar(`SELECT ${COLUNAS} FROM compromissos ${filtro} ORDER BY data, hora, id`, parametros)).map(paraCompromisso);
    },
    async buscarPorId(id) {
      const [linha] = await consultar(`SELECT ${COLUNAS} FROM compromissos WHERE id = ?`, [id]);
      return linha ? paraCompromisso(linha) : null;
    },
    async inserir(c, agora) {
      const [r] = await db.query("INSERT INTO compromissos (titulo, tipo, data, hora, local_do_compromisso, numero_cnj, processo_id, observacoes, criado_em) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)", [...valores(c), agora]);
      return r.insertId;
    },
    async atualizar(id, c) {
      await db.query("UPDATE compromissos SET titulo = ?, tipo = ?, data = ?, hora = ?, local_do_compromisso = ?, numero_cnj = ?, processo_id = ?, observacoes = ? WHERE id = ?", [...valores(c), id]);
    },
    async excluir(id) {
      await db.query("DELETE FROM compromissos WHERE id = ?", [id]);
    },
  };
};
