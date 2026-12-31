
const iso = (data) => data.toISOString().slice(0, 10);
const paraData = (dia) => {
  const [ano, mes, diaDoMes] = dia.split("-").map(Number);
  return new Date(Date.UTC(ano, mes - 1, diaDoMes));
};
const somar = (dia, quantidade) => {
  const data = paraData(dia);
  data.setUTCDate(data.getUTCDate() + quantidade);
  return iso(data);
};

const pascoa = (ano) => {
  const a = ano % 19;
  const b = Math.floor(ano / 100);
  const c = ano % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mes = Math.floor((h + l - 7 * m + 114) / 31);
  const dia = ((h + l - 7 * m + 114) % 31) + 1;
  return `${ano}-${String(mes).padStart(2, "0")}-${String(dia).padStart(2, "0")}`;
};

const FERIADOS_FIXOS = ["01-01", "04-21", "05-01", "09-07", "10-12", "11-02", "11-15", "11-20", "12-25"];

const memoria = new Map();
const feriadosDoAno = (ano) => {
  if (!memoria.has(ano)) {
    const p = pascoa(ano);
    memoria.set(ano, new Set([...FERIADOS_FIXOS.map((d) => `${ano}-${d}`), somar(p, -48), somar(p, -47), somar(p, -2)]));
  }
  return memoria.get(ano);
};

const noRecesso = (dia) => dia >= `${dia.slice(0, 4)}-12-20` || dia <= `${dia.slice(0, 4)}-01-20`;

export const ehDiaUtil = (dia, extras = []) => {
  const diaDaSemana = paraData(dia).getUTCDay();
  return diaDaSemana !== 0 && diaDaSemana !== 6 && !feriadosDoAno(Number(dia.slice(0, 4))).has(dia) && !noRecesso(dia) && !extras.includes(dia);
};

export const proximoDiaUtil = (dia, extras = []) => {
  let atual = somar(dia, 1);
  while (!ehDiaUtil(atual, extras)) atual = somar(atual, 1);
  return atual;
};

const somarDiasUteis = (dia, quantidade, extras) => {
  let atual = dia;
  for (let i = 0; i < quantidade; i += 1) atual = proximoDiaUtil(atual, extras);
  return atual;
};

const NUMEROS_POR_EXTENSO = { um: 1, dois: 2, três: 3, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9, dez: 10, quinze: 15, vinte: 20, trinta: 30 };
const EXTENSO = Object.keys(NUMEROS_POR_EXTENSO).join("|");
const DIAS = String.raw`(?:\s*\([^)]*\))?\s*dias?`;
const PADROES_DE_PRAZO = [
  { regex: new RegExp(String.raw`prazo(?:\s+(?:legal|comum|sucessivo|improrrogável))?\s*(?:de|:)?\s*(\d{1,3})${DIAS}`, "i"), confianca: "alta" },
  { regex: new RegExp(String.raw`prazo(?:\s+\w+)?\s*(?:de|:)?\s*(${EXTENSO})${DIAS}`, "i"), confianca: "alta", extenso: true },
  { regex: new RegExp(String.raw`(\d{1,3})${DIAS}`, "i"), confianca: "media" },
];

const ACOES = [
  [/contrarraz/i, "Apresentar contrarrazões"],
  [/impugn/i, "Impugnar"],
  [/recolh|custas/i, "Recolher custas"],
  [/emend/i, "Emendar a petição inicial"],
  [/especific/i, "Especificar provas"],
  [/manifest/i, "Manifestar-se"],
  [/apresent|junte|comprov/i, "Cumprir a determinação"],
];

const OBJETOS = [
  [/despacho/i, " sobre o despacho"],
  [/senten[çc]a/i, " sobre a sentença"],
  [/decis[ãa]o/i, " sobre a decisão"],
];

const frases = (texto) => texto.replace(/\s+/g, " ").split(/(?<=[.;])\s+/);

export const calcularPrazo = ({ dataDisponibilizacao, texto = "", tipo = "" }, extras = []) => {
  const corpo = String(texto ?? "");
  const achado = PADROES_DE_PRAZO.map((p) => ({ p, m: corpo.match(p.regex) })).find(({ m }) => m);
  if (!achado || !/^\d{4}-\d{2}-\d{2}$/.test(String(dataDisponibilizacao ?? ""))) return null;
  const dias = achado.p.extenso ? NUMEROS_POR_EXTENSO[achado.m[1].toLowerCase()] : Number(achado.m[1]);
  if (!dias) return null;

  const corridos = /dias\s+corridos/i.test(corpo);
  const publicadoEm = proximoDiaUtil(dataDisponibilizacao, extras);
  const inicioDoPrazo = proximoDiaUtil(publicadoEm, extras);
  let prazoFinal = corridos ? somar(inicioDoPrazo, dias - 1) : somarDiasUteis(inicioDoPrazo, dias - 1, extras);
  if (!ehDiaUtil(prazoFinal, extras)) prazoFinal = proximoDiaUtil(prazoFinal, extras);

  const acao = ACOES.find(([regex]) => regex.test(corpo));
  const objeto = OBJETOS.find(([regex]) => regex.test(`${tipo} ${corpo.slice(0, 600)}`));
  const justificativa = frases(corpo).find((f) => achado.p.regex.test(f)) ?? "";
  return {
    publicadoEm,
    inicioDoPrazo,
    dias,
    tipoDeDias: corridos ? "corridos" : "úteis",
    prazoFinal,
    acao: acao ? `${acao[1]}${objeto?.[1] ?? ""}` : "Verificar a intimação",
    confianca: achado.p.confianca === "alta" && acao ? "alta" : "media",
    justificativa: justificativa.length > 300 ? `${justificativa.slice(0, 299)}…` : justificativa,
  };
};

export const datasDaPublicacao = (dataDisponibilizacao, extras = []) => {
  const publicadoEm = proximoDiaUtil(dataDisponibilizacao, extras);
  return { publicadoEm, inicioDoPrazo: proximoDiaUtil(publicadoEm, extras) };
};

export const prazoEmDiasUteis = (inicioDoPrazo, dias, extras = []) => somarDiasUteis(inicioDoPrazo, dias - 1, extras);

export const lerFeriadosExtras = (valor = "") => String(valor).split(/[,\s;]+/).filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d));
