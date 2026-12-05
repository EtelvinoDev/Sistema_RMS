const MS_POR_DIA = 86_400_000;
const doisDigitos = (n) => String(n).padStart(2, "0");

/** Dia do calendário local (não UTC) no formato AAAA-MM-DD. */
export const formatarDiaLocal = (data = new Date()) => `${data.getFullYear()}-${doisDigitos(data.getMonth() + 1)}-${doisDigitos(data.getDate())}`;

/** Soma dias a uma data AAAA-MM-DD, respeitando virada de mês/ano. */
export const somarDias = (dia, quantidade) => {
  const [ano, mes, diaDoMes] = dia.split("-").map(Number);
  return formatarDiaLocal(new Date(ano, mes - 1, diaDoMes + quantidade));
};

/** Dias entre o prazo e hoje: positivo = atrasado, 0 = vence hoje, negativo = futuro. */
export const diasDeAtraso = (prazo, hoje) => Math.round((new Date(`${hoje}T00:00:00Z`) - new Date(`${prazo}T00:00:00Z`)) / MS_POR_DIA);
