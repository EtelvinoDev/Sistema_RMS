const paraCliente = (linha) => ({
  id: linha.id,
  nome: linha.nome,
  tipo: linha.tipo,
  documento: linha.documento,
  email: linha.email,
  telefone: linha.telefone,
  observacoes: linha.observacoes || "",
  criadoEm: linha.criado_em,
  atualizadoEm: linha.atualizado_em,
  totalDeOportunidades: Number(linha.total_oportunidades ?? 0),
  totalDeProcessos: Number(linha.total_processos ?? 0),
});

const SELECIONAR = `SELECT c.*,
  (SELECT COUNT(*) FROM oportunidades o WHERE o.cliente_id = c.id) AS total_oportunidades,
  (SELECT COUNT(*) FROM processos_monitorados m WHERE m.cliente_id = c.id) AS total_processos
  FROM clientes c`;

export const criarRepositorioDeClientes = (db) => {
  const consultar = async (sql, parametros) => (await db.query(sql, parametros))[0];
  const valores = (c) => [c.nome, c.tipo, c.documento, c.email, c.telefone, c.observacoes || null];

  return {
    async listar() {
      return (await consultar(`${SELECIONAR} ORDER BY c.nome, c.id`)).map(paraCliente);
    },
    async buscarPorId(id) {
      const [linha] = await consultar(`${SELECIONAR} WHERE c.id = ?`, [id]);
      return linha ? paraCliente(linha) : null;
    },
    async existe(id) {
      return (await consultar("SELECT 1 FROM clientes WHERE id = ?", [id])).length > 0;
    },
    async existeDocumento(documento, ignorarId = 0) {
      return (await consultar("SELECT 1 FROM clientes WHERE documento = ? AND id <> ?", [documento, ignorarId])).length > 0;
    },
    async inserir(cliente, agora) {
      const [resultado] = await db.query("INSERT INTO clientes (nome, tipo, documento, email, telefone, observacoes, criado_em, atualizado_em) VALUES (?, ?, ?, ?, ?, ?, ?, ?)", [...valores(cliente), agora, agora]);
      return resultado.insertId;
    },
    async atualizar(id, cliente, agora) {
      await db.query("UPDATE clientes SET nome = ?, tipo = ?, documento = ?, email = ?, telefone = ?, observacoes = ?, atualizado_em = ? WHERE id = ?", [...valores(cliente), agora, id]);
    },
    async excluir(id) {
      const [resultado] = await db.query("DELETE FROM clientes WHERE id = ?", [id]);
      return resultado.affectedRows > 0;
    },
  };
};
