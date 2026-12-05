/** Agrupa os itens por chave: agruparPor(lista, (x) => x.a) → Map { chave => [itens] }. */
export const agruparPor = (itens, chaveDe) => {
  const grupos = new Map();
  for (const item of itens) {
    const chave = chaveDe(item);
    if (!grupos.has(chave)) grupos.set(chave, []);
    grupos.get(chave).push(item);
  }
  return grupos;
};
