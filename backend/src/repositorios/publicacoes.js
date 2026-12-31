const TAMANHO_DO_LOTE = 100;

const paraAdvogado = (linha) => ({
  id: linha.id,
  nome: linha.nome,
  numeroOab: linha.numero_oab,
  ufOab: linha.uf_oab,
  ativo: Boolean(linha.ativo),
  ultimaConsultaEm: linha.ultima_consulta_em,
  ultimoErro: linha.ultimo_erro,
  criadoEm: linha.criado_em,
});

const lerLista = (valor) => {
  try {
    const lista = JSON.parse(valor ?? "[]");
    return Array.isArray(lista) ? lista : [];
  } catch {
    return [];
  }
};

const paraPublicacao = (linha) => ({
  id: linha.id,
  advogadoId: linha.advogado_id,
  advogadoNome: linha.advogado_nome ?? null,
  numeroCnj: linha.numero_cnj,
  tribunal: linha.tribunal,
  orgao: linha.orgao,
  classe: linha.classe,
  tipo: linha.tipo,
  dataDisponibilizacao: linha.data_disponibilizacao,
  texto: linha.texto || "",
  link: linha.link,
  resumo: linha.resumo,
  classificacao: linha.classificacao,
  revisadaEm: linha.revisada_em,
  tarefaId: linha.tarefa_id,
  registradaEm: linha.registrada_em,
  meio: linha.meio ?? null,
  partes: lerLista(linha.partes),
  advogados: lerLista(linha.advogados),
});

const SELECIONAR = "SELECT p.*, a.nome AS advogado_nome FROM publicacoes p LEFT JOIN advogados_monitorados a ON a.id = p.advogado_id";

