import { agruparPor } from "../compartilhado/colecoes.js";

export const criarVinculoDeResponsaveis = (db, { tabela, colunaDoDono }) => {
  const consultar = async (sql, parametros) => (await db.query(sql, parametros))[0];

  return Object.freeze({
    async nomesDe(donoId) {
      const linhas = await consultar(`SELECT r.nome FROM ${tabela} v JOIN responsaveis r ON r.id = v.responsavel_id WHERE v.${colunaDoDono} = ? ORDER BY r.nome`, [donoId]);
      return linhas.map((linha) => linha.nome);
    },

    async nomesDeTodos() {
      const linhas = await consultar(`SELECT v.${colunaDoDono} AS dono, r.nome FROM ${tabela} v JOIN responsaveis r ON r.id = v.responsavel_id ORDER BY r.nome`);
      return new Map([...agruparPor(linhas, (linha) => linha.dono)].map(([dono, grupo]) => [dono, grupo.map((linha) => linha.nome)]));
    },

    async substituir(donoId, nomes) {
      await consultar(`DELETE FROM ${tabela} WHERE ${colunaDoDono} = ?`, [donoId]);
      if (!nomes.length) return;
      await consultar("INSERT IGNORE INTO responsaveis (nome) VALUES ?", [nomes.map((nome) => [nome])]);
      const ids = await consultar("SELECT id FROM responsaveis WHERE nome IN (?)", [nomes]);
      await consultar(`INSERT INTO ${tabela} (${colunaDoDono}, responsavel_id) VALUES ?`, [ids.map(({ id }) => [donoId, id])]);
    },
  });
};

export const criarRepositorioDeResponsaveis = (db) => ({
  async listarNomes() {
    const [linhas] = await db.query("SELECT nome FROM responsaveis ORDER BY nome");
    return linhas.map((linha) => linha.nome);
  },
});
