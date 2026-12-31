export const formatarMoeda = (reais) => {
  const centavos = Math.round(Math.abs(reais) * 100);
  const inteiro = String(Math.floor(centavos / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return `${reais < 0 && centavos > 0 ? "-" : ""}R$ ${inteiro},${String(centavos % 100).padStart(2, "0")}`;
};

export const formatarPercentual = (percentual) => (percentual === null || percentual === undefined ? "—" : `${String(Math.round(percentual * 10) / 10).replace(".", ",")}%`);

export const interpretarValor = (texto) => {
  const limpo = String(texto ?? "").replace(/R\$|\s/g, "");
  if (!limpo) return null;
  const normalizado = limpo.includes(",") ? limpo.replace(/\./g, "").replace(",", ".") : limpo;
  return /^\d+(\.\d{1,2})?$/.test(normalizado) ? Number(normalizado) : null;
};

export const valorParaCampo = (reais) => reais.toFixed(2).replace(".", ",");
