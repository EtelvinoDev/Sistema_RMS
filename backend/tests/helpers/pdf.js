export const textoDoPdf = (buffer) => {
  const conteudo = buffer.toString("latin1");
  const linhas = [];
  for (const [, trecho] of conteudo.matchAll(/\[([^\]]*)\]\s*TJ/g)) {
    linhas.push([...trecho.matchAll(/<([0-9a-fA-F]+)>/g)].map(([, hex]) => Buffer.from(hex, "hex").toString("latin1")).join(""));
  }
  return linhas.join("\n");
};

export const contarPaginas = (buffer) => (buffer.toString("latin1").match(/\/Type \/Page\b/g) ?? []).length;
