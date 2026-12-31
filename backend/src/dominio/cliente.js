export const TIPOS_DE_CLIENTE = Object.freeze({ PESSOA_FISICA: "pessoa fisica", PESSOA_JURIDICA: "pessoa juridica" });
export const TIPOS_DE_CLIENTE_VALIDOS = Object.freeze(Object.values(TIPOS_DE_CLIENTE));

export const LIMITE_DE_NOME = 150;
export const LIMITE_DE_EMAIL = 150;

const texto = (valor) => String(valor ?? "").trim();
const apenasDigitos = (valor) => texto(valor).replace(/\D/g, "");
const PADRAO_DE_EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const digitoVerificador = (digitos, pesos) => {
  const soma = digitos.reduce((total, digito, indice) => total + digito * pesos[indice], 0);
  const resto = soma % 11;
  return resto < 2 ? 0 : 11 - resto;
};

export const cpfValido = (valor) => {
  const digitos = apenasDigitos(valor);
  if (!/^\d{11}$/.test(digitos) || /^(\d)\1{10}$/.test(digitos)) return false;
  const numeros = [...digitos].map(Number);
  const primeiro = digitoVerificador(numeros.slice(0, 9), [10, 9, 8, 7, 6, 5, 4, 3, 2]);
  const segundo = digitoVerificador(numeros.slice(0, 10), [11, 10, 9, 8, 7, 6, 5, 4, 3, 2]);
  return numeros[9] === primeiro && numeros[10] === segundo;
};

export const cnpjValido = (valor) => {
  const digitos = apenasDigitos(valor);
  if (!/^\d{14}$/.test(digitos) || /^(\d)\1{13}$/.test(digitos)) return false;
  const numeros = [...digitos].map(Number);
  const primeiro = digitoVerificador(numeros.slice(0, 12), [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]);
  const segundo = digitoVerificador(numeros.slice(0, 13), [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]);
  return numeros[12] === primeiro && numeros[13] === segundo;
};

export const normalizarCliente = (entrada = {}) =>
  Object.freeze({
    nome: texto(entrada.nome),
    tipo: texto(entrada.tipo) || TIPOS_DE_CLIENTE.PESSOA_FISICA,
    documento: apenasDigitos(entrada.documento) || null,
    email: texto(entrada.email).toLowerCase() || null,
    telefone: apenasDigitos(entrada.telefone) || null,
    observacoes: entrada.observacoes ? String(entrada.observacoes) : "",
  });

const REGRAS = Object.freeze([
  (c) => (c.nome ? null : "Informe o nome do cliente."),
  (c) => (c.nome.length > LIMITE_DE_NOME ? `O nome deve ter no máximo ${LIMITE_DE_NOME} caracteres.` : null),
  (c) => (TIPOS_DE_CLIENTE_VALIDOS.includes(c.tipo) ? null : "Tipo de cliente inválido."),
  (c) => {
    if (!c.documento) return null;
    const juridica = c.tipo === TIPOS_DE_CLIENTE.PESSOA_JURIDICA;
    if (juridica) return cnpjValido(c.documento) ? null : "CNPJ inválido.";
    return cpfValido(c.documento) ? null : "CPF inválido.";
  },
  (c) => (!c.email || (c.email.length <= LIMITE_DE_EMAIL && PADRAO_DE_EMAIL.test(c.email)) ? null : "E-mail inválido."),
  (c) => (!c.telefone || /^\d{10,13}$/.test(c.telefone) ? null : "Telefone inválido: informe DDD e número."),
]);

export const validarCliente = (cliente) => REGRAS.map((regra) => regra(cliente)).filter(Boolean);
