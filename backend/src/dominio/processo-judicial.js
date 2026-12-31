const PADRAO_FORMATADO = /^(\d{7})-(\d{2})\.(\d{4})\.(\d)\.(\d{2})\.(\d{4})$/;

export const normalizarNumeroCnj = (valor) => {
  const bruto = String(valor ?? "").trim();
  if (/^\d{20}$/.test(bruto)) return bruto;
  const partes = PADRAO_FORMATADO.exec(bruto);
  return partes ? partes.slice(1).join("") : null;
};

export const numeroCnjValido = (valor) => {
  const digitos = normalizarNumeroCnj(valor);
  if (!digitos) return false;
  const [sequencial, verificador, resto] = [digitos.slice(0, 7), digitos.slice(7, 9), digitos.slice(9)];
  return BigInt(`${sequencial}${resto}${verificador}`) % 97n === 1n;
};

export const formatarNumeroCnj = (digitos) => {
  const d = normalizarNumeroCnj(digitos);
  return d ? `${d.slice(0, 7)}-${d.slice(7, 9)}.${d.slice(9, 13)}.${d[13]}.${d.slice(14, 16)}.${d.slice(16)}` : String(digitos ?? "");
};

const UFS_DO_CNJ = Object.freeze(["ac", "al", "ap", "am", "ba", "ce", "dft", "es", "go", "ma", "mt", "ms", "mg", "pa", "pb", "pr", "pe", "pi", "rj", "rn", "rs", "ro", "rr", "sc", "se", "sp", "to"]);
const UFS_DA_JUSTICA_MILITAR = Object.freeze({ 13: "mg", 21: "rs", 26: "sp" });

const entre = (valor, minimo, maximo) => valor >= minimo && valor <= maximo;

export const aliasDoTribunal = (valor) => {
  const digitos = normalizarNumeroCnj(valor);
  if (!digitos) return null;
  const segmento = Number(digitos[13]);
  const tr = Number(digitos.slice(14, 16));
  switch (segmento) {
    case 3: return tr === 0 ? "stj" : null;
    case 4: return entre(tr, 1, 6) ? `trf${tr}` : null;
    case 5: return tr === 0 ? "tst" : entre(tr, 1, 24) ? `trt${tr}` : null;
    case 6: return tr === 0 ? "tse" : entre(tr, 1, 27) ? `tre-${UFS_DO_CNJ[tr - 1]}` : null;
    case 7: return tr === 0 ? "stm" : null;
    case 8: return entre(tr, 1, 27) ? `tj${UFS_DO_CNJ[tr - 1]}` : null;
    case 9: return UFS_DA_JUSTICA_MILITAR[tr] ? `tjm${UFS_DA_JUSTICA_MILITAR[tr]}` : null;
    default: return null;
  }
};

export const siglaDoTribunal = (alias) => String(alias ?? "").toUpperCase();
