import { agruparPor } from "../compartilhado/colecoes.js";

const paraProcesso = (linha, responsaveis = []) => ({
  id: linha.id,
  numero: linha.numero_protocolo,
  titulo: linha.titulo,
  partes: linha.partes || "",
  descricao: linha.descricao || "",
  status: linha.status,
  dataMovimentacao: linha.data_movimentacao || "",
  prazo: linha.prazo_entrega,
  criadoEm: linha.criado_em,
  salvoEm: linha.salvo_em,
  ultimoAcesso: linha.ultimo_acesso,
  editadoPor: linha.editado_por || "",
  responsaveis,
});

/** Acesso ao agregado Processo (tabelas processos, responsaveis e processo_responsaveis). */
export const criarRepositorioDeProcessos = (db) => {
  const consultar = async (sql, parametros) => (await db.query(sql, parametros))[0];

  const responsaveisDe = async (id) =>
    (
      await consultar(
        "SELECT r.nome FROM processo_responsaveis pr JOIN responsaveis r ON r.id = pr.responsavel_id WHERE pr.processo_id = ? ORDER BY r.nome",
        [id]
      )
    ).map((r) => r.nome);

  const substituirResponsaveis = async (processoId, nomes) => {
    await consultar("DELETE FROM processo_responsaveis WHERE processo_id = ?", [processoId]);
    if (!nomes.length) return;
    await consultar("INSERT IGNORE INTO responsaveis (nome) VALUES ?", [nomes.map((nome) => [nome])]);
    const ids = await consultar("SELECT id FROM responsaveis WHERE nome IN (?)", [nomes]);
    await consultar("INSERT INTO processo_responsaveis (processo_id, responsavel_id) VALUES ?", [ids.map(({ id }) => [processoId, id])]);
  };

  return {
    async listar() {
      const linhas = await consultar("SELECT * FROM processos ORDER BY id");
      const vinculos = await consultar(
        "SELECT pr.processo_id, r.nome FROM processo_responsaveis pr JOIN responsaveis r ON r.id = pr.responsavel_id ORDER BY r.nome"
      );
      const nomesPorProcesso = agruparPor(vinculos, (v) => v.processo_id);
      return linhas.map((l) => paraProcesso(l, (nomesPorProcesso.get(l.id) ?? []).map((v) => v.nome)));
    },

    async buscarPorId(id) {
      const [linha] = await consultar("SELECT * FROM processos WHERE id = ?", [id]);
      return linha ? paraProcesso(linha, await responsaveisDe(id)) : null;
    },

    async existeNumero(numero, ignorarId = 0) {
      const linhas = await consultar("SELECT id FROM processos WHERE numero_protocolo = ? AND id <> ? LIMIT 1", [numero, ignorarId]);
      return linhas.length > 0;
    },

    async inserir(p, usuario, agora) {
      const [resultado] = await db.query(
        "INSERT INTO processos (numero_protocolo, titulo, partes, descricao, status, data_movimentacao, prazo_entrega, criado_em, salvo_em, editado_por) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
        [p.numero, p.titulo, p.partes || null, p.descricao || null, p.status, p.dataMovimentacao || null, p.prazo, agora, agora, usuario]
      );
      await substituirResponsaveis(resultado.insertId, p.responsaveis);
      return resultado.insertId;
    },

    async atualizar(id, p, usuario, agora) {
      await consultar(
        "UPDATE processos SET numero_protocolo = ?, titulo = ?, partes = ?, descricao = ?, status = ?, data_movimentacao = ?, prazo_entrega = ?, salvo_em = ?, editado_por = ? WHERE id = ?",
        [p.numero, p.titulo, p.partes || null, p.descricao || null, p.status, p.dataMovimentacao || null, p.prazo, agora, usuario, id]
      );
      await substituirResponsaveis(id, p.responsaveis);
    },

    async atualizarStatus(id, status, usuario, agora) {
      await consultar("UPDATE processos SET status = ?, salvo_em = ?, editado_por = ? WHERE id = ?", [status, agora, usuario, id]);
    },

    async registrarAcesso(id, agora) {
      await consultar("UPDATE processos SET ultimo_acesso = ? WHERE id = ?", [agora, id]);
      await consultar("INSERT INTO acessos (processo_id, data_hora) VALUES (?, ?)", [id, agora]);
    },

    /** @returns {Promise<boolean>} true se o protocolo existia. */
    async excluir(id) {
      const [resultado] = await db.query("DELETE FROM processos WHERE id = ?", [id]);
      return resultado.affectedRows > 0;
    },
  };
};
