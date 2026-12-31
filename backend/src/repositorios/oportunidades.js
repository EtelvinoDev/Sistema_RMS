const paraOportunidade = (linha) => ({
  id: linha.id,
  clienteId: linha.cliente_id,
  clienteNome: linha.cliente_nome,
  titulo: linha.titulo,
  area: linha.area,
  etapa: linha.etapa,
  origem: linha.origem,
  valorEstimadoCentavos: linha.valor_estimado_centavos === null ? null : Number(linha.valor_estimado_centavos),
  responsavel: linha.responsavel,
  observacoes: linha.observacoes || "",
  criadaEm: linha.criada_em,
  atualizadaEm: linha.atualizada_em,
  fechadaEm: linha.fechada_em,
});

const SELECIONAR = "SELECT o.*, c.nome AS cliente_nome FROM oportunidades o JOIN clientes c ON c.id = o.cliente_id";
const ORDEM = "ORDER BY FIELD(o.etapa, 'novo contato', 'em atendimento', 'proposta enviada', 'contratado', 'perdido'), o.atualizada_em DESC, o.id DESC";

export const criarRepositorioDeOportunidades = (db) => {
  const consultar = async (sql, parametros) => (await db.query(sql, parametros))[0];
  return {
    async listar() {
      return (await consultar(`${SELECIONAR} ${ORDEM}`)).map(paraOportunidade);
    },
    async buscarPorId(id) {
      const [linha] = await consultar(`${SELECIONAR} WHERE o.id = ?`, [id]);
      return linha ? paraOportunidade(linha) : null;
    },
    async inserir(o, centavos, fechadaEm, agora) {
      const [resultado] = await db.query(
        "INSERT INTO oportunidades (cliente_id, titulo, area, etapa, origem, valor_estimado_centavos, responsavel, observacoes, criada_em, atualizada_em, fechada_em) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
        [o.clienteId, o.titulo, o.area, o.etapa, o.origem, centavos, o.responsavel, o.observacoes || null, agora, agora, fechadaEm]
      );
      return resultado.insertId;
    },
    async atualizar(id, o, centavos, fechadaEm, agora) {
      await db.query(
        "UPDATE oportunidades SET cliente_id = ?, titulo = ?, area = ?, etapa = ?, origem = ?, valor_estimado_centavos = ?, responsavel = ?, observacoes = ?, fechada_em = ?, atualizada_em = ? WHERE id = ?",
        [o.clienteId, o.titulo, o.area, o.etapa, o.origem, centavos, o.responsavel, o.observacoes || null, fechadaEm, agora, id]
      );
    },
    async definirEtapa(id, etapa, fechadaEm, agora) {
      await db.query("UPDATE oportunidades SET etapa = ?, fechada_em = ?, atualizada_em = ? WHERE id = ?", [etapa, fechadaEm, agora, id]);
    },
    async excluir(id) {
      const [resultado] = await db.query("DELETE FROM oportunidades WHERE id = ?", [id]);
      return resultado.affectedRows > 0;
    },
  };
};
