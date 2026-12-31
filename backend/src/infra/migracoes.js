const colunasDe = async (executar, tabela) => {
  const [linhas] = await executar(`SELECT COLUMN_NAME AS nome FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = '${tabela}'`);
  return new Set(linhas.map((l) => l.nome));
};

export const migrarUsuarios = async (executar) => {
  const colunas = await colunasDe(executar, "usuarios");
  if (!colunas.size) return;
  if (!colunas.has("papel")) {
    await executar("ALTER TABLE usuarios ADD COLUMN papel ENUM('administrador','funcionario') NOT NULL DEFAULT 'funcionario' AFTER senha_hash");
    await executar("UPDATE usuarios SET papel = 'administrador'");
  }
  if (!colunas.has("ativo")) await executar("ALTER TABLE usuarios ADD COLUMN ativo TINYINT(1) NOT NULL DEFAULT 1 AFTER papel");
  if (!colunas.has("criado_em")) await executar("ALTER TABLE usuarios ADD COLUMN criado_em DATETIME(3) NULL AFTER ativo");
};

const INDICES = Object.freeze([
  ["publicacoes", "idx_publicacoes_processo", "numero_cnj, data_disponibilizacao"],
  ["publicacoes", "idx_publicacoes_pendentes", "revisada_em, data_disponibilizacao"],
  ["movimentacoes", "idx_movimentacoes_monitorado", "monitorado_id, data_hora"],
]);

const indicesDe = async (executar, tabela) => {
  const [linhas] = await executar(`SELECT DISTINCT INDEX_NAME AS nome FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = '${tabela}'`);
  return new Set(linhas.map((l) => l.nome));
};

export const migrarIndices = async (executar) => {
  for (const [tabela, nome, colunas] of INDICES) {
    if (!(await colunasDe(executar, tabela)).size) continue;
    if ((await indicesDe(executar, tabela)).has(nome)) continue;
    await executar(`CREATE INDEX ${nome} ON ${tabela} (${colunas})`);
  }
};

export const aplicarMigracoes = async (executar) => {
  await migrarUsuarios(executar);
};
