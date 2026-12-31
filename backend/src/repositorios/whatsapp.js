const paraConversa = (l) => ({
  id: l.id,
  telefone: l.telefone,
  clienteId: l.cliente_id,
  clienteNome: l.cliente_nome ?? null,
  nomePerfil: l.nome_perfil,
  modo: l.modo,
  aguardandoAtendente: Boolean(l.aguardando_atendente),
  motivo: l.motivo,
  optout: Boolean(l.optout),
  criadoEm: l.criado_em,
  atualizadoEm: l.atualizado_em,
  ultimaMensagem: l.ultima_texto === undefined ? undefined : { texto: l.ultima_texto, direcao: l.ultima_direcao, em: l.ultima_em },
});

const CAMPOS_ATUALIZAVEIS = Object.freeze({ clienteId: "cliente_id", nomePerfil: "nome_perfil", modo: "modo", aguardandoAtendente: "aguardando_atendente", motivo: "motivo", optout: "optout" });

export const criarRepositorioDoWhatsapp = (db) => {
  const consultar = async (sql, parametros) => (await db.query(sql, parametros))[0];

  return {
    async buscarConversaPorTelefone(telefone) {
      const [l] = await consultar("SELECT * FROM whatsapp_conversas WHERE telefone = ?", [telefone]);
      return l ? paraConversa(l) : null;
    },
    async buscarConversaPorId(id) {
      const [l] = await consultar("SELECT c.*, cl.nome AS cliente_nome FROM whatsapp_conversas c LEFT JOIN clientes cl ON cl.id = c.cliente_id WHERE c.id = ?", [id]);
      return l ? paraConversa(l) : null;
    },
    async criarConversa({ telefone, clienteId, nomePerfil }, agora) {
      const [r] = await db.query("INSERT INTO whatsapp_conversas (telefone, cliente_id, nome_perfil, criado_em, atualizado_em) VALUES (?, ?, ?, ?, ?)", [telefone, clienteId ?? null, nomePerfil ?? null, agora, agora]);
      return r.insertId;
    },
    async atualizarConversa(id, campos, agora) {
      const colunas = Object.entries(campos).filter(([chave]) => CAMPOS_ATUALIZAVEIS[chave]);
      const atribuicoes = [...colunas.map(([chave]) => `${CAMPOS_ATUALIZAVEIS[chave]} = ?`), "atualizado_em = ?"];
      const valores = colunas.map(([, valor]) => (typeof valor === "boolean" ? Number(valor) : valor));
      await db.query(`UPDATE whatsapp_conversas SET ${atribuicoes.join(", ")} WHERE id = ?`, [...valores, agora, id]);
    },
    async existeMensagem(wamid) {
      return (await consultar("SELECT id FROM whatsapp_mensagens WHERE wamid = ?", [wamid])).length > 0;
    },
    async registrarMensagem({ conversaId, wamid, direcao, autor, texto }, agora) {
      const [r] = await db.query("INSERT IGNORE INTO whatsapp_mensagens (conversa_id, wamid, direcao, autor, texto, criado_em) VALUES (?, ?, ?, ?, ?, ?)", [conversaId, wamid ?? null, direcao, autor, texto, agora]);
      return r.affectedRows ? r.insertId : null;
    },
    async mensagensRecentes(conversaId, limite) {
      const linhas = await consultar("SELECT id, direcao, autor, texto, criado_em FROM whatsapp_mensagens WHERE conversa_id = ? ORDER BY id DESC LIMIT ?", [conversaId, limite]);
      return linhas.reverse().map((l) => ({ id: l.id, direcao: l.direcao, autor: l.autor, texto: l.texto, em: l.criado_em }));
    },
    async entradasDesde(conversaId, desde) {
      const [l] = await consultar("SELECT COUNT(*) AS total FROM whatsapp_mensagens WHERE conversa_id = ? AND direcao = 'entrada' AND criado_em >= ?", [conversaId, desde]);
      return Number(l.total);
    },
    async ultimaSaidaDaIa(conversaId) {
      const [l] = await consultar("SELECT criado_em FROM whatsapp_mensagens WHERE conversa_id = ? AND autor = 'ia' ORDER BY id DESC LIMIT 1", [conversaId]);
      return l?.criado_em ?? null;
    },
    async listarConversas(limite = 100) {
      const linhas = await consultar(
        `SELECT c.*, cl.nome AS cliente_nome,
          (SELECT m.texto FROM whatsapp_mensagens m WHERE m.conversa_id = c.id ORDER BY m.id DESC LIMIT 1) AS ultima_texto,
          (SELECT m.direcao FROM whatsapp_mensagens m WHERE m.conversa_id = c.id ORDER BY m.id DESC LIMIT 1) AS ultima_direcao,
          (SELECT m.criado_em FROM whatsapp_mensagens m WHERE m.conversa_id = c.id ORDER BY m.id DESC LIMIT 1) AS ultima_em
         FROM whatsapp_conversas c LEFT JOIN clientes cl ON cl.id = c.cliente_id
         ORDER BY c.aguardando_atendente DESC, c.atualizado_em DESC LIMIT ?`,
        [limite]
      );
      return linhas.map(paraConversa);
    },
    async apagarMensagensAnterioresA(data) {
      const [r] = await db.query("DELETE FROM whatsapp_mensagens WHERE criado_em < ?", [data]);
      return r.affectedRows;
    },
  };
};
