const TAMANHO_DO_LOTE = 500;

const paraMonitorado = (linha) => ({
  id: linha.id,
  numeroCnj: linha.numero_cnj,
  tribunal: linha.tribunal,
  apelido: linha.apelido,
  clienteId: linha.cliente_id,
  clienteNome: linha.cliente_nome ?? null,
  processoId: linha.processo_id,
  processoNumero: linha.processo_numero ?? null,
  responsavel: linha.responsavel,
  ativo: Boolean(linha.ativo),
  classe: linha.classe,
  orgaoJulgador: linha.orgao_julgador,
  ultimaConsultaEm: linha.ultima_consulta_em,
  ultimoErro: linha.ultimo_erro,
  criadoEm: linha.criado_em,
  pendentes: Number(linha.pendentes ?? 0),
  ultimaMovimentacaoEm: linha.ultima_movimentacao_em ?? null,
  ultimaMovimentacaoNome: linha.ultima_movimentacao_nome ?? null,
});

const paraMovimentacao = (linha) => ({
  id: linha.id,
  monitoradoId: linha.monitorado_id,
  numeroCnj: linha.numero_cnj,
  grau: linha.grau,
  codigo: linha.codigo,
  nome: linha.nome,
  complementos: linha.complementos || "",
  dataHora: linha.data_hora,
  resumo: linha.resumo,
  classificacao: linha.classificacao,
  revisadaEm: linha.revisada_em,
  tarefaId: linha.tarefa_id,
  registradaEm: linha.registrada_em,
});

const SELECIONAR_MONITORADO = `SELECT m.*, c.nome AS cliente_nome, p.numero_protocolo AS processo_numero,
  (SELECT COUNT(*) FROM movimentacoes v WHERE v.monitorado_id = m.id AND v.revisada_em IS NULL) AS pendentes,
  (SELECT MAX(v.data_hora) FROM movimentacoes v WHERE v.monitorado_id = m.id) AS ultima_movimentacao_em,
  (SELECT v.nome FROM movimentacoes v WHERE v.monitorado_id = m.id ORDER BY v.data_hora DESC, v.id DESC LIMIT 1) AS ultima_movimentacao_nome
  FROM processos_monitorados m
  LEFT JOIN clientes c ON c.id = m.cliente_id
  LEFT JOIN processos p ON p.id = m.processo_id`;

const SELECIONAR_MOVIMENTACAO = "SELECT v.*, m.numero_cnj FROM movimentacoes v JOIN processos_monitorados m ON m.id = v.monitorado_id";

