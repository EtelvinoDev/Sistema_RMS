import { prazoEmDiasUteis } from "./prazos.js";

const ATOS = [
  ["sentenca", /intima[çc][ãa]o d[aeo]s? (?:projeto d[ea] )?senten[çc]a|ci[êe]ncia d[aeo] (?:teor d[aeo] )?senten[çc]a|senten[çc]a (?:de )?(?:proced[êe]ncia|improced[êe]ncia|homologa[çc][ãa]o|extin[çc][ãa]o)|julgo (?:im)?procedente/i],
  ["acordao", /ac[óo]rd[ãa]o/i],
  ["decisao", /intima[çc][ãa]o d[aeo]s? decis[ãa]o|decis[ãa]o interlocut[óo]ria|\bindefiro\b|\bdefiro\b/i],
  ["despacho", /\bdespacho\b/i],
];

const ROTULOS = { sentenca: "Sentença", acordao: "Acórdão", decisao: "Decisão", despacho: "Despacho" };

const COMUNS = {
  sentenca: [
    { nome: "Apelação", dias: 15, base: "CPC, arts. 1.009 e 1.003, §5º" },
    { nome: "Embargos de declaração", dias: 5, base: "CPC, art. 1.023" },
  ],
  acordao: [
    { nome: "Embargos de declaração", dias: 5, base: "CPC, art. 1.023" },
    { nome: "Recurso especial", dias: 15, base: "CPC, arts. 1.029 e 1.003, §5º" },
    { nome: "Recurso extraordinário", dias: 15, base: "CPC, arts. 1.029 e 1.003, §5º" },
  ],
  decisao: [
    { nome: "Agravo de instrumento (se couber no art. 1.015)", dias: 15, base: "CPC, arts. 1.015 e 1.003, §5º" },
    { nome: "Embargos de declaração", dias: 5, base: "CPC, art. 1.023" },
  ],
  despacho: [],
};

const JUIZADO = {
  sentenca: [
    { nome: "Recurso inominado", dias: 10, base: "Lei 9.099/95, art. 42" },
    { nome: "Embargos de declaração", dias: 5, base: "Lei 9.099/95, art. 49" },
  ],
  decisao: [{ nome: "Embargos de declaração", dias: 5, base: "Lei 9.099/95, art. 49" }],
};

export const sugerirRecursos = ({ texto = "", orgao = "", inicioDoPrazo }, extras = []) => {
  if (!inicioDoPrazo) return null;
  const achado = ATOS.find(([, regex]) => regex.test(String(texto)));
  if (!achado) return null;
  const tipoDoAto = achado[0];
  const juizado = /juizado especial/i.test(String(orgao)) || /juizado especial/i.test(String(texto).slice(0, 400));
  const lista = (juizado && JUIZADO[tipoDoAto]) || COMUNS[tipoDoAto];
  return {
    tipoDoAto,
    rotulo: ROTULOS[tipoDoAto],
    juizado,
    recursos: lista.map((r) => ({ ...r, prazoFinal: prazoEmDiasUteis(inicioDoPrazo, r.dias, extras) })),
    aviso: tipoDoAto === "despacho" ? "Despachos de mero expediente não admitem recurso (CPC, art. 1.001)." : "Sugestão pelo tipo do ato, não consta no texto. Confirme o ato, o cabimento e se há prazo em dobro (Fazenda, MP, Defensoria).",
  };
};
