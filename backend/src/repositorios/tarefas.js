import { agruparPor } from "../compartilhado/colecoes.js";
import { criarVinculoDeResponsaveis } from "./responsaveis.js";

const paraEtapa = (linha) => ({ id: linha.id, texto: linha.texto, concluida: Boolean(linha.concluida) });
const paraComentario = (linha) => ({ id: linha.id, autor: linha.autor, texto: linha.texto, criadoEm: linha.criado_em });

const paraTarefa = (linha, responsaveis = [], etapas = [], comentarios = []) => ({
  id: linha.id,
  titulo: linha.titulo,
  descricao: linha.descricao || "",
  status: linha.status,
  prazo: linha.prazo,
  processoId: linha.processo_id,
  processoNumero: linha.numero_protocolo ?? null,
  posicao: linha.posicao,
  criadaEm: linha.criada_em,
  atualizadaEm: linha.atualizada_em,
  concluidaEm: linha.concluida_em,
  responsaveis,
  etapas,
  comentarios,
});

const SELECIONAR = "SELECT t.*, p.numero_protocolo FROM tarefas t LEFT JOIN processos p ON p.id = t.processo_id";
const ORDEM_DO_QUADRO = "ORDER BY FIELD(t.status, 'a fazer', 'em andamento', 'concluida'), t.posicao, t.id";

export const criarRepositorioDeTarefas = (db) => {
  const consultar = async (sql, parametros) => (await db.query(sql, parametros))[0];
  const responsaveis = criarVinculoDeResponsaveis(db, { tabela: "tarefa_responsaveis", colunaDoDono: "tarefa_id" });

  const etapasDeTodas = async () => agruparPor(await consultar("SELECT * FROM tarefa_etapas ORDER BY posicao, id"), (l) => l.tarefa_id);
  const comentariosDeTodas = async () => agruparPor(await consultar("SELECT * FROM tarefa_comentarios ORDER BY criado_em, id"), (l) => l.tarefa_id);

  const substituirEtapas = async (tarefaId, etapas) => {
    await consultar("DELETE FROM tarefa_etapas WHERE tarefa_id = ?", [tarefaId]);
    if (!etapas.length) return;
    await consultar("INSERT INTO tarefa_etapas (tarefa_id, texto, concluida, posicao) VALUES ?", [etapas.map((e, indice) => [tarefaId, e.texto, e.concluida ? 1 : 0, indice])]);
  };

  return {
    async listar() {
      const linhas = await consultar(`${SELECIONAR} ${ORDEM_DO_QUADRO}`);
      const [nomesPorTarefa, etapas, comentarios] = await Promise.all([responsaveis.nomesDeTodos(), etapasDeTodas(), comentariosDeTodas()]);
      return linhas.map((l) => paraTarefa(l, nomesPorTarefa.get(l.id) ?? [], (etapas.get(l.id) ?? []).map(paraEtapa), (comentarios.get(l.id) ?? []).map(paraComentario)));
    },

    async buscarPorId(id) {
      const [linha] = await consultar(`${SELECIONAR} WHERE t.id = ?`, [id]);
      if (!linha) return null;
      const etapas = await consultar("SELECT * FROM tarefa_etapas WHERE tarefa_id = ? ORDER BY posicao, id", [id]);
      const comentarios = await consultar("SELECT * FROM tarefa_comentarios WHERE tarefa_id = ? ORDER BY criado_em, id", [id]);
      return paraTarefa(linha, await responsaveis.nomesDe(id), etapas.map(paraEtapa), comentarios.map(paraComentario));
    },

    async inserir(t, agora) {
      const [{ proxima }] = await consultar("SELECT COALESCE(MAX(posicao), -1) + 1 AS proxima FROM tarefas WHERE status = ?", [t.status]);
      const [resultado] = await db.query(
        "INSERT INTO tarefas (titulo, descricao, status, prazo, processo_id, posicao, criada_em, atualizada_em, concluida_em) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
        [t.titulo, t.descricao || null, t.status, t.prazo, t.processoId, proxima, agora, agora, t.concluidaEm ?? null]
      );
      await responsaveis.substituir(resultado.insertId, t.responsaveis);
      await substituirEtapas(resultado.insertId, t.etapas);
      return resultado.insertId;
    },

    async atualizar(id, t, agora) {
      await consultar("UPDATE tarefas SET titulo = ?, descricao = ?, prazo = ?, processo_id = ?, atualizada_em = ? WHERE id = ?", [t.titulo, t.descricao || null, t.prazo, t.processoId, agora, id]);
      await responsaveis.substituir(id, t.responsaveis);
      await substituirEtapas(id, t.etapas);
    },

    async inserirComentario(tarefaId, autor, texto, agora) {
      const [resultado] = await db.query("INSERT INTO tarefa_comentarios (tarefa_id, autor, texto, criado_em) VALUES (?, ?, ?, ?)", [tarefaId, autor, texto, agora]);
      return resultado.insertId;
    },

    async buscarComentario(id) {
      const [linha] = await consultar("SELECT * FROM tarefa_comentarios WHERE id = ?", [id]);
      return linha ? { ...paraComentario(linha), tarefaId: linha.tarefa_id } : null;
    },

    async excluirComentario(id) {
      const [resultado] = await db.query("DELETE FROM tarefa_comentarios WHERE id = ?", [id]);
      return resultado.affectedRows > 0;
    },

    async mudarStatus(id, status, concluidaEm, agora) {
      await consultar("UPDATE tarefas SET status = ?, concluida_em = ?, atualizada_em = ? WHERE id = ?", [status, concluidaEm, agora, id]);
    },

    async idsDaColuna(status) {
      return (await consultar("SELECT id FROM tarefas WHERE status = ? ORDER BY posicao, id", [status])).map((linha) => linha.id);
    },

    async definirPosicoes(ids) {
      if (!ids.length) return;
      const casos = ids.map(() => "WHEN ? THEN ?").join(" ");
      await consultar(`UPDATE tarefas SET posicao = CASE id ${casos} END WHERE id IN (?)`, [...ids.flatMap((id, indice) => [id, indice]), ids]);
    },

    async excluir(id) {
      const [resultado] = await db.query("DELETE FROM tarefas WHERE id = ?", [id]);
      return resultado.affectedRows > 0;
    },
  };
};
