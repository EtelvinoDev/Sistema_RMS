import fs from "node:fs";

export const dividirComandos = (sql) =>
  sql
    .split(";")
    .map((comando) => comando.trim())
    .filter(Boolean);

export const aplicarEsquema = async (executar, caminhoDoEsquema) => {
  for (const comando of dividirComandos(fs.readFileSync(caminhoDoEsquema, "utf8"))) await executar(comando);
  await atualizarBancoExistente(executar);
};

const COLUNAS_NOVAS_DE_PUBLICACOES = ["meio VARCHAR(100) NULL", "partes TEXT NULL", "advogados TEXT NULL", "notificacao_lida_em DATETIME(3) NULL"];
const COLUNA_JA_EXISTE = 1060;

const atualizarBancoExistente = async (executar) => {
  for (const coluna of COLUNAS_NOVAS_DE_PUBLICACOES) {
    await executar(`ALTER TABLE publicacoes ADD COLUMN ${coluna}`).catch((e) => {
      if (e?.errno !== COLUNA_JA_EXISTE) throw e;
    });
  }
  await executar("DELETE FROM tarefas WHERE id IN (SELECT tarefa_id FROM publicacoes WHERE tarefa_id IS NOT NULL)");
};