export const criarRepositorioDeMonitoramento = (db) => {
  const consultar = async (sql, parametros) => (await db.query(sql, parametros))[0];
  const alterou = async (sql, parametros) => (await db.query(sql, parametros))[0].affectedRows > 0;

  return {
    async listar() {
      return (await consultar(`${SELECIONAR_MONITORADO} ORDER BY m.ativo DESC, pendentes DESC, m.id DESC`)).map(paraMonitorado);
    },
    async listarAtivos() {
      return (await consultar(`${SELECIONAR_MONITORADO} WHERE m.ativo = 1 ORDER BY m.id`)).map(paraMonitorado);
    },
    async buscarPorId(id) {
      const [linha] = await consultar(`${SELECIONAR_MONITORADO} WHERE m.id = ?`, [id]);
      return linha ? paraMonitorado(linha) : null;
    },
    async buscarPorNumero(numeroCnj) {
      const [linha] = await consultar(`${SELECIONAR_MONITORADO} WHERE m.numero_cnj = ?`, [numeroCnj]);
      return linha ? paraMonitorado(linha) : null;
    },
    async existeNumero(numeroCnj, ignorarId = 0) {
      return (await consultar("SELECT 1 FROM processos_monitorados WHERE numero_cnj = ? AND id <> ?", [numeroCnj, ignorarId])).length > 0;
    },
    async inserir(m, agora) {
      const [resultado] = await db.query("INSERT INTO processos_monitorados (numero_cnj, tribunal, apelido, cliente_id, processo_id, responsavel, ativo, criado_em) VALUES (?, ?, ?, ?, ?, ?, ?, ?)", [m.numeroCnj, m.tribunal, m.apelido, m.clienteId, m.processoId, m.responsavel, m.ativo ? 1 : 0, agora]);
      return resultado.insertId;
    },
    async atualizar(id, m) {
      await db.query("UPDATE processos_monitorados SET apelido = ?, cliente_id = ?, processo_id = ?, responsavel = ?, ativo = ? WHERE id = ?", [m.apelido, m.clienteId, m.processoId, m.responsavel, m.ativo ? 1 : 0, id]);
    },
    async excluir(id) {
      return alterou("DELETE FROM processos_monitorados WHERE id = ?", [id]);
    },
    async registrarConsulta(id, { classe = null, orgaoJulgador = null }, agora) {
      await db.query("UPDATE processos_monitorados SET ultima_consulta_em = ?, ultimo_erro = NULL, classe = COALESCE(?, classe), orgao_julgador = COALESCE(?, orgao_julgador) WHERE id = ?", [agora, classe, orgaoJulgador, id]);
    },
    async registrarFalha(id, mensagem) {
      await db.query("UPDATE processos_monitorados SET ultimo_erro = ? WHERE id = ?", [String(mensagem).slice(0, 255), id]);
    },

    async listarMovimentacoes(monitoradoId) {
      return (await consultar(`${SELECIONAR_MOVIMENTACAO} WHERE v.monitorado_id = ? ORDER BY v.data_hora DESC, v.id DESC`, [monitoradoId])).map(paraMovimentacao);
    },
    async buscarMovimentacao(id) {
      const [linha] = await consultar(`${SELECIONAR_MOVIMENTACAO} WHERE v.id = ?`, [id]);
      return linha ? paraMovimentacao(linha) : null;
    },
    async inserirNovas(monitoradoId, movimentos, revisadaEm, agora) {
      let inseridas = 0;
      for (let i = 0; i < movimentos.length; i += TAMANHO_DO_LOTE) {
        const lote = movimentos.slice(i, i + TAMANHO_DO_LOTE).map((v) => [monitoradoId, v.assinatura, v.grau, v.codigo, v.nome, v.complementos || null, v.dataHora, revisadaEm, agora]);
        const [resultado] = await db.query("INSERT IGNORE INTO movimentacoes (monitorado_id, assinatura, grau, codigo, nome, complementos, data_hora, revisada_em, registrada_em) VALUES ?", [lote]);
        inseridas += resultado.affectedRows;
      }
      return inseridas;
    },
    async semTarefa(monitoradoId) {
      return (await consultar(`${SELECIONAR_MOVIMENTACAO} WHERE v.monitorado_id = ? AND v.revisada_em IS NULL AND v.tarefa_id IS NULL ORDER BY v.data_hora, v.id`, [monitoradoId])).map(paraMovimentacao);
    },
    async vincularTarefa(ids, tarefaId) {
      if (ids.length) await db.query("UPDATE movimentacoes SET tarefa_id = ? WHERE id IN (?)", [tarefaId, ids]);
    },
    async marcarRevisada(id, agora) {
      return alterou("UPDATE movimentacoes SET revisada_em = COALESCE(revisada_em, ?) WHERE id = ?", [agora, id]);
    },
    async marcarTodasRevisadas(monitoradoId, agora) {
      await db.query("UPDATE movimentacoes SET revisada_em = ? WHERE monitorado_id = ? AND revisada_em IS NULL", [agora, monitoradoId]);
    },
    async semResumo(limite) {
      return (await consultar(`${SELECIONAR_MOVIMENTACAO} WHERE v.resumo IS NULL AND v.revisada_em IS NULL ORDER BY v.data_hora, v.id LIMIT ?`, [limite])).map(paraMovimentacao);
    },
    async definirResumo(id, resumo, classificacao) {
      const [resultado] = await db.query("UPDATE movimentacoes SET resumo = ?, classificacao = ? WHERE id = ?", [resumo, classificacao, id]);
      return resultado.affectedRows > 0;
    },
  };
};
