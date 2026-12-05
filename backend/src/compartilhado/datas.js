const PADRAO_DATA_ISO = /^\d{4}-\d{2}-\d{2}$/;

/** Aceita apenas datas reais no formato AAAA-MM-DD (rejeita, por exemplo, 2026-02-31). */
export const dataValida = (valor) => {
  if (typeof valor !== "string" || !PADRAO_DATA_ISO.test(valor)) return false;
  const data = new Date(`${valor}T00:00:00Z`);
  return !Number.isNaN(data.getTime()) && data.toISOString().slice(0, 10) === valor;
};

const doisDigitos = (n) => String(n).padStart(2, "0");

/** Dia do calendário local (não UTC) no formato AAAA-MM-DD. */
export const formatarDiaLocal = (data = new Date()) =>
  `${data.getFullYear()}-${doisDigitos(data.getMonth() + 1)}-${doisDigitos(data.getDate())}`;
