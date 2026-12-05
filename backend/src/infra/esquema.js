import fs from "node:fs";

/** Divide um script SQL em comandos individuais (o esquema não usa ';' dentro de textos). */
export const dividirComandos = (sql) =>
  sql
    .split(";")
    .map((comando) => comando.trim())
    .filter(Boolean);

/** Aplica o esquema de forma idempotente (todos os comandos usam IF NOT EXISTS). */
export const aplicarEsquema = async (executar, caminhoDoEsquema) => {
  for (const comando of dividirComandos(fs.readFileSync(caminhoDoEsquema, "utf8"))) await executar(comando);
};
