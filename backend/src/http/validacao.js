import { ErroDeValidacao } from "../compartilhado/erros.js";

const aparar = (valor) => String(valor).trim();

export const campos = Object.freeze({
  texto: (rotulo, { max = 255, obrigatorio = false } = {}) => (valor, erros) => {
    if (valor === undefined || valor === null || valor === "") {
      if (obrigatorio) erros.push(`Informe ${rotulo}.`);
      return undefined;
    }
    if (typeof valor !== "string") return void erros.push(`${rotulo} deve ser um texto.`);
    const texto = aparar(valor);
    if (!texto && obrigatorio) return void erros.push(`Informe ${rotulo}.`);
    if (texto.length > max) return void erros.push(`${rotulo} passa de ${max} caracteres.`);
    return texto || undefined;
  },
  inteiro: (rotulo, { minimo = 1, obrigatorio = false } = {}) => (valor, erros) => {
    if (valor === undefined || valor === null || valor === "") {
      if (obrigatorio) erros.push(`Informe ${rotulo}.`);
      return undefined;
    }
    const numero = typeof valor === "number" ? valor : Number(valor);
    if (!Number.isSafeInteger(numero) || numero < minimo) return void erros.push(`${rotulo} é inválido.`);
    return numero;
  },
  opcao: (rotulo, permitidas, { obrigatorio = false } = {}) => (valor, erros) => {
    if (valor === undefined || valor === null || valor === "") {
      if (obrigatorio) erros.push(`Informe ${rotulo}.`);
      return undefined;
    }
    if (!permitidas.includes(valor)) return void erros.push(`${rotulo} deve ser um de: ${permitidas.join(", ")}.`);
    return valor;
  },
  dia: (rotulo, { obrigatorio = false } = {}) => (valor, erros) => {
    if (valor === undefined || valor === null || valor === "") {
      if (obrigatorio) erros.push(`Informe ${rotulo}.`);
      return undefined;
    }
    if (typeof valor !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(valor) || Number.isNaN(Date.parse(valor))) return void erros.push(`${rotulo} deve ser uma data no formato AAAA-MM-DD.`);
    return valor;
  },
  numeroCnj: (rotulo, { obrigatorio = false } = {}) => (valor, erros) => {
    if (valor === undefined || valor === null || valor === "") {
      if (obrigatorio) erros.push(`Informe ${rotulo}.`);
      return undefined;
    }
    const digitos = typeof valor === "string" || typeof valor === "number" ? String(valor).replace(/\D/g, "") : "";
    if (digitos.length !== 20) return void erros.push(`${rotulo} deve ter 20 dígitos.`);
    return digitos;
  },
  lista: (rotulo, validarItem, { max = 10 } = {}) => (valor, erros) => {
    if (valor === undefined || valor === null) return undefined;
    if (!Array.isArray(valor)) return void erros.push(`${rotulo} deve ser uma lista.`);
    if (valor.length > max) return void erros.push(`${rotulo} aceita no máximo ${max} itens.`);
    return valor.map((item) => validarItem(item, erros));
  },
  objeto: (rotulo, regras) => (valor, erros) => {
    if (valor === undefined || valor === null) return undefined;
    if (typeof valor !== "object" || Array.isArray(valor)) return void erros.push(`${rotulo} deve ser um objeto.`);
    return extrair(valor, regras, erros);
  },
  mapaDeTexto: (rotulo, { chavesPermitidas, max = 300 } = {}) => (valor, erros) => {
    if (valor === undefined || valor === null) return undefined;
    if (typeof valor !== "object" || Array.isArray(valor)) return void erros.push(`${rotulo} deve ser um objeto.`);
    const saida = {};
    for (const [chave, conteudo] of Object.entries(valor)) {
      if (chavesPermitidas && !chavesPermitidas.includes(chave)) continue;
      if (typeof conteudo !== "string" && typeof conteudo !== "number") {
        erros.push(`${rotulo}: o valor de "${chave}" é inválido.`);
        continue;
      }
      const texto = aparar(conteudo);
      if (texto.length > max) erros.push(`${rotulo}: "${chave}" passa de ${max} caracteres.`);
      else if (texto) saida[chave] = texto;
    }
    return saida;
  },
});

const extrair = (corpo, regras, erros) => {
  const saida = {};
  for (const [chave, regra] of Object.entries(regras)) {
    const valor = regra(corpo[chave], erros);
    if (valor !== undefined) saida[chave] = valor;
  }
  return saida;
};

export const validar = (corpo, regras) => {
  if (corpo === undefined || corpo === null) corpo = {};
  if (typeof corpo !== "object" || Array.isArray(corpo)) throw new ErroDeValidacao(["O corpo da requisição deve ser um objeto JSON."]);
  const erros = [];
  const saida = extrair(corpo, regras, erros);
  if (erros.length) throw new ErroDeValidacao(erros);
  return saida;
};