export const criarRepositorioDePublicacoes = (db) => {
  const consultar = async (sql, parametros) => (await db.query(sql, parametros))[0];
  const alterou = async (sql, parametros) => (await db.query(sql, parametros))[0].affectedRows > 0;

  return {
    async listarAdvogados() {
      return (await consultar("SELECT * FROM advogados_monitorados ORDER BY ativo DESC, nome, id")).map(paraAdvogado);
    },
    async listarAdvogadosAtivos() {
      return (await consultar("SELECT * FROM advogados_monitorados WHERE ativo = 1 ORDER BY id")).map(paraAdvogado);
    },
    async buscarAdvogado(id) {
      const [linha] = await consultar("SELECT * FROM advogados_monitorados WHERE id = ?", [id]);
      return linha ? paraAdvogado(linha) : null;
    },
    async existeOab(numeroOab, ufOab, ignorarId = 0) {
      return (await consultar("SELECT 1 FROM advogados_monitorados WHERE numero_oab = ? AND uf_oab = ? AND id <> ?", [numeroOab, ufOab, ignorarId])).length > 0;
    },
    async inserirAdvogado(a, agora) {
      const [resultado] = await db.query("INSERT INTO advogados_monitorados (nome, numero_oab, uf_oab, ativo, criado_em) VALUES (?, ?, ?, ?, ?)", [a.nome, a.numeroOab, a.ufOab, a.ativo ? 1 : 0, agora]);
      return resultado.insertId;
    },
    async atualizarAdvogado(id, a) {
      await db.query("UPDATE advogados_monitorados SET nome = ?, numero_oab = ?, uf_oab = ?, ativo = ? WHERE id = ?", [a.nome, a.numeroOab, a.ufOab, a.ativo ? 1 : 0, id]);
    },
    async excluirAdvogado(id) {
      return alterou("DELETE FROM advogados_monitorados WHERE id = ?", [id]);
    },
    async registrarConsulta(id, agora) {
      await db.query("UPDATE advogados_monitorados SET ultima_consulta_em = ?, ultimo_erro = NULL WHERE id = ?", [agora, id]);
    },
    async registrarFalha(id, mensagem) {
      await db.query("UPDATE advogados_monitorados SET ultimo_erro = ? WHERE id = ?", [String(mensagem).slice(0, 255), id]);
    },

    async listar({ apenasPendentes = false, limite = 200, numeroCnj = null } = {}) {
      const condicoes = [];
      const parametros = [];
      if (apenasPendentes) condicoes.push("p.revisada_em IS NULL");
      if (numeroCnj) {
        condicoes.push("p.numero_cnj = ?");
        parametros.push(numeroCnj);
      }
      const filtro = condicoes.length ? `WHERE ${condicoes.join(" AND ")}` : "";
      return (await consultar(`${SELECIONAR} ${filtro} ORDER BY p.data_disponibilizacao DESC, p.id DESC LIMIT ?`, [...parametros, limite])).map(paraPublicacao);
    },
    async buscarPorId(id) {
      const [linha] = await consultar(`${SELECIONAR} WHERE p.id = ?`, [id]);
      return linha ? paraPublicacao(linha) : null;
    },
    async inserirNovas(advogadoId, publicacoes, agora) {
      let inseridas = 0;
      for (let i = 0; i < publicacoes.length; i += TAMANHO_DO_LOTE) {
        const lote = publicacoes.slice(i, i + TAMANHO_DO_LOTE).map((p) => [advogadoId, p.assinatura, p.numeroCnj, p.tribunal, p.orgao, p.classe, p.tipo, p.dataDisponibilizacao, p.texto || null, p.link, agora, p.meio ?? null, JSON.stringify(p.partes ?? []), JSON.stringify(p.advogados ?? [])]);
        const [resultado] = await db.query("INSERT IGNORE INTO publicacoes (advogado_id, assinatura, numero_cnj, tribunal, orgao, classe, tipo, data_disponibilizacao, texto, link, registrada_em, meio, partes, advogados) VALUES ?", [lote]);
        inseridas += resultado.affectedRows;
      }
      for (const p of publicacoes.filter((x) => x.meio || x.partes?.length || x.advogados?.length)) {
        await db.query("UPDATE publicacoes SET meio = ?, partes = ?, advogados = ? WHERE assinatura = ? AND meio IS NULL AND partes IS NULL", [p.meio ?? null, JSON.stringify(p.partes ?? []), JSON.stringify(p.advogados ?? []), p.assinatura]);
      }
      return inseridas;
    },
    async semTarefa() {
      return (await consultar(`${SELECIONAR} WHERE p.revisada_em IS NULL AND p.tarefa_id IS NULL ORDER BY p.data_disponibilizacao, p.id`)).map(paraPublicacao);
    },
    async vincularTarefa(ids, tarefaId) {
      if (ids.length) await db.query("UPDATE publicacoes SET tarefa_id = ? WHERE id IN (?)", [tarefaId, ids]);
    },
    async marcarRevisada(id, agora) {
      return alterou("UPDATE publicacoes SET revisada_em = COALESCE(revisada_em, ?) WHERE id = ?", [agora, id]);
    },
    async listarParaNotificacao(limite = 50) {
      const linhas = await consultar("SELECT id, numero_cnj, tipo, data_disponibilizacao, notificacao_lida_em FROM publicacoes WHERE revisada_em IS NULL ORDER BY data_disponibilizacao DESC, id DESC LIMIT ?", [limite]);
      return linhas.map((l) => ({ id: l.id, tipo: "publicacao", numeroCnj: l.numero_cnj, titulo: l.tipo ?? "Publicação", prazo: l.data_disponibilizacao, lida: Boolean(l.notificacao_lida_em) }));
    },
    async marcarNotificacaoLida(id, agora) {
      await db.query("UPDATE publicacoes SET notificacao_lida_em = COALESCE(notificacao_lida_em, ?) WHERE id = ?", [agora, id]);
    },
    async marcarTodasNotificacoesLidas(agora) {
      await db.query("UPDATE publicacoes SET notificacao_lida_em = ? WHERE notificacao_lida_em IS NULL AND revisada_em IS NULL", [agora]);
    },
    async marcarTodasRevisadas(agora) {
      await db.query("UPDATE publicacoes SET revisada_em = ? WHERE revisada_em IS NULL", [agora]);
    },
    async semResumo(limite) {
      return (await consultar(`${SELECIONAR} WHERE p.resumo IS NULL AND p.revisada_em IS NULL ORDER BY p.data_disponibilizacao, p.id LIMIT ?`, [limite])).map(paraPublicacao);
    },
    async definirResumo(id, resumo, classificacao) {
      return alterou("UPDATE publicacoes SET resumo = ?, classificacao = ? WHERE id = ?", [resumo, classificacao, id]);
    },
  };
};
