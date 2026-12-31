const doisDigitos = (n) => String(n).padStart(2, "0");

export const formatarMoeda = (reais) => {
  const centavos = Math.round(Math.abs(reais) * 100);
  const inteiro = String(Math.floor(centavos / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return `${reais < 0 && centavos > 0 ? "-" : ""}R$ ${inteiro},${doisDigitos(centavos % 100)}`;
};

export const formatarPercentual = (percentual) => (percentual === null || percentual === undefined ? "—" : `${String(Math.round(percentual * 10) / 10).replace(".", ",")}%`);

export const formatarData = (iso) => (iso ? iso.split("-").reverse().join("/") : "—");

export const formatarDataHora = (data) => `${doisDigitos(data.getDate())}/${doisDigitos(data.getMonth() + 1)}/${data.getFullYear()} ${doisDigitos(data.getHours())}:${doisDigitos(data.getMinutes())}`;

export const descreverPeriodo = ({ de, ate }) => {
  if (de && ate) return `${formatarData(de)} a ${formatarData(ate)}`;
  if (de) return `A partir de ${formatarData(de)}`;
  if (ate) return `Até ${formatarData(ate)}`;
  return "Todo o período";
};
