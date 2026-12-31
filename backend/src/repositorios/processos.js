import { criarVinculoDeResponsaveis } from "./responsaveis.js";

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

export const criarRepositorioDeProcessos = (db) => {
  const consultar = async (sql, parametros) => (await db.query(sql, parametros))[0];

  const responsaveis = criarVinculoDeResponsaveis(db, { tabela: "processo_responsaveis", colunaDoDono: "processo_id" });

  return {
    async listar() {
      const linhas = await consultar("SELECT * FROM processos ORDER BY id");
      const nomesPorProcesso = await responsaveis.nomesDeTodos();
      return linhas.map((l) => paraProcesso(l, nomesPorProcesso.get(l.id) ?? []));
    },

    async buscarPorId(id) {
      const [linha] = await consultar("SELECT * FROM processos WHERE id = ?", [id]);
      return linha ? paraProcesso(linha, await responsaveis.nomesDe(id)) : null;
    },

    async existe(id) {
      return (await consultar("SELECT 1 FROM processos WHERE id = ? LIMIT 1", [id])).length > 0;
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
      await responsaveis.substituir(resultado.insertId, p.responsaveis);
      return resultado.insertId;
    },

    async atualizar(id, p, usuario, agora) {
      await consultar(
        "UPDATE processos SET numero_protocolo = ?, titulo = ?, partes = ?, descricao = ?, status = ?, data_movimentacao = ?, prazo_entrega = ?, salvo_em = ?, editado_por = ? WHERE id = ?",
        [p.numero, p.titulo, p.partes || null, p.descricao || null, p.status, p.dataMovimentacao || null, p.prazo, agora, usuario, id]
      );
      await responsaveis.substituir(id, p.responsaveis);
    },

    async atualizarStatus(id, status, usuario, agora) {
      await consultar("UPDATE processos SET status = ?, salvo_em = ?, editado_por = ? WHERE id = ?", [status, agora, usuario, id]);
    },

    async registrarAcesso(id, agora) {
      await consultar("UPDATE processos SET ultimo_acesso = ? WHERE id = ?", [agora, id]);
      await consultar("INSERT INTO acessos (processo_id, data_hora) VALUES (?, ?)", [id, agora]);
    },

    async excluir(id) {
      const [resultado] = await db.query("DELETE FROM processos WHERE id = ?", [id]);
      return resultado.affectedRows > 0;
    },
  };
};
